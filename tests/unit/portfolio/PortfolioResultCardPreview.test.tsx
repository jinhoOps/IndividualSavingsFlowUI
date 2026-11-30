import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { createRef } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AccountManagementContext } from '../../../src/auth/AccountManagementContext';
import { PortfolioResultCardPreview } from '../../../src/portfolio/ui/PortfolioResultCardPreview';
import { createEmptyWorkspace, WORKSPACE_STORAGE_KEY, type WorkspaceDocument } from '../../../src/workspace/domain/model';
import { downloadResultCard, renderResultCardPng } from '../../../src/journey/result-card/files';
import { createResultCardShareClient } from '../../../src/journey/result-card/shareClient';

vi.mock('../../../src/journey/result-card/files', () => ({
  downloadResultCard: vi.fn(() => true),
  renderResultCardPng: vi.fn(async () => new Blob(['png'], { type: 'image/png' })),
}));
vi.mock('../../../src/journey/result-card/shareClient', async (original) => ({
  ...await original<typeof import('../../../src/journey/result-card/shareClient')>(),
  createResultCardShareClient: vi.fn(),
}));

function guestPlan(): WorkspaceDocument {
  const workspace = createEmptyWorkspace(1000);
  workspace.main.applied = {
    schemaVersion: 2, updatedAt: 1000, monthlyNetIncomeWon: 3200000, monthlyHousingWon: 800000,
    monthlyLivingWon: 1000000, monthlySavingWon: 300000, monthlyInvestmentWon: 200000,
  };
  workspace.simulation.draft = {
    schemaVersion: 3, source: { monthlySavingsWon: 300000, monthlyInvestmentWon: 200000, mainUpdatedAt: 1000 },
    initialInvestmentWon: 15000000, targetAmountWon: 100000000, years: 5, expectedAnnualReturnPercent: 9,
    baseRatePercent: 3, inflationOffsetPercentPoints: -0.25, amountMode: 'nominal', updatedAt: 1001,
  };
  workspace.portfolio.plans = [{
    schemaVersion: 2, scope: { type: 'aggregate' },
    items: [{ id: 'index', name: '글로벌 인덱스', shareUnits: 700000, order: 0, classification: 'growth', classificationOrigin: 'automatic' }],
    cashShareUnits: 300000, cashMode: 'automatic', syncedInvestmentWon: 200000, appliedAt: 1002, updatedAt: 1002,
  }];
  return workspace;
}
const requestSignIn = vi.fn();
const onClose = vi.fn();
function show(intent: 'save' | 'share') {
  render(
    <AccountManagementContext.Provider value={{ items: [], readOnly: false, isGuest: true, requestSignIn }}>
      <PortfolioResultCardPreview open intent={intent} session={null} initialIncludeAmounts={false}
        returnFocusRef={createRef<HTMLElement>()} onClose={onClose} />
    </AccountManagementContext.Provider>,
  );
}
beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => { cleanup(); window.localStorage.clear(); vi.clearAllMocks(); });

it('lets a guest download the image from the browser workspace', async () => {
  window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(guestPlan()));
  show('save');
  const save = screen.getByRole('button', { name: '이미지 저장' });
  await waitFor(() => expect(save).toBeEnabled());
  fireEvent.click(save);
  expect(downloadResultCard).toHaveBeenCalledOnce();
  expect(screen.getByRole('status')).toHaveTextContent('다운로드를 요청했어요.');
});

it('offers sign-in instead of an unauthenticated upload when a guest shares', async () => {
  window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(guestPlan()));
  show('share');
  expect(await screen.findByRole('img', { name: '저장하거나 공유할 나의 자금 계획 이미지' })).toBeVisible();
  expect(screen.getByRole('switch', { name: /금액 포함/ })).toBeEnabled();
  expect(screen.getByText('이미지 저장은 로그인 없이 가능해요. 공유 링크는 로그인 후 만들 수 있어요.')).toBeVisible();
  expect(screen.queryByRole('button', { name: '공유 링크 만들기' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: '이미지 저장' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: '로그인하고 공유 링크 만들기' }));
  await waitFor(() => expect(requestSignIn).toHaveBeenCalledOnce());
  expect(onClose).toHaveBeenCalledOnce();
  expect(createResultCardShareClient).not.toHaveBeenCalled();
});

it('explains a missing Main plan without assuming an account', async () => {
  show('save');
  expect(await screen.findByRole('alert')).toHaveTextContent('적용된 Main 계획이 필요해요.');
  expect(renderResultCardPng).not.toHaveBeenCalled();
});
