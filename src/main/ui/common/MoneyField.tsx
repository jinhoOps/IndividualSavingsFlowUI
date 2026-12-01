import { useLayoutEffect, useRef, useState } from 'react';
import { adjustWon, formatWonInput } from '../../domain/money';
import { MoneyAdjustments } from '../../../components/common/MoneyAdjustments';
import { MoneyReading } from '../../../components/common/MoneyReading';
import { useMoneyInputGuard } from '../../../components/common/useMoneyInputGuard';

export interface MoneyFieldProps {
  id: string;
  label: string;
  valueWon: number;
  error?: string;
  validationPath?: string;
  disabled?: boolean;
  adjustmentsVisibility?: 'always' | 'focused';
  onChange(valueWon: number): void;
}

export function MoneyField({
  id,
  label,
  valueWon,
  error,
  validationPath,
  disabled = false,
  adjustmentsVisibility = 'always',
  onChange,
}: MoneyFieldProps) {
  const errorId = `${id}-error`;
  const readingId = `${id}-reading`;
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingCaretRef = useRef<number | null>(null);
  const previousValueWonRef = useRef(valueWon);
  const [displayValue, setDisplayValue] = useState(() => formatWonInput(valueWon));
  const guard = useMoneyInputGuard();
  const notice = guard.notice(id, displayValue);

  useLayoutEffect(() => {
    if (previousValueWonRef.current !== valueWon) {
      previousValueWonRef.current = valueWon;
      setDisplayValue(formatWonInput(valueWon));
    }
  }, [valueWon]);

  useLayoutEffect(() => {
    if (pendingCaretRef.current !== null && inputRef.current) {
      inputRef.current.setSelectionRange(pendingCaretRef.current, pendingCaretRef.current);
      pendingCaretRef.current = null;
    }
  });

  return (
    <div className={adjustmentsVisibility === 'focused'
      ? 'money-field money-field--focused-adjustments'
      : 'money-field'}>
      <label className="text-sm font-bold text-slate-700" htmlFor={id}>{label}</label>
      <div className="money-field__input-row">
        <input
          ref={inputRef}
          className={[
            'money-field__input',
            error ? 'money-field__input--invalid' : '',
            disabled ? 'money-field__input--disabled' : '',
          ].filter(Boolean).join(' ')}
          id={id}
          name={id}
          type="text"
          inputMode="numeric"
          value={displayValue}
          data-validation-path={validationPath}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={[error ? errorId : '', notice ? guard.noticeId(id) : '', readingId].filter(Boolean).join(' ')}
          disabled={disabled}
          {...guard.bind(id, {
            displayValue,
            accept: (edit) => {
              pendingCaretRef.current = edit.caret;
              setDisplayValue(edit.displayValue);
              onChange(edit.valueWon);
            },
          })}
        />
        <span className="money-field__unit" aria-hidden="true">원</span>
      </div>
      <MoneyReading id={readingId} valueWon={valueWon} className="money-field__reading" />
      <MoneyAdjustments className="money-field__adjustments" disabled={disabled}
        onAdjust={(deltaWon) => onChange(adjustWon(valueWon, deltaWon))} />
      {notice ? <p className="money-input-notice" id={guard.noticeId(id)} role="alert">{notice}</p> : null}
      {error ? <p className="m-0 text-sm font-bold text-red-700" id={errorId} role="alert">{error}</p> : null}
    </div>
  );
}
