/**
 * Copie HTML : position de défilement des zones internes (lot 18, limite L21).
 * `cloneNode` ne garde pas le défilement : la grille d'un agenda repartait de minuit, le corps d'un tableur
 * de sa première ligne. On note donc la position de chaque zone défilée dans un attribut de la copie,
 * `data-fd-scroll="<haut>,<gauche>"` ; le lecteur la repose à l'ouverture (`packages/player-core`).
 *
 * Format convenu avec le nettoyage commun : deux entiers positifs ou nuls, sans espace, 7 chiffres au plus.
 * Jamais sur `html` ni `body` : le défilement de la page a déjà son mécanisme.
 */
export const SCROLL_ATTR = 'data-fd-scroll';
const MAX = 9_999_999;

/** Valeur de l'attribut, ou `null` si la zone n'est pas défilée. */
export function scrollValue(top: number, left: number): string | null {
  // Page de droite à gauche : `scrollLeft` est négatif, on écrit 0 (sinon le nettoyage retire tout l'attribut)
  const clamp = (n: number) => Math.min(MAX, Math.max(0, Math.round(Number.isFinite(n) ? n : 0)));
  const t = clamp(top);
  const l = clamp(left);
  return t > 0 || l > 0 ? `${t},${l}` : null;
}

/**
 * 0.4.31 : défilement de la page entière au moment de la copie, pour `steps.html_meta.scroll` (format convenu
 * avec le lecteur : `{ x, y }`, entiers, pixels CSS du document). `undefined` si la page est en haut à gauche.
 */
export function pageScroll(x: number, y: number): { x: number; y: number } | undefined {
  const clamp = (n: number) => Math.min(MAX, Math.max(0, Math.round(Number.isFinite(n) ? n : 0)));
  const at = { x: clamp(x), y: clamp(y) };
  return at.x > 0 || at.y > 0 ? at : undefined;
}

export function freezeScroll(map: Map<Node, Node>): number {
  let marked = 0;
  for (const [live, copy] of map) {
    // Par le type du nœud, pas par `instanceof` : un nœud d'un cadre recopié vient d'une autre fenêtre
    if (live.nodeType !== 1 || copy.nodeType !== 1) continue;
    const el = live as Element;
    if (el.tagName === 'HTML' || el.tagName === 'BODY') continue;
    const value = scrollValue(el.scrollTop, el.scrollLeft);
    if (!value) continue;
    (copy as Element).setAttribute(SCROLL_ATTR, value);
    marked++;
  }
  return marked;
}
