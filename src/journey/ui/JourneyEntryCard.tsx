import { ArrowRight } from 'lucide-react';
import { Button } from '../../components/common/Button';

export interface JourneyEntryCardProps { enabled: boolean; onContinue(): void; }

/** The visible next step below an applied Main plan. */
export function JourneyEntryCard({ enabled, onContinue }: JourneyEntryCardProps) {
  if (!enabled) return null;
  return (
    <section className="main-journey-entry" data-revealed="true" aria-labelledby="journey-entry-title">
      <div className="main-journey-entry__content">
        <h2 id="journey-entry-title">이 계획을 계속하면?</h2>
        <p>매달 모으는 돈이 만드는 미래를 살펴보세요.</p>
        <Button variant="secondary" className="journey-action" type="button" onClick={onContinue}>
          미래 성장 보기 <ArrowRight size={18} aria-hidden="true" />
        </Button>
      </div>
    </section>
  );
}
