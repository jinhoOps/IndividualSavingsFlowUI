import { formatWonReading } from '../../core/domain/moneyInput';

/** Below this the digits already read at a glance, so the reading would only repeat them. */
const MONEY_READING_MIN_WON = 100_000_000;

/** Reads amounts of 1억 원 or more. The element stays so that its input's description reference never dangles. */
export function MoneyReading({ id, valueWon, className = '' }: { id: string; valueWon: number; className?: string }) {
  return <p className={`money-reading ${className}`.trim()} id={id}>{valueWon >= MONEY_READING_MIN_WON ? formatWonReading(valueWon) : null}</p>;
}
