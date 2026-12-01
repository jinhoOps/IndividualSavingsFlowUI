import { Button } from './Button';

export function SegmentedControl<Value extends string>({
  label,
  value,
  options,
  disabled = false,
  className = '',
  onChange,
}: {
  label: string;
  /** null when no listed option matches the current value. */
  value: Value | null;
  options: readonly { value: Value; label: string; ariaLabel?: string }[];
  disabled?: boolean;
  className?: string;
  onChange(value: Value): void;
}) {
  return <div className={`ui-segmented-control ${className}`.trim()} role="group" aria-label={label}>
    {options.map(option => <Button key={option.value} type="button" variant="quiet"
      aria-label={option.ariaLabel} aria-pressed={value === option.value} disabled={disabled}
      onClick={() => onChange(option.value)}
    >{option.label}</Button>)}
  </div>;
}
