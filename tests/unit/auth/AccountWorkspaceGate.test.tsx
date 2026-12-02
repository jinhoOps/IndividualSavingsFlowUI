import React, {useContext, useEffect} from 'react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {AccountWorkspaceGate} from '../../../src/auth/AccountWorkspaceGate';
import {AccountManagementContext} from '../../../src/auth/AccountManagementContext';
import {BrowserWorkspaceRepository} from '../../../src/workspace/infrastructure/workspaceRepository';
import {createEmptyWorkspace, WORKSPACE_STORAGE_KEY} from '../../../src/workspace/domain/model';

const config = {url: 'https://example.supabase.co', publishableKey: 'sb_publishable_public', projectRef: 'example'};
afterEach(() => {cleanup(); window.localStorage.clear(); window.history.replaceState(null, '', '/'); vi.useRealTimers();});
function client(user: boolean, read: () => Promise<{data: unknown; error: unknown}>): SupabaseClient {
  return {auth: {
    getSession: async () => ({data: {session: user ? {user: {id: 'user-a', email: 'a@example.com'}, access_token: 'token-a'} : null}, error: null}),
    onAuthStateChange: () => ({data: {subscription: {unsubscribe() {}}}}),
  }, from: () => ({select: () => ({eq: () => ({maybeSingle: () => ({setHeader: () => ({retry: read})})})})})} as unknown as SupabaseClient;
}
describe('account workspace gate', () => {
  it('never mounts financial UI before sign-in', async () => {
    render(<AccountWorkspaceGate config={config} client={client(false, async () => ({data: null, error: null}))}>{() => <p>Financial data</p>}</AccountWorkspaceGate>);
    expect(screen.queryByText('Financial data')).toBeNull();
    expect(await screen.findByRole('button', {name: 'Google로 계속하기'})).toBeTruthy();
    expect(screen.queryByText('Financial data')).toBeNull();
  });
  it('rejects a password login without mounting financial UI and clears the password', async () => {
    const supplied = client(false, async () => ({data: null, error: null}));
    supplied.auth.signInWithPassword = vi.fn().mockResolvedValue({data: {session: null}, error: {code: 'invalid_credentials'}});
    render(<AccountWorkspaceGate config={config} client={supplied}>{() => <p>Financial data</p>}</AccountWorkspaceGate>);
    fireEvent.change(await screen.findByLabelText('이메일'), {target: {value: 'a@example.com'}});
    fireEvent.change(screen.getByLabelText('비밀번호'), {target: {value: 'fixture-password'}});
    fireEvent.submit(screen.getByRole('form', {name: '이메일 로그인'}));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect((screen.getByLabelText('비밀번호') as HTMLInputElement).value).toBe('');
    expect(screen.queryByText('Financial data')).toBeNull();
    expect(window.localStorage.length).toBe(0);
  });
  it('blocks repeated submits and Google while signing in, then allows retry after a network error', async () => {
    let fail!: (error: Error) => void;
    const supplied = client(false, async () => ({data: null, error: null}));
    const pending = new Promise((_resolve, reject) => {fail = reject;});
    const signIn = vi.fn().mockReturnValue(pending);
    supplied.auth.signInWithPassword = signIn;
    render(<AccountWorkspaceGate config={config} client={supplied}>{() => <p>Financial data</p>}</AccountWorkspaceGate>);
    fireEvent.change(await screen.findByLabelText('이메일'), {target: {value: 'a@example.com'}});
    fireEvent.change(screen.getByLabelText('비밀번호'), {target: {value: 'fixture-password'}});
    const form = screen.getByRole('form', {name: '이메일 로그인'});
    fireEvent.submit(form); fireEvent.submit(form);
    expect(signIn).toHaveBeenCalledTimes(1);
    expect((screen.getByRole('button', {name: 'Google로 계속하기'}) as HTMLButtonElement).disabled).toBe(true);
    fail(new TypeError('network failed'));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect((screen.getByLabelText('비밀번호') as HTMLInputElement).value).toBe('');
    expect((screen.getByRole('button', {name: '이메일로 로그인'}) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText('Financial data')).toBeNull();
  });
  it('requires an explicit first plan choice when the server is empty', async () => {
    render(<AccountWorkspaceGate config={config} client={client(true, async () => ({data: null, error: null}))}>{() => <p>Financial data</p>}</AccountWorkspaceGate>);
    expect(await screen.findByRole('button', {name: '새로 시작'})).toBeTruthy();
    expect(screen.queryByText('Financial data')).toBeNull();
  });
  it('shows retry instead of creating a blank workspace on a failed read', async () => {
    let reads = 0;
    render(<AccountWorkspaceGate config={config} client={client(true, async () => {reads++; return {data: null, error: {status: 503}};})}>{() => <p>Financial data</p>}</AccountWorkspaceGate>);
    fireEvent.click(await screen.findByRole('button', {name: '다시 불러오기'}));
    await waitFor(() => expect(reads).toBe(2));
    expect(screen.queryByRole('button', {name: '새로 시작'})).toBeNull();
    expect(screen.queryByText('Financial data')).toBeNull();
  });
});

describe('quiet account transition', () => {
  it('delays feedback during short reads and shows it for a slow read', async () => {
    vi.useFakeTimers();
    const supplied = client(false, async () => ({data: null, error: null}));
    supplied.auth.getSession = () => new Promise(() => {});
    await act(async () => {
      render(<AccountWorkspaceGate config={config} client={supplied}>{() => <p>Financial data</p>}</AccountWorkspaceGate>);
    });
    await act(async () => {await vi.advanceTimersByTimeAsync(399);});
    expect(screen.queryByText('계정의 계획을 불러오고 있어요.')).toBeNull();
    expect(screen.queryByTestId('brand-visual')).toBeNull();
    expect(screen.queryByText('Financial data')).toBeNull();
    await act(async () => {await vi.advanceTimersByTimeAsync(1);});
    expect(screen.getByRole('status').textContent).toBe('계정의 계획을 불러오고 있어요.');
  });
  it('never inserts loading feedback when authentication resolves promptly', async () => {
    vi.useFakeTimers();
    await act(async () => {
      render(<AccountWorkspaceGate config={config} client={client(false, async () => ({data: null, error: null}))}>{() => <p>Financial data</p>}</AccountWorkspaceGate>);
    });
    expect(screen.getByRole('heading', {name: '로그인'})).toBeTruthy();
    await act(async () => {await vi.advanceTimersByTimeAsync(500);});
    expect(screen.queryByText('계정의 계획을 불러오고 있어요.')).toBeNull();
    expect(screen.queryByTestId('brand-visual')).toBeNull();
  });
});

const guestPlan = () => JSON.stringify({...createEmptyWorkspace(1000), revision: 1, main: {expenseAssistant: null, applied: {
  schemaVersion: 2, updatedAt: 1000, monthlyNetIncomeWon: 3200000, monthlyHousingWon: 800000,
  monthlyLivingWon: 1000000, monthlySavingWon: 300000, monthlyInvestmentWon: 200000,
}, setupProgress: null}});
const emphasized = () => screen.getAllByRole('button').filter(button => button.classList.contains('ui-button--primary')).map(button => button.textContent);

describe('gate button hierarchy', () => {
  const firstPlan = () => render(<AccountWorkspaceGate config={config} client={client(true, async () => ({data: null, error: null}))}>{() => <p>Financial data</p>}</AccountWorkspaceGate>);
  it('recommends bringing the browser plan, never its backup download', async () => {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, guestPlan());
    firstPlan();
    const bring = await screen.findByRole('button', {name: '이 브라우저 계획 가져오기'});
    expect(emphasized()).toEqual(['이 브라우저 계획 가져오기']);
    expect(screen.getAllByRole('button')[0]).toBe(bring);
    expect(screen.getByRole('button', {name: '새로 시작'}).classList.contains('ui-button--secondary')).toBe(true);
    expect(screen.getByRole('button', {name: '브라우저 계획 백업 다운로드'}).classList.contains('ui-button--quiet')).toBe(true);
  });
  it('recommends starting only when there is no browser plan', async () => {
    firstPlan();
    await screen.findByRole('button', {name: '새로 시작'});
    expect(emphasized()).toEqual(['새로 시작']);
  });
  it('keeps a damaged browser original ahead of starting over', async () => {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, '{broken');
    firstPlan();
    await screen.findByRole('button', {name: '브라우저 원본 다운로드'});
    expect(emphasized()).toEqual(['브라우저 원본 다운로드']);
  });
  it('recommends retrying a failed read and Google on sign-in', async () => {
    const view = render(<AccountWorkspaceGate config={config} client={client(true, async () => ({data: null, error: {status: 503}}))}>{() => <p>Financial data</p>}</AccountWorkspaceGate>);
    await screen.findByRole('button', {name: '다시 불러오기'});
    expect(emphasized()).toEqual(['다시 불러오기']);
    view.unmount();
    render(<AccountWorkspaceGate config={config} client={client(false, async () => ({data: null, error: null}))}>{() => <p>Financial data</p>}</AccountWorkspaceGate>);
    await screen.findByRole('button', {name: 'Google로 계속하기'});
    expect(emphasized()).toEqual(['Google로 계속하기']);
  });
});

describe('guest trial', () => {
  const empty = async () => ({data: null, error: null});
  function GuestApp() {
    const account = useContext(AccountManagementContext);
    return <div><p>Guest app</p><p>{account?.isGuest ? 'guest' : 'account'}</p>
      <p>{account?.items.map(item => item.id).join(',')}</p>
      <button onClick={account?.requestSignIn}>앱 안 로그인</button></div>;
  }
  const gate = (supplied: SupabaseClient, extra: Partial<React.ComponentProps<typeof AccountWorkspaceGate>> = {}) =>
    <AccountWorkspaceGate config={config} client={supplied} renderGuest={() => <GuestApp />} {...extra}>{() => <p>Account app</p>}</AccountWorkspaceGate>;

  it('opens the app on the browser workspace, and moves to sign-in and back', async () => {
    render(gate(client(false, empty)));
    expect(await screen.findByText('Guest app')).toBeTruthy();
    expect(screen.getByText('guest')).toBeTruthy();
    expect(screen.getByText('guest-signin,privacy-policy')).toBeTruthy();
    // Nothing is worth saving before a plan exists, so the trial bar waits for one.
    expect(screen.queryByRole('complementary', {name: '체험 모드'})).toBeNull();
    expect(screen.queryByText('Account app')).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: '앱 안 로그인'}));
    expect(screen.getByRole('heading', {name: '로그인'})).toBeTruthy();
    expect(screen.queryByText('Guest app')).toBeNull();
    for (const [name, href] of [['개인정보처리방침', 'https://jinhoops.github.io/privacy/'], ['이용약관', 'https://jinhoops.github.io/terms/']]) {
      const link = screen.getByRole('link', {name});
      expect(link.getAttribute('href')).toBe(href);
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    }
    fireEvent.click(screen.getByRole('button', {name: '로그인 없이 체험으로 돌아가기'}));
    expect(screen.getByText('Guest app')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: '앱 안 로그인'}));
    expect(screen.getByRole('button', {name: 'Google로 계속하기'})).toBeTruthy();
  });

  it('asks to keep the plan in an account once one exists, including a plan made after mount', async () => {
    const first = render(gate(client(false, empty)));
    expect(await screen.findByText('Guest app')).toBeTruthy();
    expect(screen.queryByRole('complementary', {name: '체험 모드'})).toBeNull();
    await act(async () => {
      await new BrowserWorkspaceRepository().update(0, current => ({...current, main: JSON.parse(guestPlan()).main}));
    });
    expect(await screen.findByText('계획이 이 브라우저에만 있어요')).toBeTruthy();
    expect(screen.getByRole('complementary', {name: '체험 모드'})).toBeTruthy();
    first.unmount();
    render(gate(client(false, empty)));
    expect(await screen.findByText('계획이 이 브라우저에만 있어요')).toBeTruthy();
  });

  it('asks before sign-in discards input the trial could not store', async () => {
    function Unsaved() {
      const account = useContext(AccountManagementContext);
      useEffect(() => {account?.reportUnsaved?.(true); return () => account?.reportUnsaved?.(false);}, []);
      return <><p>Guest app</p><button onClick={account?.requestSignIn}>앱 안 로그인</button></>;
    }
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(gate(client(false, empty), {renderGuest: () => <Unsaved />}));
    fireEvent.click(await screen.findByRole('button', {name: '앱 안 로그인'}));
    expect(screen.getByText('Guest app')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: '앱 안 로그인'}));
    expect(screen.getByRole('heading', {name: '로그인'})).toBeTruthy();
    expect(confirm).toHaveBeenCalledTimes(2);
    confirm.mockRestore();
  });

  it('honors ?auth=signin once and preserves the rest of the URL', async () => {
    window.history.replaceState(null, '', '/apps/main/?auth=signin&edit=investment#top');
    render(gate(client(false, empty)));
    fireEvent.click(await screen.findByRole('button', {name: '로그인 없이 체험으로 돌아가기'}));
    expect(await screen.findByText('Guest app')).toBeTruthy();
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/apps/main/?edit=investment#top');
  });

  it('shows the intro on a login-only app and never offers the trial there', async () => {
    render(gate(client(false, empty), {renderGuest: undefined, signInIntro: {description: '비율을 나누는 공간', highlights: ['금액 비공개']}}));
    expect(await screen.findByRole('heading', {name: '로그인'})).toBeTruthy();
    expect(screen.getByText('비율을 나누는 공간')).toBeTruthy();
    expect(screen.getByText('금액 비공개')).toBeTruthy();
    expect(screen.queryByRole('button', {name: '로그인 없이 체험으로 돌아가기'})).toBeNull();
    expect(screen.getByRole('link', {name: '개인정보처리방침'})).toBeTruthy();
  });

  it('offers guest edits made after mount when the same tab signs in', async () => {
    let change!: (event: string, session: unknown) => void;
    const supplied = client(false, empty);
    supplied.auth.onAuthStateChange = ((callback: typeof change) => {
      change = callback;
      return {data: {subscription: {unsubscribe() {}}}};
    }) as unknown as typeof supplied.auth.onAuthStateChange;
    render(gate(supplied));
    expect(await screen.findByText('Guest app')).toBeTruthy();
    // Nothing was stored when the gate mounted; the guest plan appears only now.
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, guestPlan());
    fireEvent.click(screen.getByRole('button', {name: '앱 안 로그인'}));
    supplied.auth.getSession = client(true, empty).auth.getSession;
    act(() => change('SIGNED_IN', {user: {id: 'user-a', email: 'a@example.com'}, access_token: 'token-a'}));
    expect(await screen.findByRole('button', {name: '이 브라우저 계획 가져오기'})).toBeTruthy();
    expect(screen.queryByText('Guest app')).toBeNull();
  });

  it('stays on sign-in after an account session ends instead of opening the trial', async () => {
    let change!: (event: string, session: unknown) => void;
    const supplied = client(true, empty);
    supplied.auth.onAuthStateChange = ((callback: typeof change) => {
      change = callback;
      return {data: {subscription: {unsubscribe() {}}}};
    }) as unknown as typeof supplied.auth.onAuthStateChange;
    render(gate(supplied));
    expect(await screen.findByRole('button', {name: '새로 시작'})).toBeTruthy();
    act(() => change('SIGNED_OUT', null));
    expect(await screen.findByRole('heading', {name: '로그인'})).toBeTruthy();
    expect(screen.queryByText('Guest app')).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: '로그인 없이 체험으로 돌아가기'}));
    expect(screen.getByText('Guest app')).toBeTruthy();
  });
});
