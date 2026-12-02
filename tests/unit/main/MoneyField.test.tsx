import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MoneyField } from '../../../src/main/ui/common/MoneyField';

afterEach(cleanup);

describe('MoneyField', () => {
  it('marks only opt-in fields for focus-based adjustment visibility', () => {
    const { rerender } = render(
      <MoneyField id="amount" label="금액" valueWon={0} onChange={vi.fn()} />,
    );

    expect(screen.getByLabelText('금액').closest('.money-field'))
      .not.toHaveClass('money-field--focused-adjustments');

    rerender(
      <MoneyField
        id="amount"
        label="금액"
        valueWon={0}
        adjustmentsVisibility="focused"
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('금액').closest('.money-field'))
      .toHaveClass('money-field--focused-adjustments');
  });

  it('uses the shared money-field and quiet button styles', () => {
    render(<MoneyField id="amount" label="금액" valueWon={3_000_000} onChange={vi.fn()} />);

    expect(screen.getByLabelText('금액')).toHaveClass('money-field__input');
    expect(screen.getByRole('button', { name: '-50만' })).toHaveClass('ui-button--quiet');
    expect(screen.getByRole('button', { name: '-10만' })).toHaveClass('ui-button--quiet');
    expect(screen.queryByRole('button', { name: '초기화' })).not.toBeInTheDocument();
  });

  it('disables the input and every adjustment control', () => {
    render(<MoneyField id="amount" label="금액" valueWon={0} disabled onChange={vi.fn()} />);

    expect(screen.getByLabelText('금액')).toBeDisabled();
    expect(screen.getByLabelText('금액')).toHaveClass('money-field__input--disabled');
    for (const name of ['-50만', '-10만', '+10만', '+50만']) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
  });

  it('exposes invalid semantics and a dedicated invalid visual state', () => {
    render(
      <MoneyField
        id="amount"
        label="금액"
        valueWon={0}
        error="금액을 확인해주세요."
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('금액')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('금액')).toHaveClass('money-field__input--invalid');
  });

  it.each([
    ['unsafe integer', '9007199254740992'],
    ['decimal punctuation', '1.5'],
    ['negative punctuation', '-1'],
  ])('keeps the previous amount and explains %s input', (_label, input) => {
    const onChange = vi.fn();
    render(<MoneyField id="amount" label="금액" valueWon={3_000} onChange={onChange} />);

    const field = screen.getByLabelText('금액');
    fireEvent.change(field, { target: { value: input } });

    expect(onChange).not.toHaveBeenCalled();
    expect(field).toHaveValue('3,000');
    expect(screen.getByRole('alert')).toHaveTextContent('이전 값을 그대로 뒀어요');
    expect(field).toHaveAccessibleDescription(/이전 값을 그대로 뒀어요/);

    fireEvent.change(field, { target: { value: '3,0001' } });
    expect(onChange).toHaveBeenLastCalledWith(30_001);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    ['350만', 3_500_000, '3,500,000'],
    ['1억 2,000만', 120_000_000, '120,000,000'],
    ['120,000원', 120_000, '120,000'],
    ['120 000', 120_000, '120,000'],
  ])('replaces the amount with a pasted %s', (text, valueWon, display) => {
    const onChange = vi.fn();
    render(<MoneyField id="amount" label="금액" valueWon={3_000} onChange={onChange} />);

    const field = screen.getByLabelText('금액');
    expect(fireEvent.paste(field, { clipboardData: { getData: () => text } })).toBe(false);

    expect(onChange).toHaveBeenLastCalledWith(valueWon);
    expect(field).toHaveValue(display);
  });

  it.each(['-500000', '1,200.50', '삼백만'])('never guesses a pasted %s', (text) => {
    const onChange = vi.fn();
    render(<MoneyField id="amount" label="금액" valueWon={3_000} onChange={onChange} />);

    fireEvent.paste(screen.getByLabelText('금액'), { clipboardData: { getData: () => text } });

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toBeVisible();
  });

  it('leaves a plain digit paste to the native caret insertion', () => {
    render(<MoneyField id="amount" label="금액" valueWon={3_000} onChange={vi.fn()} />);
    expect(fireEvent.paste(screen.getByLabelText('금액'), { clipboardData: { getData: () => '500' } })).toBe(true);
  });

  it('reads only amounts of 1억 원 or more, where the digits stop reading at a glance', () => {
    const { rerender } = render(<MoneyField id="amount" label="금액" valueWon={120_000_000} onChange={vi.fn()} />);
    const input = screen.getByLabelText('금액');
    expect(input).toHaveAccessibleDescription('1억 2,000만 원');

    rerender(<MoneyField id="amount" label="금액" valueWon={99_990_000} onChange={vi.fn()} />);
    expect(input).toHaveAccessibleDescription('');
    expect(document.getElementById('amount-reading')).toBeEmptyDOMElement();
  });

  it('restores a digit-relative caret after reformatting an edit', () => {
    const onChange = vi.fn();
    render(<MoneyField id="amount" label="금액" valueWon={3_000_000} onChange={onChange} />);

    const input = screen.getByLabelText('금액') as HTMLInputElement;
    input.setSelectionRange(3, 3);
    fireEvent.change(input, { target: { value: '3,200,000', selectionStart: 3 } });

    expect(onChange).toHaveBeenLastCalledWith(3_200_000);
    expect(input.value).toBe('3,200,000');
    expect(input.selectionStart).toBe(3);
  });

  it('offers symmetric quick adjustments around the input', () => {
    const onChange = vi.fn();
    render(<MoneyField id="amount" label="금액" valueWon={3_000_000} onChange={onChange} />);

    expect(screen.getByText('원')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '-50만' }));
    fireEvent.click(screen.getByRole('button', { name: '-10만' }));
    fireEvent.click(screen.getByRole('button', { name: '+10만' }));
    fireEvent.click(screen.getByRole('button', { name: '+50만' }));

    expect(onChange).toHaveBeenNthCalledWith(1, 2_500_000);
    expect(onChange).toHaveBeenNthCalledWith(2, 2_900_000);
    expect(onChange).toHaveBeenNthCalledWith(3, 3_100_000);
    expect(onChange).toHaveBeenNthCalledWith(4, 3_500_000);
  });
});
