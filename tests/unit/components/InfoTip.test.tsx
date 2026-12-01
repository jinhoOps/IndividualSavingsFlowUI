import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { InfoTip } from '../../../src/components/common/InfoTip';

afterEach(cleanup);

it('describes its button while closed and toggles on press', () => {
  render(<InfoTip label="물가">설명이에요.</InfoTip>);
  const button = screen.getByRole('button', { name: '물가 도움말' });
  expect(button).toHaveAccessibleDescription('설명이에요.');
  expect(screen.queryByRole('tooltip')).toBeNull();

  fireEvent.click(button);
  expect(button).toHaveAttribute('aria-expanded', 'true');
  fireEvent.click(button);
  expect(button).toHaveAttribute('aria-expanded', 'false');
});

it('closes on an outside press', () => {
  render(<InfoTip label="물가">설명이에요.</InfoTip>);
  const button = screen.getByRole('button', { name: '물가 도움말' });
  fireEvent.click(button);
  fireEvent.pointerDown(document.body);
  expect(button).toHaveAttribute('aria-expanded', 'false');
});

it('consumes Escape only while open so the parent dialog stays', () => {
  const parentKeyDown = vi.fn();
  render(<div onKeyDown={parentKeyDown}><InfoTip label="물가">설명이에요.</InfoTip></div>);
  const button = screen.getByRole('button', { name: '물가 도움말' });
  fireEvent.click(button);
  fireEvent.keyDown(button, { key: 'Escape' });
  expect(button).toHaveAttribute('aria-expanded', 'false');
  expect(parentKeyDown).not.toHaveBeenCalled();
  fireEvent.keyDown(button, { key: 'Escape' });
  expect(parentKeyDown).toHaveBeenCalledOnce();
});
