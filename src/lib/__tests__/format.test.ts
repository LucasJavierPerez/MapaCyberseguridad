import { describe, expect, it } from 'vitest';
import { formatEuro, formatInt, formatRecords } from '../format';
import { formatMonth } from '../tiers';

describe('format', () => {
  it('formats record counts with a Spanish decimal comma', () => {
    expect(formatRecords(37_600_000)).toBe('37,6M');
    expect(formatRecords(500_000_000)).toBe('500M');
    expect(formatRecords(43_000)).toBe('43K');
    expect(formatRecords(850)).toBe('850');
    expect(formatRecords(1_200_000_000)).toBe('1,2MM');
  });

  it('formats euros', () => {
    expect(formatEuro(100_000_000)).toBe('€100M');
    expect(formatEuro(765)).toBe('€765');
  });

  it('formats integers with the es-AR thousands separator', () => {
    expect(formatInt(1547)).toBe('1.547');
  });

  it('formats ISO months in Spanish', () => {
    expect(formatMonth('2026-10')).toBe('octubre de 2026');
    expect(formatMonth('bad')).toBe('bad');
  });
});
