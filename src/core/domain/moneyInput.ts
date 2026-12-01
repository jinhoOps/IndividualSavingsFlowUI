export type ZeroDisplay = 'empty' | 'zero';

export interface MoneyInputOptions {
  zeroDisplay?: ZeroDisplay;
}

export function parseWonInput(value: string | number | null | undefined): number {
  const normalized = String(value ?? '').replace(/[\s,]/g, '');
  if (!/^\d+$/.test(normalized)) {
    return 0;
  }

  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

export function formatWonInput(valueWon: number, options: MoneyInputOptions = {}): string {
  if (!Number.isSafeInteger(valueWon) || valueWon < 0) {
    return '';
  }
  if (valueWon === 0) {
    return options.zeroDisplay === 'zero' ? '0' : '';
  }

  return new Intl.NumberFormat('ko-KR').format(valueWon);
}

/** Reads an amount of 1만 원 or more exactly, such as `1억 2,000만 원`. Smaller amounts need no reading. */
export function formatWonReading(valueWon: number): string | null {
  if (!Number.isSafeInteger(valueWon) || valueWon < 10_000) return null;
  const parts: string[] = [];
  let remaining = valueWon;
  for (const [unit, label] of [[1_000_000_000_000, '조'], [100_000_000, '억'], [10_000, '만']] as const) {
    const amount = Math.floor(remaining / unit);
    if (amount > 0) parts.push(`${new Intl.NumberFormat('ko-KR').format(amount)}${label}`);
    remaining %= unit;
  }
  return remaining === 0
    ? `${parts.join(' ')} 원`
    : `${parts.join(' ')} ${new Intl.NumberFormat('ko-KR').format(remaining)}원`;
}

export interface NormalizedMoneyEdit {
  valueWon: number;
  displayValue: string;
  caret: number;
}

export function normalizeMoneyEdit(
  raw: string,
  selectionStart: number,
  options: MoneyInputOptions = {},
): NormalizedMoneyEdit {
  const safeSelectionStart = Math.max(0, Math.min(selectionStart, raw.length));
  const digitCountBeforeCaret = (raw.slice(0, safeSelectionStart).match(/\d/g) ?? []).length;
  const digits = raw.replace(/\D/g, '');
  const valueWon = parseWonInput(digits);

  if (digits === '') {
    return { valueWon: 0, displayValue: '', caret: 0 };
  }
  if (valueWon === 0) {
    const displayValue = formatWonInput(0, options);
    return { valueWon, displayValue, caret: displayValue.length };
  }

  const displayValue = formatWonInput(valueWon, options);
  if (digitCountBeforeCaret === 0) {
    return { valueWon, displayValue, caret: 0 };
  }
  let caret = displayValue.length;
  let seenDigits = 0;

  for (let index = 0; index < displayValue.length; index += 1) {
    if (/\d/.test(displayValue[index])) {
      seenDigits += 1;
    }
    if (seenDigits === digitCountBeforeCaret) {
      caret = index + 1;
      break;
    }
  }

  return { valueWon, displayValue, caret };
}

export function adjustWon(valueWon: number, deltaWon: number): number {
  const current = Number.isSafeInteger(valueWon) && valueWon > 0 ? valueWon : 0;
  const delta = Number.isSafeInteger(deltaWon) ? deltaWon : 0;
  const adjusted = current + delta;

  return Number.isSafeInteger(adjusted) && adjusted > 0 ? adjusted : 0;
}

const WON_GROUP = String.raw`(?:\d{1,3}(?:[, ]\d{3})+|\d+)`;
const WON_AMOUNT = String.raw`${WON_GROUP}(?:\.\d+)?`;
const WON_COMPOUND = String.raw`(?:${WON_AMOUNT} ?천)? ?(?:${WON_AMOUNT} ?백)? ?(?:${WON_AMOUNT} ?십)? ?(?:${WON_AMOUNT})?`;
const KOREAN_WON = new RegExp(
  `^(?:(?<eok>${WON_COMPOUND}) ?억)? ?(?:(?<man>${WON_COMPOUND}) ?만)? ?(?<won>${WON_COMPOUND})$`,
);

/**
 * Reads one complete won amount, including Korean units such as `1억 2,000만`.
 * Returns null when the text cannot be read exactly, so a caller never stores a guess.
 */
export function parseWonText(raw: string): number | null {
  const text = raw.normalize('NFKC').trim().replace(/^₩ */, '').replace(/ *원$/, '').trim();
  if (/^[\d,]*\d[\d,]*$/.test(text)) return safeWon(Number(text.replaceAll(',', '')));
  if (new RegExp(`^${WON_GROUP}$`).test(text)) return safeWon(Number(text.replace(/[, ]/g, '')));
  if (text.length > 40 || !/[억만천백십]/.test(text)) return null;

  const groups = KOREAN_WON.exec(text)?.groups;
  if (groups === undefined) return null;
  let total = 0;
  for (const [part, scale] of [[groups.eok, 100_000_000], [groups.man, 10_000], [groups.won, 1]] as const) {
    if (part === undefined) continue;
    // A won remainder may be absent, but `억` and `만` need their own number.
    if (part.trim() === '') { if (scale === 1) continue; return null; }
    const value = scaledWon(part, scale);
    if (value === null) return null;
    total += value;
  }
  return safeWon(total);
}

function scaledWon(part: string, scale: number): number | null {
  let total = 0;
  for (const [, digits, unit] of part.matchAll(new RegExp(`(${WON_AMOUNT}) ?([천백십])?`, 'g'))) {
    const unitScale = scale * (unit === '천' ? 1_000 : unit === '백' ? 100 : unit === '십' ? 10 : 1);
    const [whole, fraction = ''] = digits.replace(/[, ]/g, '').split('.');
    // Only an exact won amount is accepted, and only together with a unit.
    if (fraction !== '' && (unitScale === 1 || fraction.length > Math.log10(unitScale))) return null;
    total += Number(whole) * unitScale + (fraction === '' ? 0 : Number(fraction) * unitScale / 10 ** fraction.length);
  }
  return safeWon(total);
}

function safeWon(value: number): number | null {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

/** Applies one edit, or returns null so the caller keeps its previous amount. */
export function editMoney(
  raw: string,
  previousDisplay: string,
  selectionStart: number,
  options: MoneyInputOptions = {},
): NormalizedMoneyEdit | null {
  const text = raw.normalize('NFKC');
  if (/^[\d,\s]*$/.test(text.replace(/^\s*₩/, '').replace(/원\s*$/, ''))) {
    const digits = text.replace(/\D/g, '');
    if (digits !== '' && !Number.isSafeInteger(Number(digits))) return null;
    return normalizeMoneyEdit(text, selectionStart, options);
  }
  // Some keyboards insert a copied amount without a paste event. Into an empty field it is unambiguous.
  return previousDisplay === '' ? completeMoneyEdit(text, options) : null;
}

/** Replaces the whole field with one complete amount. */
export function completeMoneyEdit(raw: string, options: MoneyInputOptions = {}): NormalizedMoneyEdit | null {
  const valueWon = parseWonText(raw);
  if (valueWon === null) return null;
  const displayValue = formatWonInput(valueWon, options);
  return { valueWon, displayValue, caret: displayValue.length };
}

/** Removes the surrounding spaces and percent sign of a pasted ratio; range checks stay with the caller. */
export function parsePercentText(raw: string): string {
  return raw.normalize('NFKC').trim().replace(/\s*%$/, '');
}
