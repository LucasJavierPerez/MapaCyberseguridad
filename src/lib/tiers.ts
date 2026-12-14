import type { CiaTag, Confirmation, Tier } from '../types/incidents';

export interface TierMeta {
  tier: Tier;
  /** Short label, e.g. "Crítico". */
  label: string;
  /** Full badge text, e.g. "Tier 1 · Crítico". */
  badge: string;
  color: string;
  /** Score range used by the classifier. */
  range: string;
}

export const TIER_META: Record<Tier, TierMeta> = {
  1: { tier: 1, label: 'Crítico', badge: 'Tier 1 · Crítico', color: '#ff3b5c', range: '7 o más puntos' },
  2: { tier: 2, label: 'Alto', badge: 'Tier 2 · Alto', color: '#fbbf24', range: '4 a 6 puntos' },
  3: { tier: 3, label: 'Medio', badge: 'Tier 3 · Medio', color: '#2dd4bf', range: '2 a 3 puntos' },
  4: { tier: 4, label: 'Bajo', badge: 'Tier 4 · Bajo', color: '#64748b', range: '1 punto o menos' },
};

export const CONFIRMATION_LABEL: Record<Confirmation, string> = {
  confirmed: 'Confirmado',
  investigating: 'En investigación',
  precautionary: 'Preventivo',
};

export const CIA_OPTIONS: readonly CiaTag[] = ['Confidencialidad', 'Integridad', 'Disponibilidad', 'OT/Físico'];

const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "2026-10" → "octubre de 2026". */
export function formatMonth(isoMonth: string): string {
  const [year, month] = isoMonth.split('-');
  const name = MONTHS_ES[Number(month) - 1];
  return name ? `${name} de ${year}` : isoMonth;
}
