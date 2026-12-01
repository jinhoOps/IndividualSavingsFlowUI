import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import type { HTMLAttributes, ReactNode } from 'react';

export type NoticeTone = 'info' | 'success' | 'warning' | 'error';

const ICONS = { info: Info, success: CircleCheck, warning: TriangleAlert, error: CircleAlert };

/** In-flow status that stays until its cause changes. Use Toast for a transient result. */
export function Notice({ tone = 'info', className = '', children, ...props }: Omit<HTMLAttributes<HTMLDivElement>, 'role'> & {
  tone?: NoticeTone;
  children?: ReactNode;
}) {
  const Icon = ICONS[tone];
  return (
    <div className={`ui-notice ui-notice--${tone} ${className}`.trim()} role={tone === 'error' ? 'alert' : 'status'} {...props}>
      <Icon size={18} aria-hidden="true" />
      <div className="ui-notice__body">{children}</div>
    </div>
  );
}
