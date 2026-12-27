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
 *  - invisible : taille nulle, `visibility: hidden`, ou `opacity` à 0 sur lui ou un parent, sauf s'il y a quelque
 *    chose de visible sous son centre : une entrée transparente posée sur un faux bouton (import de fichier habillé)
 *    est un motif courant, et la bulle tombe alors pile sur le bouton que la personne voit ;
 *  - hors de l'écran : son centre est hors de la fenêtre ;
 *  - couverte : au centre, l'élément du dessus n'est ni lui ni l'un de ses enfants (voile, fenêtre, bandeau).
 * L'interface de l'extension (`[data-fd-ui]`) ne compte pas : elle n'est pas dans la copie.
 */
export function hiddenWhy(el: Element): AnchorWhy | null {
  const win = el.ownerDocument.defaultView;
  if (!win) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return 'hidden';
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  for (let p: Element | null = el; p; p = p.parentElement) {
    const cs = win.getComputedStyle(p);
    if (cs.visibility === 'hidden' && p === el) return 'hidden';
    if (Number(cs.opacity) === 0) {
      // Transparent : invisible seulement si rien de visible n'est peint au même point (décision du chef, 27/12)
      if (paintedUnder(el, p, x, y)) return null;
      return 'hidden';
    }
  }
  if (x < 0 || y < 0 || x > win.innerWidth || y > win.innerHeight) return 'offscreen';
  // Dans un composant à arbre caché, la question se pose à cet arbre (le document ne verrait que son hôte)
  const root = el.getRootNode();
  const scope = 'elementFromPoint' in root ? (root as Document | ShadowRoot) : el.ownerDocument;
  const top = scope.elementFromPoint(x, y);
  if (!top || top === el || el.contains(top) || top.closest('[data-fd-ui]')) return null;
  return 'covered';
}

/** Élément qui montre quelque chose à l'écran : du texte, une image, un fond ou une bordure. */
function paints(e: Element, win: Window): boolean {
  if (/^(img|svg|canvas|video|button|input|select|textarea)$/i.test(e.tagName)) return true;
  const cs = win.getComputedStyle(e);
  if (cs.backgroundImage !== 'none') return true;
  if (!/^(transparent|rgba\(0, 0, 0, 0\))$/.test(cs.backgroundColor)) return true;
  if (parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none') return true;
  return [...e.childNodes].some((n) => n.nodeType === 3 && (n.nodeValue ?? '').trim().length > 0);
}

/**
 * Vrai si, au point donné, un élément visible est peint sous le bloc transparent `clear` (lui ou un parent de la
 * cible) : faux bouton sous une entrée transparente, libellé, parent habillé. La page elle-même (html, body) ne
 * compte pas.
 */
function paintedUnder(el: Element, clear: Element, x: number, y: number): boolean {
  const win = el.ownerDocument.defaultView;
  if (!win) return false;
  for (const e of el.ownerDocument.elementsFromPoint(x, y)) {
    if (clear.contains(e) || e.closest('[data-fd-ui]')) continue;
    if (e === el.ownerDocument.documentElement || e === el.ownerDocument.body) continue;
    let shown = true;
    for (let p: Element | null = e; p; p = p.parentElement) {
      const cs = win.getComputedStyle(p);
      if (Number(cs.opacity) === 0 || cs.visibility === 'hidden') {
        shown = false;
        break;
      }
    }
    if (shown && paints(e, win)) return true;
  }
  return false;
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
