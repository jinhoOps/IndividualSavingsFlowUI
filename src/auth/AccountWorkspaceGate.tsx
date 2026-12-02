import {useCallback, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import type {Session, SupabaseClient} from '@supabase/supabase-js';
import {AccountWorkspaceSession} from '../workspace/infrastructure/accountWorkspaceSession';
import {createWorkspaceRemote} from '../workspace/infrastructure/workspaceRemote';
import {BrowserWorkspaceRepository} from '../workspace/infrastructure/workspaceRepository';
import {createEmptyWorkspace} from '../workspace/domain/model';
import {authCallbackUrl, getBrowserClient, readSupabaseConfig, RETURN_PATH_KEY, safeReturnPath, type SupabaseConfig} from './auth';
import {downloadText, downloadWorkspace, workspaceSummary} from './accountFiles';
import './account.css';
import {shouldShowAppEntry} from './loginLoadingIntent';
import {BrandWelcome} from './BrandWelcome';
import {AccountDraftContext, AccountWriteRecoveryContext} from './AccountDraftContext';
import {importWorkspaceBackup} from '../workspace/infrastructure/workspaceBackup';
import {accountCacheKeys, accountCachePrefix, accountRecoveryRecords, getAccountTabId, hasAccountRecovery} from './accountTab';
import {AccountSignIn} from './AccountSignIn';
import {AccountManagementContext} from './AccountManagementContext';
import type {AppManagementItem} from '../journey/ui/AppManagementMenu';
import {Button} from '../components/common/Button';
import {Toast} from '../components/common/Toast';
import {createVocRepository} from '../voc/infrastructure/vocRepository';
import {VocDialog} from '../voc/ui/VocDialog';

const PRIVACY_URL = 'https://jinhoops.github.io/privacy/';
const TERMS_URL = 'https://jinhoops.github.io/terms/';
const privacyItem: AppManagementItem = {kind: 'link', id: 'privacy-policy', label: '개인정보처리방침', href: PRIVACY_URL, external: true};

export interface SignInIntro {
  eyebrow?: string;
  title?: string;
  description: string;
  highlights?: readonly string[];
}
interface AccountRuntime {user: Session['user']; workspace: AccountWorkspaceSession; generation: number}
export function AccountWorkspaceGate({children, client: suppliedClient, config: suppliedConfig, allowEmptyWorkspace = false, renderGuest, signInIntro}: {
  children: (workspace: AccountWorkspaceSession) => ReactNode;
  client?: SupabaseClient; config?: SupabaseConfig; allowEmptyWorkspace?: boolean;
  /** Opens the app on the browser workspace before sign-in. Omit it to keep the app login-only. */
  renderGuest?: () => ReactNode;
  signInIntro?: SignInIntro;
}) {
  const configured = useMemo(() => {
    try {
      const config = suppliedConfig ?? readSupabaseConfig(import.meta.env);
      return {config, client: suppliedClient ?? getBrowserClient(config)};
    } catch {return null;}
  }, [suppliedClient, suppliedConfig]);
  const [authState, setAuthState] = useState<'loading' | 'signed-out' | 'error' | 'ready'>('loading');
  const [runtime, setRuntime] = useState<AccountRuntime | null>(null);
  const [, render] = useState(0);
  const [notice, setNotice] = useState('');
  const [signInOpen, setSignInOpen] = useState(signInRequested);
  const [appGeneration, setAppGeneration] = useState(0);
  const [startup, setStartup] = useState(0);
  const [vocOpen, setVocOpen] = useState(false);
  const [vocSubmitted, setVocSubmitted] = useState(false);
  const [vocToast, setVocToast] = useState('');
  const closeVocToast = useCallback(() => setVocToast(''), []);
  const vocTriggerRef = useRef<HTMLElement | null>(null);
  const active = useRef<AccountRuntime | null>(null);
  const explicitLogout = useRef(false);
  const [entryState, setEntryState] = useState<'inactive' | 'playing'>('inactive');
  const [tabId, setTabId] = useState<string | null>(null);
  useEffect(() => {
    let disposed = false;
    void getAccountTabId().then(id => {
      if (!disposed) {setEntryState(shouldShowAppEntry(id) ? 'playing' : 'inactive'); setTabId(id);}
    })
      .catch(() => {if (!disposed) setAuthState('error');});
    return () => {disposed = true;};
  }, []);
  // Guest edits continue in this document until sign-in, so re-read instead of freezing the first load.
  const local = useMemo(() => new BrowserWorkspaceRepository().load(), [authState, runtime, signInOpen]);
  const localCandidate = local.status === 'found' ? local.workspace : null;
  const guestOpen = (authState === 'signed-out' || !runtime) && Boolean(renderGuest) && !signInOpen;
  const guestUnsaved = useRef(false);
  // Read synchronously so a returning guest's bar is there on the first paint instead of pushing the page down.
  const [guestHasPlan, setGuestHasPlan] = useState(() => localCandidate?.main.applied != null);
  useEffect(() => {
    if (!guestOpen) return;
    setGuestHasPlan(localCandidate?.main.applied != null);
    return new BrowserWorkspaceRepository().subscribe(workspace => setGuestHasPlan(workspace.main.applied !== null));
  }, [guestOpen, localCandidate]);
  const activeUserId = runtime?.user.id;
  const vocRepository = useMemo(() => (configured && activeUserId ? createVocRepository(configured.client) : null), [configured, activeUserId]);
  useEffect(() => {
    setVocOpen(false);
    setVocSubmitted(readVocSubmittedHint(activeUserId));
  }, [activeUserId]);

  useEffect(() => {
    if (!configured || !tabId) return;
    let disposed = false;
    let generation = 0;
    let unsubscribeWorkspace: (() => void) | undefined;
    async function accept(session: Session | null) {
      if (disposed) return;
      if (session && session.user.id === active.current?.user.id && active.current.workspace.status !== 'expired') return;
      if (!session && !explicitLogout.current && active.current
        && (active.current.workspace.pending || active.current.workspace.localEdits || Object.keys(active.current.workspace.recoveryDrafts).length)) {
        active.current.workspace.lock();
        setRuntime(active.current); setAuthState('ready');
        return;
      }
      generation++;
      const token = generation;
      const hadAccount = active.current !== null;
      unsubscribeWorkspace?.();
      active.current?.workspace.dispose();
      active.current = null; setRuntime(null);
      if (!session) {
        // Losing an account session must not silently swap its plan for the browser trial.
        if (hadAccount) setSignInOpen(true);
        setAuthState('signed-out'); return;
      }
      clearSignInRequest(); setSignInOpen(false);
      setAuthState('loading');
      const workspace = new AccountWorkspaceSession(createWorkspaceRemote(configured!.client, session.user.id),
        `${configured!.config.projectRef}:${session.user.id}:${tabId}`, {userId: session.user.id, storage: accountStorage()});
      const next = {user: session.user, workspace, generation: token};
      active.current = next;
      let lastExternal = workspace.externalRevision;
      unsubscribeWorkspace = workspace.subscribe(() => {
        if (disposed || active.current !== next) return;
        if (workspace.externalRevision !== lastExternal) {
          lastExternal = workspace.externalRevision;
          if (!workspace.localEdits && !workspace.pending) setAppGeneration(value => value + 1);
          else setNotice('다른 기기에서 계획이 변경되었습니다. 작성 중 입력을 확인한 뒤 적용해주세요.');
        }
        render(value => value + 1);
      });
      await workspace.refresh();
      if (disposed || token !== generation) {workspace.dispose(); return;}
      if (Object.keys(workspace.recoveryDrafts).length) setNotice('이 계정에서 보내지 못한 입력을 복구했습니다. 내용을 확인한 뒤 적용해주세요.');
      else if (hasAccountRecovery(accountStorage(), accountCachePrefix(configured!.config, session.user.id))) setNotice('다른 탭 또는 이전 방문의 미전송 기록이 있습니다. 내 계정에서 복구 파일로 보관할 수 있습니다.');
      setRuntime(next); setAuthState('ready');
    }
    const {data: {subscription}} = configured.client.auth.onAuthStateChange((_event, session) => {
      // Leave the SDK auth lock before making any data request.
      window.setTimeout(() => {void accept(session);}, 0);
    });
    void configured.client.auth.getSession().then(({data, error}) => {
      if (disposed) return;
      if (error) setAuthState('error'); else void accept(data.session);
    }).catch(() => {if (!disposed) setAuthState('error');});
    return () => {
      disposed = true; generation++; subscription.unsubscribe(); unsubscribeWorkspace?.();
      active.current?.workspace.dispose(); active.current = null;
    };
  }, [configured, startup, tabId]);

  useEffect(() => {
    if (!runtime) return;
    const workspace = runtime.workspace;
    const refresh = () => {if (document.visibilityState === 'visible') void workspace.refresh();};
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh); window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('isf-account-workspace') : null;
    const clearSignedOut = () => {
      explicitLogout.current = true;
      workspace.dispose(true); active.current = null; setRuntime(null); setSignInOpen(true); setAuthState('signed-out');
    };
    if (channel) channel.onmessage = event => {
      if (event.data?.userId !== runtime.user.id) return;
      if (event.data.logout) clearSignedOut(); else refresh();
    };
    const cacheKey = `${accountCachePrefix(configured!.config, runtime.user.id)}:${tabId}`;
    const storageChanged = (event: StorageEvent) => {
      if (event.key === cacheKey && event.oldValue !== null && event.newValue === null) clearSignedOut();
    };
    window.addEventListener('storage', storageChanged);
    let revision = workspace.snapshot?.revision;
    const unsubscribe = workspace.subscribe(() => {
      if (workspace.status === 'ready' && revision !== workspace.snapshot?.revision) {
        revision = workspace.snapshot?.revision;
        channel?.postMessage({userId: runtime.user.id, revision});
      }
    });
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (workspace.pending || workspace.localEdits) {event.preventDefault(); event.returnValue = '';}
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      window.clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh); window.removeEventListener('beforeunload', beforeUnload);
      unsubscribe(); channel?.close();
      window.removeEventListener('storage', storageChanged);
    };
  }, [runtime, configured, tabId]);

  async function login() {
    if (!configured) return;
    explicitLogout.current = false;
    try {
      window.sessionStorage.setItem(RETURN_PATH_KEY, safeReturnPath(window.location.pathname + window.location.search, import.meta.env.BASE_URL));
      const {error} = await configured.client.auth.signInWithOAuth({provider: 'google', options: {
        redirectTo: authCallbackUrl(window.location.origin, import.meta.env.BASE_URL),
      }});
      if (error) setNotice('로그인을 시작하지 못했습니다. 다시 시도해주세요.');
    } catch {setNotice('로그인을 시작하지 못했습니다. 브라우저 저장소와 연결을 확인해주세요.');}
  }
  async function initialize(useLocal: boolean) {
    if (!runtime) return;
    const candidate = useLocal ? localCandidate : createEmptyWorkspace();
    if (!candidate) return;
    const result = await runtime.workspace.initialize(candidate);
    if (runtime.workspace.initializationExists) setNotice('다른 기기에서 먼저 계획을 만들었습니다. 계정의 저장 계획을 불러왔으며 브라우저 원본은 그대로 보관합니다.');
    if (result.status === 'saved') {
      if (useLocal) {
        try {
          const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(candidate)));
          const sourceHash = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
          window.localStorage.setItem(`isf-account-imported:${configured!.config.projectRef}:${runtime.user.id}:${sourceHash}`, '1');
        } catch {setNotice('계정에 저장했습니다. 이 브라우저의 이전 완료 표시는 저장하지 못했습니다.');}
      }
      setAppGeneration(value => value + 1);
    }
  }
  async function logout() {
    if (!runtime || !configured) return;
    const prefix = accountCachePrefix(configured.config, runtime.user.id);
    const storage = accountStorage();
    if ((runtime.workspace.pending || runtime.workspace.localEdits || hasAccountRecovery(storage, prefix))
      && !window.confirm('다른 탭을 포함해 저장되지 않은 입력이 있습니다. 복구 파일이 필요하면 취소 후 각 탭에서 다운로드해주세요. 입력을 버리고 이 브라우저에서 로그아웃할까요?')) return;
    explicitLogout.current = true;
    const {error} = await configured.client.auth.signOut({scope: 'local'});
    if (error) {explicitLogout.current = false; setNotice('로그아웃하지 못했습니다. 다시 시도해주세요.'); return;}
    try {if (storage) for (const key of accountCacheKeys(storage, prefix)) storage.removeItem(key);} catch { /* Auth has still been revoked. */ }
    if (typeof BroadcastChannel === 'function') {
      const channel = new BroadcastChannel('isf-account-workspace');
      channel.postMessage({userId: runtime.user.id, logout: true}); channel.close();
    }
    runtime.workspace.dispose(true); active.current = null; setRuntime(null); setSignInOpen(true); setAuthState('signed-out');
  }
  function openSignIn() {
    if (guestUnsaved.current && !window.confirm('아직 저장하지 못한 입력이 있어요. 로그인 화면으로 이동하면 그 입력은 사라져요. 계속할까요?')) return;
    setNotice(''); setSignInOpen(true);
  }
  function closeSignIn() {setNotice(''); clearSignInRequest(); setSignInOpen(false);}
  function openVoc(trigger?: HTMLElement | null) {
    vocTriggerRef.current = trigger ?? document.querySelector<HTMLElement>('.journey-launcher__management-trigger');
    setVocOpen(true);
  }
  function downloadRecovery() {
    if (!runtime || !configured) return;
    downloadText('isf-unsent-recovery.json', JSON.stringify({format: 'isf-unsent-recovery',
      pending: runtime.workspace.pending, drafts: runtime.workspace.recoveryDrafts,
      tabRecords: accountRecoveryRecords(accountStorage(), accountCachePrefix(configured.config, runtime.user.id)),
    }));
  }
  async function restoreLocal() {
    if (!runtime?.workspace.snapshot || !localCandidate) return;
    const workspace = runtime.workspace;
    const revision = workspace.snapshot!.revision;
    if (!window.confirm(`${runtime.user.email ?? '현재 계정'}의 모든 계획을 이 브라우저 계획으로 교체합니다.\n현재: ${workspaceSummary(workspace.snapshot!)}\n가져오기: ${workspaceSummary(localCandidate)}\n계속할까요?`)) return;
    const result = await workspace.scope('restore').replace(revision, localCandidate);
    if (result.status === 'saved') {setAppGeneration(value => value + 1);}
  }
  async function retry(reapply = false) {
    if (!runtime) return;
    if (reapply && runtime.workspace.pending?.operation === 'restore_workspace') {
      const workspace = runtime.workspace;
      const candidate = {...workspace.snapshot!, ...workspace.pending!.payload};
      if (!window.confirm(`전체 복원 전에 최신 계획을 다시 확인해주세요.\n현재: ${workspaceSummary(workspace.snapshot!)}\n복원: ${workspaceSummary(candidate)}\n현재 계정의 모든 계획을 교체할까요?`)) return;
      const revision = workspace.snapshot!.revision;
      workspace.discardPending();
      const result = await workspace.restore(candidate, revision);
      if (result.status === 'saved') {setAppGeneration(value => value + 1); setNotice('계정 계획을 복원했습니다.');}
      return;
    }
    if (reapply && !window.confirm('최신 계획에서 작성 중이던 앱의 내용을 다시 적용할까요? 해당 앱에서 다른 기기로 저장한 변경은 교체됩니다.')) return;
    const result = reapply ? await runtime.workspace.reapply() : await runtime.workspace.retry();
    if (result.status === 'saved') {
      setNotice('계정에 저장했습니다.'); setAppGeneration(value => value + 1);
    }
  }
  if (!configured) return <GatePage title="계정 저장 연결 설정이 필요합니다."><p>배포 관리자에게 연결 설정을 요청해주세요.</p></GatePage>;
  if (entryState !== 'inactive' && authState !== 'error') return <BrandWelcome onComplete={() => setEntryState('inactive')} message="한 달 돈의 흐름을 한눈에." />;
  if (authState === 'loading') return <AccountPending />;
  if (authState === 'error') return <GatePage title="로그인 상태를 확인하지 못했습니다."><Actions><Button type="button" variant="primary" onClick={() => setStartup(value => value + 1)}>다시 시도</Button></Actions></GatePage>;
  if (guestOpen && renderGuest) {
    const guestItems: AppManagementItem[] = [
      {kind: 'action', id: 'guest-signin', label: 'Google / 이메일로 로그인', onSelect: openSignIn},
      privacyItem,
    ];
    return <AccountManagementContext.Provider value={{items: guestItems, readOnly: false, isGuest: true, requestSignIn: openSignIn,
      reportUnsaved: unsaved => {guestUnsaved.current = unsaved;}}}>
      {/* Before a plan exists there is nothing to keep yet; sign-in stays in the management menu. */}
      {guestHasPlan && <aside className="account-guest-bar" aria-label="체험 모드">
        <p>계획이 이 브라우저에만 있어요</p>
        <Button type="button" variant="secondary" onClick={openSignIn}>로그인해서 저장</Button>
      </aside>}
      {renderGuest()}
    </AccountManagementContext.Provider>;
  }
  if (authState === 'signed-out' || !runtime) return <GatePage title={signInIntro?.title ?? '로그인'} eyebrow={signInIntro?.eyebrow}>
    {signInIntro && <div className="account-intro">
      <p>{signInIntro.description}</p>
      {signInIntro.highlights && signInIntro.highlights.length > 0 && <ul>{signInIntro.highlights.map(text => <li key={text}>{text}</li>)}</ul>}
    </div>}
    <AccountSignIn client={configured.client} onStart={() => {explicitLogout.current = false; setNotice('');}} onGoogleLogin={login} />
    <p>로그인 후 기존 브라우저 데이터를 가져올 수 있습니다.</p>
    {notice && <p role="alert">{notice}</p>}
    <div className="account-footer">
      {renderGuest && <Button type="button" variant="quiet" onClick={closeSignIn}>로그인 없이 체험으로 돌아가기</Button>}
      <p className="account-legal">
        <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">개인정보처리방침</a>
        <a href={TERMS_URL} target="_blank" rel="noopener noreferrer">이용약관</a>
      </p>
    </div>
  </GatePage>;
  const workspace = runtime.workspace;
  const status = workspace.status;
  if (status === 'expired') return <GatePage title="계획을 계속 보려면 다시 로그인해주세요.">
    <p>{workspace.cacheFailed ? '이 브라우저에 복구 기록을 보관하지 못했습니다. 로그인 전에 복구 파일을 다운로드해주세요.' : '아직 보내지 못한 입력은 이 계정의 복구 기록으로 보관합니다.'}</p>
    <Actions><Button type="button" variant="secondary" onClick={downloadRecovery}>미전송 입력 복구 파일</Button></Actions>
    <AccountSignIn client={configured.client} email={runtime.user.email} reauthenticate
      onStart={() => {explicitLogout.current = false; setNotice('');}} onGoogleLogin={login} />
    {notice && <p role="alert">{notice}</p>}
  </GatePage>;
  const browseWithoutPlan = allowEmptyWorkspace && status === 'empty';
  if (!browseWithoutPlan && !workspace.snapshot && (status === 'empty' || status === 'saving' || status === 'uncertain')) return <GatePage title="계정에서 사용할 계획을 선택해주세요." busy={status === 'saving'}>
    <p>{runtime.user.email}</p>
    {localCandidate && <p>{workspaceSummary(localCandidate)}</p>}
    {local.status === 'invalid' && <p role="alert">브라우저 데이터가 손상되어 가져올 수 없습니다. 원본을 보관한 뒤 복구해주세요.</p>}
    {status === 'uncertain' && <p role="alert">서버 저장 결과를 확인하지 못했습니다.</p>}
    <Actions>
      {status === 'uncertain' && <Button type="button" variant="primary" onClick={() => void retry()}>저장 결과 다시 확인</Button>}
      {localCandidate && <Button type="button" variant={status === 'uncertain' ? 'secondary' : 'primary'} disabled={status !== 'empty'} onClick={() => void initialize(true)}>이 브라우저 계획 가져오기</Button>}
      {/* A damaged browser plan is kept first, so starting over is never the recommended action there. */}
      {local.status === 'invalid' && <Button type="button" variant={status === 'uncertain' ? 'secondary' : 'primary'} onClick={() => downloadText('isf-browser-original.json', local.raw)}>브라우저 원본 다운로드</Button>}
      <Button type="button" variant={localCandidate || local.status === 'invalid' || status === 'uncertain' ? 'secondary' : 'primary'} disabled={status !== 'empty'} onClick={() => void initialize(false)}>새로 시작</Button>
    </Actions>
    <Actions secondary>
      {localCandidate && <Button type="button" variant="quiet" onClick={() => downloadWorkspace(localCandidate)}>브라우저 계획 백업 다운로드</Button>}
      {hasAccountRecovery(accountStorage(), accountCachePrefix(configured.config, runtime.user.id)) && <Button type="button" variant="quiet" onClick={downloadRecovery}>미전송 입력 복구 파일</Button>}
      <Button type="button" variant="quiet" onClick={() => void logout()}>로그아웃</Button>
    </Actions>
  </GatePage>;
  if ((!workspace.snapshot && !browseWithoutPlan) || status === 'unsupported' || status === 'invalid') return <GatePage title={status === 'unsupported' ? '새 버전의 앱이 필요합니다.' : '계획을 불러오지 못했습니다.'}>
    <p>현재 데이터를 초기화하지 않았습니다. 연결을 확인하고 다시 시도해주세요.</p>
    {status === 'invalid' && <label>검증된 백업으로 전체 복원<input type="file" accept=".json,application/json" onChange={event => {
      const file = event.target.files?.[0];
      if (!file) return;
      void file.text().then(async text => {
        try {
          const candidate = importWorkspaceBackup(text);
          const raw = workspace.rawRemote as {revision?: unknown} | null;
          const revision = Number(raw?.revision);
          if (!Number.isSafeInteger(revision)) throw new Error('revision');
          if (!window.confirm(`${runtime.user.email ?? '현재 계정'}의 전체 계획을 ${workspaceSummary(candidate)} 백업으로 복원할까요?`)) return;
          const result = await workspace.restore(candidate, revision);
          if (result.status === 'saved') setAppGeneration(value => value + 1);
        } catch {setNotice('유효한 whole-workspace 백업과 서버 revision이 필요합니다.');}
      });
    }}/></label>}
    {notice && <p role="alert">{notice}</p>}
    <Actions>
      <Button type="button" variant="primary" onClick={() => void workspace.refresh()}>다시 불러오기</Button>
      {workspace.rawRemote !== null && <Button type="button" variant="secondary" onClick={() => downloadText('isf-server-original.json', JSON.stringify(workspace.rawRemote))}>서버 원본 다운로드</Button>}
    </Actions>
    <Actions secondary><Button type="button" variant="quiet" onClick={() => void logout()}>로그아웃</Button></Actions>
  </GatePage>;
  const accountItems: AppManagementItem[] = [
    {kind: 'message', id: 'account-email', text: runtime.user.email ?? '내 계정'},
    {kind: 'message', id: 'account-saved', text: workspace.snapshot ? `마지막 저장: ${new Date(workspace.snapshot.updatedAt).toLocaleString('ko-KR')}` : '아직 저장한 계획이 없습니다.'},
  ];
  if (workspace.pending || workspace.localEdits) accountItems.push({kind: 'message', id: 'account-unsent', text: '아직 계정에 저장되지 않은 입력이 있습니다. 필요한 입력은 복구 파일로 보관해주세요.'});
  if (localCandidate) accountItems.push({kind: 'action', id: 'account-replace', label: '브라우저 계획으로 전체 교체', disabled: status !== 'ready', onSelect: () => restoreLocal()});
  if (workspace.pending || workspace.localEdits || hasAccountRecovery(accountStorage(), accountCachePrefix(configured.config, runtime.user.id))) accountItems.push({kind: 'action', id: 'account-recovery', label: '미전송 입력 복구 파일', onSelect: downloadRecovery});
  accountItems.push({kind: 'action', id: 'account-voc', label: '기능 의견 남기기 (VoC)', disabled: status === 'offline', onSelect: () => openVoc()});
  accountItems.push(privacyItem);
  accountItems.push({kind: 'action', id: 'account-logout', label: '이 브라우저에서 로그아웃', onSelect: () => logout()});
  return <AccountManagementContext.Provider value={{
    items: accountItems,
    readOnly: status === 'offline',
    voc: vocRepository ? {userId: runtime.user.id, submitted: vocSubmitted, open: openVoc} : undefined,
  }}>
    {status === 'offline' && <div className="account-offline" role="status">오프라인 · 마지막 저장 계획</div>}
    {(status === 'uncertain' || status === 'conflict' || notice || workspace.cacheFailed) && <section className="account-panel account-feedback" role="status">
      <p>{status === 'conflict' ? '다른 기기에서 변경되었습니다. 작성 중 입력은 보존되어 있습니다.' : status === 'uncertain' ? '저장 결과를 확인하지 못했습니다. 아직 다른 기기에 반영되지 않았을 수 있습니다.' : notice || '계정 저장은 유지되지만 이 브라우저에 복구 기록을 보관하지 못했습니다.'}</p>
      <Actions>
      {status === 'uncertain' && <Button type="button" variant="primary" onClick={() => void retry()}>저장 결과 다시 확인</Button>}
      {status === 'conflict' && workspace.pending && workspace.pending.operation !== 'save_account_map' && <Button type="button" variant="secondary" onClick={() => void retry(true)}>최신 상태에서 다시 적용</Button>}
      <Button type="button" variant={workspace.pending || workspace.localEdits ? 'quiet' : 'secondary'} disabled={status === 'saving'} onClick={() => {
        if ((workspace.pending || workspace.localEdits) && !window.confirm('작성 중 입력을 버리고 최신 저장 계획을 볼까요?')) return;
        for (const key of Object.keys(workspace.recoveryDrafts)) workspace.recordRecoveryDraft(key, null);
        workspace.discardPending(); setNotice(''); setAppGeneration(value => value + 1);
      }}>최신 저장 계획 보기</Button>
      </Actions>
    </section>}
    <fieldset key={`${runtime.user.id}:${runtime.generation}:${appGeneration}`}
      className="account-product">
      <AccountWriteRecoveryContext.Provider value={retry}><AccountDraftContext.Provider value={workspace}>{children(workspace)}</AccountDraftContext.Provider></AccountWriteRecoveryContext.Provider>
    </fieldset>
    {vocRepository && vocOpen ? <VocDialog
      open={vocOpen}
      repository={vocRepository}
      returnFocusRef={vocTriggerRef}
      onClose={() => setVocOpen(false)}
      onSaved={() => {
        setVocSubmitted(true);
        saveVocSubmittedHint(runtime.user.id);
        setVocToast('소중한 의견을 저장했어요. 감사합니다.');
      }}
    /> : null}
    <Toast message={vocToast} onClose={closeVocToast} />
  </AccountManagementContext.Provider>;
}

function readVocSubmittedHint(userId: string | undefined): boolean {
  if (!userId) return false;
  try {return window.localStorage.getItem(`isf-voc-submitted:${userId}`) === '1';} catch {return false;}
}
function saveVocSubmittedHint(userId: string): void {
  try {window.localStorage.setItem(`isf-voc-submitted:${userId}`, '1');} catch { /* Non-fatal hint only. */ }
}

function accountStorage(): Storage | undefined {
  try {return window.localStorage;} catch {return undefined;}
}
function signInRequested(): boolean {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('auth') === 'signin';
}
function clearSignInRequest(): void {
  if (!signInRequested()) return;
  const url = new URL(window.location.href);
  url.searchParams.delete('auth');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}
function Actions({secondary = false, children}: {secondary?: boolean; children: ReactNode}) {
  return <div className={secondary ? 'account-actions account-actions--secondary' : 'account-actions'}>{children}</div>;
}
function GatePage({title, eyebrow = 'Individual Savings Flow', busy = false, children}: {title: string; eyebrow?: string; busy?: boolean; children?: ReactNode}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {heading.current?.focus();}, [title]);
  return <main className="account-gate" data-testid="account-workspace-gate" aria-busy={busy}>
    <section className="account-panel"><p className="account-brand">{eyebrow}</p><h1 ref={heading} tabIndex={-1}>{title}</h1>{children}</section>
  </main>;
}

/** Brief document transitions stay quiet; a slow request still has accessible feedback. */
function AccountPending() {
  const [showStatus, setShowStatus] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShowStatus(true), 400);
    return () => window.clearTimeout(timer);
  }, []);
  return <main className="account-gate" data-testid="account-workspace-gate" aria-busy="true">
    {showStatus && <p className="account-transition-status" role="status">계정의 계획을 불러오고 있어요.</p>}
  </main>;
}
