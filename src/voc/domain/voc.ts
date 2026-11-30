export const VOC_NEED_IDS = ['cashflow_map', 'monthly_checkin', 'actual_portfolio', 'goal_simulation'] as const;
export type VocNeedId = typeof VOC_NEED_IDS[number];
export const VOC_NEED_OPTIONS: ReadonlyArray<{id: VocNeedId; label: string; description: string}> = [
  {id: 'cashflow_map', label: '통장 쪼개기 · 자동이체 흐름도', description: '월급에서 생활비·저축·투자 통장으로 나누는 흐름 정리'},
  {id: 'monthly_checkin', label: '월급날 실행 체크 · 월별 자산 기록', description: '매달 계획대로 저축·투자했는지 체크하고 변화 쌓기'},
  {id: 'actual_portfolio', label: '실제 보유 자산과 목표 비중 비교', description: '보유 중인 자산과 목표 포트폴리오 차이 확인'},
  {id: 'goal_simulation', label: '대출 상환 · 목돈 마련 목표별 계획', description: '내 집 마련·목돈 등 기간별 목표 흐름 관리'},
];
export const VOC_NOTE_MAX_LENGTH = 300;
export interface VocFeedback {selectedNeeds: VocNeedId[]; note: string; updatedAt: string}

const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const needId = (v: unknown): v is VocNeedId => (VOC_NEED_IDS as readonly unknown[]).includes(v);
// Includes C1 and Unicode line separators, which PostgreSQL's [[:cntrl:]] may also reject.
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
const isoTimestamp = (v: unknown): v is string => typeof v === 'string'
  && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v));
/** PostgreSQL length() counts code points, so the limit does too. */
const validNote = (v: string): boolean => [...v].length <= VOC_NOTE_MAX_LENGTH && !CONTROL.test(v);

/** Collapses line breaks to single spaces and trims. Other characters are kept for validation to accept or reject. */
export function normalizeVocNote(raw: string): string {
  return raw.replace(/[\r\n\u2028\u2029]+/g, ' ').trim();
}
/** Normalized note ready to send, or null when it cannot be stored. */
export function parseVocNote(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const note = normalizeVocNote(value);
  return validNote(note) ? note : null;
}
export function parseVocNeedIds(value: unknown): VocNeedId[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > VOC_NEED_IDS.length) return null;
  const needs = Array.from(value as unknown[]);
  return needs.every(needId) && new Set(needs).size === needs.length ? needs : null;
}
export function parseVocFeedback(value: unknown): VocFeedback | null {
  if (!record(value) || Object.keys(value).sort().join(',') !== 'note,selectedNeeds,updatedAt'
    || typeof value.note !== 'string' || !validNote(value.note) || !isoTimestamp(value.updatedAt)) return null;
  const selectedNeeds = parseVocNeedIds(value.selectedNeeds);
  return selectedNeeds ? {selectedNeeds, note: value.note, updatedAt: value.updatedAt} : null;
}

const dismissalKey = (userId: string) => `isf-voc-prompt-dismissed:${userId}`;
export function isVocPromptDismissed(storage: Storage | undefined, userId: string): boolean {
  try {return storage?.getItem(dismissalKey(userId)) === '1';} catch {return false;}
}
export function dismissVocPrompt(storage: Storage | undefined, userId: string): void {
  try {storage?.setItem(dismissalKey(userId), '1');} catch {/* A blocked store only means the prompt returns next visit. */}
}
