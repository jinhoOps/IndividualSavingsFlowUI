import { formatWonReading } from '../../core/domain/moneyInput';

/** Keeps one line reserved so that typing never moves the controls below. */
export function MoneyReading({ id, valueWon, className = '' }: { id: string; valueWon: number; className?: string }) {
  return <p className={`money-reading ${className}`.trim()} id={id}>{formatWonReading(valueWon)}</p>;
}
