import type { InputHTMLAttributes } from 'react';

/** Immediately applied on/off setting. Wrap it in a 44px label row that names it. */
export function Switch({ className = '', onCheckedChange, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'role' | 'onChange'> & {
  checked: boolean;
  onCheckedChange(checked: boolean): void;
}) {
  return <input {...props} className={`ui-switch ${className}`.trim()} type="checkbox" role="switch"
    onChange={event => onCheckedChange(event.target.checked)} />;
}
