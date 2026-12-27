/**
 * A8 : une application peut changer d'écran sans changer d'adresse. Après un clic, la page est recopiée
 * si l'affichage a vraiment changé : titre principal différent, ou nouveau contenu sur une grande part
 * de la fenêtre. Les menus, listes, fenêtres et infobulles ne comptent pas (décision du chef, 23/11) :
 * ce sont des états passagers de la même page.
 */

/** Part de la fenêtre que le nouveau contenu doit couvrir pour valoir un changement d'écran. */
export const BIG_CHANGE_RATIO = 0.3;
/** Un élément posé par-dessus la page (fixed, absolute) plus petit que cette part est un état passager. */
export const OVERLAY_RATIO = 0.5;

const PASSING =
  '[role="menu"],[role="listbox"],[role="dialog"],[role="alertdialog"],[role="tooltip"],dialog,[aria-modal="true"],[popover]';

export const isVisible = (el: Element): boolean =>
  typeof el.checkVisibility === 'function'
    ? el.checkVisibility({ checkOpacity: false, checkVisibilityCSS: true })
    : (el as HTMLElement).offsetParent !== null;

/**
 * Texte d'un titre sur une ligne, sans les caractères invisibles : l'ancre « # » d'un titre de
 * documentation (VitePress) y laisse un espace de largeur nulle, qui finissait dans le nom de l'étape.
 */
export function tidy(text: string | null | undefined): string {
  return (text ?? '')
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Texte d'un titre, sans son ancre de documentation : un lien interne (« #… ») sans lettre ni chiffre,
 * comme « # » ou « ¶ ». Sans cela une étape s'appelait « # Vertical Bar Chart » (lot 16, vrai site).
 */
export function headingText(h: Element): string {
  const walker = h.ownerDocument.createTreeWalker(h, NodeFilter.SHOW_TEXT);
  let out = '';
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const anchor = n.parentElement?.closest('a[href^="#"]');
    if (anchor && h.contains(anchor) && !/[\p{L}\p{N}]/u.test(anchor.textContent ?? '')) continue;
    out += n.textContent ?? '';
  }
  return tidy(out);
}

/** Titre principal affiché (hors fenêtres et menus), ou titre du document. */
export function mainHeading(doc: Document): string {
  for (const h of doc.querySelectorAll('h1,[role="heading"][aria-level="1"]')) {
    if (h.closest(`[data-fd-ui],${PASSING}`) || !isVisible(h)) continue;
    return headingText(h);
  }
  // 0.4.31 : pas de titre de niveau 1 affiché : le premier titre de la zone principale de la page (une application
  // qui garde le même titre de document sur toutes ses routes y écrit celui de l'écran)
  for (const h of doc.querySelectorAll(':is(main,[role="main"]) :is(h2,[role="heading"][aria-level="2"])')) {
    if (h.closest(`[data-fd-ui],${PASSING}`) || !isVisible(h)) continue;
    const text = headingText(h);
    if (text) return text;
  }
  return doc.title;
}

/**
 * Lot B : élément qui a ouvert le menu affiché au moment de la copie (déplié, ou survolé), avec son
 * libellé. Sert au nom de l'écran et au lien d'office depuis la page menu fermé.
 */
export function openMenu(doc: Document): { el: Element; label: string } | null {
  for (const m of doc.querySelectorAll('[aria-haspopup]:not([aria-haspopup="false"])')) {
    if (m.closest(`[data-fd-ui],${PASSING}`) || !isVisible(m)) continue;
    const open =
      m.getAttribute('aria-expanded') === 'true' ||
      m.matches(':hover') ||
      !!m.parentElement?.matches(':hover');
    const label = tidy(m.textContent);
    if (open && label && label.length <= 40) return { el: m, label };
  }
  return null;
}

/**
 * L60 : nom lisible d'un écran pour le plan. Le titre principal affiché, suivi de l'onglet choisi quand
 * la page en a (« Fiche produit · Tarifs ») : deux états d'une même page ne portent pas le même nom.
 */
export function screenName(doc: Document): string {
  const head = mainHeading(doc);
  // Lot B (recette UX §3.1) : menu ouvert au moment de la copie (déplié, ou survolé) : « Catalogue ·
  // menu Produits », pour le distinguer de la même page menu fermé
  const menu = openMenu(doc);
  if (menu) return `${head} · menu ${menu.label}`;
  for (const t of doc.querySelectorAll('[role="tab"][aria-selected="true"]')) {
    if (t.closest(`[data-fd-ui],${PASSING}`) || !isVisible(t)) continue;
    const tab = tidy(t.textContent);
    if (tab && tab.length <= 40 && tab !== head) return `${head} · ${tab}`;
  }
  return head;
}

/** Aire visible d'un élément dans la fenêtre, en px². */
function areaInViewport(el: Element, vw: number, vh: number): number {
  const r = el.getBoundingClientRect();
  const w = Math.min(r.right, vw) - Math.max(r.left, 0);
  const h = Math.min(r.bottom, vh) - Math.max(r.top, 0);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * Ce qui fait le nouvel écran : les éléments apparus depuis le clic qui comptent (les blocs, sans leurs enfants),
 * ou null si ce qui est apparu ne vaut pas un nouvel écran.
 * 0.4.29 : la barre les retient ; quand un clic suivant les fait tous disparaître sans rien montrer d'autre (une
 * fenêtre que l'on ferme), l'écran a changé de nouveau.
 * @param appeared éléments ajoutés ou rendus visibles depuis le clic
 * @param headingBefore titre principal relevé au moment du clic
 */
export function screenChangeParts(
  doc: Document,
  appeared: Iterable<Element>,
  headingBefore: string,
  view: { w: number; h: number },
): Element[] | null {
  const list = [...appeared].filter(
    (el) => el.isConnected && !el.closest(`[data-fd-ui],${PASSING}`) && isVisible(el),
  );
  if (!list.length) return null;
  const set = new Set(list);
  const parts: Element[] = [];
  let area = 0;
  for (const el of list) {
    // Un élément déjà compté avec son parent n'est pas recompté
    let nested = false;
    for (let p = el.parentElement; p; p = p.parentElement)
      if (set.has(p)) {
        nested = true;
        break;
      }
    if (nested) continue;
    const a = areaInViewport(el, view.w, view.h);
    const pos = getComputedStyle(el).position;
    if ((pos === 'fixed' || pos === 'absolute') && a < OVERLAY_RATIO * view.w * view.h) continue;
    area += a;
    if (a > 0) parts.push(el);
  }
  if (area === 0) return null;
  return mainHeading(doc) !== headingBefore || area >= BIG_CHANGE_RATIO * view.w * view.h ? parts : null;
}

/**
 * 0.4.29 (spec extension-spa-0428-retours, P2-1) : ce qui est apparu depuis le clic est un menu (ou une liste
 * déroulante) : un bloc posé par-dessus la page, trop petit pour valoir un nouvel écran. La barre le dit alors avec
 * ses mots (« Menu ouvert : ce n'est pas une nouvelle étape »).
 */
export function menuShown(appeared: Iterable<Element>): boolean {
  for (const el of appeared) {
    if (!el.isConnected || el.closest(`[data-fd-ui],${PASSING}`) || !isVisible(el)) continue;
    const role = '[role="menu"],[role="listbox"]';
    if (el.matches(role) || el.querySelector(role)) return true;
    const pos = getComputedStyle(el).position;
    if (pos === 'fixed' || pos === 'absolute') return true;
  }
  return false;
}
