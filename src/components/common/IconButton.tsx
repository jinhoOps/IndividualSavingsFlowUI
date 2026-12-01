import { forwardRef, type ButtonHTMLAttributes } from 'react';

/** 44px icon-only action. `label` is its accessible name. */
export const IconButton = forwardRef<HTMLButtonElement, Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> & {
  label: string;
  tone?: 'default' | 'danger';
}>(function IconButton({ label, tone = 'default', className = '', type = 'button', ...props }, ref) {
  return <button ref={ref} type={type} aria-label={label} {...props}
    className={`ui-icon-button${tone === 'danger' ? ' ui-icon-button--danger' : ''} ${className}`.trim()} />;
});
