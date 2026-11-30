import {describe, expect, it, vi} from 'vitest';
import type {SupabaseClient} from '@supabase/supabase-js';
import {dismissVocPrompt, isVocPromptDismissed, normalizeVocNote, parseVocFeedback, parseVocNeedIds, parseVocNote,
  VOC_NEED_IDS, VOC_NEED_OPTIONS, VOC_NOTE_MAX_LENGTH} from '../../../src/voc/domain/voc';
import {createVocRepository, VocError, vocErrorMessage} from '../../../src/voc/infrastructure/vocRepository';

const feedback = {selectedNeeds: ['cashflow_map', 'goal_simulation'], note: '의견', updatedAt: '2026-11-30T01:02:03.123456+00:00'};

describe('VoC domain', () => {
  it('offers exactly one option for every storable need', () => {
    expect(VOC_NEED_OPTIONS.map(option => option.id)).toEqual([...VOC_NEED_IDS]);
  });
  it('accepts 1–4 unique known needs in input order', () => {
    expect(parseVocNeedIds(['goal_simulation', 'cashflow_map'])).toEqual(['goal_simulation', 'cashflow_map']);
    expect(parseVocNeedIds([...VOC_NEED_IDS])).toEqual([...VOC_NEED_IDS]);
    const input = ['cashflow_map'];
    expect(parseVocNeedIds(input)).not.toBe(input);
  });
  it.each([[[]], [['cashflow_map', 'cashflow_map']], [[...VOC_NEED_IDS, 'cashflow_map']], [['unknown']], [['cashflow_map', null]],
    [[['cashflow_map']]], [new Array(1)], ['cashflow_map'], [null], [undefined], [{0: 'cashflow_map', length: 1}]])('rejects selection %j', value => {
    expect(parseVocNeedIds(value)).toBeNull();
  });
  it('collapses line breaks and trims without removing other characters', () => {
    expect(normalizeVocNote('  한 줄\r\n\n두 줄\r세 줄\n')).toBe('한 줄 두 줄 세 줄');
    expect(normalizeVocNote('가\u2028나\u2029다')).toBe('가 나 다');
    expect(normalizeVocNote('가\t나\u0000')).toBe('가\t나\u0000');
    expect(normalizeVocNote(' \n ')).toBe('');
  });
  it('rejects control characters and more than 300 characters after normalization', () => {
    expect(parseVocNote('가'.repeat(VOC_NOTE_MAX_LENGTH) + '\n')).toBe('가'.repeat(VOC_NOTE_MAX_LENGTH));
    expect(parseVocNote('😀'.repeat(VOC_NOTE_MAX_LENGTH))).not.toBeNull();
    for (const note of ['가'.repeat(VOC_NOTE_MAX_LENGTH + 1), '가\t나', '가\u0000나', '가\u007f나', '가\u0085나', 1, null]) expect(parseVocNote(note)).toBeNull();
  });
  it('accepts only the exact server response shape', () => {
    expect(parseVocFeedback(feedback)).toEqual(feedback);
    for (const value of [null, [], 'x', {...feedback, userId: 'x'}, {selectedNeeds: feedback.selectedNeeds, note: ''}, {...feedback, selectedNeeds: []},
      {...feedback, note: null}, {...feedback, note: '가\n나'}, {...feedback, note: '가'.repeat(301)}, {...feedback, updatedAt: '어제'},
      {...feedback, updatedAt: '2026'}, {...feedback, updatedAt: '2026-13-40T00:00:00Z'}, {...feedback, updatedAt: 0}]) expect(parseVocFeedback(value)).toBeNull();
  });
  it('remembers dismissal per account and survives unavailable storage', () => {
    localStorage.clear();
    dismissVocPrompt(localStorage, 'A');
    expect(localStorage.getItem('isf-voc-prompt-dismissed:A')).not.toBeNull();
    expect(isVocPromptDismissed(localStorage, 'A')).toBe(true);
    expect(isVocPromptDismissed(localStorage, 'B')).toBe(false);
    const broken = {getItem() {throw new Error('blocked');}, setItem() {throw new Error('quota');}} as unknown as Storage;
    expect(() => dismissVocPrompt(broken, 'A')).not.toThrow();
    expect(isVocPromptDismissed(broken, 'A')).toBe(false);
    expect(() => dismissVocPrompt(undefined, 'A')).not.toThrow();
    expect(isVocPromptDismissed(undefined, 'A')).toBe(false);
  });
});

function fixture() {
  let account: string | null = 'A';
  let result: () => Promise<unknown> = async () => ({data: null, error: null});
  const headers: string[][] = [];
  const retry = vi.fn((_enabled: boolean) => result());
  const rpc = vi.fn((_name: string, _args: unknown) => ({setHeader: (...header: string[]) => {headers.push(header); return {retry};}}));
  const getSession = vi.fn(async () => ({data: {session: account ? {user: {id: account}, access_token: `${account}-token`} : null}, error: null}));
  return {client: {auth: {getSession}, rpc} as unknown as SupabaseClient, rpc, retry, headers, getSession,
    setAccount: (value: string | null) => {account = value;},
    setData: (data: unknown) => {result = async () => ({data, error: null});},
    setResult: (value: () => Promise<unknown>) => {result = value;}};
}

describe('VoC authenticated transport', () => {
  it('reads only the bound account and sends its token without retrying', async () => {
    const f = fixture(), repository = createVocRepository(f.client);
    expect(await repository.getMine()).toBeNull();
    f.setData(feedback);
    expect(await repository.getMine()).toEqual(feedback);
    expect(f.rpc).toHaveBeenLastCalledWith('get_my_voc_feedback', {});
    expect(f.headers.at(-1)).toEqual(['Authorization', 'Bearer A-token']);
    expect(f.retry).toHaveBeenLastCalledWith(false);
    f.setData({...feedback, userId: 'A'});
    await expect(repository.getMine()).rejects.toMatchObject({code: 'invalid'});
  });
  it('sends a normalized submission with no account fields', async () => {
    const f = fixture(), repository = createVocRepository(f.client);
    f.setData({status: 'saved', feedback});
    expect(await repository.submit(['cashflow_map', 'goal_simulation'], ' 의\n견 ')).toEqual(feedback);
    expect(f.rpc).toHaveBeenLastCalledWith('submit_voc_feedback', {p_selected_needs: ['cashflow_map', 'goal_simulation'], p_note: '의 견'});
    expect(f.headers.at(-1)).toEqual(['Authorization', 'Bearer A-token']);
  });
  it('rejects invalid input before any request', async () => {
    const f = fixture(), repository = createVocRepository(f.client);
    for (const [needs, note] of [[[], ''], [['cashflow_map', 'cashflow_map'], ''], [['unknown'], ''], [['cashflow_map'], '가\t나'], [['cashflow_map'], '가'.repeat(301)]]) {
      await expect(repository.submit(needs as never, note as string)).rejects.toMatchObject({code: 'invalid'});
    }
    expect(f.rpc).not.toHaveBeenCalled();
  });
  it('maps every server outcome', async () => {
    const f = fixture(), repository = createVocRepository(f.client);
    for (const [data, code] of [[{status: 'invalid'}, 'invalid'], [{status: 'full'}, 'full'], [null, 'invalid'], [{status: 'other'}, 'invalid'],
      [{status: 'saved'}, 'invalid'], [{status: 'saved', feedback: {...feedback, selectedNeeds: ['x']}}, 'invalid']] as const) {
      f.setData(data);
      await expect(repository.submit(['cashflow_map'], '')).rejects.toMatchObject({code});
    }
    f.setResult(async () => ({data: null, error: {message: 'permission denied'}}));
    await expect(repository.submit(['cashflow_map'], '')).rejects.toMatchObject({code: 'unavailable'});
    await expect(repository.getMine()).rejects.toMatchObject({code: 'unavailable'});
    f.setResult(async () => {throw new TypeError('Failed to fetch');});
    await expect(repository.submit(['cashflow_map'], '')).rejects.toMatchObject({code: 'unavailable'});
    await expect(repository.getMine()).rejects.toMatchObject({code: 'unavailable'});
  });
  it('fails closed without a session and after an account switch', async () => {
    const signedOut = fixture(); signedOut.setAccount(null);
    const none = createVocRepository(signedOut.client);
    await expect(none.getMine()).rejects.toMatchObject({code: 'account'});
    await expect(none.submit(['cashflow_map'], '')).rejects.toMatchObject({code: 'account'});
    expect(signedOut.rpc).not.toHaveBeenCalled();

    const failed = fixture(); failed.getSession.mockRejectedValueOnce(new Error('storage'));
    await expect(createVocRepository(failed.client).getMine()).rejects.toMatchObject({code: 'account'});

    const f = fixture(), repository = createVocRepository(f.client);
    await repository.getMine();
    f.setAccount('B');
    await expect(repository.getMine()).rejects.toMatchObject({code: 'account'});
    await expect(repository.submit(['cashflow_map'], '')).rejects.toMatchObject({code: 'account'});
    f.setAccount(null);
    await expect(repository.getMine()).rejects.toMatchObject({code: 'account'});
    expect(f.rpc).toHaveBeenCalledTimes(1);
  });
  it('gives each failure its own message and unknown failures the retry message', () => {
    const messages = (['account', 'invalid', 'full', 'unavailable'] as const).map(code => vocErrorMessage(new VocError(code)));
    expect(new Set(messages).size).toBe(4);
    expect(vocErrorMessage(new Error('x'))).toBe(messages[3]);
  });
});
