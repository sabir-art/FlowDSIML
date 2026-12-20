/**
 * Copie HTML et composants à « shadow DOM » (Lit, composants web : menus, onglets, fenêtres).
 *
 * Un composant range ses enfants dans des emplacements (slots) de son arbre caché. Un enfant sans
 * emplacement, ou dont l'emplacement est dans une partie fermée (menu replié), n'est PAS affiché par la
 * page. La copie ne reprend pas l'arbre caché : ces enfants y redevenaient visibles, et un menu replié sur
 * le site s'étalait grand ouvert sur la copie (constat du lot 14 sur un vrai site de documentation).
 *
 * On relève donc, avant la copie, les enfants qu'un composant n'affiche pas, pour les cacher aussi dans la
 * copie. Limite connue : ce que le composant dessine lui-même dans son arbre caché (une icône, un bouton)
 * n'est pas copié ; l'enregistrement vivant, lui, le rejoue.
 */

/** Arbre caché d'un élément, ouvert ou fermé (Chrome le donne aux scripts de contenu). */
function shadowOf(el: Element): ShadowRoot | null {
  if (el.shadowRoot) return el.shadowRoot;
  const dom = (
    globalThis as { chrome?: { dom?: { openOrClosedShadowRoot?: (e: Element) => ShadowRoot | null } } }
  ).chrome?.dom;
  try {
    return dom?.openOrClosedShadowRoot?.(el as HTMLElement) ?? null;
  } catch {
    return null;
  }
}

/** L'élément est-il affiché par la page (dans l'arbre rendu) ? */
const shown = (el: Element): boolean =>
  typeof el.checkVisibility === 'function' ? el.checkVisibility() : el.getClientRects().length > 0;

/**
 * Enfants directs de composants à shadow DOM que la page n'affiche pas, alors que leur propre style les
 * afficherait (ceux que le CSS de la page cache déjà restent cachés dans la copie sans notre aide).
 */
export function hiddenByShadow(
  root: ParentNode,
  opts: { shadow?: (el: Element) => ShadowRoot | null; shown?: (el: Element) => boolean } = {},
): Element[] {
  const shadow = opts.shadow ?? shadowOf;
  const isShown = opts.shown ?? shown;
  const out: Element[] = [];
  for (const host of root.querySelectorAll('*')) {
    if (host.closest('[data-fd-ui]') || !shadow(host)) continue;
    for (const child of host.children) {
      if (isShown(child)) continue;
      if (getComputedStyle(child).display === 'none') continue;
      out.push(child);
    }
  }
  return out;
}

/** Cache dans la copie un élément que le composant n'affichait pas. */
export function hideInCopy(copy: Element): void {
  copy.setAttribute('style', `${copy.getAttribute('style') ?? ''};display:none!important`);
  copy.setAttribute('data-fd-unslotted', '');
}
