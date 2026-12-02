/**
 * Cashflow series colors for surfaces that cannot read CSS tokens, such as the result-card image.
 * They equal the `--data-*` tokens in app-foundation.css; the design token test keeps them in step.
 */
export const CASHFLOW_COLORS = {
  consumption: '#de7f45',
  saving: '#498f85',
  investment: '#4c719e',
  remaining: '#a5adb7',
} as const;
