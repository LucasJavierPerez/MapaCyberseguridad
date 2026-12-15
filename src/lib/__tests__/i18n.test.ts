import { describe, expect, it } from 'vitest';
import { formatEuro, formatInt, formatRecords } from '../format';
import { STRINGS, translateCia, translateCluster, translateSector, translateVector } from '../i18n';
import { formatMonth, getTierMeta } from '../tiers';

describe('i18n translations and locale formatting', () => {
  it('translates sectors, vectors, CIA tags, and known clusters into English while preserving Spanish', () => {
    expect(translateSector('Salud', 'en')).toBe('Healthcare');
    expect(translateSector('Salud', 'es')).toBe('Salud');
    expect(translateVector('Cadena de suministro', 'en')).toBe('Supply chain');
    expect(translateCia('Confidencialidad', 'en')).toBe('Confidentiality');
    expect(translateCia('OT/Físico', 'en')).toBe('OT/Physical');

    const arCluster = translateCluster('ar-program-consultores-2026-10', 'Fallback', 'Desc', 'en');
    expect(arCluster.name).toContain('Argentine Municipalities');
  });

  it('formats dates, tiers, and numbers according to active language', () => {
    expect(formatMonth('2026-10', 'es')).toBe('octubre de 2026');
    expect(formatMonth('2026-10', 'en')).toBe('October 2026');

    expect(getTierMeta(1, 'es').badge).toBe('Tier 1 · Crítico');
    expect(getTierMeta(1, 'en').badge).toBe('Tier 1 · Critical');

    expect(formatInt(1547, 'es')).toBe('1.547');
    expect(formatInt(1547, 'en')).toBe('1,547');
    expect(formatRecords(37_600_000, 'en')).toBe('37.6M');
    expect(formatRecords(1_500_000_000, 'en')).toBe('1.5B');
    expect(formatEuro(100_000_000, 'en')).toBe('€100M');
  });

  it('keeps Spanish and English string dictionaries aligned in keys', () => {
    expect(Object.keys(STRINGS.en).sort()).toEqual(Object.keys(STRINGS.es).sort());
  });
});
