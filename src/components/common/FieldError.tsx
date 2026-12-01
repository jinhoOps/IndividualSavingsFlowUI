import type { ReactNode } from 'react';

/** Error owned by one field. Link it from the control with aria-describedby={id}. */
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return <span className="ui-field-error" id={id} role="alert">{children}</span>;
}
