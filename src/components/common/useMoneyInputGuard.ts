import { useId, useState, type ChangeEvent, type ClipboardEvent } from 'react';
import {
  completeMoneyEdit,
  editMoney,
  type MoneyInputOptions,
  type NormalizedMoneyEdit,
} from '../../core/domain/moneyInput';

export const MONEY_INPUT_NOTICE = '금액으로 읽을 수 없어 이전 값을 그대로 뒀어요. 예: 3,500,000 또는 350만';

interface MoneyInputGuardField {
  displayValue: string;
  options?: MoneyInputOptions;
  accept(edit: NormalizedMoneyEdit): void;
  reject?(): void;
}

/**
 * Reads typed and pasted amounts exactly, or keeps the previous amount and explains why.
 * One guard can serve several fields of a screen through `key`.
 */
export function useMoneyInputGuard() {
  const id = useId();
  const [rejected, setRejected] = useState<{ key: string; displayValue: string } | null>(null);
  const noticeId = (key: string) => `${id}-${key}-money-notice`;

  function settle(key: string, field: MoneyInputGuardField, edit: NormalizedMoneyEdit | null): boolean {
    setRejected(edit === null ? { key, displayValue: field.displayValue } : null);
    if (edit === null) field.reject?.();
    else field.accept(edit);
    return edit !== null;
  }

  return {
    noticeId,
    /** The notice disappears as soon as the amount changes by any other means. */
    notice: (key: string, displayValue: string): string | null =>
      rejected?.key === key && rejected.displayValue === displayValue ? MONEY_INPUT_NOTICE : null,
    bind: (key: string, field: MoneyInputGuardField) => ({
      onChange(event: ChangeEvent<HTMLInputElement>) {
        const input = event.currentTarget;
        const raw = input.value;
        const caret = input.selectionStart ?? raw.length;
        if (settle(key, field, editMoney(raw, field.displayValue, caret, field.options))) return;
        const restored = Math.max(0, caret - Math.max(0, raw.length - field.displayValue.length));
        requestAnimationFrame(() => {
          if (document.activeElement === input) input.setSelectionRange(restored, restored);
        });
      },
      onPaste(event: ClipboardEvent<HTMLInputElement>) {
        const text = event.clipboardData.getData('text');
        // Bare digits may be inserted into the existing amount; the change handler reads the result.
        if (/^[\d,]*$/.test(text.trim())) return;
        event.preventDefault();
        // A signed, spaced, or unit amount is complete by itself, so it replaces the field.
        settle(key, field, completeMoneyEdit(text, field.options));
      },
    }),
  };
}
