/** Place laissée au fondu quand un élément est ramené dans la vue : largeur du fondu de scrollx.css. */
const FADE = 32;
/** Élément actif de la rangée : onglet, lien de la page ouverte, choix d'un groupe ou étiquette enfoncée. */
const ACTIVE = '[aria-selected="true"], [aria-current="page"], [aria-checked="true"], [aria-pressed="true"]';

/**
 * Rangée `.fd-scroll-x` (r109 A4), sans dépendance à React ni à Preact : l'app et le Centre s'en servent.
 * - `data-more` tant qu'il reste du contenu caché à droite, `data-more-start` si l'on a défilé : scrollx.css en
 *   fait un fondu.
 * - L'élément actif est ramené dans la vue à l'ouverture et à chaque changement, sans animation si le
 *   mouvement est réduit.
 * Rend la fonction qui arrête le suivi.
 */
export function followScrollX(el: HTMLElement): () => void {
  const sync = () => {
    el.toggleAttribute('data-more', el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    el.toggleAttribute('data-more-start', el.scrollLeft > 1);
  };
  const reveal = () => {
    const active = el.querySelector<HTMLElement>(ACTIVE);
    if (!active) return;
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    // Seulement dans la rangée : la page ne défile pas verticalement
    const a = active.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (a.left < r.left) el.scrollBy({ left: a.left - r.left - FADE, behavior });
    else if (a.right > r.right) el.scrollBy({ left: a.right - r.right + FADE, behavior });
  };
  const both = () => {
    sync();
    reveal();
  };
  both();
  el.addEventListener('scroll', sync, { passive: true });
  const ro = new ResizeObserver(both);
  ro.observe(el);
  for (const c of el.children) ro.observe(c);
  // Changement d'onglet (clic, clavier, adresse) : ramené dans la vue
  const mo = new MutationObserver(reveal);
  mo.observe(el, {
    subtree: true,
    attributes: true,
    attributeFilter: ['aria-selected', 'aria-current', 'aria-checked', 'aria-pressed'],
  });
  return () => {
    el.removeEventListener('scroll', sync);
    ro.disconnect();
    mo.disconnect();
  };
}
