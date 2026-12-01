import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import {useMemo, useRef, useState} from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {VOC_NEED_OPTIONS, type VocFeedback} from '../../../src/voc/domain/voc';
import {VocError, type VocRepository} from '../../../src/voc/infrastructure/vocRepository';
import {VocDialog} from '../../../src/voc/ui/VocDialog';
import {VocPromptCard} from '../../../src/voc/ui/VocPromptCard';

const existing: VocFeedback = {selectedNeeds: ['monthly_checkin'], note: '기존 의견', updatedAt: '2026-11-30T00:00:00Z'};
const [cashflow, checkin] = VOC_NEED_OPTIONS.map(option => option.label);
const noteField = () => screen.getByRole('textbox', {name: '더 하고 싶은 말 (선택)'});
const box = (name: string) => screen.getByRole('checkbox', {name});
const button = (name: string) => screen.getByRole('button', {name});
const footerClose = () => screen.getAllByRole('button', {name: '닫기'}).at(-1)!;

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('matchMedia', (query: string) => ({matches: query.includes('reduced-motion'), addEventListener() {}, removeEventListener() {}}));
});
afterEach(() => {cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks();});

function fakeRepository(mine: VocFeedback | null = null) {
  return {
    getMine: vi.fn<VocRepository['getMine']>(async () => mine),
    submit: vi.fn<VocRepository['submit']>(async (selectedNeeds, note) => ({selectedNeeds: [...selectedNeeds], note, updatedAt: '2026-11-30T01:00:00Z'})),
  };
}
function Harness({repository, onSaved, closeOnSaved = false}: {repository: VocRepository; onSaved?(value: VocFeedback): void; closeOnSaved?: boolean}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return <>
    <button ref={trigger} onClick={() => setOpen(true)}>의견 열기</button>
    <VocDialog open={open} repository={useMemo(() => repository, [repository])} returnFocusRef={trigger} onClose={() => setOpen(false)}
      onSaved={value => {onSaved?.(value); if (closeOnSaved) setOpen(false);}} />
  </>;
}
async function openDialog(repository: VocRepository, onSaved?: (value: VocFeedback) => void, closeOnSaved = false) {
  render(<Harness repository={repository} onSaved={onSaved} closeOnSaved={closeOnSaved} />);
  fireEvent.click(button('의견 열기'));
  await act(async () => {});
}

describe('VocDialog', () => {
  it('submits a new choice and note, closes and returns focus', async () => {
    const repository = fakeRepository(), onSaved = vi.fn();
    await openDialog(repository, onSaved);
    expect(button('의견 보내기')).toBeDisabled();
    expect(screen.getAllByRole('checkbox')).toHaveLength(4);
    fireEvent.click(box(checkin));
    fireEvent.click(box(cashflow));
    expect(box(cashflow)).toHaveAccessibleDescription(VOC_NEED_OPTIONS[0].description);
    expect(noteField()).toHaveAttribute('maxlength', '300');
    expect(screen.getByText('0 / 300')).toBeInTheDocument();
    fireEvent.change(noteField(), {target: {value: '새 의견'}});
    expect(screen.getByText('4 / 300')).toBeInTheDocument();
    fireEvent.click(button('의견 보내기'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(repository.submit).toHaveBeenCalledExactlyOnceWith(['cashflow_map', 'monthly_checkin'], '새 의견');
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({note: '새 의견'}));
    expect(button('의견 열기')).toHaveFocus();
  });
  it('also closes cleanly when the caller closes it from onSaved', async () => {
    const repository = fakeRepository(existing);
    await openDialog(repository, undefined, true);
    fireEvent.click(button('의견 수정하기'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(button('의견 열기')).toHaveFocus();
    fireEvent.click(button('의견 열기'));
    await act(async () => {});
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
  it('prefills an existing response and requires at least one choice', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    await openDialog(fakeRepository(existing));
    expect(box(checkin)).toBeChecked(); expect(box(cashflow)).not.toBeChecked();
    expect(noteField()).toHaveValue('기존 의견');
    expect(button('의견 수정하기')).toBeEnabled();
    fireEvent.click(box(checkin));
    expect(button('의견 수정하기')).toBeDisabled();
    fireEvent.click(box(checkin));
    fireEvent.click(footerClose());
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it('keeps the draft and shows the reason when saving fails, then retries', async () => {
    const repository = fakeRepository();
    repository.submit.mockRejectedValueOnce(new VocError('full'));
    await openDialog(repository);
    fireEvent.click(box(cashflow));
    fireEvent.change(noteField(), {target: {value: '지우지 마세요'}});
    fireEvent.click(button('의견 보내기'));
    expect(await screen.findByRole('alert')).toHaveTextContent('지금은 새 의견을 받을 수 없어요');
    expect(box(cashflow)).toBeChecked(); expect(noteField()).toHaveValue('지우지 마세요');
    fireEvent.click(button('의견 보내기'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(repository.submit).toHaveBeenCalledTimes(2);
  });
  it('locks the form and closing while a save is in flight', async () => {
    const repository = fakeRepository(existing);
    let finish!: (value: VocFeedback) => void;
    repository.submit.mockReturnValueOnce(new Promise(resolve => {finish = resolve;}));
    await openDialog(repository);
    button('의견 수정하기').focus();
    fireEvent.click(button('의견 수정하기'));
    expect(button('보내는 중…')).toHaveAttribute('aria-disabled', 'true'); expect(box(cashflow)).toBeDisabled();
    expect(button('보내는 중…')).toHaveFocus();
    fireEvent.click(button('보내는 중…'));
    expect(repository.submit).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole('dialog'), {key: 'Escape'});
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-busy', 'true');
    await act(async () => finish(existing));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it('does not allow overwriting until a failed load has been retried', async () => {
    const repository = fakeRepository(existing);
    repository.getMine.mockRejectedValueOnce(new VocError('unavailable'));
    await openDialog(repository);
    expect(screen.getByRole('alert')).toHaveTextContent('이전 의견을 불러오지 못했어요');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    fireEvent.click(button('다시 불러오기'));
    await waitFor(() => expect(box(checkin)).toBeChecked());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
  it('confirms before discarding changed input and reloads the saved response next time', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await openDialog(fakeRepository(existing));
    fireEvent.change(noteField(), {target: {value: '작성 중'}});
    const unload = new Event('beforeunload', {cancelable: true});
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
    fireEvent.click(footerClose());
    expect(confirm).toHaveBeenCalledExactlyOnceWith('작성 중인 의견을 닫을까요?');
    expect(noteField()).toHaveValue('작성 중');
    confirm.mockReturnValue(true);
    fireEvent.keyDown(screen.getByRole('dialog'), {key: 'Escape'});
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const after = new Event('beforeunload', {cancelable: true});
    window.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
    fireEvent.click(button('의견 열기'));
    await act(async () => {});
    expect(noteField()).toHaveValue('기존 의견');
  });
  it('ignores a load that resolves after the dialog was closed', async () => {
    const repository = fakeRepository();
    let finish!: (value: VocFeedback) => void;
    repository.getMine.mockReturnValueOnce(new Promise(resolve => {finish = resolve;}));
    await openDialog(repository);
    expect(screen.getByRole('status')).toHaveTextContent('확인하고 있어요');
    fireEvent.click(footerClose());
    fireEvent.click(button('의견 열기'));
    await act(async () => finish(existing));
    expect(box(checkin)).not.toBeChecked(); expect(noteField()).toHaveValue('');
  });
});

describe('VocPromptCard', () => {
  it('opens with its button for focus return', () => {
    const onOpen = vi.fn();
    const {rerender} = render(<VocPromptCard userId="A" submitted={false} onOpen={onOpen} />);
    expect(screen.getByRole('region', {name: '다음에 가장 필요한 기능을 알려주세요'})).toBeVisible();
    fireEvent.click(button('10초 투표하기'));
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(button('10초 투표하기'));
    rerender(<VocPromptCard userId="A" submitted={false} disabled onOpen={onOpen} />);
    expect(button('10초 투표하기')).toBeDisabled(); expect(button('닫기')).toBeEnabled();
    rerender(<VocPromptCard userId="A" submitted onOpen={onOpen} />);
    expect(screen.getByRole('region')).toHaveTextContent('의견을 보냈어요. 언제든 수정할 수 있어요.');
    expect(button('의견 수정하기')).toBeEnabled();
  });
  it('stays dismissed for that account only and invokes onDismiss', () => {
    const onDismiss = vi.fn();
    const {rerender, unmount} = render(<VocPromptCard userId="A" submitted={false} onOpen={() => {}} onDismiss={onDismiss} />);
    fireEvent.click(button('닫기'));
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    rerender(<VocPromptCard userId="B" submitted={false} onOpen={() => {}} onDismiss={onDismiss} />);
    expect(screen.getByRole('region')).toBeInTheDocument();
    unmount();
    render(<VocPromptCard userId="A" submitted={false} onOpen={() => {}} onDismiss={onDismiss} />);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
  it('hides for the visit when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {throw new Error('blocked');});
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {throw new Error('blocked');});
    render(<VocPromptCard userId="A" submitted={false} onOpen={() => {}} />);
    fireEvent.click(button('닫기'));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});
