import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MainData } from '../../../src/main/domain/model';
import { MainPlanEditor } from '../../../src/main/ui/dashboard/MainPlanEditor';

afterEach(cleanup);

const plan: MainData = {
  schemaVersion: 2,
  updatedAt: 1,
  monthlyNetIncomeWon: 3_200_000,
  monthlyHousingWon: 800_000,
  monthlyLivingWon: 1_000_000,
  monthlySavingWon: 300_000,
  monthlyInvestmentWon: 200_000,
};

describe('MainPlanEditor', () => {
  it('keeps the last edited row open after focus leaves the editor', () => {
    render(<><MainPlanEditor draft={plan} issues={[]} saving={false} onChange={vi.fn()} /><button type="button">밖</button></>);
    const row = (label: string) => screen.getByLabelText(label).closest('.money-field');
    act(() => screen.getByLabelText('월 투자액').focus());
    act(() => screen.getByRole('button', { name: '밖' }).focus());
    expect(row('월 투자액')).not.toHaveClass('money-field--focused-adjustments');

    act(() => screen.getByLabelText('월 저축액').focus());
    expect(row('월 투자액')).toHaveClass('money-field--focused-adjustments');
    expect(row('월 저축액')).not.toHaveClass('money-field--focused-adjustments');
  });

  it('keeps the canonical Main fields, adjustments, validation message, and requested initial focus together', () => {
    render(
      <MainPlanEditor
        draft={plan}
        issues={[{ path: 'monthlyLivingWon', code: 'amount_negative' }]}
        saving={false}
        initialFocusPath="monthlyLivingWon"
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('월 실수령액')).toHaveValue('3,200,000');
    expect(screen.getByLabelText('월 주거 고정비')).toHaveValue('800,000');
    expect(screen.getByLabelText('월평균 생활비')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('금액은 0원 이상으로 입력해주세요.');
    expect(screen.getAllByRole('button', { name: '+10만' })).toHaveLength(5);
    expect(screen.getByLabelText('월평균 생활비')).toHaveFocus();

    fireEvent.click(screen.getAllByRole('button', { name: '+10만' })[0]!);
  });
});
