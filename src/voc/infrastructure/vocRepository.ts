import type {SupabaseClient} from '@supabase/supabase-js';
import {getBrowserClient, readSupabaseConfig} from '../../auth/auth';
import {parseVocFeedback, parseVocNeedIds, parseVocNote, type VocFeedback, type VocNeedId} from '../domain/voc';

export class VocError extends Error {
  constructor(public readonly code: 'account' | 'invalid' | 'unavailable' | 'full') {super(code);}
}
export function vocErrorMessage(error: unknown): string {
  if (error instanceof VocError) {
    if (error.code === 'account') return '로그인 상태가 바뀌었어요. 새로고침해 주세요.';
    if (error.code === 'invalid') return '선택한 기능과 의견 내용을 확인해 주세요. 탭 같은 특수 문자는 쓸 수 없어요.';
    if (error.code === 'full') return '지금은 새 의견을 받을 수 없어요. 잠시 후 다시 시도해 주세요.';
  }
  return '의견을 불러오거나 보내지 못했어요. 연결을 확인하고 다시 시도해 주세요.';
}

export interface VocRepository {
  getMine(): Promise<VocFeedback | null>;
  submit(selectedNeeds: readonly VocNeedId[], note: string): Promise<VocFeedback>;
}
export function browserVocRepository(): VocRepository {
  return createVocRepository(getBrowserClient(readSupabaseConfig(import.meta.env)));
}
export function createVocRepository(client: SupabaseClient): VocRepository {
  // Bind all requests to this mounted account, including requests queued during a switch.
  const identity = client.auth.getSession().then(({data, error}) => {
    return error ? null : data.session?.user.id ?? null;
  }, () => null);
  async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
    const userId = await identity;
    const {data: auth, error: authError} = await client.auth.getSession();
    if (!userId || authError || !auth.session || auth.session.user.id !== userId) throw new VocError('account');
    let result: {data: unknown; error: unknown};
    try {
      result = await client.rpc(name, args).setHeader('Authorization', `Bearer ${auth.session.access_token}`).retry(false);
    } catch {throw new VocError('unavailable');}
    if (result.error) throw new VocError('unavailable');
    return result.data;
  }
  const feedback = (value: unknown) => {const parsed = parseVocFeedback(value); if (!parsed) throw new VocError('invalid'); return parsed;};
  return {
    async getMine() {
      const data = await rpc('get_my_voc_feedback', {});
      return data === null ? null : feedback(data);
    },
    async submit(selectedNeeds, note) {
      const needs = parseVocNeedIds(selectedNeeds);
      const safeNote = parseVocNote(note);
      if (!needs || safeNote === null) throw new VocError('invalid');
      const data = await rpc('submit_voc_feedback', {p_selected_needs: needs, p_note: safeNote}) as {status?: string; feedback?: unknown} | null;
      if (data?.status !== 'saved') throw new VocError(data?.status === 'full' ? 'full' : 'invalid');
      return feedback(data.feedback);
    },
  };
}
