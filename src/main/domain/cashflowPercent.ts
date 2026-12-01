import type { CashflowSummary } from './cashflow';

export interface CashflowPercentLabels {
  consumption: string;
  saving: string;
  investment: string;
  /** Negative when the plan exceeds income. */
  remaining: string;
  savingsInvestment: string;
  overflow: string;
}

/**
 * Whole percentages of income for reading. Saving and investment always add up to the headline
 * share, and every row adds up to 100, so the screen never contradicts itself by a rounding step.
 */
export function cashflowPercentLabels(cashflow: CashflowSummary): CashflowPercentLabels | null {
  if (cashflow.incomeWon <= 0) return null;
  const share = (amountWon: number) => amountWon / cashflow.incomeWon * 100;
  const saving = share(cashflow.savingWon);
  const investment = share(cashflow.investmentWon);
  const consumption = share(cashflow.consumptionWon);
  const remaining = share(cashflow.remainingWon);
  const headline = Math.round(saving + investment);
  const [wholeSaving, wholeInvestment] = splitWhole(headline, saving, investment);
  const [wholeConsumption, wholeRemaining] = splitWhole(100 - headline, consumption, remaining);
  return {
    consumption: label(wholeConsumption, consumption),
    saving: label(wholeSaving, saving),
    investment: label(wholeInvestment, investment),
    remaining: label(wholeRemaining, remaining),
    savingsInvestment: label(headline, saving + investment),
    overflow: label(Math.max(0, -wholeRemaining), Math.max(0, -remaining)),
  };
}

/** Rounds an animated or standalone share of income for reading. */
export function formatWholePercent(value: number): string {
  return label(Math.round(value), value);
}

/** `저축 : 투자` as whole numbers that add up to 100 and keep a non-zero side visible. */
export function wholeSplit(firstPercentage: number): [number, number] {
  const rounded = Math.round(firstPercentage);
  const first = firstPercentage > 0 && firstPercentage < 100 ? Math.min(99, Math.max(1, rounded)) : rounded;
  return [first, 100 - first];
}

function splitWhole(total: number, first: number, second: number): [number, number] {
  const floors: [number, number] = [Math.floor(first), Math.floor(second)];
  const missing = total - floors[0] - floors[1];
  if (missing >= 2) return [floors[0] + 1, floors[1] + 1];
  if (missing === 1) {
    if (first - floors[0] >= second - floors[1]) floors[0] += 1;
    else floors[1] += 1;
  }
  return floors;
}

function label(whole: number, exact: number): string {
  return whole <= 0 && exact > 0 ? '1% 미만' : `${whole + 0}%`;
}
