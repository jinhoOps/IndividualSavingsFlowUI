import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MainData } from '../../../src/main/domain/model';
import { createExpenseDraft, EXPENSE_ITEMS } from '../../../src/main/domain/expenseAssistant';
import { SummaryDashboard, type SummaryDashboardProps } from '../../../src/main/ui/dashboard/SummaryDashboard';

const animeMocks = vi.hoisted(() => {
  const state = { reducedMotion: false };
  return {
    animate: vi.fn((target: unknown, options: Record<string, unknown>) => {
      applyFinalAnimationStyles(target, options);
      (options.onComplete as (() => void) | undefined)?.();
      return { cancel: vi.fn() };
    }),
    createScope: vi.fn(() => ({
      add: (setup: () => void) => setup(),
      matches: { reducedMotion: state.reducedMotion },
      revert: vi.fn(),
    })),
    state,
  };
});

function applyFinalAnimationStyles(target: unknown, options: Record<string, unknown>): void {
  if (!(target instanceof HTMLElement)) return;
  if (Array.isArray(options.opacity)) target.style.opacity = String(options.opacity.at(-1));
  if (Array.isArray(options.y)) target.style.transform = `translateY(${String(options.y.at(-1))}px)`;
  if (Array.isArray(options.translateY)) target.style.transform = `translateY(${String(options.translateY.at(-1))}px)`;
  if (Array.isArray(options.x)) target.style.transform = `translateX(${String(options.x.at(-1))}px)`;
  if (Array.isArray(options.scale)) target.style.transform = `scale(${String(options.scale.at(-1))})`;
}

vi.mock('animejs', () => ({
  animate: animeMocks.animate,
  createScope: animeMocks.createScope,
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  animeMocks.state.reducedMotion = false;
});

const appliedData: MainData = {
  schemaVersion: 2,
  updatedAt: 1,
  monthlyNetIncomeWon: 3_200_000,
  monthlyHousingWon: 800_000,
  monthlyLivingWon: 1_000_000,
  monthlySavingWon: 300_000,
  monthlyInvestmentWon: 200_000,
};

function clone(data: MainData): MainData {
  return { ...data };
}

function stubMobileViewport() {
  vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('max-width'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })));
}

function DashboardHarness({ mobile = false }: { mobile?: boolean }) {
  const [draft, setDraft] = useState(() => clone(appliedData));
  const [dirty, setDirty] = useState(false);

  if (mobile) stubMobileViewport();

  return (
    <SummaryDashboard
      applied={appliedData}
      draft={draft}
      dirty={dirty}
      issues={[]}
      saveStatus="saved"
      onDraftChange={(next) => {
        setDraft(next);
        setDirty(true);
      }}
      onApply={vi.fn()}
      onCancel={() => {
        setDraft(clone(appliedData));
        setDirty(false);
      }}
    />
  );
}

function ValidationHarness({ mobile = false }: { mobile?: boolean }) {
  const [issues, setIssues] = useState<SummaryDashboardProps['issues']>([]);
  const [validationAttempt, setValidationAttempt] = useState(0);

  if (mobile) stubMobileViewport();

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIssues([{ path: 'monthlyLivingWon', code: 'amount_negative' }]);
          setValidationAttempt((attempt) => attempt + 1);
        }}
      >
        생활비 검증 오류 표시
      </button>
      <SummaryDashboard
        applied={appliedData}
        draft={appliedData}
        dirty={false}
        issues={issues}
        validationAttempt={validationAttempt}
        saveStatus="idle"
        onDraftChange={vi.fn()}
        onApply={vi.fn()}
        onCancel={vi.fn()}
      />
    </>
  );
}

function SaveFeedbackHarness({ persist }: { persist(): Promise<void> }) {
  const [applied, setApplied] = useState(() => clone(appliedData));
  const [draft, setDraft] = useState(() => ({
    ...clone(appliedData),
    monthlyNetIncomeWon: 4_000_000,
  }));
  const [saveStatus, setSaveStatus] = useState<SummaryDashboardProps['saveStatus']>('saved');

  return (
    <SummaryDashboard
      applied={applied}
      draft={draft}
      dirty={draft.monthlyNetIncomeWon !== applied.monthlyNetIncomeWon}
      issues={[]}
      saveStatus={saveStatus}
      onDraftChange={setDraft}
      onApply={async () => {
        setSaveStatus('saving');
        await persist();
        setApplied(draft);
        setSaveStatus('saved');
      }}
      onCancel={() => setDraft(clone(applied))}
    />
  );
}

describe('SummaryDashboard', () => {
  it('separates allocation inspection from editing without making the plan dirty', () => {
    render(<DashboardHarness />);
    const allocation = screen.getByRole('button', { name: '지출 · 180만 원 · 56%' });
    fireEvent.click(allocation);

    expect(allocation).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByLabelText('월 실수령액')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '적용' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /편집/ })).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: '월 금액 편집' }));
    expect(screen.getByLabelText('월 실수령액')).toHaveValue('3,200,000');
    expect(screen.getByRole('button', { name: '적용' })).toBeDisabled();
    expect(screen.getByText('저장된 계획과 동일합니다.')).toBeVisible();
  });

  it('keeps a negative remaining amount outside the donut allocation targets', () => {
    const deficit = { ...appliedData, monthlyInvestmentWon: 1_400_000 };
    render(<SummaryDashboard applied={deficit} draft={deficit} dirty={false} issues={[]} saveStatus="idle" onDraftChange={vi.fn()} onApply={vi.fn()} onCancel={vi.fn()} />);

    const remaining = within(screen.getByRole('region', { name: '월간 핵심 수치' })).getByText('남는 돈').closest('.cashflow-metric');
    expect(remaining).toHaveTextContent('-30만 원');
    expect(remaining).toHaveTextContent('수입보다 30만 원 초과');
    expect(remaining).toHaveTextContent('-9%');
    expect(screen.queryByRole('button', { name: /^여윳돈 ·/ })).not.toBeInTheDocument();
    expect(screen.getByRole('img')).not.toHaveAccessibleName(/여윳돈/);
  });

  it('presents the shared editor’s canonical fields and adjustments on the dashboard', () => {
    render(<DashboardHarness />);
    fireEvent.click(screen.getByRole('button', { name: '월 금액 편집' }));
    expect(screen.getByLabelText('월 실수령액')).toHaveValue('3,200,000');
    expect(screen.getAllByRole('button', { name: '+50만' })).toHaveLength(5);
  });

  it('groups the donut and amount rows before the journey and collapsed allocation details', () => {
    const journeyEntry: ReactNode = <button type="button">미래 성장 보기</button>;
    render(
      <SummaryDashboard
        applied={appliedData}
        draft={appliedData}
        dirty={false}
        issues={[]}
        saveStatus="idle"
        onDraftChange={vi.fn()}
        onApply={vi.fn()}
        onCancel={vi.fn()}
        journeyEntry={journeyEntry}
      />,
    );

    expect(screen.getByTestId('main-dashboard-frame')).toHaveClass('app-content-frame');
    expect(screen.queryByRole('button', { name: '월 실수령액 편집' })).not.toBeInTheDocument();
    const donut = screen.getByRole('region', { name: '월 자금 구성 요약' });
    const consumption = screen.getByRole('button', { name: /^지출 ·/ });
    const remaining = screen.getByRole('button', { name: /^여윳돈 ·/ });
    const saving = screen.getByRole('button', { name: /^저축 ·/ });
    const investment = screen.getByRole('button', { name: /^투자 ·/ });
    expect(donut).toBeVisible();
    expect(consumption).toBeVisible();
    expect(remaining).toBeVisible();
    expect(saving).toBeVisible();
    expect(investment).toBeVisible();
    expect(screen.queryByText('자세히 보기')).toBeNull();
    expect(screen.queryByRole('table', { name: '월 자금 항목' })).toBeNull();

    const journey = screen.getByRole('button', { name: '미래 성장 보기' });
    expect(journey).toBeVisible();
    expect(donut.compareDocumentPosition(consumption) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    for (const card of [consumption, remaining, saving, investment]) {
      expect(card.compareDocumentPosition(journey) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    }

  });

  it('uses the shared surface and button variants across the dashboard editor', () => {
    render(<DashboardHarness />);

    expect(screen.getByRole('region', { name: '월 자금 구성 요약' })).toHaveClass('ui-surface');
    const opener = screen.getByRole('button', { name: '월 금액 편집' });
    expect(opener).toHaveClass('ui-button--quiet');
    fireEvent.click(opener);
    expect(screen.getByRole('button', { name: '닫기' })).toHaveClass('ui-icon-button');
    expect(screen.getByRole('button', { name: '적용' })).toHaveClass('ui-button--primary');
    expect(screen.getByRole('button', { name: '취소' })).toHaveClass('ui-button--secondary');
  });

  it('prioritizes scalar cashflow and has no legacy account or Sankey UI', () => {
    render(<DashboardHarness />);

    expect(screen.getByRole('heading', { name: '이번 달 자금 흐름' })).toBeVisible();
    expect(screen.queryByText('저장됨')).not.toBeInTheDocument();
    expect(screen.queryByText('월 실수령액')).not.toBeInTheDocument();
    expect(screen.getByText('월 지출')).toBeVisible();
    expect(within(screen.getByRole('region', { name: '월간 핵심 수치' })).getByText('남는 돈')).toBeVisible();
    expect(screen.getByText('월 저축')).toBeVisible();
    expect(screen.getByText('월 투자')).toBeVisible();
    expect(screen.queryByText('자세히 보기')).toBeNull();
    expect(screen.queryByText(/계좌|Sankey/)).not.toBeInTheDocument();
  });

  it('describes the applied primary values and consumption breakdown accessibly', () => {
    render(<DashboardHarness />);

    expect(screen.getByRole('button', { name: '지출 · 180만 원 · 56%' }))
      .toHaveAccessibleDescription('주거 80만 원 · 생활 100만 원');
    expect(screen.getByRole('button', { name: '여윳돈 · 90만 원 · 28%' })).toBeVisible();
  });

  it('opens one desktop scalar editor in a modal dialog containing the five canonical fields', async () => {
    render(<DashboardHarness />);
    const opener = screen.getByRole('button', { name: '월 금액 편집' });

    fireEvent.click(opener);

    const editor = screen.getByRole('dialog', { name: '월 자금 계획 편집' });
    expect(editor).toBeVisible();
    expect(within(editor).getByRole('heading', { name: '월 자금 계획 편집' })).toBeVisible();
    expect(within(editor).getByLabelText('월 실수령액')).toHaveValue('3,200,000');
    expect(within(editor).getByLabelText('월 주거 고정비')).toHaveValue('800,000');
    expect(within(editor).getByLabelText('월평균 생활비')).toHaveValue('1,000,000');
    expect(within(editor).getByLabelText('월 저축액')).toHaveValue('300,000');
    expect(within(editor).getByLabelText('월 투자액')).toHaveValue('200,000');

    fireEvent.click(within(editor).getByRole('button', { name: '닫기' }));
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('keeps applied dashboard values visible while editing and restores the draft on cancel', () => {
    render(<DashboardHarness />);
    fireEvent.click(screen.getByRole('button', { name: '월 금액 편집' }));

    fireEvent.change(screen.getByLabelText('월 실수령액'), { target: { value: '4000000' } });

    expect(screen.getByText('월 지출').closest('.cashflow-metric')).toHaveTextContent('180만 원');
    expect(screen.getByLabelText('월 실수령액')).toHaveValue('4,000,000');

    fireEvent.click(screen.getByRole('button', { name: '취소' }));

    expect(screen.getByLabelText('월 실수령액')).toHaveValue('3,200,000');
    expect(screen.getByText('월 지출').closest('.cashflow-metric')).toHaveTextContent('180만 원');
  });

  it('marks an explicit apply pending at once, delays progress copy and leaves no success label', async () => {
    vi.useFakeTimers();
    let resolvePersist: (() => void) | undefined;
    const persist = vi.fn(() => new Promise<void>((resolve) => {
      resolvePersist = resolve;
    }));
    render(<SaveFeedbackHarness persist={persist} />);
    fireEvent.click(screen.getByRole('button', { name: '월 금액 편집' }));

    const apply = screen.getByRole('button', { name: '적용' });
    apply.focus();
    fireEvent.click(apply);
    fireEvent.click(apply);

    expect(persist).toHaveBeenCalledOnce();
    expect(apply).toHaveAccessibleName('적용');
    expect(apply).toHaveAttribute('aria-disabled', 'true');
    expect(apply).toHaveAttribute('aria-busy', 'true');
    expect(apply).toHaveFocus();
    expect(screen.getByRole('dialog', { name: '월 자금 계획 편집' }))
      .toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText(/저장 중/)).not.toBeInTheDocument();
    expect(screen.queryByText('저장됨')).not.toBeInTheDocument();

    act(() => vi.advanceTimersByTime(599));
    expect(screen.queryByText(/저장 중/)).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole('status')).toHaveTextContent('저장 중');
    expect(apply).toHaveFocus();
    expect(screen.getByText('저장하지 않은 변경사항이 있습니다.')).toBeVisible();

    await act(async () => resolvePersist?.());
    expect(within(screen.getByRole('region', { name: '월간 핵심 수치', hidden: true })).getByText('남는 돈').closest('.cashflow-metric')).toHaveTextContent('170만 원');
    expect(screen.queryByText(/저장 중/)).not.toBeInTheDocument();
    expect(screen.queryByText('저장됨')).not.toBeInTheDocument();
  });

  it('uses a modal dialog on mobile with the same five scalar fields', () => {
    render(<DashboardHarness mobile />);
    fireEvent.click(screen.getByRole('button', { name: '월 금액 편집' }));

    const dialog = screen.getByRole('dialog', { name: '월 자금 계획 편집' });
    expect(within(dialog).getByLabelText('월 실수령액')).toBeVisible();
    expect(within(dialog).getByLabelText('월 주거 고정비')).toBeVisible();
    expect(within(dialog).getByLabelText('월평균 생활비')).toBeVisible();
    expect(within(dialog).getByLabelText('월 저축액')).toBeVisible();
    expect(within(dialog).getByLabelText('월 투자액')).toBeVisible();
  });

  it('uses the shared edit frame without changing Main field ownership', () => {
    render(<DashboardHarness mobile />);
    fireEvent.click(screen.getByRole('button', { name: '월 금액 편집' }));

    const dialog = screen.getByRole('dialog', { name: '월 자금 계획 편집' });
    expect(dialog.querySelector('[data-surface-header]')).toBeTruthy();
    expect(dialog.querySelector('[data-surface-body]')).toBeTruthy();
    expect(dialog.querySelector('[data-surface-footer]')).toBeTruthy();
    expect(within(dialog).getByLabelText('월 실수령액')).toHaveValue('3,200,000');
    expect(within(dialog).getByLabelText('월 주거 고정비')).toHaveValue('800,000');
    expect(within(dialog).getByLabelText('월평균 생활비')).toHaveValue('1,000,000');
    expect(within(dialog).getByLabelText('월 저축액')).toHaveValue('300,000');
    expect(within(dialog).getByLabelText('월 투자액')).toHaveValue('200,000');
    expect(within(dialog).getByRole('button', { name: '적용' })).toBeDisabled();
  });

  it('keeps the mobile editor modal until the approved drag exit finishes', async () => {
    render(<DashboardHarness mobile />);
    vi.useFakeTimers();
    animeMocks.animate.mockImplementationOnce((target, options) => {
      applyFinalAnimationStyles(target, options);
      return { cancel: vi.fn() };
    });
    const opener = screen.getByRole('button', { name: '월 금액 편집' });
    fireEvent.click(opener);
    const dialog = screen.getByRole('dialog', { name: '월 자금 계획 편집' });
    const handle = dialog.querySelector<HTMLElement>('[data-sheet-drag-handle]');
    expect(handle).not.toBeNull();

    act(() => {
      dispatchTouch(handle!, 'touchstart', 0);
      dispatchTouch(handle!, 'touchmove', 100);
      dispatchTouch(handle!, 'touchend', 100);
    });

    await act(async () => undefined);
    expect(dialog).toHaveAttribute('data-sheet-exiting', 'true');
    expect(dialog).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(300));
    expect(dialog).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(250));
    expect(screen.queryByRole('dialog', { name: '월 자금 계획 편집' })).not.toBeInTheDocument();
    await act(async () => undefined);
    expect(opener).toHaveFocus();
  });

  it('keeps a dirty mobile draft when its drag dismissal is rejected', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<DashboardHarness mobile />);
    fireEvent.click(screen.getByRole('button', { name: '월 금액 편집' }));
    fireEvent.change(screen.getByLabelText('월 실수령액'), { target: { value: '4000000' } });
    const dialog = screen.getByRole('dialog', { name: '월 자금 계획 편집' });
    const handle = dialog.querySelector<HTMLElement>('[data-sheet-drag-handle]')!;

    act(() => {
      dispatchTouch(handle, 'touchstart', 0);
      dispatchTouch(handle, 'touchmove', 120);
      dispatchTouch(handle, 'touchend', 120);
    });

    expect(confirm).toHaveBeenCalledOnce();
    expect(dialog).toBeVisible();
    expect(dialog).not.toHaveAttribute('data-sheet-exiting');
    expect(screen.getByLabelText('월 실수령액')).toHaveValue('4,000,000');
  });

  it('commits the mobile editor to its visible state when layout measurement is unavailable', async () => {
    render(<DashboardHarness mobile />);
    const opener = screen.getByRole('button', { name: '월 금액 편집' });
    fireEvent.click(opener);

    const dialog = screen.getByRole('dialog', { name: '월 자금 계획 편집' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog.style.opacity).toBe('');
    expect(dialog.style.transform).toBe('');
    expect(animationOptionsFor(dialog)).toBeUndefined();

    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '월 자금 계획 편집' })).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
  });

  it('commits the mobile editor final state before paint under reduced motion', () => {
    animeMocks.state.reducedMotion = true;
    render(<DashboardHarness mobile />);
    fireEvent.click(screen.getByRole('button', { name: '월 금액 편집' }));
    const dialog = screen.getByRole('dialog', { name: '월 자금 계획 편집' });

    expect(dialog.style.opacity).toBe('');
    expect(dialog.style.transform).toBe('');
    expect(animationOptionsFor(dialog)).toBeUndefined();
  });

  it('contains edit and apply controls in one mobile modal, traps focus, and hides dashboard controls', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<DashboardHarness mobile />);
    const opener = screen.getByRole('button', { name: '월 금액 편집' });
    fireEvent.click(opener);

    const dialog = screen.getByRole('dialog', { name: '월 자금 계획 편집' });
    const dialogScope = within(dialog);
    const close = dialogScope.getByRole('button', { name: '닫기' });
    const cancel = dialogScope.getByRole('button', { name: '취소' });
    const apply = dialogScope.getByRole('button', { name: '적용' });
    const actionRow = dialog.querySelector('.responsive-dialog__actions');

    expect(actionRow).not.toBeNull();
    expect(within(actionRow as HTMLElement).getAllByRole('button').map((button) => button.textContent)).toEqual(['취소', '적용']);
    expect(actionRow?.querySelector('.main-apply-bar__status')).toBeNull();

    await waitFor(() => expect(close).toHaveFocus());
    expect(apply).toBeDisabled();
    expect(screen.getByTestId('dashboard-controls')).toHaveAttribute('aria-hidden', 'true');

    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(cancel).toHaveFocus();

    fireEvent.change(dialogScope.getByLabelText('월 실수령액'), { target: { value: '4000000' } });
    apply.focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(apply).toHaveFocus();

    fireEvent.click(close);
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('announces a mobile save failure inside the dialog and exposes a retry action', () => {
    stubMobileViewport();
    const onApply = vi.fn();
    render(
      <SummaryDashboard
        applied={appliedData}
        draft={{ ...appliedData, monthlyNetIncomeWon: 4_000_000 }}
        dirty
        issues={[]}
        saveStatus="error"
        onDraftChange={vi.fn()}
        onApply={onApply}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '월 금액 편집' }));

    const dialog = screen.getByRole('dialog', { name: '월 자금 계획 편집' });
    expect(within(dialog).getByRole('alert')).toHaveTextContent('저장하지 못했습니다');
    fireEvent.click(within(dialog).getByRole('button', { name: '다시 시도' }));
    expect(onApply).toHaveBeenCalledOnce();
  });

  it('asks before discarding a dirty mobile editor from Escape or its backdrop', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<DashboardHarness mobile />);
    const opener = screen.getByRole('button', { name: '월 금액 편집' });
    fireEvent.click(opener);
    fireEvent.change(screen.getByLabelText('월 실수령액'), { target: { value: '4000000' } });

    const dialog = screen.getByRole('dialog', { name: '월 자금 계획 편집' });
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(confirm).toHaveBeenCalledOnce();
    expect(screen.getByRole('dialog', { name: '월 자금 계획 편집' })).toBeVisible();

    fireEvent.click(dialog);
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('dialog', { name: '월 자금 계획 편집' })).toBeVisible();

    confirm.mockReturnValue(true);
    fireEvent.click(dialog);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '월 자금 계획 편집' })).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
  });

  it('discards a dirty draft after confirming that the desktop editor should close', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<DashboardHarness />);
    fireEvent.click(screen.getByRole('button', { name: '월 금액 편집' }));
    fireEvent.change(screen.getByLabelText('월 실수령액'), { target: { value: '4000000' } });

    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(confirm).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '월 자금 계획 편집' })).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: '월 금액 편집' }));
    expect(screen.getByLabelText('월 실수령액')).toHaveValue('3,200,000');
  });

  it('keeps management actions out of the dashboard header', () => {
    render(<DashboardHarness />);
    expect(screen.queryByRole('button', { name: '백업 내보내기' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('백업 가져오기')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '처음부터 다시 설정' })).not.toBeInTheDocument();
  });

  it('opens the scalar editor and focuses the exact invalid field', () => {
    render(<ValidationHarness />);
    fireEvent.click(screen.getByRole('button', { name: '생활비 검증 오류 표시' }));

    expect(screen.getByRole('dialog', { name: '월 자금 계획 편집' })).toBeVisible();
    expect(screen.getByLabelText('월평균 생활비')).toHaveFocus();
  });

  it('keeps the exact invalid field focused when mobile validation opens the dialog', () => {
    render(<ValidationHarness mobile />);
    fireEvent.click(screen.getByRole('button', { name: '생활비 검증 오류 표시' }));

    expect(screen.getByRole('dialog', { name: '월 자금 계획 편집' })).toBeVisible();
    expect(screen.getByLabelText('월평균 생활비')).toHaveFocus();
  });

  it('only warns on browser exit when the scalar draft is dirty', () => {
    const props = {
      applied: appliedData,
      draft: appliedData,
      issues: [],
      saveStatus: 'idle' as const,
      onDraftChange: vi.fn(),
      onApply: vi.fn(),
      onCancel: vi.fn(),
    };
    const { rerender } = render(<SummaryDashboard {...props} dirty={false} />);
    const cleanExit = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanExit);
    expect(cleanExit.defaultPrevented).toBe(false);

    rerender(<SummaryDashboard {...props} dirty />);
    const dirtyExit = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyExit);
    expect(dirtyExit.defaultPrevented).toBe(true);
  });
});

function animationOptionsFor(target: Element): Record<string, unknown> | undefined {
  return animeMocks.animate.mock.calls.find(([candidate]) => candidate === target)?.[1] as
    | Record<string, unknown>
    | undefined;
}

function dispatchTouch(target: HTMLElement, type: 'touchstart' | 'touchmove' | 'touchend', clientY: number): void {
  const touch = { identifier: 1, target, clientX: 0, clientY, pageX: 0, pageY: clientY, screenX: 0, screenY: clientY };
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    changedTouches: { value: [touch] },
    touches: { value: type === 'touchend' ? [] : [touch] },
  });
  target.dispatchEvent(event);
}

describe('amount editing shortcuts', () => {
  it.each([false, true])('opens the selected field and returns focus without changing the draft (mobile=%s)', async mobile => {
    render(<DashboardHarness mobile={mobile} />);
    for (const label of ['월 저축액', '월 투자액']) {
      const opener = screen.getByRole('button', {name: new RegExp('^' + label.replace('액', '') + ' 금액 편집')});
      fireEvent.click(opener);
      expect(screen.getByLabelText(label)).toHaveFocus();
      expect(screen.getByRole('button', {name: '적용'})).toBeDisabled();
      fireEvent.click(screen.getByRole('button', {name: '닫기'}));
      await waitFor(() => expect(opener).toHaveFocus());
    }
  });
  it.each([[0, '항목별로 계산'], [5, '이어서 계산 (5/13)'], [13, '항목별로 계산']])(
    'offers to resume only an unfinished expense draft (%i answers)', async (answered, hint) => {
      const assistantDraft = createExpenseDraft(1);
      for (const { id } of EXPENSE_ITEMS.slice(0, answered)) assistantDraft.answers[id] = { amountWon: 0, period: 'month' };
      render(<SummaryDashboard applied={appliedData} draft={appliedData} dirty={false} issues={[]} saveStatus="saved"
        onDraftChange={vi.fn()} onApply={vi.fn()} onCancel={vi.fn()}
        expenseRepository={{ load: () => ({ schemaVersion: 1, draft: assistantDraft, lastApplied: null }), save: vi.fn() }} />);
      const opener = screen.getByRole('button', { name: /^지출 계산 도우미 · 현재 180만 원/ });
      await waitFor(() => expect(opener).toHaveTextContent(hint));
      if (answered === 5) expect(opener).toHaveAccessibleName('지출 계산 도우미 · 현재 180만 원 · 이어서 계산 (5/13)');
    });
  it('can edit zero savings and investment amounts', async () => {
    const zero = {...appliedData, monthlySavingWon: 0, monthlyInvestmentWon: 0};
    render(<SummaryDashboard applied={zero} draft={zero} dirty={false} issues={[]} saveStatus="saved"
      onDraftChange={vi.fn()} onApply={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', {name: '월 저축 금액 편집 · 현재 0원'}));
    expect(screen.getByLabelText('월 저축액')).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '월 자금 계획 편집' })).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', {name: '월 투자 금액 편집 · 현재 0원'}));
    expect(screen.getByLabelText('월 투자액')).toHaveFocus();
  });
});
