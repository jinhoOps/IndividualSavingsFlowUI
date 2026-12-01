import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from '../../../src/components/common/Button';
import { IconButton } from '../../../src/components/common/IconButton';
import { SegmentedControl } from '../../../src/components/common/SegmentedControl';
import { Switch } from '../../../src/components/common/Switch';

afterEach(cleanup);

describe('pending Button', () => {
  it('keeps focus, announces work and ignores repeated presses and submits', () => {
    const onClick = vi.fn();
    const onSubmit = vi.fn(event => event.preventDefault());
    const view = (pending: boolean) => <form onSubmit={onSubmit}>
      <Button type="submit" pending={pending} pendingLabel="저장 중…" onClick={onClick}>저장</Button>
    </form>;
    const { rerender } = render(view(false));
    const button = screen.getByRole('button', { name: '저장' });
    expect(button).toHaveAttribute('data-reserve', '저장 중…');
    button.focus();

    rerender(view(true));
    expect(button).toHaveFocus();
    expect(button).toHaveAccessibleName('저장 중…');
    expect(button).toHaveAttribute('data-reserve', '저장');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).not.toBeDisabled();
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();

    rerender(view(false));
    expect(button).not.toHaveAttribute('aria-disabled');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
    expect(onSubmit).toHaveBeenCalledOnce();
  });
});

describe('shared controls', () => {
  it('names icon buttons and never submits by accident', () => {
    render(<IconButton label="삭제" tone="danger"><svg aria-hidden="true" /></IconButton>);
    expect(screen.getByRole('button', { name: '삭제' })).toHaveAttribute('type', 'button');
  });

  it('reports the next switch state', () => {
    const onCheckedChange = vi.fn();
    render(<label>금액 보기<Switch checked={false} onCheckedChange={onCheckedChange} /></label>);
    fireEvent.click(screen.getByRole('switch', { name: '금액 보기' }));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it('supports a longer accessible name and no selected option', () => {
    render(<SegmentedControl<'5' | '9'> label="수익률" value={null} onChange={() => undefined}
      options={[{ value: '5', label: '5%', ariaLabel: '연 기대수익률 5%' }, { value: '9', label: '9%' }]} />);
    expect(screen.getByRole('button', { name: '연 기대수익률 5%' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getAllByRole('button').filter(button => button.getAttribute('aria-pressed') === 'true')).toHaveLength(0);
  });
});
