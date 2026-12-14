const intFormatter = new Intl.NumberFormat('es-AR');

/** 1547 → "1.547". */
export function formatInt(value: number): string {
  return intFormatter.format(value);
}

function compact(value: number): string {
  const abs = Math.abs(value);
  const units: Array<[number, string]> = [
    [1e9, 'MM'],
    [1e6, 'M'],
    [1e3, 'K'],
  ];
  for (const [size, suffix] of units) {
    if (abs >= size) {
      const scaled = value / size;
      // One decimal for small magnitudes, none once it is >= 100; Spanish decimal comma.
      const text = Math.abs(scaled) >= 100 ? Math.round(scaled).toString() : (Math.round(scaled * 10) / 10).toString();
      return `${text.replace('.', ',')}${suffix}`;
    }
  }
  return Math.round(value).toString();
}

/** 37_600_000 → "37,6M". */
export function formatRecords(value: number): string {
  return compact(value);
}

/** 100_000_000 → "€100M". */
export function formatEuro(value: number): string {
  return `€${compact(value)}`;
}
