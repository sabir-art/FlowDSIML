/**
 * Masquage en direct pendant un enregistrement vidéo : force du flou posé sur un élément de la page. Un flou
 * fixe laisse lire un grand texte ; la force suit donc la taille du texte de l'élément (au moins sa taille de
 * police, jamais moins de 8 px). Elle est portée par la valeur de l'attribut de masquage, par paliers : rien
 * n'est écrit dans le style de l'élément. Fonctions pures, testées ; contrôle : e2e/masque-lisibilite.e2e.cjs.
 */

/** Paliers de flou, en pixels. */
export const BLUR_STEPS = [8, 12, 16, 20, 24, 32, 40, 48, 64, 96, 128] as const;

/** Palier pour un texte de `fontPx` pixels : le premier au moins égal à la taille du texte. */
export function blurStep(fontPx: number): number {
  const want = Number.isFinite(fontPx) ? Math.ceil(fontPx) : 0;
  return BLUR_STEPS.find((s) => s >= want) ?? BLUR_STEPS[BLUR_STEPS.length - 1];
}

/** Règles CSS : flou de 8 px par défaut, puis une règle par palier (valeur de l'attribut). */
export function blurCss(attr: string): string {
  return (
    `[${attr}]{filter:blur(${BLUR_STEPS[0]}px)!important}` +
    BLUR_STEPS.slice(1)
      .map((s) => `[${attr}="${s}"]{filter:blur(${s}px)!important}`)
      .join('')
  );
}

/** Au plus : descendants regardés pour trouver le plus grand texte d'un élément. */
const MAX_LOOK = 60;

/** Plus grande taille de police de l'élément et de ses premiers descendants, en pixels. */
export function largestFontPx(el: Element): number {
  let max = parseFloat(getComputedStyle(el).fontSize) || 0;
  let seen = 0;
  for (const child of el.querySelectorAll('*')) {
    if (++seen > MAX_LOOK) break;
    max = Math.max(max, parseFloat(getComputedStyle(child).fontSize) || 0);
  }
  return max;
}
