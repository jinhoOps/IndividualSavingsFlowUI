import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoanPlanner } from '../../../src/main/ui/loans/LoanPlanner';

afterEach(cleanup);

function openTerms() {
  render(<LoanPlanner plan={null} busy={false} onChange={vi.fn(async () => true)} onBack={vi.fn()} onEditingChange={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '대출 추가' }));
  fireEvent.click(screen.getByRole('button', { name: '조건 입력' }));
}

describe('LoanPlanner terms', () => {
  it('shows each error beside its field and focuses the first one on confirm', () => {
    openTerms();
    fireEvent.change(screen.getByLabelText('대출 이름'), { target: { value: ' ' } });
    fireEvent.change(screen.getByLabelText('남은 기간 (개월)', { exact: true }), { target: { value: '0' } });

    const name = screen.getByLabelText('대출 이름');
    const months = screen.getByLabelText('남은 기간 (개월)', { exact: true });
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAccessibleDescription('이름을 입력해주세요.');
    expect(months).toHaveAttribute('aria-invalid', 'true');
    expect(months).toHaveAccessibleDescription(expect.stringContaining('1~600개월로 입력해주세요.'));
    expect(screen.getByLabelText('현재 남은 원금')).toHaveAccessibleDescription(expect.stringContaining('1원부터 1조 원까지 입력해주세요.'));
    expect(screen.queryByText(/원금·금리·기간·납입월/)).not.toBeInTheDocument();

    const confirm = screen.getByRole('button', { name: '상환 일정 확인' });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    expect(name).toHaveFocus();
    expect(screen.getByRole('heading', { name: '대출 조건을 알려주세요' })).toBeInTheDocument();
  });

  it('moves on once every field is valid', () => {
    openTerms();
    fireEvent.change(screen.getByLabelText('현재 남은 원금'), { target: { value: '100000000' } });
    expect(screen.queryAllByRole('alert')).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: '상환 일정 확인' }));
    expect(screen.getByRole('img', { name: /월별 정기 납입액/ })).toBeInTheDocument();
  });
});
