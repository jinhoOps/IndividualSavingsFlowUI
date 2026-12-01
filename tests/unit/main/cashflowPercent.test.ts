import { describe, expect, it } from 'vitest';
import { calculateCashflow } from '../../../src/main/domain/cashflow';
import { cashflowPercentLabels, wholeSplit } from '../../../src/main/domain/cashflowPercent';

function labels(income: number, living: number, saving: number, investment: number) {
  return cashflowPercentLabels(calculateCashflow({
    schemaVersion: 2, updatedAt: 1, monthlyNetIncomeWon: income, monthlyHousingWon: 0,
    monthlyLivingWon: living, monthlySavingWon: saving, monthlyInvestmentWon: investment,
  }))!;
}
const whole = (value: string) => Number(value.replace('%', ''));

describe('whole cashflow percentages', () => {
  it('adds rows up to the headline and to 100', () => {
    expect(labels(3_200_000, 1_800_000, 300_000, 200_000)).toEqual({
      consumption: '56%', saving: '10%', investment: '6%', remaining: '28%', savingsInvestment: '16%', overflow: '0%',
    });
    for (let saving = 0; saving <= 70; saving += 1) {
      for (let investment = 0; investment <= 70; investment += 7) {
        const result = labels(97, 13, saving, investment);
        if (Object.values(result).includes('1% 미만')) continue;
        expect(whole(result.saving) + whole(result.investment)).toBe(whole(result.savingsInvestment));
        expect(whole(result.consumption) + whole(result.remaining)).toBe(100 - whole(result.savingsInvestment));
      }
    }
  });

  it('does not show a small amount as zero', () => {
    expect(labels(3_200_000, 0, 0, 1_000).investment).toBe('1% 미만');
    expect(labels(3_200_000, 0, 0, 0).investment).toBe('0%');
  });

  it('reports the excess of an over-income plan', () => {
    expect(labels(3_200_000, 2_600_000, 0, 900_000)).toMatchObject({ remaining: '-9%', overflow: '9%' });
  });

  it('has no share without income', () => {
    expect(cashflowPercentLabels(calculateCashflow({
      schemaVersion: 2, updatedAt: 1, monthlyNetIncomeWon: 0, monthlyHousingWon: 0,
      monthlyLivingWon: 1, monthlySavingWon: 0, monthlyInvestmentWon: 0,
    }))).toBeNull();
  });

  it('splits saving and investment to 100 and keeps a non-zero side', () => {
    expect(wholeSplit(66.6)).toEqual([67, 33]);
    expect(wholeSplit(0.2)).toEqual([1, 99]);
    expect(wholeSplit(100)).toEqual([100, 0]);
  });
});
