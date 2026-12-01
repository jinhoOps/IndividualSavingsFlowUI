import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AccountDraftContext,
  useAccountRecovery,
  useInitialRecovery,
} from '../../auth/AccountDraftContext';
import { FieldError } from '../../components/common/FieldError';
import { MoneyAdjustments } from '../../components/common/MoneyAdjustments';
import { Button } from '../../components/common/Button';
import { MoneyReading } from '../../components/common/MoneyReading';
import { Surface } from '../../components/common/Surface';
import { useMoneyInputGuard } from '../../components/common/useMoneyInputGuard';
import { adjustWon, formatWonInput, parseWonInput } from '../../core/domain/moneyInput';

const principalAdjustments = [
  { label: '-1000만', deltaWon: -10_000_000 },
  { label: '-100만', deltaWon: -1_000_000 },
  { label: '+100만', deltaWon: 1_000_000 },
  { label: '+1000만', deltaWon: 10_000_000 },
] as const;

function adjustPrincipal(rawAmount: string, deltaWon: number): string {
  return formatWonInput(adjustWon(parseWonInput(rawAmount), deltaWon), { zeroDisplay: 'zero' });
}

interface PrincipalRecoveryDraft {
  hasPrincipal: boolean;
  rawAmount: string;
}

function parsePrincipalRecoveryDraft(value: unknown): PrincipalRecoveryDraft | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const draft = value as Record<string, unknown>;
  if (typeof draft.hasPrincipal !== 'boolean' || typeof draft.rawAmount !== 'string') return null;
  return { hasPrincipal: draft.hasPrincipal, rawAmount: draft.rawAmount };
}

export function StartingPrincipalStep({
  onContinue,
}: {
  onContinue(initialInvestmentWon: number): void;
}) {
  const session = useContext(AccountDraftContext);
  const recovered = useInitialRecovery(
    'simulation-onboarding-principal',
    parsePrincipalRecoveryDraft,
  );
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingCaretRef = useRef<number | null>(null);
  const [hasPrincipal, setHasPrincipal] = useState(() => recovered?.hasPrincipal ?? false);
  const [rawAmount, setRawAmount] = useState(() => recovered?.rawAmount ?? '');
  const [dirty, setDirty] = useState(false);
  const amount = parseWonInput(rawAmount);
  const validAmount = Number.isSafeInteger(amount) && amount > 0;
  const guard = useMoneyInputGuard();
  const notice = guard.notice('principal', rawAmount);

  useAccountRecovery(
    'simulation-onboarding-principal',
    { hasPrincipal, rawAmount },
    dirty,
    dirty,
  );

  useEffect(() => headingRef.current?.focus(), []);
  useLayoutEffect(() => {
    if (pendingCaretRef.current === null || inputRef.current === null) return;
    inputRef.current.setSelectionRange(pendingCaretRef.current, pendingCaretRef.current);
    pendingCaretRef.current = null;
  });

  return (
    <Surface as="section" className="simulation-onboarding-step" aria-labelledby="principal-title">
      <p className="simulation-eyebrow">시작 자산</p>
      <h1 id="principal-title" ref={headingRef} tabIndex={-1}>
        지금 모아둔 투자금이 있나요?
      </h1>
      {!hasPrincipal ? (
        <div className="simulation-prompt__actions">
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              setHasPrincipal(true);
              setDirty(true);
            }}
          >
            있어요
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              session?.recordRecoveryDraft('simulation-onboarding-principal', null);
              setDirty(false);
              onContinue(0);
            }}
          >
            없어요
          </Button>
        </div>
      ) : (
        <form onSubmit={(event) => {
          event.preventDefault();
          if (validAmount) {
            session?.recordRecoveryDraft('simulation-onboarding-principal', null);
            setDirty(false);
            onContinue(amount);
          }
        }}>
          <label htmlFor="initial-investment">현재 모아둔 투자금</label>
          <input
            ref={inputRef}
            id="initial-investment"
            type="text"
            inputMode="numeric"
            value={rawAmount}
            aria-invalid={rawAmount.length > 0 && !validAmount}
            aria-describedby={notice ? `${guard.noticeId('principal')} principal-reading` : 'principal-reading'}
            {...guard.bind('principal', {
              displayValue: rawAmount,
              options: { zeroDisplay: 'zero' },
              accept: (edit) => {
                pendingCaretRef.current = edit.caret;
                setRawAmount(edit.displayValue);
                setDirty(true);
              },
            })}
          />
          <MoneyReading id="principal-reading" valueWon={amount} />
          {notice ? <FieldError id={guard.noticeId('principal')}>{notice}</FieldError> : null}
          <MoneyAdjustments className="simulation-principal-adjustments" label="현재 모아둔 투자금 빠른 조정"
            adjustments={principalAdjustments} onAdjust={(deltaWon) => {
              setRawAmount((value) => adjustPrincipal(value, deltaWon));
              setDirty(true);
            }} />
          <Button type="submit" variant="primary" disabled={!validAmount}>
            다음
          </Button>
        </form>
      )}
    </Surface>
  );
}
