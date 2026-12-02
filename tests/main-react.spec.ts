import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const appliedMainV2 = {
  schemaVersion: 2 as const,
  updatedAt: 1,
  monthlyNetIncomeWon: 3_200_000,
  monthlyHousingWon: 800_000,
  monthlyLivingWon: 1_000_000,
  monthlySavingWon: 300_000,
  monthlyInvestmentWon: 200_000,
};

const appliedWorkspaceV1 = {
  schemaVersion: 1 as const,
  revision: 1,
  updatedAt: 1,
  main: { applied: appliedMainV2, setupProgress: null },
  simulation: { draft: null },
  portfolio: { plans: [], draft: null },
  locations: [],
  accountMap: { applied: null, draft: null, instruments: [], flows: [] },
};

const appliedWorkspaceV5 = { ...appliedWorkspaceV1, main: {...appliedWorkspaceV1.main, expenseAssistant: null},
  schemaVersion: 5 as const,
  accountMap: { applied: null, draft: null },
};

const seededOldMainRecords = {
  'isf-main-v2': JSON.stringify({ ...appliedMainV2, monthlyNetIncomeWon: 9_900_000 }),
  'isf-main-v2-pending': '{old-pending',
  'isf-main-v2-setup-progress': JSON.stringify({
    kind: 'initial',
    step: 'review',
    draft: { ...appliedMainV2, monthlyNetIncomeWon: 8_800_000 },
    savedAt: 999,
  }),
  'isf-main-v2-dismissed-recovery': '999',
  'isf-main-v2-quarantined-current': '{old-current-quarantine',
  'isf-main-v2-quarantined-pending': '{old-pending-quarantine',
  'isf-main-v2-history': '[{"updatedAt":999}]',
  'isf-main-v1': '{old-v1',
  'isf-rebuild-v1': '{old-rebuild',
  'isf-step1-active': '{old-active',
};

async function clearBrowserStorage(page: Page, seededRecords: Record<string, string> = {}) {
  await page.addInitScript((records) => {
    if (sessionStorage.getItem('isf-e2e-storage-cleared') !== null) return;
    localStorage.clear();
    for (const [key, raw] of Object.entries(records)) localStorage.setItem(key, raw);
    sessionStorage.setItem('isf-e2e-storage-cleared', 'true');
  }, seededRecords);
}

const mainBrandIntroViewports = [
  { width: 390, height: 844 },
  { width: 768, height: 900 },
  { width: 1280, height: 900 },
] as const;

async function pressTab(page: Page, count: number) {
  for (let index = 0; index < count; index += 1) {
    await page.keyboard.press('Tab');
  }
}

async function dispatchTouchDrag(
  session: CDPSession,
  start: { x: number; y: number },
  distanceY: number,
) {
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: start.x, y: start.y + distanceY }],
  });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

interface DialogMotionFrame {
  time: number;
  present: boolean;
  open: boolean;
  opacity: number;
  translateY: number;
  scale: number;
  stylesCleared: boolean;
}

async function startDialogMotionCapture(page: Page, selector = 'dialog.responsive-dialog') {
  await page.evaluate((dialogSelector) => {
    type MotionTrace = { started: number; running: boolean; frames: DialogMotionFrame[] };
    const target = window as Window & { __dialogMotionTrace?: MotionTrace };
    const trace: MotionTrace = { started: performance.now(), running: true, frames: [] };
    target.__dialogMotionTrace = trace;
    const sample = () => {
      const dialog = document.querySelector<HTMLDialogElement>(dialogSelector);
      if (dialog === null) {
        trace.frames.push({ time: performance.now() - trace.started, present: false, open: false, opacity: 1, translateY: 0, scale: 1, stylesCleared: true });
      } else {
        const style = getComputedStyle(dialog);
        const transform = new DOMMatrixReadOnly(style.transform === 'none' ? undefined : style.transform);
        const translateParts = style.translate.trim().split(/[\s,]+/);
        const translateY = style.translate === 'none' || translateParts.length < 2
          ? 0
          : Number.parseFloat(translateParts[1]!) || 0;
        const individualScale = style.scale === 'none' ? 1 : Number.parseFloat(style.scale) || 1;
        trace.frames.push({
          time: performance.now() - trace.started,
          present: true,
          open: dialog.open,
          opacity: Number.parseFloat(style.opacity) || 0,
          translateY: transform.m42 + translateY,
          scale: transform.a * individualScale,
          stylesCleared: dialog.style.opacity === '' && dialog.style.transform === ''
            && dialog.style.translate === '' && dialog.style.scale === '',
        });
      }
      if (trace.running) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  }, selector);
}

async function stopDialogMotionCapture(page: Page, terminal: 'resting' | 'closed'): Promise<DialogMotionFrame[]> {
  await expect.poll(() => page.evaluate((expectedTerminal) => {
    const trace = (window as Window & { __dialogMotionTrace?: { frames: DialogMotionFrame[] } }).__dialogMotionTrace;
    if (trace === undefined) return false;
    return trace.frames.some((frame) => expectedTerminal === 'closed'
      ? !frame.present
      : frame.present && frame.open && frame.opacity >= 0.999
        && Math.abs(frame.translateY) < 0.5 && Math.abs(frame.scale - 1) < 0.002 && frame.stylesCleared);
  }, terminal)).toBe(true);
  return page.evaluate(() => {
    const trace = (window as Window & { __dialogMotionTrace?: { running: boolean; frames: DialogMotionFrame[] } }).__dialogMotionTrace;
    if (trace === undefined) return [];
    trace.running = false;
    return trace.frames;
  });
}

function expectMeasuredDialogMotion(frames: DialogMotionFrame[], terminal: 'resting' | 'closed') {
  const isResting = (frame: DialogMotionFrame) => frame.present && frame.open && frame.opacity >= 0.999
    && Math.abs(frame.translateY) < 0.5 && Math.abs(frame.scale - 1) < 0.002 && frame.stylesCleared;
  const startIndex = frames.findIndex((frame) => frame.present && !isResting(frame));
  expect(startIndex, 'a non-resting animation frame was sampled').toBeGreaterThanOrEqual(0);
  const endIndex = frames.findIndex((frame, index) => index > startIndex
    && (terminal === 'closed' ? !frame.present : isResting(frame)));
  expect(endIndex, 'a terminal animation frame was sampled').toBeGreaterThan(startIndex);
  const motionFrames = frames.slice(startIndex, endIndex);
  expect(motionFrames.length, 'initial and intermediate frames were sampled').toBeGreaterThan(10);
  expect(motionFrames.some((frame) => !frame.stylesCleared)).toBe(true);
  const duration = frames[endIndex]!.time - frames[startIndex]!.time;
  expect(duration, `sampled duration was ${duration.toFixed(1)}ms`).toBeGreaterThanOrEqual(400);
  expect(duration, `sampled duration was ${duration.toFixed(1)}ms`).toBeLessThanOrEqual(500);
  if (terminal === 'resting') {
    expect(frames[endIndex]).toMatchObject({ opacity: 1, translateY: 0, scale: 1, stylesCleared: true });
  } else {
    expect(frames[endIndex]).toMatchObject({ present: false, open: false });
  }
  return duration;
}

function expectPresentationMotion(frames: DialogMotionFrame[], presentation: 'sheet' | 'modal') {
  const activeFrames = frames.filter((frame) => frame.present && !frame.stylesCleared);
  expect(activeFrames.length).toBeGreaterThan(10);
  if (presentation === 'modal') {
    expect(activeFrames.every((frame) => Math.abs(frame.translateY) < 0.5)).toBe(true);
    expect(activeFrames.some((frame) => Math.abs(frame.scale - 1) > 0.002)).toBe(true);
  } else {
    expect(activeFrames.some((frame) => Math.abs(frame.translateY) > 0.5)).toBe(true);
  }
}

async function expectDialogMotionSettled(dialog: Locator) {
  await expect.poll(() => dialog.evaluate((element) => (
    element.style.opacity === '' && element.style.transform === ''
      && element.style.translate === '' && element.style.scale === ''
  ))).toBe(true);
}

async function expectSetupActionVisuallyReady(page: Page, name: string) {
  const action = page.getByRole('button', { name });
  await expect(action).toBeVisible();
  await expect.poll(() => action.evaluate((element) => {
    const style = getComputedStyle(element);
    const matrix = new DOMMatrixReadOnly(style.transform === 'none' ? undefined : style.transform);
    return {
      opacity: Number(style.opacity),
      translateY: Math.round(matrix.f * 1000) / 1000,
    };
  })).toEqual({ opacity: 1, translateY: 0 });
}

async function expectReviewVisualInViewport(page: Page) {
  const visual = page.getByTestId('allocation-visual-stage');
  await expect(visual).toBeVisible();
  await expect.poll(() => visual.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      hasArea: bounds.width > 0 && bounds.height > 0,
      inViewport: bounds.bottom > 0
        && bounds.top < window.innerHeight
        && bounds.right > 0
        && bounds.left < window.innerWidth,
      opacity: Number(style.opacity),
    };
  })).toEqual({ hasArea: true, inViewport: true, opacity: 1 });
}

async function expectReviewReadingWidth(page: Page, viewportWidth: number) {
  const reviewSurface = page.locator('.setup-flow-surface');
  const allocation = page.locator('.allocation-bar');
  await expect(reviewSurface).not.toHaveClass(/app-wide-visual/);
  await expect(allocation).not.toHaveClass(/app-wide-visual/);

  await expect.poll(() => reviewSurface.evaluate((surface) => {
    const surfaceRect = surface.getBoundingClientRect();
    const allocationRect = surface.querySelector<HTMLElement>('.allocation-bar')!.getBoundingClientRect();
    return {
      allocationInsideSurface: allocationRect.left >= surfaceRect.left
        && allocationRect.right <= surfaceRect.right,
      surfaceWidth: surfaceRect.width,
    };
  })).toEqual({
    allocationInsideSurface: true,
    surfaceWidth: Math.min(viewportWidth - 32, 48 * 16),
  });
}

async function expectDashboardSummary(page: Page, amounts: {
  consumption: string;
  remaining: string;
  saving: string;
  investment: string;
}) {
  const summary = page.getByRole('region', { name: '월 자금 구성 요약' });
  await expect(summary).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(summary.locator('[data-visual-ratio]')).toHaveText('16%');
  await expect(summary.getByText('저축·투자 비중', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '월 실수령액 편집' })).toHaveCount(0);
  await expect(page.getByText('자세히 보기', { exact: true })).toHaveCount(0);
  await expect(page.locator('.cashflow-metric').filter({ hasText: '월 지출' })).toContainText(amounts.consumption);
  await expect(page.locator('.cashflow-metric').filter({ hasText: '남는 돈' })).toContainText(amounts.remaining);
  await expect(page.locator('.cashflow-metric').filter({ hasText: '월 저축' })).toContainText(amounts.saving);
  await expect(page.locator('.cashflow-metric').filter({ hasText: '월 투자' })).toContainText(amounts.investment);
  await expect(page.getByRole('table', { name: '월 자금 항목' })).toHaveCount(0);
}

async function expectResponsiveDashboardFlow(page: Page, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await page.goto('apps/main/');

  const summary = page.getByRole('region', { name: '월 자금 구성 요약' });
  await expect(summary.getByRole('img')).toBeVisible();
  await expect(page.locator('.main-journey-entry__content')).toBeVisible();
  await expect(page.getByText('자세히 보기', { exact: true })).toHaveCount(0);
  const layout = await summary.evaluate(element => {
    const chart = element.querySelector('.cashflow-allocation__chart')!.getBoundingClientRect();
    const rows = element.querySelector('.cashflow-summary')!.getBoundingClientRect();
    return {
      chartHeight: chart.height, chartWidth: chart.width,
      chartBeforeRows: chart.bottom <= rows.top,
      targets: [...element.querySelectorAll('button')].map(item => item.getBoundingClientRect().height),
      overflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
  expect(layout.chartHeight).toBe(32);
  expect(layout.chartWidth).toBeGreaterThan(Math.min(290, viewport.width - 80));
  expect(layout.chartBeforeRows).toBe(true);
  expect(layout.overflow).toBe(false);
  for (const height of layout.targets) expect(height).toBeGreaterThanOrEqual(44);

  await page.getByRole('button', { name: '월 금액 편집' }).click();
  const editor = page.getByRole('dialog', { name: '월 자금 계획 편집' });
  await expect(editor).toBeVisible();
  await expectDialogMotionSettled(editor);
  const editorBox = await editor.boundingBox();
  expect(editorBox).not.toBeNull();
  if (viewport.width < 768) {
    expect(editorBox!.height).toBeLessThanOrEqual(viewport.height * 0.88 + 1);
    await expect(editor.locator('.responsive-dialog__drag-handle')).toBeVisible();
  } else {
    await expect(editor.locator('.responsive-dialog__drag-handle')).toBeHidden();
    expect(editorBox!.x + editorBox!.width / 2).toBeCloseTo(viewport.width / 2, 0);
    expect(editorBox!.y + editorBox!.height / 2).toBeCloseTo(viewport.height / 2, 0);
  }
  await expect(editor.getByRole('button', { name: '닫기' })).toBeFocused();
  const actionRow = editor.locator('[data-surface-footer] .responsive-dialog__actions');
  await expect(actionRow.getByRole('button')).toHaveText(['취소', '적용']);
  for (const button of await actionRow.getByRole('button').all()) {
    const box = await button.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
  }
  const focusedInput = editor.getByRole('textbox').first();
  await focusedInput.focus();
  await expect(focusedInput).toBeFocused();
  await expect(focusedInput).toBeInViewport();
  await expect.poll(() => editor.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    return bounds.left >= 0
      && bounds.top >= 0
      && bounds.right <= window.innerWidth
      && bounds.bottom <= window.innerHeight;
  })).toBe(true);
}

test('downloads and explicitly resets an invalid workspace before a durable apply', async ({ page }) => {
  const invalidRaw = '{malformed-workspace';
  await clearBrowserStorage(page, {
    ...seededOldMainRecords,
    'isf-workspace-v1': invalidRaw,
  });
  await page.goto('apps/main/');
  await expect(page.getByRole('heading', { name: '저장 복구가 필요합니다' })).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '기존 원본 JSON 다운로드' }).click();
  const download = await downloadPromise;
  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();
  expect(await readFile(downloadPath!, 'utf8')).toBe(invalidRaw);

  await page.getByRole('button', { name: '빈 초안으로 다시 시작' }).click();
  await expect(page.getByRole('heading', { name: '한 달 돈의 흐름, 2분이면 확인할 수 있어요.' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const currentRaw = localStorage.getItem('isf-workspace-v5');
    return {
      retiredRaw: localStorage.getItem('isf-workspace-v1'),
      current: currentRaw === null ? null : JSON.parse(currentRaw),
    };
  })).toEqual({
    retiredRaw: invalidRaw,
    current: expect.objectContaining({
      schemaVersion: 5,
      revision: 1,
      main: { expenseAssistant: null, applied: null, setupProgress: null },
      simulation: { draft: null },
      portfolio: { plans: [], draft: null },
      locations: [],
      accountMap: { applied: null, draft: null },
    }),
  });
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('월 실수령액').fill('3200000');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('월 주거 고정비').fill('800000');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('월평균 생활비').fill('1000000');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('월 저축액').fill('300000');
  await page.getByLabel('월 투자액').fill('200000');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByRole('button', { name: '계획 적용' }).click();
  await expect(page.getByRole('heading', { name: '이번 달 자금 흐름' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: '이번 달 자금 흐름' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (
    JSON.parse(localStorage.getItem('isf-workspace-v5')!).main.applied.monthlyNetIncomeWon
  ))).toBe(3_200_000);
  expect(await page.evaluate(() => localStorage.getItem('isf-workspace-v1'))).toBe(invalidRaw);
  await expect.poll(() => page.evaluate((keys) => Object.fromEntries(
    keys.map((key) => [key, localStorage.getItem(key)]),
  ), Object.keys(seededOldMainRecords))).toEqual(seededOldMainRecords);
});

for (const viewport of mainBrandIntroViewports) {
  test(`Main fresh setup opens directly at ${viewport.width}px and resumes`, async ({page}) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({reducedMotion: 'no-preference'});
    await clearBrowserStorage(page);
    await page.goto('apps/main/');
    const welcome = page.getByRole('heading', {name: '한 달 돈의 흐름, 2분이면 확인할 수 있어요.'});
    await expect(welcome).toBeVisible();
    await expect(welcome).toBeFocused();
    await expect(page.getByTestId('main-welcome-intro')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('isf-workspace-v5')!).main.setupProgress))
      .toMatchObject({kind: 'initial', step: 'welcome'});
    await page.reload();
    await expect(welcome).toBeFocused();
  });
}

test('Main restart brand entry preserves the applied plan and writes restart welcome progress', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript((workspace) => {
    localStorage.clear();
    localStorage.setItem('isf-workspace-v5', JSON.stringify(workspace));
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');

  await page.getByRole('button', { name: '관리 메뉴' }).click();
  await page.getByRole('button', { name: '처음부터 다시' }).click();
  await page.getByRole('button', { name: '다시 시작' }).click();

  const intro = page.getByTestId('brand-welcome');
  await expect(intro).toBeVisible();
  await expect(page.getByRole('button', {name: '화면을 눌러 건너뛰기'})).toBeFocused();
  await expect.poll(() => page.evaluate(() => {
    const workspace = JSON.parse(localStorage.getItem('isf-workspace-v5')!);
    return { applied: workspace.main.applied, progress: workspace.main.setupProgress };
  })).toEqual({
    applied: appliedMainV2,
    progress: {
      kind: 'restart',
      step: 'welcome',
      draft: appliedMainV2,
      savedAt: expect.any(Number),
    },
  });

  await page.getByRole('button', {name: '화면을 눌러 건너뛰기'}).click();
  const welcome = page.getByRole('heading', { name: '한 달 돈의 흐름, 2분이면 확인할 수 있어요.' });
  await expect(welcome).toBeVisible();
  await expect(welcome).toBeFocused();
  await expect(page.getByRole('navigation', { name: 'ISF 앱' })).toHaveCount(0);
});

test('Main reset action is neutral while its confirmation delay keeps it disabled', async ({ page }) => {
  await page.addInitScript((workspace) => {
    localStorage.clear();
    localStorage.setItem('isf-workspace-v5', JSON.stringify(workspace));
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');

  await page.getByRole('button', { name: '관리 메뉴' }).click();
  await page.getByRole('button', { name: '처음부터 다시' }).click();

  const reset = page.getByRole('button', { name: '초기화' });
  await expect(reset).toBeDisabled();
  await expect(reset).toHaveClass(/journey-management__dialog-alternate--disabled/);
  await expect.poll(() => reset.evaluate((button) => {
    const style = getComputedStyle(button);
    return { color: style.color, cursor: style.cursor, opacity: style.opacity };
  })).toEqual({ color: 'rgb(95, 111, 108)', cursor: 'not-allowed', opacity: '1' });

  await expect(reset).toBeEnabled({ timeout: 3_000 });
  await expect(reset).not.toHaveClass(/journey-management__dialog-alternate--disabled/);
});

test('Main brand intro reduced motion skips fresh animation and writes initial welcome progress', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await clearBrowserStorage(page);
  await page.goto('apps/main/');

  const welcome = page.getByRole('heading', { name: '한 달 돈의 흐름, 2분이면 확인할 수 있어요.' });
  await expect(page.getByTestId('main-welcome-intro')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '화면을 눌러 건너뛰기' })).toHaveCount(0);
  await expect(welcome).toBeVisible();
  await expect(welcome).toBeFocused();
  await expect.poll(() => page.evaluate(() => {
    const raw = localStorage.getItem('isf-workspace-v5');
    return raw === null ? null : JSON.parse(raw).main.setupProgress;
  })).toMatchObject({ kind: 'initial', step: 'welcome' });
});

test('Main brand intro reduced motion skips restart animation and preserves the applied plan', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((workspace) => {
    localStorage.clear();
    localStorage.setItem('isf-workspace-v5', JSON.stringify(workspace));
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');

  await page.getByRole('button', { name: '관리 메뉴' }).click();
  await page.getByRole('button', { name: '처음부터 다시' }).click();
  await page.getByRole('button', { name: '다시 시작' }).click();

  const welcome = page.getByRole('heading', { name: '한 달 돈의 흐름, 2분이면 확인할 수 있어요.' });
  await expect(page.getByTestId('main-welcome-intro')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '화면을 눌러 건너뛰기' })).toHaveCount(0);
  await expect(welcome).toBeVisible();
  await expect(welcome).toBeFocused();
  await expect.poll(() => page.evaluate(() => {
    const workspace = JSON.parse(localStorage.getItem('isf-workspace-v5')!);
    return { applied: workspace.main.applied, progress: workspace.main.setupProgress };
  })).toEqual({
    applied: appliedMainV2,
    progress: {
      kind: 'restart',
      step: 'welcome',
      draft: appliedMainV2,
      savedAt: expect.any(Number),
    },
  });
});

test('new user applies the v2 quick setup and refreshes into matching dashboard totals', async ({ page }) => {
  await clearBrowserStorage(page, seededOldMainRecords);
  await page.goto('apps/main/');

  await expect(page).toHaveURL(/\/IndividualSavingsFlowUI\/apps\/main\/$/);
  await expect(page.getByRole('heading', { name: '한 달 돈의 흐름, 2분이면 확인할 수 있어요.' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'ISF 앱' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '미래 성장 보기' })).toHaveCount(0);
  await page.getByRole('button', { name: '다음' }).click();

  await page.getByLabel('월 실수령액').fill('3200000');
  await expect(page.getByLabel('월 실수령액')).toHaveValue('3,200,000');
  await page.getByRole('button', { name: '다음' }).click();

  await page.getByLabel('월 주거 고정비').fill('800000');
  await expect(page.getByLabel('월 주거 고정비')).toHaveValue('800,000');
  await expect(page.getByRole('progressbar', { name: '수입 대비 현재 계획' })).toHaveCount(0);
  await page.getByRole('button', { name: '다음' }).click();

  await page.getByLabel('월평균 생활비').fill('1000000');
  await expect(page.getByRole('progressbar', { name: '수입 대비 현재 계획' })).toHaveCount(0);
  await page.getByRole('button', { name: '다음' }).click();

  await page.getByLabel('월 저축액').fill('300000');
  await page.getByLabel('월 투자액').fill('200000');
  await expect(page.getByRole('progressbar', { name: '수입 대비 현재 계획' })).toHaveCount(0);
  await page.getByRole('button', { name: '다음' }).click();

  await expect(page.getByRole('progressbar', { name: '수입 대비 현재 계획' })).toHaveCount(0);
  await expect(page.locator('.allocation-bar__visual-track')).toBeVisible();
  await expect(page.getByRole('button', { name: '지출 · 180만 원 · 56%' })).toBeVisible();
  await expect(page.getByRole('button', { name: /저축 (상세 정보|· 30만 원 · 10%)/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /투자 (상세 정보|· 20만 원 · 6%)/ })).toBeVisible();
  await expect(page.getByRole('button', { name: '남는 돈 · 90만 원 · 28%' })).toBeVisible();
  const reviewAllocation = page.locator('.allocation-bar');
  await expect(reviewAllocation).not.toHaveClass(/app-wide-visual/);
  await expect(page.getByTestId('allocation-visual-stage')).not.toHaveClass(/app-wide-visual/);
  const reviewTable = page.getByRole('table', { name: '월 자금 항목' });
  await expect(reviewTable).not.toHaveClass(/app-wide-visual/);
  const reviewBounds = await reviewAllocation.evaluate((card) => {
    const cardRect = card.getBoundingClientRect();
    const surfaceRect = card.closest<HTMLElement>('.setup-flow-surface')!.getBoundingClientRect();
    const stageRect = card.querySelector('.allocation-bar__visual-stage')!.getBoundingClientRect();
    const tableRect = card.querySelector('table')!.getBoundingClientRect();
    return {
      cardInsideSurface: cardRect.left >= surfaceRect.left && cardRect.right <= surfaceRect.right,
      stageInside: stageRect.left >= cardRect.left && stageRect.right <= cardRect.right,
      tableInside: tableRect.left >= cardRect.left && tableRect.right <= cardRect.right,
    };
  });
  expect(reviewBounds).toEqual({ cardInsideSurface: true, stageInside: true, tableInside: true });
  await expect(reviewTable.getByRole('row', { name: /지출.*180만 원.*56%/ })).toBeVisible();
  await expect(reviewTable.getByRole('row', { name: /저축.*30만 원.*10%/ })).toBeVisible();
  await expect(reviewTable.getByRole('row', { name: /투자.*20만 원.*6%/ })).toBeVisible();
  await expect(reviewTable.getByRole('row', { name: /남는 돈.*90만 원.*28%/ })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (
    document.documentElement.scrollWidth <= window.innerWidth
  ))).toBe(true);
  await page.getByRole('button', { name: '이전' }).click();
  await page.getByRole('button', { name: '다음' }).click();
  await expect(page.locator('.allocation-bar__visual-track')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
  await page.getByRole('button', { name: '계획 적용' }).click();

  await expect(page.getByRole('heading', { name: '이번 달 자금 흐름' })).toBeVisible();
  await expect(page.getByRole('button', { name: '미래 성장 보기' })).toBeEnabled();
  await expectDashboardSummary(page, {
    consumption: '180만 원',
    remaining: '90만 원',
    saving: '30만 원',
    investment: '20만 원',
  });

  await expect.poll(() => page.evaluate(() => {
    const raw = localStorage.getItem('isf-workspace-v5');
    if (raw === null) return null;
    const workspace = JSON.parse(raw);
    const { updatedAt: _updatedAt, ...stored } = workspace.main.applied;
    return {
      applied: stored,
      setupProgress: workspace.main.setupProgress,
      simulation: workspace.simulation,
      portfolio: workspace.portfolio,
      locations: workspace.locations,
      accountMap: workspace.accountMap,
    };
  })).toEqual({
    applied: {
      schemaVersion: 2,
      monthlyNetIncomeWon: 3_200_000,
      monthlyHousingWon: 800_000,
      monthlyLivingWon: 1_000_000,
      monthlySavingWon: 300_000,
      monthlyInvestmentWon: 200_000,
    },
    setupProgress: null,
    simulation: { draft: null },
    portfolio: { plans: [], draft: null },
    locations: [],
    accountMap: { applied: null, draft: null },
  });
  await expect.poll(() => page.evaluate((keys) => Object.fromEntries(
    keys.map((key) => [key, localStorage.getItem(key)]),
  ), Object.keys(seededOldMainRecords))).toEqual(seededOldMainRecords);

  await page.reload();

  await expect(page).toHaveURL(/\/IndividualSavingsFlowUI\/apps\/main\/$/);
  await expect(page.getByRole('heading', { name: '이번 달 자금 흐름' })).toBeVisible();
  await expectDashboardSummary(page, {
    consumption: '180만 원',
    remaining: '90만 원',
    saving: '30만 원',
    investment: '20만 원',
  });
});

test('setup motion reaches final state in real time at required viewports', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript((workspace) => {
    if (sessionStorage.getItem('isf-main-real-time-motion-seeded') !== null) return;
    localStorage.clear();
    localStorage.setItem('isf-workspace-v5', JSON.stringify({
      ...workspace,
      main: { expenseAssistant: null,
        applied: null,
        setupProgress: {
          kind: 'initial',
          step: 'welcome',
          draft: { ...workspace.main.applied, updatedAt: 0 },
          savedAt: Date.now(),
        },
      },
    }));
    sessionStorage.setItem('isf-main-real-time-motion-seeded', 'true');
  }, appliedWorkspaceV5);

  for (const viewport of mainBrandIntroViewports) {
    await page.setViewportSize(viewport);
    await page.goto('apps/main/');

    const next = page.getByRole('button', { name: '다음' });
    await expect(next).toBeVisible();
    await expect.poll(() => next.evaluate((element) => (
      Number(getComputedStyle(element).opacity)
    ))).toBe(1);
    await expect.poll(() => next.evaluate((element) => {
      const transform = getComputedStyle(element).transform;
      return new DOMMatrixReadOnly(transform === 'none' ? undefined : transform).f;
    })).toBeCloseTo(0, 3);

    await page.evaluate((workspace) => {
      localStorage.setItem('isf-workspace-v5', JSON.stringify({
        ...workspace,
        main: { expenseAssistant: null,
          applied: null,
          setupProgress: {
            kind: 'initial',
            step: 'review',
            draft: workspace.main.applied,
            savedAt: Date.now(),
          },
        },
      }));
    }, appliedWorkspaceV5);
    await page.reload();

    await expect.poll(() => page.locator('.setup-flow-surface').evaluate((root) => ({
      scaleX: new DOMMatrixReadOnly(
        getComputedStyle(root.querySelector<HTMLElement>('.allocation-bar__visual-track')!).transform,
      ).a,
      segmentOpacities: [...root.querySelectorAll<HTMLElement>('.allocation-bar__visual-segment')]
        .map((element) => Number(getComputedStyle(element).opacity)),
      contentOpacities: [...root.querySelectorAll<HTMLElement>('[data-assembly-content]')]
        .map((element) => Number(getComputedStyle(element).opacity)),
    }))).toEqual({
      scaleX: 1,
      segmentOpacities: [1, 1, 1, 1],
      contentOpacities: [1, 1, 1],
    });
    await expect(page.getByRole('button', { name: '계획 적용' })).toBeVisible();
    await expect(page.locator('.allocation-bar')).not.toHaveClass(/app-wide-visual/);
    await expect(page.getByTestId('allocation-visual-stage')).not.toHaveClass(/app-wide-visual/);
    await expectReviewReadingWidth(page, viewport.width);
    await expectReviewVisualInViewport(page);
    await expect.poll(() => page.evaluate(() => (
      document.documentElement.scrollWidth <= window.innerWidth
    ))).toBe(true);

    await page.evaluate((workspace) => {
      localStorage.setItem('isf-workspace-v5', JSON.stringify({
        ...workspace,
        main: { expenseAssistant: null,
          applied: workspace.main.applied,
          setupProgress: {
            kind: 'restart',
            step: 'review',
            draft: workspace.main.applied,
            savedAt: Date.now(),
          },
        },
      }));
    }, appliedWorkspaceV5);
    await page.reload();

    await expect(page.getByRole('button', { name: '계획 적용' })).toBeVisible();
    await expectReviewReadingWidth(page, viewport.width);
    await expectReviewVisualInViewport(page);
    await expect.poll(() => page.evaluate(() => (
      document.documentElement.scrollWidth <= window.innerWidth
    ))).toBe(true);

    await page.evaluate((workspace) => {
      localStorage.setItem('isf-workspace-v5', JSON.stringify({
        ...workspace,
        main: { expenseAssistant: null,
          applied: null,
          setupProgress: {
            kind: 'initial',
            step: 'welcome',
            draft: { ...workspace.main.applied, updatedAt: 0 },
            savedAt: Date.now(),
          },
        },
      }));
    }, appliedWorkspaceV5);
  }
});

test('setup action stays visible after welcome motion hands off to later steps', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 844 });
  await clearBrowserStorage(page);
  await page.goto('apps/main/');

  await expect(page.getByRole('heading', { name: '한 달 돈의 흐름, 2분이면 확인할 수 있어요.' })).toBeVisible();

  await page.getByRole('button', { name: '다음' }).click();
  await page.waitForTimeout(600);
  await expectSetupActionVisuallyReady(page, '다음');

  await page.getByLabel('월 실수령액').fill('3200000');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('월 주거 고정비').fill('800000');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('월평균 생활비').fill('1000000');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('월 저축액').fill('300000');
  await page.getByLabel('월 투자액').fill('200000');
  await page.getByRole('button', { name: '다음' }).click();

  await expect(page.getByRole('heading', { name: '입력한 월 자금 계획을 확인해주세요' })).toBeVisible();
  await expect(page.locator('.allocation-table')).toBeVisible();
  await expect(page.locator('.setup-flow-surface').evaluate((root) => (
    [...root.querySelectorAll<HTMLElement>('[data-assembly-content]')]
      .map((element) => Number(getComputedStyle(element).opacity))
  ))).resolves.toEqual([1, 1, 1]);

  await expect.poll(() => page.locator('.setup-flow-surface').evaluate((root) => ({
    trackScaleX: new DOMMatrixReadOnly(
      getComputedStyle(root.querySelector<HTMLElement>('.allocation-bar__visual-track')!).transform,
    ).a,
    contentOpacities: [...root.querySelectorAll<HTMLElement>('[data-assembly-content]')]
      .map((element) => Number(getComputedStyle(element).opacity)),
  }))).toEqual({
    trackScaleX: 1,
    contentOpacities: [1, 1, 1],
  });
  await expectReviewVisualInViewport(page);
  await expectSetupActionVisuallyReady(page, '계획 적용');
});

test('initial setup previous keeps every returned step visible and actionable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 844 });
  await clearBrowserStorage(page);
  await page.goto('apps/main/');

  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('월 실수령액').fill('3200000');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('월 주거 고정비').fill('800000');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('월평균 생활비').fill('1000000');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('월 저축액').fill('300000');
  await page.getByLabel('월 투자액').fill('200000');
  await page.getByRole('button', { name: '다음' }).click();

  for (const expectedHeading of [
    '매달 저축과 투자는 얼마나 하나요?',
    '그 밖의 생활비는 보통 얼마인가요?',
    '주거비로 매달 얼마가 나가나요?',
    '한 달에 실제로 들어오는 돈은 얼마인가요?',
    '한 달 돈의 흐름, 2분이면 확인할 수 있어요.',
  ]) {
    await page.getByRole('button', { name: '이전' }).click();
    const heading = page.getByRole('heading', { name: expectedHeading });
    await expect(heading).toBeVisible();
    await expect(heading).toBeFocused();
    await expect(page.getByRole('button', { name: '다음' })).toBeVisible();
    await expect.poll(() => heading.evaluate((element) => {
      const motionTarget = element.closest<HTMLElement>('[data-step-motion]')
        ?? element.closest<HTMLElement>('[data-welcome-motion]')!;
      const styles = getComputedStyle(motionTarget);
      const matrix = styles.transform === 'none'
        ? new DOMMatrixReadOnly()
        : new DOMMatrixReadOnly(styles.transform);
      return { opacity: styles.opacity, scaleY: matrix.d, translateY: matrix.f };
    })).toEqual({ opacity: '1', scaleY: 1, translateY: 0 });
  }
});

test('review assembly captures timed deficit geometry and reduced motion', async ({ page }, testInfo) => {
  const viewports = [
    { width: 390, height: 844 },
    { width: 768, height: 900 },
    { width: 1280, height: 900 },
  ];
  const slightDeficit = {
    ...appliedMainV2,
    monthlyInvestmentWon: 1_260_000,
  };
  const clippedDeficit = {
    ...appliedMainV2,
    monthlyNetIncomeWon: 1_000_000,
    monthlyHousingWon: 1_000_000,
    monthlyLivingWon: 0,
    monthlySavingWon: 1_000_000,
    monthlyInvestmentWon: 1_000_000,
  };

  await page.clock.install({ time: new Date('2026-08-12T00:00:00Z') });
  await page.goto('apps/main/');
  await page.clock.pauseAt(new Date('2026-08-12T00:01:00Z'));

  const showReview = async (
    draft: typeof appliedMainV2,
    kind: 'initial' | 'restart' = 'initial',
  ) => {
    await page.evaluate(({ workspace, reviewDraft, setupKind }) => {
      localStorage.clear();
      localStorage.setItem('isf-workspace-v5', JSON.stringify({
        ...workspace,
        main: { expenseAssistant: null,
          applied: setupKind === 'restart' ? workspace.main.applied : null,
          setupProgress: {
            kind: setupKind,
            step: 'review',
            draft: reviewDraft,
            savedAt: Date.now(),
          },
        },
      }));
    }, { workspace: appliedWorkspaceV5, reviewDraft: draft, setupKind: kind });
    await page.reload();
    await expect(page.getByRole('heading', { name: '입력한 월 자금 계획을 확인해주세요' })).toBeVisible();
  };
  const pauseSubtreeAnimations = async () => {
    await page.locator('.setup-flow-surface').evaluate((element) => {
      for (const animation of element.getAnimations({ subtree: true })) animation.pause();
    });
  };
  const capture = async (width: number, state: string) => {
    await pauseSubtreeAnimations();
    await page.screenshot({
      fullPage: true,
      path: testInfo.outputPath(`main-review-${width}-${state}.png`),
    });
  };
  const readAssemblyState = async () => page.locator('.allocation-bar').evaluate((element) => {
    const track = element.querySelector<HTMLElement>('.allocation-bar__visual-track')!;
    const overflowLabel = element.querySelector<HTMLElement>('.cashflow-bar__overflow-label');
    const matrix = new DOMMatrixReadOnly(getComputedStyle(track).transform);
    const opacities = Array.from(element.querySelectorAll<HTMLElement>('[data-assembly-content]'))
      .map((content) => Number(getComputedStyle(content).opacity));
    return {
      scaleX: matrix.a,
      opacities,
      overflowLabelOpacity: overflowLabel === null
        ? null
        : Number(getComputedStyle(overflowLabel).opacity),
    };
  });
  const expectOverflowGeometry = async (draft: typeof appliedMainV2) => {
    const geometry = await page.locator('.allocation-bar__segments').evaluate((element) => {
      const extension = element.querySelector<HTMLElement>('.cashflow-bar__clip')!
        .getBoundingClientRect();
      const track = element.querySelector<HTMLElement>('.allocation-bar__visual-track')!
        .getBoundingClientRect();
      const base = element.getBoundingClientRect();
      return {
        actualOverflowRatio: (track.width - base.width) / base.width,
        baseRight: base.right,
        baseWidth: base.width,
        clipped: element.getAttribute('data-overflow-clipped') === 'true',
        extensionRight: extension.right,
        safeRight: document.documentElement.clientWidth - 16,
        viewportWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
      };
    });
    const deficitWon = draft.monthlyHousingWon
      + draft.monthlyLivingWon
      + draft.monthlySavingWon
      + draft.monthlyInvestmentWon
      - draft.monthlyNetIncomeWon;
    const expectedDesiredEndPercent = 100 + deficitWon / draft.monthlyNetIncomeWon * 100;
    const availableRightPercent = (geometry.safeRight - geometry.baseRight) / geometry.baseWidth * 100;
    const expectedVisibleEndPercent = Math.min(
      expectedDesiredEndPercent,
      100 + Math.max(0, availableRightPercent),
    );
    expect(geometry.clipped).toBe(expectedVisibleEndPercent < expectedDesiredEndPercent);
    expect(geometry.actualOverflowRatio).toBeCloseTo(deficitWon / draft.monthlyNetIncomeWon, 3);
    expect(geometry.extensionRight).toBeLessThanOrEqual(geometry.safeRight + 0.01);
    expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.viewportWidth);
  };

  for (const viewport of viewports) {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize(viewport);
    await showReview(appliedMainV2);
    await expect(page.getByRole('navigation', { name: 'ISF 앱' })).toHaveCount(0);
    await expect(page.getByRole('progressbar', { name: '수입 대비 현재 계획' })).toHaveCount(0);

    const start = await readAssemblyState();
    expect(start.scaleX).toBeLessThan(0.1);
    expect(start.opacities).toEqual(start.opacities.map(() => 1));
    await capture(viewport.width, 'start');

    await page.clock.runFor(130);
    const middle = await readAssemblyState();
    expect(middle.scaleX).toBeGreaterThan(0.1);
    expect(middle.scaleX).toBeLessThan(1);
    expect(middle.opacities).toEqual(middle.opacities.map(() => 1));
    await capture(viewport.width, 'mid');

    await page.clock.runFor(1_200);
    const final = await readAssemblyState();
    expect(final.scaleX).toBeCloseTo(1, 3);
    expect(final.opacities).toEqual(final.opacities.map(() => 1));
    await expectReviewVisualInViewport(page);
    await capture(viewport.width, 'final');

    await showReview(slightDeficit);
    await page.clock.runFor(1_200);
    await expectOverflowGeometry(slightDeficit);
    await capture(viewport.width, 'deficit-slight');

    await showReview(clippedDeficit);
    const clippedStart = await readAssemblyState();
    expect(clippedStart.scaleX).toBeLessThan(0.1);
    expect(clippedStart.overflowLabelOpacity).toBe(1);
    await capture(viewport.width, 'deficit-clipped-start');

    await page.clock.runFor(130);
    const clippedMiddle = await readAssemblyState();
    expect(clippedMiddle.scaleX).toBeGreaterThan(0.1);
    expect(clippedMiddle.scaleX).toBeLessThan(1);
    expect(clippedMiddle.overflowLabelOpacity).toBe(1);
    await capture(viewport.width, 'deficit-clipped-mid');

    await page.clock.runFor(1_200);
    const clippedFinal = await readAssemblyState();
    expect(clippedFinal.overflowLabelOpacity).toBe(1);
    await expectOverflowGeometry(clippedDeficit);
    await capture(viewport.width, 'deficit-clipped');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await showReview(appliedMainV2);
    const reduced = await readAssemblyState();
    expect(reduced.scaleX).toBeCloseTo(1, 3);
    expect(reduced.opacities).toEqual(reduced.opacities.map(() => 1));
    await expectReviewVisualInViewport(page);
    await capture(viewport.width, 'reduced-motion');

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await showReview(appliedMainV2, 'restart');
    await page.clock.runFor(1_200);
    const restarted = await readAssemblyState();
    expect(restarted.scaleX).toBeCloseTo(1, 3);
    expect(restarted.opacities).toEqual(restarted.opacities.map(() => 1));
    await expectReviewVisualInViewport(page);
  }

  await page.emulateMedia({ reducedMotion: 'no-preference' });
});

test('live dashboard keeps allocation, rows, and editor contained at required viewports', async ({ page }) => {
  await page.addInitScript((fixture) => {
    localStorage.clear();
    localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture));
  }, appliedWorkspaceV5);

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 390, height: 600 },
    { width: 320, height: 568 },
    { width: 768, height: 1024 },
    { width: 1280, height: 900 },
  ]) {
    await expectResponsiveDashboardFlow(page, viewport);
  }
});

test.describe('mobile cashflow allocation', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test('keeps exact figures visible and highlights allocations from touch and keyboard', async ({ page }) => {
    await page.addInitScript(fixture => localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture)), appliedWorkspaceV5);
    await page.goto('apps/main/');
    const summary = page.getByRole('region', { name: '월 수입 배분' });
    for (const [id, name] of [['consumption', '지출'], ['saving', '저축'], ['investment', '투자'], ['remaining', '여윳돈']]) {
      const row = summary.getByRole('button', { name: new RegExp('^' + name + ' ·') });
      await row.tap();
      await expect(row).toHaveAttribute('aria-pressed', 'true');
      await expect(summary.locator(`[data-segment="${id}"]`)).toHaveAttribute('data-active', 'true');
    }
    await summary.getByRole('button', { name: /^저축 ·/ }).focus();
    await expect(summary.locator('[data-segment="saving"]')).toHaveAttribute('data-active', 'true');
    await expect(summary.locator('.cashflow-metric__value')).toHaveCount(4);
    await expect(summary.locator('[data-visual-ratio]')).toHaveText('16%');
    await expect(summary.getByRole('tooltip')).toHaveCount(0);
  });
});

test('live dashboard removes allocation transitions when reduced motion is requested', async ({ page }) => {
  await page.addInitScript(fixture => localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture)), appliedWorkspaceV5);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('apps/main/');
  const transition = await page.locator('[data-segment="saving"]').evaluate(element => ({
    duration: getComputedStyle(element).transitionDuration, property: getComputedStyle(element).transitionProperty,
  }));
  expect(transition).toEqual({ duration: '0s', property: 'none' });
});

test.describe('mobile quick setup', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });

  test('formats money without adding an intermediate visualization', async ({ page }) => {
    await clearBrowserStorage(page);
    await page.goto('apps/main/');
    await page.getByRole('button', { name: '다음' }).tap();
    await page.getByLabel('월 실수령액').fill('3200000');
    await expect(page.getByLabel('월 실수령액')).toHaveValue('3,200,000');
    await page.getByRole('button', { name: '다음' }).tap();

    await page.getByLabel('월 주거 고정비').fill('800000');
    const adjustmentBoxes = await page.locator('.ui-money-adjustments > button').evaluateAll((buttons) => (
      buttons.map((button) => {
        const bounds = button.getBoundingClientRect();
        return { y: Math.round(bounds.y), height: bounds.height };
      })
    ));
    expect(adjustmentBoxes).toHaveLength(4);
    expect(new Set(adjustmentBoxes.map((box) => box.y)).size).toBe(1);
    for (const box of adjustmentBoxes) {
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    await expect(page.getByRole('progressbar', { name: '수입 대비 현재 계획' })).toHaveCount(0);
    await expect(page.getByText(/^월 수입 \d/)).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('heading', { name: '주거비로 매달 얼마가 나가나요?' }).tap();
    expect(await page.locator('html').evaluate((element) => element.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('shows an ordered review table and keeps tiny table targets at least 44px', async ({ page }) => {
    await clearBrowserStorage(page);
    await page.goto('apps/main/');
    await page.getByRole('button', { name: '다음' }).tap();
    await page.getByLabel('월 실수령액').fill('3200000');
    await page.getByRole('button', { name: '다음' }).tap();
    await page.getByRole('button', { name: '다음' }).tap();
    await page.getByRole('button', { name: '다음' }).tap();
    await page.getByLabel('월 투자액').fill('1000');
    await page.getByRole('button', { name: '다음' }).tap();

    const table = page.getByRole('table', { name: '월 자금 항목' });
    await expect(table.getByRole('columnheader')).toHaveText(['종류', '금액', '수입 대비']);
    await expect(table.getByRole('row')).toHaveText([
      '종류금액수입 대비',
      '지출0원0%',
      '저축0원0%',
      '투자1,000원1% 미만',
      '남는 돈319.9만 원100%',
    ]);
    await expect(page.locator('.allocation-bar__visual-track')).toHaveCount(1);

    const layout = await page.locator('.allocation-bar').evaluate((card) => {
      const cardRect = card.getBoundingClientRect();
      const parentRect = card.closest('form')!.getBoundingClientRect();
      const tableRect = card.querySelector('.allocation-table')!.getBoundingClientRect();
      const bar = card.querySelector('.allocation-bar__segments')!;
      const cardStyle = getComputedStyle(card);
      const barStyle = getComputedStyle(bar);
      const borderMatch = cardStyle.borderLeftColor.match(/rgba?\(([^)]+)\)/);
      const borderParts = borderMatch?.[1].split(',').map((part) => Number.parseFloat(part.trim())) ?? [];
      return {
        leftGap: cardRect.left - parentRect.left,
        rightGap: parentRect.right - cardRect.right,
        paddingLeft: Number.parseFloat(cardStyle.paddingLeft),
        paddingRight: Number.parseFloat(cardStyle.paddingRight),
        borderWidth: Number.parseFloat(cardStyle.borderLeftWidth),
        borderAlpha: borderParts.length === 4 ? borderParts[3] : 1,
        tableMatchesCard:
          Math.abs(tableRect.left - (cardRect.left + 13)) <= 1
          && Math.abs(tableRect.right - (cardRect.right - 13)) <= 1,
        barRightMargin: Number.parseFloat(barStyle.marginRight),
      };
    });
    expect(Math.abs(layout.leftGap - layout.rightGap)).toBeLessThanOrEqual(1);
    expect(layout.paddingLeft).toBe(12);
    expect(layout.paddingRight).toBe(12);
    expect(layout.borderWidth).toBe(1);
    expect(layout.borderAlpha).toBeGreaterThan(0);
    expect(layout.borderAlpha).toBeLessThanOrEqual(0.2);
    expect(layout.tableMatchesCard).toBe(true);
    expect(layout.barRightMargin).toBe(0);

    for (const name of [
      '남는 돈 · 319.9만 원 · 100%',
      '지출 상세 정보',
      '투자 상세 정보',
    ]) {
      const target = page.getByRole('button', { name });
      await expect(target).toHaveCSS('min-height', '44px');
      const box = await target.boundingBox();
      expect(box, `${name} target`).not.toBeNull();
      expect(box!.width, `${name} width`).toBeGreaterThanOrEqual(44);
      expect(box!.height, `${name} height`).toBeGreaterThanOrEqual(43.99);
    }

    const tinyTarget = page.getByRole('button', { name: '투자 상세 정보' });
    await tinyTarget.tap();
    await expect(page.getByRole('tooltip')).toHaveText('투자 · 1,000원 · 1% 미만');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('tooltip')).toHaveCount(0);
  });

  test('routes adjacent small allocations to non-overlapping table targets', async ({ page }) => {
    await clearBrowserStorage(page);
    await page.goto('apps/main/');
    await page.getByRole('button', { name: '다음' }).tap();
    await page.getByLabel('월 실수령액').fill('10000000');
    await page.getByRole('button', { name: '다음' }).tap();
    await page.getByLabel('월 주거 고정비').fill('200000');
    await page.getByRole('button', { name: '다음' }).tap();
    await page.getByLabel('월평균 생활비').fill('300000');
    await page.getByRole('button', { name: '다음' }).tap();
    await page.getByLabel('월 저축액').fill('600000');
    await page.getByLabel('월 투자액').fill('700000');
    await page.getByRole('button', { name: '다음' }).tap();

    for (const [name, percentage] of [
      ['지출 상세 정보', '지출 · 50만 원 · 5%'],
      ['저축 상세 정보', '저축 · 60만 원 · 6%'],
      ['투자 상세 정보', '투자 · 70만 원 · 7%'],
    ] as const) {
      const target = page.getByRole('button', { name });
      await expect(target).toHaveClass(/allocation-table__label-target/);
      const box = await target.boundingBox();
      expect(box, `${name} target`).not.toBeNull();
      expect(box!.width, `${name} width`).toBeGreaterThanOrEqual(44);
      expect(box!.height, `${name} height`).toBeGreaterThanOrEqual(44);
      await target.tap();
      await expect(page.getByRole('tooltip')).toHaveText(percentage);
    }

    const remaining = page.getByRole('button', { name: '남는 돈 · 820만 원 · 82%' });
    await expect(remaining).toHaveClass(/allocation-bar__segment-target/);
    await expect(remaining).toHaveCSS('min-width', '0px');
    await expect(page.locator('.allocation-bar__segment-target')).toHaveCount(1);
  });
});

test('keyboard-only user completes the full quick setup', async ({ page }) => {
  await clearBrowserStorage(page);
  await page.goto('apps/main/');

  await expect(page.getByRole('heading', { name: '한 달 돈의 흐름, 2분이면 확인할 수 있어요.' })).toBeFocused();

  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.type('3200000');
  await pressTab(page, 6);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.type('800000');
  await pressTab(page, 6);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.type('1000000');
  await pressTab(page, 6);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.type('300000');
  await pressTab(page, 5);
  await page.keyboard.type('200000');
  await pressTab(page, 6);
  await page.keyboard.press('Enter');
  await pressTab(page, 6);
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { name: '이번 달 자금 흐름' })).toBeVisible();
  await expect(page.locator('.cashflow-metric').filter({ hasText: '남는 돈' })).toContainText('90만 원');
});

test('interrupted setup reloads at housing with its v2 draft intact', async ({ page }) => {
  await clearBrowserStorage(page);
  await page.goto('apps/main/');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('월 실수령액').fill('3200000');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('월 주거 고정비').fill('800000');

  await expect.poll(() => page.evaluate(() => {
    const raw = localStorage.getItem('isf-workspace-v5');
    return raw === null ? null : JSON.parse(raw).main.setupProgress;
  })).toMatchObject({
    kind: 'initial',
    step: 'housing',
    draft: {
      schemaVersion: 2,
      monthlyNetIncomeWon: 3_200_000,
      monthlyHousingWon: 800_000,
    },
  });

  await page.reload();

  await expect(page.getByRole('heading', { name: '주거비로 매달 얼마가 나가나요?' })).toBeVisible();
  await expect(page.getByLabel('월 주거 고정비')).toHaveValue('800,000');
  await expect(page.getByRole('progressbar', { name: '수입 대비 현재 계획' })).toHaveCount(0);
  await expect(page.getByText(/^월 수입 \d/)).toHaveCount(0);
});

test('dashboard edit persists only the v2 scalar plan', async ({ page }) => {
  await page.addInitScript((fixture) => {
    if (localStorage.getItem('isf-workspace-v5') === null) {
      localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture));
    }
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');

  await page.getByRole('button', { name: '월 금액 편집' }).click();
  await page.getByLabel('월평균 생활비').fill('1100000');
  await page.getByRole('button', { name: '적용' }).click();
  await expect(page.locator('.cashflow-metric').filter({ hasText: '월 지출' })).toContainText('190만 원');
  await expect(page.locator('.cashflow-metric').filter({ hasText: '남는 돈' })).toContainText('80만 원');

  await page.reload();

  await expect(page.locator('.cashflow-metric').filter({ hasText: '월 지출' })).toContainText('190만 원');
  await expect.poll(() => page.evaluate(() => {
    const raw = localStorage.getItem('isf-workspace-v5');
    return raw === null ? null : Object.keys(JSON.parse(raw).main.applied).sort();
  })).toEqual([
    'monthlyHousingWon',
    'monthlyInvestmentWon',
    'monthlyLivingWon',
    'monthlyNetIncomeWon',
    'monthlySavingWon',
    'schemaVersion',
    'updatedAt',
  ]);
});

test('closes the clean mobile cashflow editor from a downward header drag', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((fixture) => {
    localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture));
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');

  for (const height of [844, 600]) {
    await page.setViewportSize({ width: 390, height });
    const opener = page.getByRole('button', { name: '월 금액 편집' });
    await opener.click();
    const editor = page.getByRole('dialog', { name: '월 자금 계획 편집' });
    const handle = editor.locator('[data-sheet-drag-handle]');
    await handle.dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'pen', isPrimary: true, button: 0, clientX: 180, clientY: 0 });
    await handle.dispatchEvent('pointermove', { pointerId: 1, pointerType: 'pen', isPrimary: true, clientX: 180, clientY: 120 });
    await handle.dispatchEvent('pointerup', { pointerId: 1, pointerType: 'pen', isPrimary: true, clientX: 180, clientY: 120 });

    await expect(editor).toHaveAttribute('data-sheet-exiting', 'true');
    const exitPositions = await page.evaluate(async () => {
      const sheet = document.querySelector<HTMLElement>('dialog[data-presentation="sheet"]');
      const positions: number[] = [];
      for (let frame = 0; frame < 12 && sheet?.isConnected; frame += 1) {
        positions.push(sheet.getBoundingClientRect().top);
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
      return positions;
    });
    expect(exitPositions.length).toBeGreaterThan(3);
    expect(exitPositions.every((top, index) => index === 0 || top >= exitPositions[index - 1] - 0.5)).toBe(true);
    await expect(editor).toBeHidden();
    await expect(opener).toBeFocused();
  }
});

test('records 400–500ms sheet recovery and sheet/modal entry and exit with animation frames', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript((fixture) => {
    localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture));
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');

  for (const viewport of [
    { width: 390, height: 844, presentation: 'sheet' },
    { width: 768, height: 1024, presentation: 'modal' },
  ]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const opener = page.getByRole('button', { name: '월 금액 편집' });
    await startDialogMotionCapture(page);
    await opener.click();
    const editor = page.getByRole('dialog', { name: '월 자금 계획 편집' });
    await expect(editor).toHaveAttribute('data-presentation', viewport.presentation);
    await expect(editor).toBeVisible();
    const entryFrames = await stopDialogMotionCapture(page, 'resting');
    const entryDuration = expectMeasuredDialogMotion(entryFrames, 'resting');
    expectPresentationMotion(entryFrames, viewport.presentation);
    console.info(`[dialog-motion] ${viewport.presentation} entry ${entryDuration.toFixed(1)}ms`);

    if (viewport.presentation === 'sheet') {
      const handle = editor.locator('[data-sheet-drag-handle]');
      const handleBox = await handle.boundingBox();
      expect(handleBox).not.toBeNull();
      const session = await page.context().newCDPSession(page);
      const start = { x: handleBox!.x + handleBox!.width / 2, y: handleBox!.y + handleBox!.height / 2 };
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [{ x: start.x, y: start.y + 48 }],
      });
      await expect(editor).toHaveAttribute('data-sheet-dragging', 'true');
      await startDialogMotionCapture(page);
      await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      const returnFrames = await stopDialogMotionCapture(page, 'resting');
      const returnDuration = expectMeasuredDialogMotion(returnFrames, 'resting');
      expectPresentationMotion(returnFrames, 'sheet');
      console.info(`[dialog-motion] sheet return ${returnDuration.toFixed(1)}ms`);
      await expect(editor).not.toHaveAttribute('data-sheet-exiting', 'true');
      await session.detach();
    }

    await startDialogMotionCapture(page);
    await editor.getByRole('button', { name: '닫기', exact: true }).click();
    await expect(editor).toBeHidden();
    const exitFrames = await stopDialogMotionCapture(page, 'closed');
    const exitDuration = expectMeasuredDialogMotion(exitFrames, 'closed');
    expectPresentationMotion(exitFrames, viewport.presentation);
    console.info(`[dialog-motion] ${viewport.presentation} exit ${exitDuration.toFixed(1)}ms`);
    await expect(opener).toBeFocused();
  }
});

test('accepts close while a surface is entering', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript((fixture) => {
    localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture));
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');
  const opener = page.getByRole('button', { name: '월 금액 편집' });
  await opener.click();
  const editor = page.getByRole('dialog', { name: '월 자금 계획 편집' });
  const entryStyles = await editor.evaluate((element) => ({
    opacity: element.style.opacity,
    transform: element.style.transform,
    translate: element.style.translate,
  }));
  expect(entryStyles.opacity !== '' || entryStyles.transform !== '' || entryStyles.translate !== '').toBe(true);
  await editor.getByRole('button', { name: '닫기', exact: true }).evaluate((button) => button.click());
  await expect(editor).toBeHidden();
  await expect(opener).toBeFocused();
});

test('keeps an open editor stable across 767/768px and viewport-height changes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((fixture) => {
    localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture));
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');
  await page.getByRole('button', { name: '월 금액 편집' }).click();
  const editor = page.getByRole('dialog', { name: '월 자금 계획 편집' });
  await expectDialogMotionSettled(editor);
  const field = editor.getByLabel('월평균 생활비');
  await field.fill('1100000');

  for (const viewport of [
    { width: 767, height: 600, presentation: 'sheet' },
    { width: 768, height: 1024, presentation: 'modal' },
    { width: 767, height: 568, presentation: 'sheet' },
  ]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await expect(editor).toHaveAttribute('data-presentation', viewport.presentation);
    await expectDialogMotionSettled(editor);
    await expect(field).toHaveValue('1,100,000');
    await expect(field).toBeFocused();
    const box = await editor.boundingBox();
    expect(box).not.toBeNull();
    if (viewport.presentation === 'sheet') {
      expect(box!.height).toBeLessThanOrEqual(viewport.height * 0.88 + 1);
      expect(box!.y + box!.height).toBeCloseTo(viewport.height, 0);
    } else {
      expect(box!.x + box!.width / 2).toBeCloseTo(viewport.width / 2, 0);
      expect(box!.y + box!.height / 2).toBeCloseTo(viewport.height / 2, 0);
    }
    expect(await page.locator('html').evaluate((html) => html.scrollWidth <= innerWidth)).toBe(true);
  }
  await field.fill('1000000');
  await page.keyboard.press('Escape');
  await expect(editor).toBeHidden();
});

test.describe('sheet touch gesture arbitration', () => {
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('separates actual touch scrolling, controls, and fresh body-space dismissal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await page.addInitScript((fixture) => {
    localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture));
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');

  const opener = page.getByRole('button', { name: '월 금액 편집' });
  await opener.click();
  const editor = page.getByRole('dialog', { name: '월 자금 계획 편집' });
  await expect.poll(() => editor.evaluate((element) => {
    const transform = getComputedStyle(element).transform;
    return transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42;
  })).toBeCloseTo(0, 0);
  const body = editor.locator('[data-surface-body]');
  const session = await page.context().newCDPSession(page);
  const input = editor.getByRole('textbox').first();
  const inputBox = await input.boundingBox();
  expect(inputBox).not.toBeNull();

  await dispatchTouchDrag(session, { x: inputBox!.x + inputBox!.width / 2, y: inputBox!.y + inputBox!.height / 2 }, 96);
  await expect(editor).toBeVisible();
  await expect(editor).not.toHaveAttribute('data-sheet-exiting', 'true');

  const maximumScroll = await body.evaluate((element) => element.scrollHeight - element.clientHeight);
  expect(maximumScroll).toBeGreaterThan(40);
  const bodyBox = await body.boundingBox();
  expect(bodyBox).not.toBeNull();
  const bodyGutter = { x: bodyBox!.x + 8, y: bodyBox!.y + bodyBox!.height / 2 };
  await dispatchTouchDrag(session, bodyGutter, -112);
  await expect.poll(() => body.evaluate((element) => element.scrollTop)).toBeGreaterThan(40);
  await expect(editor).toBeVisible();
  await expect(editor).not.toHaveAttribute('data-sheet-exiting', 'true');

  await dispatchTouchDrag(session, bodyGutter, 112);
  await expect.poll(() => body.evaluate((element) => element.scrollTop)).toBe(0);
  await expect(editor).toBeVisible();
  await expect(editor).not.toHaveAttribute('data-sheet-exiting', 'true');

  await dispatchTouchDrag(session, bodyGutter, 152);
  await expect(editor).toHaveAttribute('data-sheet-exiting', 'true');
  await expect(editor).toBeHidden();
  await expect(opener).toBeFocused();
});

test('a canceled touch returns the sheet, and both visual handle ends can dismiss it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await page.addInitScript((fixture) => {
    localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture));
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');
  const opener = page.getByRole('button', { name: '월 금액 편집' });
  const session = await page.context().newCDPSession(page);

  for (const end of ['left', 'right'] as const) {
    await opener.click();
    const editor = page.getByRole('dialog', { name: '월 자금 계획 편집' });
    await expectDialogMotionSettled(editor);
    const handle = editor.locator('[data-sheet-drag-handle]');
    const grip = await handle.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const width = Number.parseFloat(getComputedStyle(element, '::before').width);
      return { left: rect.left + (rect.width - width) / 2, top: rect.top + rect.height / 2, width };
    });
    expect(grip.width).toBeGreaterThanOrEqual(72);
    const start = {
      x: end === 'left' ? grip.left + 2 : grip.left + grip.width - 2,
      y: grip.top,
    };
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ x: start.x, y: start.y + 48 }],
    });
    await expect(editor).toHaveAttribute('data-sheet-dragging', 'true');
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await expect.poll(() => editor.evaluate((element) => element.style.transform)).toBe('');
    await expect(editor).not.toHaveAttribute('data-sheet-exiting', 'true');

    const freshHandleBox = await handle.boundingBox();
    expect(freshHandleBox).not.toBeNull();
    const dismissPoint = { x: start.x, y: freshHandleBox!.y + freshHandleBox!.height / 2 };
    await dispatchTouchDrag(session, dismissPoint, 152);
    await expect(editor).toBeHidden();
    await expect(opener).toBeFocused();
  }
  await session.detach();
});

test('a new touch during return animation cancels recovery and can dismiss the sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await page.addInitScript((fixture) => {
    localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture));
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');
  const opener = page.getByRole('button', { name: '월 금액 편집' });
  await opener.click();
  const editor = page.getByRole('dialog', { name: '월 자금 계획 편집' });
  await expectDialogMotionSettled(editor);
  const handle = editor.locator('[data-sheet-drag-handle]');
  const session = await page.context().newCDPSession(page);
  const handleBox = await handle.boundingBox();
  expect(handleBox).not.toBeNull();
  const firstStart = { x: handleBox!.x + handleBox!.width / 2, y: handleBox!.y + handleBox!.height / 2 };
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [firstStart] });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove', touchPoints: [{ x: firstStart.x, y: firstStart.y + 48 }],
  });
  await expect(editor).toHaveAttribute('data-sheet-dragging', 'true');
  await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await expect.poll(() => editor.evaluate((element) => {
    const style = getComputedStyle(element);
    const transform = new DOMMatrixReadOnly(style.transform === 'none' ? undefined : style.transform);
    const parts = style.translate.trim().split(/[\s,]+/);
    return transform.m42 + (style.translate === 'none' || parts.length < 2 ? 0 : Number.parseFloat(parts[1]!) || 0);
  })).toBeLessThan(47);

  const returningHandle = await handle.boundingBox();
  expect(returningHandle).not.toBeNull();
  const retry = { x: returningHandle!.x + returningHandle!.width / 2, y: returningHandle!.y + returningHandle!.height / 2 };
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [retry] });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove', touchPoints: [{ x: retry.x, y: retry.y + 152 }],
  });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(editor).toBeHidden();
  await expect(opener).toBeFocused();
  await session.detach();
});
});

test('saves a dirty expense assistant draft before animating a drag dismissal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((fixture) => {
    localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture));
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');

  const trigger = page.getByRole('button', { name: /지출 계산 도우미/ });
  await trigger.click();
  const sheet = page.getByRole('dialog', { name: '지출 계산 도우미' });
  await expectDialogMotionSettled(sheet);
  await sheet.getByLabel('월세 금액').fill('500000');
  await sheet.evaluate(element => {
    const browser = window as Window & { __sheetExitObserved?: boolean };
    browser.__sheetExitObserved = false;
    const observer = new MutationObserver(records => {
      if (records.some(record => record.attributeName === 'data-sheet-exiting' && record.oldValue === null)) {
        browser.__sheetExitObserved = true;
        observer.disconnect();
      }
    });
    observer.observe(element, { attributes: true, attributeFilter: ['data-sheet-exiting'], attributeOldValue: true });
  });
  const handle = sheet.locator('[data-sheet-drag-handle]');
  const box = await handle.boundingBox();
  expect(box).not.toBeNull();
  const session = await page.context().newCDPSession(page);
  await dispatchTouchDrag(session, { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 }, 120);

  await expect(sheet).not.toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as Window & { __sheetExitObserved?: boolean }).__sheetExitObserved)).toBe(true);
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('isf-workspace-v5')!).main.expenseAssistant.draft.answers.rent))
    .toEqual({ amountWon: 500_000, period: 'month' });
  await session.detach();
});

test('keeps dirty expense answers visible when saving a drag dismissal fails', async ({ page }) => {
  const expenseIds = ['rent', 'housingInterest', 'maintenance', 'insurance', 'telecom', 'subscriptions', 'utilities',
    'food', 'transport', 'occasions', 'leisure', 'otherHousing', 'otherLiving'];
  const initialAssistant = {
    schemaVersion: 1,
    draft: { answers: Object.fromEntries(expenseIds.map(id => [id, null])), step: 'rent', updatedAt: 1 },
    lastApplied: null,
  };
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(({ fixture, assistant }) => {
    localStorage.setItem('isf-workspace-v5', JSON.stringify({ ...fixture, main: { ...fixture.main, expenseAssistant: assistant } }));
  }, { fixture: appliedWorkspaceV5, assistant: initialAssistant });
  await page.goto('apps/main/');

  const trigger = page.getByRole('button', { name: /지출 계산 도우미/ });
  await trigger.click();
  const sheet = page.getByRole('dialog', { name: '지출 계산 도우미' });
  await expectDialogMotionSettled(sheet);
  await sheet.getByLabel('월세 금액').fill('500000');
  await page.evaluate(() => {
    const workspace = JSON.parse(localStorage.getItem('isf-workspace-v5')!);
    workspace.main.expenseAssistant.draft.answers.rent = { amountWon: 1, period: 'month' };
    workspace.main.expenseAssistant.draft.updatedAt = 2;
    localStorage.setItem('isf-workspace-v5', JSON.stringify(workspace));
  });
  const handle = sheet.locator('[data-sheet-drag-handle]');
  const box = await handle.boundingBox();
  expect(box).not.toBeNull();
  const session = await page.context().newCDPSession(page);
  await dispatchTouchDrag(session, { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 }, 120);

  await expect(sheet.getByRole('alert')).toContainText('다른 곳에서 지출 내역이 변경되었습니다');
  await expect(sheet).not.toHaveAttribute('data-sheet-exiting', 'true');
  await expect(sheet.getByLabel('월세 금액')).toHaveValue('500,000');
  await expect(sheet).toBeVisible();
  await session.detach();
});

test('confirms a dirty remaining allocation before animating a drag dismissal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((fixture) => {
    localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture));
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');

  const trigger = page.getByRole('button', { name: /남는 돈 분배 도우미/ });
  await trigger.click();
  const sheet = page.getByRole('dialog', { name: '남는 돈 분배' });
  await expectDialogMotionSettled(sheet);
  await sheet.getByRole('button', { name: '저축에 전부' }).click();
  const confirmPromise = page.waitForEvent('dialog');
  const handle = sheet.locator('[data-sheet-drag-handle]');
  const box = await handle.boundingBox();
  expect(box).not.toBeNull();
  const session = await page.context().newCDPSession(page);
  const start = { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove', touchPoints: [{ x: start.x, y: start.y + 120 }],
  });
  const releasePromise = session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const confirm = await confirmPromise;
  await confirm.accept();
  await releasePromise;

  await expect(sheet).toHaveAttribute('data-sheet-exiting', 'true');
  await expect(sheet).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await session.detach();
});

test('a fresh button click after a short cancelled drag is not swallowed', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await page.addInitScript((fixture) => {
    localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture));
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');
  await page.getByRole('button', { name: '월 금액 편집' }).click();

  const editor = page.getByRole('dialog', { name: '월 자금 계획 편집' });
  await expectDialogMotionSettled(editor);
  const handle = editor.locator('[data-sheet-drag-handle]');
  const handleBox = await handle.boundingBox();
  expect(handleBox).not.toBeNull();
  const start = { x: handleBox!.x + handleBox!.width / 2, y: handleBox!.y + handleBox!.height / 2 };
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove', touchPoints: [{ x: start.x, y: start.y + 16 }],
  });
  await expect(editor).toHaveAttribute('data-sheet-dragging', 'true');
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

  await editor.getByRole('button', { name: '닫기', exact: true }).click({ force: true });
  await expect(editor).toBeHidden();
  await session.detach();
});

test('returns a short mobile cashflow editor drag without more than 4px overshoot', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((fixture) => {
    localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture));
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');
  const opener = page.getByRole('button', { name: '월 금액 편집' });
  await opener.click();
  const editor = page.getByRole('dialog', { name: '월 자금 계획 편집' });
  await expectDialogMotionSettled(editor);
  const handle = editor.locator('[data-sheet-drag-handle]');
  expect((await handle.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect.poll(async () => {
    const box = await editor.boundingBox();
    return box === null ? Infinity : Math.abs(box.y + box.height - 844);
  }).toBeLessThan(0.5);
  const restingTop = (await editor.boundingBox())!.y;
  const handleBox = await handle.boundingBox();
  expect(handleBox).not.toBeNull();
  const session = await page.context().newCDPSession(page);
  const start = { x: handleBox!.x + handleBox!.width / 2, y: handleBox!.y + handleBox!.height / 2 };
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove', touchPoints: [{ x: start.x, y: start.y + 16 }],
  });
  await expect(editor).toHaveCSS('opacity', '1');
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

  expect(await editor.getAttribute('data-sheet-exiting')).toBeNull();
  const positions = await page.evaluate(async () => {
    const sheet = document.querySelector<HTMLElement>('dialog[data-presentation="sheet"]');
    const samples: number[] = [];
    for (let frame = 0; frame < 24 && sheet?.isConnected; frame += 1) {
      samples.push(sheet.getBoundingClientRect().top);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    return samples;
  });

  expect(positions.length).toBeGreaterThan(10);
  expect(Math.min(...positions)).toBeGreaterThanOrEqual(restingTop - 4);
  expect(Math.max(...positions)).toBeLessThanOrEqual(restingTop + 20);
  expect(Math.abs(positions.at(-1)! - restingTop)).toBeLessThanOrEqual(1);
  await expect(editor).toBeVisible();
  await expect(editor).toHaveCSS('opacity', '1');
  await session.detach();
});

test('dashboard deficit shows all allocations and the income threshold after editing', async ({ page }, testInfo) => {
  await page.addInitScript(fixture => localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture)), appliedWorkspaceV5);
  await page.goto('apps/main/');
  await page.getByRole('button', { name: '월 금액 편집' }).click();
  await page.getByLabel('월 투자액').fill('1500000');
  await expect(page.getByText('저장하지 않은 변경사항이 있습니다.')).toBeVisible();
  await page.getByRole('button', { name: '적용' }).click();
  await expect(page.getByRole('img', { name: /월수입/ })).toHaveAccessibleName(/투자 47%.*40만 원 초과/);
  await expect(page.locator('[data-segment="remaining"]')).toHaveCSS('width', '0px');
  await expect(page.getByText('기준선: 월수입 100%')).toBeVisible();
  await expect(page.locator('.cashflow-metric[data-deficit="true"]')).toContainText('-40만 원');
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.locator('.cashflow-allocation__chart').evaluate(element => {
      const chart = element.getBoundingClientRect();
      const last = element.querySelector('[data-segment="investment"]')!.getBoundingClientRect();
      return Math.abs(chart.right - last.right) < 1 && document.documentElement.scrollWidth <= innerWidth;
    })).toBe(true);
    await page.screenshot({ fullPage: true, path: testInfo.outputPath(`main-deficit-${width}.png`) });
  }
});

test('월 자금 계획 편집은 편집 중인 금액의 빠른 조정만 표시한다', async ({ page }) => {
  await page.addInitScript((fixture) => {
    localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture));
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');
  await page.getByRole('button', { name: '월 금액 편집' }).click();

  const editor = page.locator('[aria-labelledby="cashflow-editor-title"]');
  const fields = editor.locator('.money-field');
  await fields.nth(0).getByRole('textbox').focus();
  await expect(fields.nth(0).locator('.money-field__adjustments')).toBeVisible();
  await expect(fields.nth(1).locator('.money-field__adjustments')).toBeHidden();

  await fields.nth(0).getByRole('button', { name: '+10만' }).focus();
  await expect(fields.nth(0).locator('.money-field__adjustments')).toBeVisible();

  await fields.nth(1).getByRole('textbox').focus();
  await expect(fields.nth(0).locator('.money-field__adjustments')).toBeHidden();
  await expect(fields.nth(1).locator('.money-field__adjustments')).toBeVisible();
});

test('금액 칸에 초점이 있어도 모바일 편집 시트를 한 번에 닫고 행 높이를 유지한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript((fixture) => {
    localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture));
  }, appliedWorkspaceV5);
  await page.goto('apps/main/');
  await page.getByRole('button', { name: '월 금액 편집' }).click();
  const sheet = page.getByRole('dialog', { name: '월 자금 계획 편집' });
  await expectDialogMotionSettled(sheet);
  const rows = await sheet.locator('.money-field').evaluateAll(fields => fields.map(field => field.getBoundingClientRect().height));
  expect(Math.max(...rows)).toBeLessThanOrEqual(69);
  // Amounts under 1억 원 read at a glance, so no reading repeats them; the label centers beside its input.
  const income = sheet.getByLabel('월 실수령액');
  await expect(income).toHaveAccessibleDescription('');
  await expect(sheet.locator('.money-field__reading').first()).toBeEmpty();
  const [labelBox, inputBox] = [(await sheet.locator('.money-field > label').first().boundingBox())!, (await income.boundingBox())!];
  expect(Math.abs((labelBox.y + labelBox.height / 2) - (inputBox.y + inputBox.height / 2))).toBeLessThanOrEqual(2);

  await sheet.getByLabel('월 투자액').focus();
  const close = sheet.getByRole('button', { name: '닫기', exact: true });
  const box = (await close.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect((await close.boundingBox())!.y).toBeCloseTo(box.y, 0);
  await page.mouse.up();
  await expect(sheet).not.toBeVisible();
});

for (const width of [390, 767, 768, 1280]) {
  test(`saving and investment amounts open their editor field at ${width}px`, async ({page}) => {
    const height = width === 768 ? 1024 : width === 1280 ? 900 : 844;
    await page.setViewportSize({width, height});
    await page.addInitScript(fixture => localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture)), appliedWorkspaceV5);
    await page.goto('apps/main/');
    const original = await page.evaluate(() => localStorage.getItem('isf-workspace-v5'));
    for (const label of ['월 저축액', '월 투자액']) {
      const opener = page.getByRole('button', {name: new RegExp('^' + label.replace('액', '') + ' 금액 편집')});
      expect((await opener.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await opener.focus();
      await page.keyboard.press('Enter');
      const input = page.getByLabel(label, {exact: true});
      await expect(input).toBeFocused();
      const field = page.locator('.money-field').filter({has: input});
      await expect(field.getByRole('button', {name: '+10만', exact: true})).toBeVisible();
      const bounds = await input.boundingBox();
      expect(bounds!.y).toBeGreaterThanOrEqual(0);
      await expect.poll(async () => {
        const visibleBounds = await input.boundingBox();
        return visibleBounds!.y + visibleBounds!.height;
      }).toBeLessThanOrEqual(height);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(await page.evaluate(() => localStorage.getItem('isf-workspace-v5'))).toBe(original);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog', {name: '월 자금 계획 편집'})).toBeHidden();
      await expect(opener).toBeFocused();
    }
    // General editing still starts at the usual close control, not the last shortcut.
    await page.getByRole('button', {name: '월 금액 편집', exact: true}).click();
    await expect(page.getByRole('button', {name: '닫기'})).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', {name: '월 자금 계획 편집'})).toBeHidden();
    await page.getByRole('button', {name: /^월 저축 금액 편집/}).click();
    await page.getByLabel('월 저축액', {exact: true}).fill('400000');
    await page.getByLabel('월 투자액', {exact: true}).focus();
    await expect(page.getByLabel('월 투자액', {exact: true})).toBeFocused();
    await expect(page.getByLabel('월 저축액', {exact: true})).toHaveValue('400,000');
    await page.getByRole('button', {name: '적용', exact: true}).click();
    await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('isf-workspace-v5')!).main.applied.monthlySavingWon)).toBe(400000);
  });
}

for (const width of [390, 768, 1280]) {
  test(`Main allocation and visible next step at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript(fixture => localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture)), appliedWorkspaceV5);
    await page.goto('apps/main/');
    const entry = page.locator('.main-journey-entry');
    await expect(entry).toHaveAttribute('data-revealed', 'true');
    await expect(entry.getByRole('heading', { name: '이 계획을 계속하면?' })).toBeVisible();
    await expect(page.locator('[data-visual-ratio]')).toHaveText('16%');
    await expect(page.locator('[data-visual-split]')).toHaveText('60 : 40');
    await expect(page.getByRole('region', { name: '월 자금 구성 요약' })).not.toContainText('320만 원');
    await expect(page.locator('.allocation-details')).toHaveCount(0);
    await page.screenshot({ fullPage: true, path: testInfo.outputPath(`main-allocation-${width}.png`) });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => page.evaluate(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 4)).toBe(true);
    await expect(page).toHaveURL(/apps\/main\/$/);
    const next = page.getByRole('button', { name: '미래 성장 보기' });
    await expect(next).toBeInViewport();
    await expect.poll(() => next.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      const dock = document.querySelector('.main-dashboard__edit-dock')!.getBoundingClientRect();
      const summary = document.querySelector('.main-dashboard__summary')!.getBoundingClientRect();
      return bounds.height >= 44 && bounds.top >= summary.bottom && (innerWidth >= 768 || bounds.bottom <= dock.top) && document.documentElement.scrollWidth <= innerWidth;
    })).toBe(true);
    await expect.poll(() => entry.evaluate(element => getComputedStyle(element.firstElementChild!).opacity)).toBe('1');
    await page.mouse.move(0, 0);
    await page.screenshot({ fullPage: true, path: testInfo.outputPath(`main-discovered-${width}.png`) });
    await next.click();
    await expect(page).toHaveURL(/apps\/simulation\/$/);
  });
}

test('Main bottom entry is reachable by Tab with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(fixture => localStorage.setItem('isf-workspace-v5', JSON.stringify(fixture)), appliedWorkspaceV5);
  await page.goto('apps/main/');
  await page.getByRole('button', { name: '월 금액 편집' }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: '미래 성장 보기' })).toBeFocused();
  await expect(page.locator('.main-journey-entry')).toHaveAttribute('data-revealed', 'true');
  await expect(page.getByRole('button', { name: '미래 성장 보기' })).toBeInViewport();
});
