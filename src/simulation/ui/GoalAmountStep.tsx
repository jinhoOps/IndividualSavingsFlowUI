import { useContext, useEffect, useRef, useState } from 'react';
import {
  AccountDraftContext,
  useAccountRecovery,
  useInitialRecovery,
} from '../../auth/AccountDraftContext';
import { Button } from '../../components/common/Button';
import { parseWonText } from '../../core/domain/moneyInput';
import { Notice } from '../../components/common/Notice';
import { Surface } from '../../components/common/Surface';

interface GoalRecoveryDraft {
  rawAmount: string;
}

function parseGoalRecoveryDraft(value: unknown): GoalRecoveryDraft | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const draft = value as Record<string, unknown>;
  return typeof draft.rawAmount === 'string' ? { rawAmount: draft.rawAmount } : null;
}

export function GoalAmountStep({
  initialInvestmentWon,
  onContinue,
  completesOnSubmit = false,
  submissionState = 'idle',
}: {
  initialInvestmentWon: number;
  onContinue(targetAmountWon: number): void;
  completesOnSubmit?: boolean;
  submissionState?: 'idle' | 'saving' | 'error';
}) {
  const session = useContext(AccountDraftContext);
  const recovered = useInitialRecovery('simulation-onboarding-goal', parseGoalRecoveryDraft);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [rawAmount, setRawAmount] = useState(() => recovered?.rawAmount ?? '');
  const [dirty, setDirty] = useState(false);
  const targetAmountWon = parseWonText(rawAmount) ?? Number.NaN;
  const acceptedFormat = !Number.isNaN(targetAmountWon);
  const validAmount = acceptedFormat && targetAmountWon > initialInvestmentWon;
  const showFormatError = rawAmount.length > 0 && !acceptedFormat;
  const showRangeError = rawAmount.length > 0 && acceptedFormat && !validAmount;
  const showError = showFormatError || showRangeError;

  useAccountRecovery('simulation-onboarding-goal', { rawAmount }, dirty, dirty);

  useEffect(() => headingRef.current?.focus(), []);

  return (
    <Surface as="section" className="simulation-onboarding-step" aria-labelledby="goal-amount-title">
      <p className="simulation-eyebrow">다음 목표</p>
      <h1 id="goal-amount-title" ref={headingRef} tabIndex={-1}>
        다음에는 얼마를 모으고 싶나요?
      </h1>
      <form onSubmit={(event) => {
        event.preventDefault();
        if (validAmount) {
          session?.recordRecoveryDraft('simulation-onboarding-goal', null);
          setDirty(false);
          onContinue(targetAmountWon);
        }
      }}>
        <label htmlFor="goal-amount">목표 금액</label>
        <input
          id="goal-amount"
          type="text"
          inputMode="numeric"
          value={rawAmount}
          aria-invalid={showError}
          aria-describedby={showError ? 'goal-amount-error' : undefined}
          onChange={(event) => {
            setRawAmount(event.target.value);
            setDirty(true);
          }}
        />
        {showError ? (
          <p id="goal-amount-error" role="alert">
            {showFormatError
              ? '금액으로 읽을 수 없어요. 예: 120,000,000 또는 1억 2,000만'
              : '현재 모아둔 투자금보다 큰 금액을 입력해주세요.'}
          </p>
        ) : null}
        {submissionState === 'error' ? (
          <Notice tone="error">
            목표를 저장하지 못했어요. 다시 시도해주세요.
          </Notice>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          pending={submissionState === 'saving'}
          pendingLabel={completesOnSubmit ? '저장 중' : undefined}
          disabled={submissionState !== 'saving' && !validAmount}
        >
          {goalSubmitLabel(completesOnSubmit, submissionState)}
        </Button>
      </form>
    </Surface>
  );
}

function goalSubmitLabel(
  completesOnSubmit: boolean,
  submissionState: 'idle' | 'saving' | 'error',
): string {
  if (!completesOnSubmit) return '다음';
  if (submissionState === 'error') return '다시 시도';
  return '결과 보기';
}
