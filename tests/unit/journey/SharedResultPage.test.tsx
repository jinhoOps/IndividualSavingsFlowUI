import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SharedResultPage } from '../../../src/journey/share/SharedResultPage';

vi.mock('../../../src/auth/config', () => ({
  readSupabaseConfig: () => ({ url: 'https://example.supabase.co', publishableKey: 'key', projectRef: 'example' }),
}));
beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:shared');
  URL.revokeObjectURL = vi.fn();
  window.location.hash = `#${'a'.repeat(43)}`;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState(null, '', '/'); });

it('invites the viewer of a ready result to start their own Main plan', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true, status: 200,
    headers: new Headers({ 'x-result-card-expires-at': new Date(Date.now() + 60_000).toISOString() }),
    blob: async () => new Blob(['png'], { type: 'image/png' }),
  })));
  render(<SharedResultPage />);
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  expect(await screen.findByRole('img', { name: '공유된 나의 자금 계획 이미지' })).toBeVisible();
  expect(screen.getByRole('link', { name: '나도 내 자금 흐름 정리하기' }).getAttribute('href')).toMatch(/apps\/main\/$/);
});

it('keeps the expired message and its existing action', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 410 })));
  render(<SharedResultPage />);
  expect(await screen.findByRole('link', { name: 'ISF에서 계획 보기' })).toBeVisible();
  expect(screen.queryByRole('link', { name: '나도 내 자금 흐름 정리하기' })).not.toBeInTheDocument();
});
