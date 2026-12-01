import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FieldError } from '../../../src/components/common/FieldError';
import { Notice } from '../../../src/components/common/Notice';
import { Toast } from '../../../src/components/common/Toast';

afterEach(cleanup);

describe('Notice and FieldError', () => {
  it('interrupts only for errors and never relies on color alone', () => {
    const { container } = render(<><Notice tone="warning">확인이 필요해요</Notice><Notice tone="error">저장하지 못했어요</Notice></>);

    expect(screen.getByRole('status')).toHaveTextContent('확인이 필요해요');
    expect(screen.getByRole('alert')).toHaveTextContent('저장하지 못했어요');
    expect(container.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(2);
  });

  it('describes the owning field', () => {
    render(<><input aria-label="금액" aria-describedby="amount-error" /><FieldError id="amount-error">금액을 확인해 주세요</FieldError></>);

    expect(screen.getByLabelText('금액')).toHaveAccessibleDescription('금액을 확인해 주세요');
  });
});

describe('Toast timing', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

  it('closes after its duration but waits while the user reads or reaches for it', () => {
    const onClose = vi.fn();
    render(<Toast message="저장했어요" duration={3000} onClose={onClose} />);
    const toast = screen.getByRole('status').closest('[data-toast-motion]')!;

    fireEvent.pointerEnter(toast);
    advance(10_000);
    expect(onClose).not.toHaveBeenCalled();

    act(() => screen.getByRole('button', { name: '알림 닫기' }).focus());
    fireEvent.pointerLeave(toast);
    advance(10_000);
    expect(onClose).not.toHaveBeenCalled();

    act(() => screen.getByRole('button', { name: '알림 닫기' }).blur());
    advance(3000);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('keeps an error until the user closes it', () => {
    const onClose = vi.fn();
    render(<Toast type="error" message="저장하지 못했어요" onClose={onClose} />);

    advance(60_000);
    expect(screen.getByRole('alert')).toHaveTextContent('저장하지 못했어요');
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '알림 닫기' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
