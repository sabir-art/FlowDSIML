import { hotspotRect, type PxRect, type RelRect, type Viewport } from './geometry';
import { intoCrop } from './frame';

/**
 * « Bulle à placer » (0.4.30, spec docs/ux/specs/bulle-a-placer-0430.md §1) : une bulle n'est jamais posée sur un
 * élément que le visiteur ne voit pas. Quand la cible du clic est cachée, l'étape est gardée avec son texte, sans
 * position : l'auteur placera la bulle dans l'éditeur.
 *
 * Marqueur écrit à l'envoi, accordé avec l'app (dev principal, 27/12) : `steps.options.anchor = "missing"` et
 * `steps.options.anchorWhy` ; la ligne `hotspots` est créée quand même (titre, texte), à la position neutre
 * `NEUTRAL_RECT`, sans sélecteur.
 *
 * Sections : 1. marqueur · 2. cible cachée au moment du clic (page) · 3. cible hors du cadre gardé (envoi).
 */

// ===== 1. Marqueur =====
/** Raison : couverte par un autre élément, invisible, ou hors de la partie copiée. */
export type AnchorWhy = 'covered' | 'hidden' | 'offscreen';

/** Position neutre d'une bulle à placer : le centre (la même que le repli d'une bulle sans position). */
export const NEUTRAL_RECT: RelRect = { x: 0.5, y: 0.5, w: 0.02, h: 0.02 };

/** Champs de `steps.options` pour une étape dont la bulle reste à placer ; rien sinon. */
export function anchorOptions(why: AnchorWhy | null | undefined): {
  anchor?: 'missing';
  anchorWhy?: AnchorWhy;
} {
  return why ? { anchor: 'missing', anchorWhy: why } : {};
}

// ===== 2. Cible cachée au moment du clic =====
/**
 * Raison pour laquelle la bulle ne peut pas pointer cet élément, ou null s'il est visible. On regarde l'endroit que
 * la bulle désignerait : le centre de l'élément.
 *  - invisible : taille nulle, `visibility: hidden`, ou `opacity` à 0 sur lui ou un parent ;
 *  - hors de l'écran : son centre est hors de la fenêtre ;
 *  - couverte : au centre, l'élément du dessus n'est ni lui ni l'un de ses enfants (voile, fenêtre, bandeau).
 * L'interface de l'extension (`[data-fd-ui]`) ne compte pas : elle n'est pas dans la copie.
 */
export function hiddenWhy(el: Element): AnchorWhy | null {
  const win = el.ownerDocument.defaultView;
  if (!win) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return 'hidden';
  for (let p: Element | null = el; p; p = p.parentElement) {
    const cs = win.getComputedStyle(p);
    if (cs.visibility === 'hidden' && p === el) return 'hidden';
    if (Number(cs.opacity) === 0) return 'hidden';
  }
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  if (x < 0 || y < 0 || x > win.innerWidth || y > win.innerHeight) return 'offscreen';
  // Dans un composant à arbre caché, la question se pose à cet arbre (le document ne verrait que son hôte)
  const root = el.getRootNode();
  const scope = 'elementFromPoint' in root ? (root as Document | ShadowRoot) : el.ownerDocument;
  const top = scope.elementFromPoint(x, y);
  if (!top || top === el || el.contains(top) || top.closest('[data-fd-ui]')) return null;
  return 'covered';
}

// ===== 3. Cible hors du cadre gardé =====
/**
 * Captures d'écran : raison retenue pour une capture, à la vérification comme à l'envoi. La raison relevée au clic
 * l'emporte ; sinon, la bulle tombe hors du cadre gardé (zone ou élément choisi, modifiable à la vérification).
 */
export function captureAnchorWhy(c: {
  anchorWhy?: AnchorWhy;
  click: { x: number; y: number };
  element: PxRect | null;
  viewport: Viewport;
  crop: RelRect | null;
}): AnchorWhy | null {
  if (c.anchorWhy) return c.anchorWhy;
  if (!c.crop) return null;
  return intoCrop(hotspotRect(c.click, c.element, c.viewport), c.crop) === null ? 'offscreen' : null;
}
