import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, expect, it } from 'vitest';
import { SimulationPortfolioEntry } from '../../../src/simulation/ui/SimulationPortfolioEntry';

afterEach(cleanup);

it.each([
  [9, '연 9%를 가정했다면, 이 구성부터 볼까요?', '/apps/portfolio/?samplePreset=9'],
  [7.3, '투자 구성을 살펴볼까요?', '/apps/portfolio/'],
])('is visible on mount for a %s% assumption', (rate, heading, href) => {
  const { container } = render(<SimulationPortfolioEntry expectedAnnualReturnPercent={rate} />);
  expect(container.querySelector('.simulation-portfolio-entry')).toHaveAttribute('data-revealed', 'true');
  expect(container.querySelector('.sr-only')).toBeNull();
  expect(screen.getByRole('heading', { name: heading })).toBeVisible();
  expect(screen.getByRole('link', { name: '포트폴리오 샘플 보기' })).toHaveAttribute('href', href);
});
