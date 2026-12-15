import type { CiaTag, Confirmation, Tier } from '../types/incidents';
import { CONFIRMATION_TEXT, TIER_TEXT, type Lang } from './i18n';

export interface TierMeta {
  tier: Tier;
  /** Short label, e.g. "Crítico" / "Critical". */
  label: string;
  /** Full badge text, e.g. "Tier 1 · Crítico" / "Tier 1 · Critical". */
  badge: string;
  color: string;
  /** Score range used by the classifier. */
  range: string;
}

const TIER_COLORS: Record<Tier, string> = {
  1: '#ff3b5c',
  2: '#fbbf24',
  3: '#2dd4bf',
  4: '#64748b',
};

export const TIER_META: Record<Tier, TierMeta> = {
  1: { tier: 1, color: TIER_COLORS[1], ...TIER_TEXT.es[1] },
  2: { tier: 2, color: TIER_COLORS[2], ...TIER_TEXT.es[2] },
  3: { tier: 3, color: TIER_COLORS[3], ...TIER_TEXT.es[3] },
  4: { tier: 4, color: TIER_COLORS[4], ...TIER_TEXT.es[4] },
};

export function getTierMeta(tier: Tier, lang: Lang = 'es'): TierMeta {
  return { tier, color: TIER_COLORS[tier], ...TIER_TEXT[lang][tier] };
}

export const CONFIRMATION_LABEL: Record<Confirmation, string> = CONFIRMATION_TEXT.es;

export function getConfirmationLabel(confirmation: Confirmation, lang: Lang = 'es'): string {
  return CONFIRMATION_TEXT[lang][confirmation];
}

export const CIA_OPTIONS: readonly CiaTag[] = ['Confidencialidad', 'Integridad', 'Disponibilidad', 'OT/Físico'];

const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-10" → "octubre de 2026" (es) or "October 2026" (en). */
export function formatMonth(isoMonth: string, lang: Lang = 'es'): string {
  const [year, month] = isoMonth.split('-');
  const idx = Number(month) - 1;
  if (lang === 'en') {
    const name = MONTHS_EN[idx];
    return name ? `${name} ${year}` : isoMonth;
  }
  const name = MONTHS_ES[idx];
  return name ? `${name} de ${year}` : isoMonth;
}
