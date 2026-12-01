import {useCallback, useId, useLayoutEffect, useRef, useState, type RefObject} from 'react';
import {useUncommittedInput} from '../../auth/useUncommittedInput';
import {Button} from '../../components/common/Button';
import {ResponsiveDialog} from '../../components/common/ResponsiveDialog';
import {ResponsiveDialogActionRow, ResponsiveDialogLayout} from '../../components/common/ResponsiveDialogLayout';
import {normalizeVocNote, VOC_NEED_IDS, VOC_NEED_OPTIONS, VOC_NOTE_MAX_LENGTH, type VocFeedback, type VocNeedId} from '../domain/voc';
import {VocError, vocErrorMessage, type VocRepository} from '../infrastructure/vocRepository';
import './voc.css';

type LoadState = 'loading' | 'ready' | 'failed';

/** `repository` must keep its identity while the dialog is open; a new one reloads the form. */
export function VocDialog({open, repository, returnFocusRef, onClose, onSaved}: {
  open: boolean;
  repository: VocRepository;
  returnFocusRef: RefObject<HTMLElement | null>;
  onClose(): void;
  onSaved?(feedback: VocFeedback): void;
}) {
  const id = useId();
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [submitted, setSubmitted] = useState<VocFeedback | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<VocNeedId>>(new Set());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // Only the current opening may apply a response that arrives late.
  const generation = useRef(0);
  const locked = useRef(false);
  const saved = useRef(false);

  const load = useCallback(async () => {
    const token = ++generation.current;
    setLoadState('loading');
    setError('');
    try {
      const mine = await repository.getMine();
      if (token !== generation.current) return;
      setSubmitted(mine);
      setSelected(new Set(mine?.selectedNeeds));
      setNote(mine?.note ?? '');
      setLoadState('ready');
    } catch (error) {
      if (token !== generation.current) return;
      setError(error instanceof VocError && error.code === 'account' ? vocErrorMessage(error)
        : '이전 의견을 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.');
      setLoadState('failed');
    }
  }, [repository]);

  useLayoutEffect(() => {
    if (!open) return;
    locked.current = false;
    saved.current = false;
    setSaving(false);
    setSubmitted(null);
    setSelected(new Set());
    setNote('');
    void load();
    return () => {generation.current++;};
  }, [open, load]);

  const needs = VOC_NEED_IDS.filter(need => selected.has(need));
  const dirty = open && loadState === 'ready' && (
    needs.length !== (submitted?.selectedNeeds.length ?? 0)
    || needs.some(need => !submitted?.selectedNeeds.includes(need))
    || normalizeVocNote(note) !== (submitted?.note ?? '')
  );
  useUncommittedInput(dirty);

  async function submit(requestClose: (reason: 'button') => void) {
    if (locked.current || loadState !== 'ready' || needs.length === 0) return;
    const token = generation.current;
    locked.current = true;
    setSaving(true);
    setError('');
    try {
      const feedback = await repository.submit(needs, note);
      if (token !== generation.current) return;
      saved.current = true;
      setSubmitted(feedback);
      setSelected(new Set(feedback.selectedNeeds));
      setNote(feedback.note);
      locked.current = false;
      setSaving(false);
      onSaved?.(feedback);
      requestClose('button');
    } catch (error) {
      if (token !== generation.current) return;
      locked.current = false;
      setSaving(false);
      setError(vocErrorMessage(error));
    }
  }

  const titleId = `${id}-title`;
  const formId = `${id}-form`;
  return <ResponsiveDialog open={open} size="form" labelledBy={titleId} className="voc-dialog" returnFocusRef={returnFocusRef} busy={saving}
    onRequestClose={() => {
      if (locked.current) return false;
      return saved.current || !dirty || window.confirm('작성 중인 의견을 닫을까요?');
    }} onClosed={onClose}>
    {({requestClose}) => <ResponsiveDialogLayout title="다음에 가장 필요한 기능" titleId={titleId} onClose={onClose}
      status={error ? <p className="voc-error" role="alert">{error}</p> : undefined}
      footer={<ResponsiveDialogActionRow>
        <Button type="button" variant="secondary" disabled={saving} onClick={() => requestClose('button')}>닫기</Button>
        {loadState === 'failed'
          ? <Button type="button" variant="primary" onClick={() => void load()}>다시 불러오기</Button>
          : <Button type="submit" variant="primary" form={formId} pending={saving} pendingLabel="보내는 중…" disabled={!saving && (loadState !== 'ready' || needs.length === 0)}>
            {submitted ? '의견 수정하기' : '의견 보내기'}
          </Button>}
      </ResponsiveDialogActionRow>}>
      {loadState === 'failed' ? <p className="voc-hint">이전 의견을 먼저 불러와야 해요.</p>
        : <form id={formId} className="voc-form" onSubmit={event => {event.preventDefault(); void submit(requestClose);}}>
          {loadState === 'loading' ? <p className="voc-hint" role="status">이전 의견을 확인하고 있어요…</p> : null}
          <fieldset className="voc-needs" disabled={saving || loadState !== 'ready'}>
            <legend>필요한 기능을 모두 골라주세요</legend>
            {VOC_NEED_OPTIONS.map(option => <label key={option.id} className="voc-need">
              <input type="checkbox" checked={selected.has(option.id)} aria-labelledby={`${id}-${option.id}-label`} aria-describedby={`${id}-${option.id}-description`}
                onChange={event => {
                  const next = new Set(selected);
                  if (event.target.checked) next.add(option.id); else next.delete(option.id);
                  setSelected(next);
                  setError('');
                }} />
              <span className="voc-need__text">
                <strong id={`${id}-${option.id}-label`}>{option.label}</strong>
                <span id={`${id}-${option.id}-description`}>{option.description}</span>
              </span>
            </label>)}
          </fieldset>
          <div className="voc-note">
            <label htmlFor={`${id}-note`}>더 하고 싶은 말 (선택)</label>
            <textarea id={`${id}-note`} rows={4} value={note} maxLength={VOC_NOTE_MAX_LENGTH} disabled={saving || loadState !== 'ready'}
              aria-describedby={`${id}-note-hint ${id}-note-count`}
              onChange={event => {setNote(event.target.value); setError('');}} />
            <div className="voc-note__meta">
              <span id={`${id}-note-hint`}>금액·계좌번호 등 개인정보는 적지 마세요.</span>
              <span id={`${id}-note-count`} className="voc-note__count">{note.length} / {VOC_NOTE_MAX_LENGTH}</span>
            </div>
          </div>
        </form>}
    </ResponsiveDialogLayout>}
  </ResponsiveDialog>;
}
