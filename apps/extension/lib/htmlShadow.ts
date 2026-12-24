/**
 * Copie HTML et composants à « shadow DOM » (Lit, composants web : menus, onglets, fenêtres).
 *
 * Un composant range ses enfants dans des emplacements (slots) de son arbre caché. Un enfant sans
 * emplacement, ou dont l'emplacement est dans une partie fermée (menu replié), n'est PAS affiché par la
 * page. La copie ne reprend pas l'arbre caché : ces enfants y redevenaient visibles, et un menu replié sur
 * le site s'étalait grand ouvert sur la copie (constat du lot 14 sur un vrai site de documentation).
 *
 * La copie reprend donc l'arbre tel qu'il est AFFICHÉ (décision du chef du 20/12, sans toucher au nettoyage
 * commun) : le contenu de l'arbre caché est recopié comme du DOM ordinaire, chaque enfant est rangé à la
 * place de son emplacement, et un enfant que le composant n'affiche pas reste dans la copie, caché. Les
 * styles de l'arbre caché sont recopiés, limités au composant par un attribut (`data-fd-sh`).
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

/** Arbres cachés d'un document, composants imbriqués compris (pour y chercher les données personnelles). */
export function shadowRoots(
  root: ParentNode,
  shadow: (el: Element) => ShadowRoot | null = shadowOf,
): ShadowRoot[] {
  const out: ShadowRoot[] = [];
  const visit = (scope: ParentNode) => {
    for (const el of scope.querySelectorAll('*')) {
      if (el.closest('[data-fd-ui]')) continue;
      const sr = shadow(el);
      if (sr) {
        out.push(sr);
        visit(sr);
      }
    }
  };
  visit(root);
  return out;
}

/** Coupe une liste de sélecteurs sur ses virgules de premier niveau (pas celles de `:is(a, b)`). */
export function splitSelectors(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of list) {
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

/**
 * Sélecteur d'un arbre caché, réécrit pour la copie à plat : il ne vaut que dans le composant marqué
 * `data-fd-sh="id"`. `:host` devient le composant, `::slotted(x)` devient `x` (l'emplacement n'existe plus).
 */
export function scopeSelector(list: string, id: string): string {
  const host = `[data-fd-sh="${id}"]`;
  return splitSelectors(list)
    .map((sel) => {
      const flat = sel.replace(/[^\s>+~]*::slotted\(([^)]*)\)/g, '$1');
      if (!/:host\b/.test(flat)) return `${host} ${flat}`;
      return flat
        .replace(/:host-context\(([^)]*)\)/g, `$1 ${host}`)
        .replace(/:host\(([^)]*)\)/g, `${host}$1`)
        .replace(/:host\b/g, host);
    })
    .join(', ');
}

/** Règles d'une feuille de l'arbre caché, limitées au composant. */
function scopeRules(rules: CSSRuleList, id: string): string {
  const out: string[] = [];
  for (const r of rules) {
    const text = r.cssText;
    const open = text.indexOf('{');
    if ('selectorText' in r && open > 0)
      out.push(`${scopeSelector((r as CSSStyleRule).selectorText, id)} ${text.slice(open)}`);
    else if ('cssRules' in r && open > 0 && !/^@(keyframes|font-face|page|property)/i.test(text))
      // @media, @supports, @layer, @container : mêmes règles à l'intérieur
      out.push(`${text.slice(0, open)}{ ${scopeRules((r as CSSGroupingRule).cssRules, id)} }`);
    else if (!/^@import/i.test(text)) out.push(text);
  }
  return out.join('\n');
}

/** Styles d'un arbre caché (balises <style> et feuilles adoptées), limités au composant. */
function scopedCss(sr: ShadowRoot, id: string): string {
  const sheets: CSSStyleSheet[] = [];
  try {
    sheets.push(...(sr.styleSheets ?? []), ...(sr.adoptedStyleSheets ?? []));
  } catch {
    /* feuilles illisibles : le composant est copié sans ses styles propres */
  }
  const out: string[] = [];
  for (const sheet of sheets) {
    try {
      out.push(scopeRules(sheet.cssRules, id));
    } catch {
      /* feuille d'un autre site, illisible */
    }
  }
  return out.join('\n');
}

/**
 * Copie d'un document telle qu'il est AFFICHÉ : arbres cachés mis à plat, enfants rangés à la place de
 * leur emplacement. Rend la copie, la table « nœud vivant → nœud copié » (arbres cachés compris) et les
 * styles des arbres cachés.
 */
export function cloneFlat(
  root: Element,
  opts: { shadow?: (el: Element) => ShadowRoot | null; shown?: (el: Element) => boolean } = {},
): { clone: Element; map: Map<Node, Node>; css: string } {
  const shadow = opts.shadow ?? shadowOf;
  const isShown = opts.shown ?? shown;
  const map = new Map<Node, Node>();
  const css: string[] = [];
  let hosts = 0;
  const walk = (node: Node, into: Node | null): Node | null => {
    if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.COMMENT_NODE) {
      const c = node.cloneNode(false);
      map.set(node, c);
      into?.appendChild(c);
      return c;
    }
    if (!(node instanceof Element)) return null;
    // Emplacement d'un arbre caché : remplacé par ce qu'il affiche (enfants rangés, sinon son contenu propre)
    if (node.tagName === 'SLOT' && node.getRootNode() instanceof ShadowRoot && into) {
      const assigned = (node as HTMLSlotElement).assignedNodes();
      for (const a of assigned.length ? assigned : [...node.childNodes]) if (!map.has(a)) walk(a, into);
      return null;
    }
    // Un <template> garde son contenu inerte (il n'est pas dans ses enfants)
    const c = node.cloneNode(node.tagName === 'TEMPLATE') as Element;
    map.set(node, c);
    into?.appendChild(c);
    if (node.tagName === 'TEMPLATE') return c;
    const sr = node.closest('[data-fd-ui]') ? null : shadow(node);
    if (!sr) {
      for (const k of node.childNodes) walk(k, c);
      return c;
    }
    const id = String(++hosts);
    c.setAttribute('data-fd-sh', id);
    css.push(scopedCss(sr, id));
    for (const k of sr.childNodes) walk(k, c);
    // Enfants du composant : ceux qu'il n'a rangés nulle part restent dans la copie, cachés
    for (const k of node.children) {
      if (!map.has(k)) {
        const copy = walk(k, c);
        if (copy instanceof Element) hideInCopy(copy);
      } else if (!isShown(k) && getComputedStyle(k).display !== 'none') hideInCopy(map.get(k) as Element);
    }
    return c;
  };
  const clone = walk(root, null) as Element;
  return { clone, map, css: css.filter(Boolean).join('\n') };
}

/** Cache dans la copie un élément que le composant n'affichait pas. */
export function hideInCopy(copy: Element): void {
  copy.setAttribute('style', `${copy.getAttribute('style') ?? ''};display:none!important`);
  copy.setAttribute('data-fd-unslotted', '');
}
