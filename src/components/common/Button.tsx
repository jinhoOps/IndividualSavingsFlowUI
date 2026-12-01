import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'bare' | 'danger';

function buttonClassName(variant: ButtonVariant, className: string) {
  return `ui-button ui-button--${variant} ${className}`.trim();
}

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  /** The pressed action is running: keeps focus and ignores repeated presses. Do not also set `disabled`. */
  pending?: boolean;
  /** Replaces text children while pending. Both labels reserve width, so neighbors do not move. */
  pendingLabel?: string;
}>(function Button({
  variant = 'secondary',
  className = '',
  pending = false,
  pendingLabel,
  onClick,
  children,
  ...props
}, ref) {
  const reserve = pendingLabel === undefined || typeof children !== 'string' ? undefined : pending ? children : pendingLabel;
  return (
    <button
      ref={ref}
      className={buttonClassName(variant, className)}
      {...props}
      {...(pending ? { 'aria-disabled': true, 'aria-busy': true } : {})}
      data-reserve={reserve}
      onClick={event => {
        // Also blocks implicit form submission, which clicks the submit button.
        if (pending) { event.preventDefault(); event.stopPropagation(); return; }
        onClick?.(event);
      }}
    >{pending && pendingLabel !== undefined ? pendingLabel : children}</button>
  );
});

export const ButtonLink = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: ButtonVariant }>(function ButtonLink({
  variant = 'secondary',
  className = '',
  ...props
}, ref) {
  return (
    <a
      ref={ref}
      className={buttonClassName(variant, className)}
      {...props}
    />
  );
});
