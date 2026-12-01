import { describe, expect, it } from 'vitest';
import { editMoney, formatWonReading, parsePercentText, parseWonText } from '../../../src/core/domain/moneyInput';

describe('parseWonText', () => {
  it.each([
    ['120,000원', 120_000],
    ['120 000', 120_000],
    ['₩120,000', 120_000],
    ['120,000', 120_000],
    ['1,2000', 12_000], // Mid-edit comma positions are lenient.
    ['350만', 3_500_000],
    ['350만 원', 3_500_000],
    ['1억 2,000만', 120_000_000],
    ['1억2천만원', 120_000_000],
    ['3천만', 30_000_000],
    ['1천5백만', 15_000_000],
    ['1억 2,000만 5,000원', 120_005_000],
    ['1.5억', 150_000_000],
    ['3.5만', 35_000],
    ['5천원', 5_000],
    ['３５０만', 3_500_000],
    [' 350만 ', 3_500_000],
    ['0', 0],
  ])('reads %s', (raw, expected) => expect(parseWonText(raw)).toBe(expected));

  it.each(['', '원', '만', '억', '-500000', '−500000', '-350만', '1,200.50', '3.5', '1,5억', '1.23456만', '만350',
    '2,000만 1억', '350만 만', '100\n200', '12 34', '350달러', 'abc', '1e6', '9,007,199,254,740,992', '999999999억'])(
    'rejects %s instead of guessing', raw => expect(parseWonText(raw)).toBeNull());
});

describe('editMoney', () => {
  it('formats typed digits and keeps the caret', () => {
    expect(editMoney('3,020,0001', '3,020,000', 10)).toEqual({ valueWon: 30_200_001, displayValue: '30,200,001', caret: 10 });
  });

  it('allows clearing and a typed won sign', () => {
    expect(editMoney('', '1,000', 0)).toEqual({ valueWon: 0, displayValue: '', caret: 0 });
    expect(editMoney('1,000원', '1,000', 6)?.valueWon).toBe(1_000);
  });

  it.each(['1,000.', '-1,000', '1,000만', '1,000a', '9,007,199,254,740,992'])('keeps the previous amount for %s', raw => {
    expect(editMoney(raw, '1,000', raw.length)).toBeNull();
  });

  it('reads a complete amount inserted into an empty field without a paste event', () => {
    expect(editMoney('1억 2,000만', '', 8)).toEqual({ valueWon: 120_000_000, displayValue: '120,000,000', caret: 11 });
  });
});

describe('parsePercentText', () => {
  it.each([['25%', '25'], [' 25 ', '25'], ['25.5 %', '25.5'], ['２５％', '25'], ['2 5', '2 5'], ['', '']])('%s', (raw, expected) => {
    expect(parsePercentText(raw)).toBe(expected);
  });
});

describe('formatWonReading', () => {
  it.each([
    [10_000, '1만 원'],
    [3_500_000, '350만 원'],
    [12_345_678, '1,234만 5,678원'],
    [100_000_000, '1억 원'],
    [120_000_000, '1억 2,000만 원'],
    [100_005_000, '1억 5,000원'],
    [1_000_200_000_000, '1조 2억 원'],
  ])('reads %i exactly', (valueWon, expected) => {
    expect(formatWonReading(valueWon)).toBe(expected);
    if (valueWon < 1_000_000_000_000) expect(parseWonText(expected)).toBe(valueWon);
  });

  it.each([0, 9_999, -10_000, 10_000.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1])(
    'leaves %d without a reading', valueWon => expect(formatWonReading(valueWon)).toBeNull());
});
