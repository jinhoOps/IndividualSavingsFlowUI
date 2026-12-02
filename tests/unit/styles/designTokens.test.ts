import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Enforces DESIGN.md "Design Tokens". Budgets only go down: lower one whenever you clean up. */
function files(dir: string, pattern: RegExp): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory()
    ? files(join(dir, entry.name), pattern)
    : pattern.test(entry.name) ? [join(dir, entry.name)] : []);
}

const read = (path: string) => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const css = files('src', /\.css$/).map(path => ({ path, text: read(path) }));
const tsx = files('src', /\.tsx?$/).map(path => ({ path, text: read(path) }));
const all = [...css, ...tsx];
const foundation = css.find(({ path }) => path.endsWith('app-foundation.css'))!.text;

const matches = (sources: typeof all, pattern: RegExp) => sources.flatMap(({ path, text }) =>
  [...text.matchAll(pattern)].map(match => ({ path, value: match[1].trim(), text: match[0] })));

describe('design tokens', () => {
  it('only references custom properties that exist', () => {
    const defined = new Set([
      ...matches(css, /(?<![\w(-])(--[\w-]+)\s*:/g),
      ...matches(tsx, /['"`](--[\w-]+)['"`]/g),
    ].map(({ value }) => value));
    // `--portfolio-color-${index}` is completed at runtime.
    const missing = matches(all, /var\(\s*(--[\w-]+)/g)
      .filter(({ value }) => !value.endsWith('-') && !defined.has(value))
      .map(({ path, value }) => `${path}: ${value}`);

    expect(missing).toEqual([]);
  });

  it('uses token utilities instead of the default Tailwind palette', () => {
    const palette = 'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
    const found = matches(all, new RegExp(`\\b((?:text|bg|border|ring|fill|stroke|shadow|from|to|via|accent)-(?:${palette})-\\d{2,3})\\b`, 'g'));

    expect(found.map(({ path, value }) => `${path}: ${value}`)).toEqual([]);
  });

  it('declares colors as custom properties instead of raw hex in rules', () => {
    const found = css.flatMap(({ path, text }) => [...text.matchAll(/(?<![\w-])([a-z-]+)\s*:[^;{}]*#[0-9a-f]{3,8}\b/gi)]
      .filter(match => !match[1].startsWith('--') && match[0] !== 'color: #fff')
      .map(match => `${path}: ${match[0]}`));

    expect(found).toEqual([]);
  });

  it('keeps the two loaded font weights', () => {
    const found = [
      ...matches(css, /font-weight:\s*([^;}]+)/g).filter(({ value }) => !['400', '700', 'inherit'].includes(value)),
      ...matches(tsx, /\b(font-(?:thin|light|medium|semibold|extrabold|black))\b/g),
    ];

    expect(found.map(({ path, value }) => `${path}: ${value}`)).toEqual([]);
  });

  it('implements switches only in the shared component', () => {
    expect(tsx.filter(({ path, text }) => /<input[^>]*role="switch"/.test(text) && !path.endsWith('Switch.tsx')).map(({ path }) => path)).toEqual([]);
  });

  it('keeps type sizes and radii on the scale', () => {
    const rem = (value: string) => value.endsWith('px') ? Number.parseFloat(value) / 16 : Number.parseFloat(value);
    const literals = (pattern: RegExp, scale: number[]) => matches(css, pattern)
      .filter(({ value }) => /^\d*\.?\d+(?:px|rem)$/.test(value) && rem(value) !== 0 && !scale.includes(rem(value)))
      .map(({ path, value }) => `${path}: ${value}`);

    expect(literals(/font-size:\s*([^;}]+)/g, [0.75, 0.875, 1, 1.125, 1.25, 1.5, 2])).toEqual([]);
    expect(literals(/border-radius:\s*([^;}]+)/g, [0.5, 0.75, 1, 1.5, 999 / 16])).toEqual([]);
  });
});

describe('status color contrast', () => {
  const token = (name: string) => foundation.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`, 'i'))![1];
  const luminance = (hex: string) => [1, 3, 5]
    .map(index => Number.parseInt(hex.slice(index, index + 2), 16) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  const contrast = (first: string, second: string) => {
    const [dark, light] = [luminance(token(first)), luminance(token(second))].sort((a, b) => a - b);
    return (light + 0.05) / (dark + 0.05);
  };

  it.each([
    ['success', 'success-soft'], ['warning', 'warning-soft'], ['danger', 'danger-soft'], ['info', 'info-soft'],
    ['danger', 'panel'], ['danger', 'canvas'], ['action', 'panel'], ['accent', 'panel'],
    ['muted-text', 'panel'], ['muted-text', 'canvas'], ['muted-text', 'sunken'], ['muted-text', 'info-soft'],
  ])('%s on %s reaches 4.5:1', (text, surface) => {
    expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('cashflow series colors', () => {
  it('give the result-card image the same values as the screen tokens', async () => {
    const { CASHFLOW_COLORS } = await import('../../../src/styles/cashflowColors');
    const token = (name: string) => foundation.match(new RegExp(`--data-${name}:\\s*(#[0-9a-f]{6})`, 'i'))?.[1];
    expect({
      consumption: token('consumption'),
      saving: token('saving'),
      investment: token('investment'),
      remaining: token('remaining-swatch'),
    }).toEqual(CASHFLOW_COLORS);
    const resultCard = tsx.filter(({ path }) => path.includes('result-card')).map(({ text }) => text).join('\n');
    expect(resultCard).not.toMatch(/#d48658|#6f9d8c|#5874a8|#a4b0b6/i);
  });
});
