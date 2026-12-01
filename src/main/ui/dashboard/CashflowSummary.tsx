import { useId, useLayoutEffect, useRef } from 'react';
import { animateVisualNumber } from '../../../components/motion/animateVisualNumber';
import { createProductSpring, MOTION_DURATION } from '../../../components/motion/tokens';
import type { CashflowSummary as CashflowTotals } from '../../domain/cashflow';
import { cashflowPercentLabels } from '../../domain/cashflowPercent';

type AllocationId = 'consumption' | 'remaining' | 'saving' | 'investment';

export interface CashflowSummaryProps {
  summary: CashflowTotals;
  onExpense?(opener: HTMLElement): void;
  /** Replaces the default expense hint while the assistant has unfinished answers. */
  expenseHint?: string;
  onRemaining?(opener: HTMLElement): void;
  onEditAmount?(field: 'monthlySavingWon' | 'monthlyInvestmentWon', opener: HTMLElement): void;
  selection?: {
    activeId?: AllocationId;
    selectedId?: AllocationId;
    onHover(id?: AllocationId): void;
    onFocus(id?: AllocationId): void;
    onSelect(id: AllocationId): void;
  };
}

export function CashflowSummary({ summary, selection, onExpense, expenseHint, onRemaining, onEditAmount }: CashflowSummaryProps) {
  const percentages = cashflowPercentLabels(summary);
  const rows = [
    { id: 'consumption' as const, label: '월 지출', chartLabel: '지출', valueWon: summary.consumptionWon,
      context: `주거 ${formatDashboardWon(summary.housingWon)} · 생활 ${formatDashboardWon(summary.livingWon)}` },
    { id: 'saving' as const, label: '월 저축', chartLabel: '저축', valueWon: summary.savingWon },
    { id: 'investment' as const, label: '월 투자', chartLabel: '투자', valueWon: summary.investmentWon },
    { id: 'remaining' as const, label: '남는 돈', chartLabel: '여윳돈', valueWon: summary.remainingWon,
      context: summary.deficitWon > 0 ? `수입보다 ${formatDashboardWon(summary.deficitWon)} 초과` : undefined },
  ];

  return (
    <section className="cashflow-summary" aria-label="월간 핵심 수치">
      {rows.map((row) => (
        <MetricRow key={row.id} {...row} incomeWon={summary.incomeWon} percentage={percentages?.[row.id] ?? '—'} selection={selection}
          assistantHint={row.id === 'consumption' ? expenseHint : undefined}
          onEdit={onEditAmount && (row.id === 'saving' || row.id === 'investment') ? opener => onEditAmount(row.id === 'saving' ? 'monthlySavingWon' : 'monthlyInvestmentWon', opener) : undefined}
          onAssistant={row.id === 'consumption' ? onExpense : row.id === 'remaining' ? onRemaining : undefined} />
      ))}
    </section>
  );
}

interface MetricRowProps {
  id: AllocationId;
  label: string;
  chartLabel: string;
  valueWon: number;
  incomeWon: number;
  percentage: string;
  context?: string;
  selection?: CashflowSummaryProps['selection'];
  assistantHint?: string;
  onAssistant?: CashflowSummaryProps['onExpense'];
  onEdit?: CashflowSummaryProps['onExpense'];
}

function MetricRow({ id, label, chartLabel, valueWon, incomeWon, percentage, context, selection, assistantHint, onAssistant, onEdit }: MetricRowProps) {
  const contextId = useId();
  const onValueAction = onAssistant ?? onEdit;
  const selectable = selection !== undefined && valueWon >= 0 && incomeWon > 0;
  const content = (
    <>
      <span className="cashflow-metric__label">{label}</span>
      <span className="cashflow-metric__percentage">{percentage}</span>
      {context && !onValueAction ? <small id={contextId} className="cashflow-metric__context">{context}</small> : null}
      {!onValueAction ? <strong className="cashflow-metric__value"><AnimatedMetricValue valueWon={valueWon} /></strong> : null}
    </>
  );

  return (
    <div className={`cashflow-metric cashflow-allocation--${id}${onValueAction ? ' cashflow-metric--assistant' : ''}`} data-active={selection?.activeId === id || undefined} data-deficit={valueWon < 0 || undefined}>
      {selectable ? (
        <button
          type="button"
          className="cashflow-metric__inspect"
          aria-label={`${chartLabel} · ${formatDashboardWon(valueWon)} · ${percentage}`}
          aria-describedby={context ? contextId : undefined}
          aria-pressed={selection.selectedId === id}
          onBlur={() => selection.onFocus()}
          onClick={() => selection.onSelect(id)}
          onFocus={() => selection.onFocus(id)}
          onPointerEnter={() => selection.onHover(id)}
          onPointerLeave={() => selection.onHover()}
        >{content}</button>
      ) : <div className="cashflow-metric__inspect">{content}</div>}
      {onValueAction ? <>
        <button type="button" className="cashflow-metric__assistant" data-return-focus-id={id} aria-label={`${onEdit ? label + ' 금액 편집' : id === 'consumption' ? '지출 계산 도우미' : '남는 돈 분배 도우미'} · 현재 ${formatDashboardWon(valueWon)}${assistantHint ? ` · ${assistantHint}` : ''}`} onClick={event => onValueAction(event.currentTarget)}>
          <strong className="cashflow-metric__value"><AnimatedMetricValue valueWon={valueWon} /></strong>
          <span className="cashflow-metric__assistant-hint">{onEdit ? '금액 편집' : id === 'consumption' ? assistantHint ?? '항목별로 계산' : valueWon > 0 ? '저축·투자에 나누기' : '배분 상태 확인'}</span>
        </button>
        {context ? <small id={contextId} className="cashflow-metric__context">{context}</small> : null}
      </> : null}
    </div>
  );
}

function AnimatedMetricValue({ valueWon }: { valueWon: number }) {
  const visualRef = useRef<HTMLSpanElement>(null);
  const previousValueRef = useRef(valueWon);
  const formattedValue = formatDashboardWon(valueWon);

  useLayoutEffect(() => {
    const previousValue = previousValueRef.current;
    previousValueRef.current = valueWon;
    if (previousValue === valueWon || visualRef.current === null) return;
    return animateVisualNumber(
      visualRef.current,
      previousValue,
      valueWon,
      formatDashboardWon,
      MOTION_DURATION.normal,
      createProductSpring('value'),
    );
  }, [valueWon]);

  return (
    <>
      <span className="sr-only">{formattedValue}</span>
      <span aria-hidden="true" ref={visualRef}>{formattedValue}</span>
    </>
  );
}

export function formatDashboardWon(valueWon: number): string {
  const absolute = Math.abs(valueWon);
  if (absolute >= 10_000) {
    const inManWon = valueWon / 10_000;
    const rendered = Number.isInteger(inManWon)
      ? new Intl.NumberFormat('ko-KR').format(inManWon)
      : new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1 }).format(inManWon);
    return `${rendered}만 원`;
  }

  return `${new Intl.NumberFormat('ko-KR').format(valueWon)}원`;
}
