// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { AccountDraftContext } from '../../../src/auth/AccountDraftContext';
import type { AccountWorkspaceSession } from '../../../src/workspace/infrastructure/accountWorkspaceSession';
import { PortfolioItemSheet } from '../../../src/portfolio/ui/PortfolioItemSheet';

const anime = vi.hoisted(() => ({
  animate: vi.fn((_target: unknown, options: Record<string, unknown>) => {
    if (typeof options.onComplete === 'function') options.onComplete();
    return { cancel: vi.fn() };
  }),
}));

vi.mock('animejs', () => ({ animate: anime.animate }));

afterEach(cleanup);

const blankItem = {
  name: '', amountWon: 0,
  classification: 'growth' as const,
  classificationOrigin: 'automatic' as const,
};

function renderSheet(overrides: Partial<React.ComponentProps<typeof PortfolioItemSheet>> & { session?: AccountWorkspaceSession } = {}) {
  const trigger = document.createElement('button');
  document.body.append(trigger);
  const returnFocusRef = createRef<HTMLElement>();
  returnFocusRef.current = trigger;
  const { session, ...overridesWithoutSession } = overrides;
  const props: React.ComponentProps<typeof PortfolioItemSheet> = {
    mode: 'add',
    initialValue: blankItem,
    existingNames: [],
    investmentWon: 200_000,
    returnFocusRef,
    onComplete: vi.fn(),
    onClose: vi.fn(),
    ...overridesWithoutSession,
  };
  render(
    <AccountDraftContext.Provider value={session ?? null}>
      <PortfolioItemSheet {...props} />
    </AccountDraftContext.Provider>,
  );
  return props;
}

describe('PortfolioItemSheet', () => {
  it('reads pasted ratio and unit amounts without guessing', () => {
    renderSheet({mode:'edit',initialValue:{...blankItem,name:'인덱스',amountWon:120000}});
    const amount=screen.getByLabelText('금액',{exact:true});
    fireEvent.paste(amount,{clipboardData:{getData:()=>'5만 원'}});
    expect(amount).toHaveValue('50,000');
    fireEvent.paste(amount,{clipboardData:{getData:()=>'-5만'}});
    expect(amount).toHaveValue('50,000');
    expect(screen.getByRole('alert')).toHaveTextContent('이전 값을 그대로 뒀어요');
    fireEvent.click(screen.getByRole('button',{name:'비율'}));
    fireEvent.change(screen.getByLabelText('비율',{exact:true}),{target:{value:' 25 %'}});
    expect(screen.getByLabelText('비율',{exact:true})).toHaveValue('25');
  });
  it('edits a target by percentage and previews the monthly amount', () => {
    const props=renderSheet({mode:'edit',initialValue:{...blankItem,name:'인덱스',amountWon:120000}});
    fireEvent.click(screen.getByRole('button',{name:'비율'}));
    const ratio=screen.getByLabelText('비율',{exact:true});
    expect(ratio).toHaveValue('60');
    fireEvent.change(ratio,{target:{value:'37.5'}});
    expect(screen.getByText('75,000원')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'완료'}));
    expect(props.onComplete).toHaveBeenCalledWith({...blankItem,name:'인덱스',amountWon:75000});
  });

  it('switches input modes without rounding the amount or creating an unsaved edit', async () => {
    const props = renderSheet({ mode: 'edit', investmentWon: 300_007,
      initialValue: { ...blankItem, name: '인덱스', amountWon: 123_457 } });
    fireEvent.click(screen.getByRole('button', { name: '비율' }));
    expect(screen.getByText('123,457원')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '금액' }));
    expect(screen.getByLabelText('금액', { exact: true })).toHaveValue('123,457');
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    await waitFor(() => expect(props.onClose).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('입력 내용을 버릴까요?')).not.toBeInTheDocument();
  });

  it.each(['', '-1', '101', '1e2', 'NaN', '2.12345'])('blocks invalid percentage %j and keeps it recoverable', (value) => {
    const drafts: Record<string, unknown> = {};
    const props = renderSheet({ session: recoverySession(drafts), mode: 'edit',
      initialValue: { ...blankItem, name: '인덱스', amountWon: 120_000 } });
    fireEvent.click(screen.getByRole('button', { name: '비율' }));
    fireEvent.change(screen.getByLabelText('비율', { exact: true }), { target: { value } });
    expect(screen.getByLabelText('비율', { exact: true })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: '완료' })).toBeDisabled();
    expect(drafts['portfolio-item:edit:인덱스']).toMatchObject({ inputMode: 'percentage', percentage: value });
    expect(props.onComplete).not.toHaveBeenCalled();
  });

  it('validates the converted minimum, rounds won, and adjusts by percentage points', () => {
    const props = renderSheet({ investmentWon: 200_003, initialInputMode: 'percentage',
      initialValue: { ...blankItem, name: '인덱스', amountWon: 120_000 } });
    const input = screen.getByLabelText('비율', { exact: true });
    fireEvent.change(input, { target: { value: '.1' } });
    expect(input).toHaveAccessibleDescription('투자 대상 금액은 1,000원 이상이어야 합니다.');
    expect(screen.getByRole('button', { name: '완료' })).toBeDisabled();
    fireEvent.change(input, { target: { value: '37.5' } });
    fireEvent.click(screen.getByRole('button', { name: '+5%p' }));
    expect(input).toHaveValue('42.5');
    expect(screen.getByText('85,001원')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '완료' }));
    expect(props.onComplete).toHaveBeenCalledWith({ ...blankItem, name: '인덱스', amountWon: 85_001 });
  });

  it('restores an unfinished percentage edit without committing it', () => {
    const onInputModeChange = vi.fn();
    const props = renderSheet({ onInputModeChange, session: recoverySession({
      'portfolio-item:add': { name: '인덱스', amount: '75,000', classification: 'growth',
        classificationOrigin: 'automatic', inputMode: 'percentage', percentage: '37.5' },
    }) });
    expect(screen.getByLabelText('비율', { exact: true })).toHaveValue('37.5');
    expect(screen.getByText('75,000원')).toBeInTheDocument();
    expect(props.onComplete).not.toHaveBeenCalled();
    expect(onInputModeChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '완료' }));
    expect(onInputModeChange).toHaveBeenCalledWith('percentage');
  });

  it('retains recovery and focuses a rejected amount until completion succeeds', () => {
    const drafts: Record<string, unknown> = {};
    const session = recoverySession(drafts);
    const props = renderSheet({
      session,
      onComplete: vi.fn().mockReturnValueOnce('투자금을 초과해 배분할 수 없습니다.'),
    });
    const sheet = screen.getByRole('dialog', { name: '투자 대상 추가' });
    fireEvent.change(within(sheet).getByLabelText('투자 대상 이름'), { target: { value: '금 현물' } });
    const amount = within(sheet).getByLabelText('금액');
    fireEvent.change(amount, { target: { value: '150000' } });
    fireEvent.click(within(sheet).getByRole('button', { name: '완료' }));

    expect(amount).toHaveFocus();
    expect(amount).toHaveAccessibleDescription('투자금을 초과해 배분할 수 없습니다.');
    expect(drafts['portfolio-item:add']).toEqual({
      name: '금 현물', amount: '150,000', classification: 'stable', classificationOrigin: 'automatic',
    });
    expect(props.onClose).not.toHaveBeenCalled();

    fireEvent.click(within(sheet).getByRole('button', { name: '-10만' }));
    expect(amount).toHaveValue('50,000');
    expect(amount).not.toHaveAttribute('aria-invalid');
    fireEvent.click(within(sheet).getByRole('button', { name: '완료' }));
    expect(drafts['portfolio-item:add']).toBeNull();
  });

  it('restores unsaved raw item input without completing it on mount', () => {
    const session = recoverySession({
      'portfolio-item:add': {
        name: '  임시 ETF  ', amount: '12,34',
        classification: 'stable', classificationOrigin: 'user',
      },
    });
    const props = renderSheet({ session });
    const sheet = screen.getByRole('dialog', { name: '투자 대상 추가' });

    expect(within(sheet).getByLabelText('투자 대상 이름')).toHaveValue('  임시 ETF  ');
    expect(within(sheet).getByLabelText('금액')).toHaveValue('12,34');
    expect(within(sheet).getByRole('group', { name: '투자 대상 분류' }))
      .toBeVisible();
    expect(within(sheet).getByRole('button', { name: '안정' })).toHaveAttribute('aria-pressed', 'true');
    expect(props.onComplete).not.toHaveBeenCalled();
  });

  it('focuses amount-only target entry and completes one valid local value', () => {
    const props = renderSheet();
    const sheet = screen.getByRole('dialog', { name: '투자 대상 추가' });
    expect(within(sheet).getByLabelText('투자 대상 이름')).toHaveFocus();
    expect(within(sheet).getByRole('button', { name: '성장' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(sheet).getByRole('button', { name: '안정' })).toHaveAttribute('aria-pressed', 'false');
    expect(within(sheet).getByRole('button', { name: '완료' })).toBeDisabled();
    expect(within(sheet).queryByText('투자 대상 이름을 입력해 주세요.')).not.toBeInTheDocument();
    expect(within(sheet).queryByText('투자 대상 금액은 1,000원 이상이어야 합니다.')).not.toBeInTheDocument();

    fireEvent.change(within(sheet).getByLabelText('투자 대상 이름'), { target: { value: '미국 인덱스' } });
    fireEvent.change(within(sheet).getByLabelText('금액'), { target: { value: '120000' } });
    expect(within(sheet).getByLabelText('금액')).toHaveValue('120,000');
    fireEvent.click(within(sheet).getByRole('button', { name: '안정' }));
    fireEvent.click(within(sheet).getByRole('button', { name: '완료' }));

    expect(props.onComplete).toHaveBeenCalledWith({
      name: '미국 인덱스', amountWon: 120_000,
      classification: 'stable', classificationOrigin: 'user',
    });
  });

  it('updates an automatic recommendation as the local name changes', () => {
    renderSheet();
    const sheet = screen.getByRole('dialog', { name: '투자 대상 추가' });

    fireEvent.change(within(sheet).getByLabelText('투자 대상 이름'), { target: { value: '국채 ETF' } });

    expect(within(sheet).getByRole('button', { name: '안정' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('quick-fills the approved target names and moves focus to the amount', () => {
    renderSheet();
    const sheet = screen.getByRole('dialog', { name: '투자 대상 추가' });
    const names = ['S&P 500', '나스닥', '코스피', '미국 국채', '금 현물'];

    for (const name of names) {
      expect(within(sheet).getByRole('button', { name })).toBeVisible();
    }

    fireEvent.click(within(sheet).getByRole('button', { name: '미국 국채' }));

    expect(within(sheet).getByLabelText('투자 대상 이름')).toHaveValue('미국 국채');
    expect(within(sheet).getByRole('button', { name: '안정' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(sheet).getByLabelText('금액')).toHaveFocus();
  });

  it('preserves a user classification when quick-filling a name', () => {
    renderSheet();
    const sheet = screen.getByRole('dialog', { name: '투자 대상 추가' });
    fireEvent.click(within(sheet).getByRole('button', { name: '안정' }));

    fireEvent.click(within(sheet).getByRole('button', { name: '나스닥' }));

    expect(within(sheet).getByRole('button', { name: '안정' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('restores automatic classification and updates it with later name changes', () => {
    renderSheet({
      initialValue: {
        name: '미국 인덱스', amountWon: 120_000,
        classification: 'growth', classificationOrigin: 'automatic',
      },
    });
    const sheet = screen.getByRole('dialog', { name: '투자 대상 추가' });

    expect(within(sheet).getByText('자동 추천')).toBeVisible();
    fireEvent.click(within(sheet).getByRole('button', { name: '안정' }));
    expect(within(sheet).getByText('사용자 지정')).toBeVisible();
    fireEvent.click(within(sheet).getByRole('button', { name: '자동 추천 사용' }));
    expect(within(sheet).getByText('자동 추천')).toBeVisible();
    expect(within(sheet).getByRole('button', { name: '성장' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.change(within(sheet).getByLabelText('투자 대상 이름'), { target: { value: '미국 국채' } });

    expect(within(sheet).getByRole('button', { name: '안정' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps the automatic recommendation reset action at the 44px control minimum', () => {
    const stylesheet = readFileSync('src/portfolio/ui/portfolio.css', 'utf8');

    expect(stylesheet).toContain('.portfolio-item-sheet__classification-origin .ui-button { min-height: 44px;');
  });

  it.each(['취소', 'Escape', 'backdrop'] as const)('closes pristine input directly through %s', async (route) => {
    const props = renderSheet();
    const sheet = screen.getByRole('dialog', { name: '투자 대상 추가' });

    if (route === '취소') fireEvent.click(within(sheet).getByRole('button', { name: '취소' }));
    if (route === 'Escape') fireEvent.keyDown(sheet, { key: 'Escape' });
    if (route === 'backdrop') fireEvent.click(sheet);

    await waitFor(() => expect(props.onClose).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog', { name: '입력 내용을 버릴까요?' })).not.toBeInTheDocument();
  });

  it('protects dirty input, preserves it on continue, and discards only after confirmation', async () => {
    const props = renderSheet();
    const sheet = screen.getByRole('dialog', { name: '투자 대상 추가' });
    const name = within(sheet).getByLabelText('투자 대상 이름');
    fireEvent.change(name, { target: { value: '미국 인덱스' } });

    fireEvent.click(sheet);
    const confirmation = screen.getByRole('dialog', { name: '입력 내용을 버릴까요?' });
    expect(props.onClose).not.toHaveBeenCalled();
    fireEvent.click(within(confirmation).getByRole('button', { name: '계속 입력' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '입력 내용을 버릴까요?' })).not.toBeInTheDocument());
    expect(name).toHaveValue('미국 인덱스');

    fireEvent.keyDown(sheet, { key: 'Escape' });
    fireEvent.click(within(await screen.findByRole('dialog', { name: '입력 내용을 버릴까요?' }))
      .getByRole('button', { name: '버리기' }));
    await waitFor(() => expect(props.onClose).toHaveBeenCalledTimes(1));
  });

  it('connects duplicate-name and minimum-amount errors to their fields', () => {
    renderSheet({ existingNames: ['US INDEX'] });
    const sheet = screen.getByRole('dialog', { name: '투자 대상 추가' });
    const name = within(sheet).getByLabelText('투자 대상 이름');
    const amount = within(sheet).getByLabelText('금액');

    fireEvent.change(name, { target: { value: ' us   index ' } });
    fireEvent.change(amount, { target: { value: '999' } });

    expect(name).toHaveAccessibleDescription('같은 이름의 투자 대상이 이미 있습니다.');
    expect(amount).toHaveAccessibleDescription('투자 대상 금액은 1,000원 이상이어야 합니다.');
    expect(within(sheet).getByRole('button', { name: '완료' })).toBeDisabled();
  });

  it('shows ordered amount adjustments and keeps their values formatted while adding', () => {
    renderSheet({
      initialValue: {
        name: '미국 인덱스', amountWon: 1_200_000,
        classification: 'growth', classificationOrigin: 'automatic',
      },
    });
    const sheet = screen.getByRole('dialog', { name: '투자 대상 추가' });
    const adjustments = within(sheet).getByRole('group', { name: '빠른 조정' });
    expect(within(adjustments).getAllByRole('button').map((button) => button.textContent))
      .toEqual(['-50만', '-10만', '+10만', '+50만']);

    const amount = within(sheet).getByLabelText('금액');
    expect(amount).toHaveValue('1,200,000');
    fireEvent.click(within(adjustments).getByRole('button', { name: '-50만' }));
    expect(amount).toHaveValue('700,000');
    fireEvent.click(within(adjustments).getByRole('button', { name: '-10만' }));
    expect(amount).toHaveValue('600,000');
    fireEvent.click(within(adjustments).getByRole('button', { name: '+10만' }));
    expect(amount).toHaveValue('700,000');
    fireEvent.click(within(adjustments).getByRole('button', { name: '+50만' }));
    expect(amount).toHaveValue('1,200,000');
  });

  it('clamps amount adjustments at zero', () => {
    renderSheet();
    const sheet = screen.getByRole('dialog', { name: '투자 대상 추가' });
    const amount = within(sheet).getByLabelText('금액');

    fireEvent.click(within(within(sheet).getByRole('group', { name: '빠른 조정' }))
      .getByRole('button', { name: '-50만' }));

    expect(amount).toHaveValue('');
  });

  it('keeps a directly entered zero visible while retaining the empty initial state', () => {
    renderSheet();
    const sheet = screen.getByRole('dialog', { name: '투자 대상 추가' });
    const amount = within(sheet).getByLabelText('금액');

    expect(amount).toHaveValue('');
    fireEvent.change(amount, { target: { value: '0' } });

    expect(amount).toHaveValue('0');
    expect(amount).toHaveAccessibleDescription('투자 대상 금액은 1,000원 이상이어야 합니다.');
  });

  it('offers edit adjustments and keeps the user classification while changing the name', () => {
    const onRemove = vi.fn();
    renderSheet({
      mode: 'edit',
      initialValue: {
        name: '미국 인덱스', amountWon: 120_000,
        classification: 'growth', classificationOrigin: 'automatic',
      },
      onRemove,
    });
    const sheet = screen.getByRole('dialog', { name: '투자 대상 수정' });

    expect(within(sheet).queryByRole('button', { name: 'S&P 500' })).not.toBeInTheDocument();
    const adjustments = within(sheet).getByRole('group', { name: '빠른 조정' });
    expect(within(adjustments).getAllByRole('button').map((button) => button.textContent))
      .toEqual(['-50만', '-10만', '+10만', '+50만']);
    fireEvent.click(within(sheet).getByRole('button', { name: '안정' }));
    fireEvent.change(within(sheet).getByLabelText('투자 대상 이름'), { target: { value: '미국 국채' } });
    expect(within(sheet).getByRole('button', { name: '안정' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(adjustments).getByRole('button', { name: '+10만' }));
    expect(within(sheet).getByLabelText('금액')).toHaveValue('220,000');
    const remove = within(sheet).getByRole('button', { name: '투자 대상 삭제' });
    expect(remove).not.toHaveTextContent('투자 대상 삭제');
    expect(remove.querySelector('svg')).toBeInTheDocument();
    fireEvent.click(remove);

    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('uses a desktop modal from 768px and a sheet through 767px', () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({
        matches: query === '(max-width: 767px)' ? false : false,
        addEventListener: vi.fn(), removeEventListener: vi.fn(),
      }),
    });
    renderSheet();
    expect(screen.getByRole('dialog', { name: '투자 대상 추가' })).toHaveAttribute('data-presentation', 'modal');
    cleanup();
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({
        matches: query === '(max-width: 767px)',
        addEventListener: vi.fn(), removeEventListener: vi.fn(),
      }),
    });
    renderSheet();
    expect(screen.getByRole('dialog', { name: '투자 대상 추가' })).toHaveAttribute('data-presentation', 'sheet');
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: originalMatchMedia });
  });
});

function recoverySession(drafts: Record<string, unknown>): AccountWorkspaceSession {
  return {
    readRecoveryDraft: vi.fn((key: string) => drafts[key] ?? null),
    recordRecoveryDraft: vi.fn((key: string, value: unknown) => { drafts[key] = value; }),
  } as unknown as AccountWorkspaceSession;
}
