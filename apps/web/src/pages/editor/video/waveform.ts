/**
 * VIDEO-ZOOM-01 §3 : forme d'onde de la piste Son de la frise. Calcul pur : crêtes d'un signal (valeur absolue
 * maximale par tranche, ramenée entre 0 et 1), puis regroupement en autant de barres que la largeur en permet.
 */

/** Barres de 2 px séparées de 1 px. */
export const BAR_WIDTH = 2;
export const BAR_GAP = 1;

/** Nombre de barres pour une largeur en pixels. */
export function barCount(width: number): number {
  return Math.max(0, Math.floor((width + BAR_GAP) / (BAR_WIDTH + BAR_GAP)));
}

/**
 * Crêtes du signal en `buckets` tranches, entre 0 et 1 (1 = crête la plus forte). Un signal muet donne des
 * zéros ; un signal vide, un tableau vide.
 */
export function peaks(data: ArrayLike<number>, buckets: number): number[] {
  const n = Math.max(0, Math.floor(buckets));
  if (!data.length || !n) return [];
  const out = new Array<number>(n).fill(0);
  const size = data.length / n;
  for (let b = 0; b < n; b++) {
    const from = Math.floor(b * size);
    const to = Math.max(from + 1, Math.floor((b + 1) * size));
    let m = 0;
    for (let i = from; i < to && i < data.length; i++) {
      const x = Math.abs(data[i] ?? 0);
      if (x > m) m = x;
    }
    out[b] = m;
  }
  const max = Math.max(...out);
  return max > 0 ? out.map((x) => x / max) : out;
}

/** Regroupe des crêtes en `n` barres (maximum de chaque groupe), pour la largeur affichée. */
export function resample(values: number[], n: number): number[] {
  const count = Math.max(0, Math.floor(n));
  if (!values.length || !count) return [];
  return Array.from({ length: count }, (_, b) => {
    const from = Math.floor((b * values.length) / count);
    const to = Math.max(from + 1, Math.floor(((b + 1) * values.length) / count));
    let m = 0;
    for (let i = from; i < to && i < values.length; i++) m = Math.max(m, values[i] ?? 0);
    return m;
  });
}

/** Vrai si le son est muet sur toute la durée (aucune crête au-dessus du bruit). */
export function isSilent(values: number[], threshold = 0.001): boolean {
  return values.every((x) => x <= threshold);
}
