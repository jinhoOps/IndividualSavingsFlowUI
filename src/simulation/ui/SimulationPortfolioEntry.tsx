import type { MouseEvent } from 'react';
import { ButtonLink } from '../../components/common/Button';
import { appPath } from '../../journey/routes';
import { isPortfolioSamplePreset, portfolioSampleHref } from '../../journey/portfolioSampleIntent';

export function SimulationPortfolioEntry({ expectedAnnualReturnPercent, onNavigate }: {
  expectedAnnualReturnPercent: number;
  onNavigate?(event: MouseEvent<HTMLAnchorElement>): void;
}) {
  const hasPreset = isPortfolioSamplePreset(expectedAnnualReturnPercent);
  return (
    <section className="simulation-portfolio-entry" data-revealed="true"
      aria-labelledby="simulation-portfolio-entry-title">
      <div className="simulation-portfolio-entry__content">
        <h2 id="simulation-portfolio-entry-title">
          {hasPreset
            ? `연 ${expectedAnnualReturnPercent}%를 가정했다면, 이 구성부터 볼까요?`
            : '투자 구성을 살펴볼까요?'}
        </h2>
        <ButtonLink variant="secondary" onClick={onNavigate}
          href={hasPreset ? portfolioSampleHref(expectedAnnualReturnPercent) : appPath('portfolio')}
        >포트폴리오 샘플 보기</ButtonLink>
      </div>
    </section>
  );
}
