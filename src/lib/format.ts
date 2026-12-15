import type { Lang } from './i18n';

const intFormatters: Record<Lang, Intl.NumberFormat> = {
  es: new Intl.NumberFormat('es-AR'),
  en: new Intl.NumberFormat('en-US'),
};

/** 1547 → "1.547" (es) or "1,547" (en). */
export function formatInt(value: number, lang: Lang = 'es'): string {
  return intFormatters[lang].format(value);
}

function compact(value: number, lang: Lang): string {
  const abs = Math.abs(value);
  const units: Array<[number, string]> = [
    [1e9, lang === 'en' ? 'B' : 'MM'],
    [1e6, 'M'],
    [1e3, 'K'],
  ];
  for (const [size, suffix] of units) {
    if (abs >= size) {
      const scaled = value / size;
      const text = Math.abs(scaled) >= 100 ? Math.round(scaled).toString() : (Math.round(scaled * 10) / 10).toString();
      return `${lang === 'es' ? text.replace('.', ',') : text}${suffix}`;
    }
  }
  return Math.round(value).toString();
}

/** 37_600_000 → "37,6M" (es) or "37.6M" (en). */
export function formatRecords(value: number, lang: Lang = 'es'): string {
  return compact(value, lang);
}

/** 100_000_000 → "€100M". */
export function formatEuro(value: number, lang: Lang = 'es'): string {
  return `€${compact(value, lang)}`;
}
