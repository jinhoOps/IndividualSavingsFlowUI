import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JourneyEntryCard } from '../../../src/journey/ui/JourneyEntryCard';

afterEach(cleanup);

describe('JourneyEntryCard', () => {
  it('omits entry before a plan exists', () => {
    const { container } = render(<JourneyEntryCard enabled={false} onContinue={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the next step without any gesture and only navigates on activation', () => {
    const onContinue = vi.fn();
    const { container } = render(<JourneyEntryCard enabled onContinue={onContinue} />);
    expect(container.querySelector('section')).toHaveAttribute('data-revealed', 'true');
    expect(container.querySelector('.sr-only')).toBeNull();
    expect(screen.getByRole('region', { name: '이 계획을 계속하면?' })).toBeVisible();
    const button = screen.getByRole('button', { name: '미래 성장 보기' });
    fireEvent.wheel(window, { deltaY: 200 });
    fireEvent.focus(button);
    expect(onContinue).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(onContinue).toHaveBeenCalledOnce();
  });
});
