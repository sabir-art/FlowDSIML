/**
 * Vidéo de fond (spec vivant-video §9), critères qui ne se voient qu'au rendu : le cadre ne reçoit pas les clics, ou il
 * couvre son conteneur, qui le coupe des deux côtés (forme générique d'un fond « cover »). Des deux côtés, car une vraie
 * vidéo trop large pour sa colonne ne dépasse que d'un seul. Appelée par l'extension sur la page capturée, et par le
 * lecteur, qui en écrit le texte dans la page vivante : elle n'utilise que son paramètre.
 */
export function isBackdrop(el: Element): boolean {
  const view = el.ownerDocument.defaultView;
  if (!view) return false;
  if (view.getComputedStyle(el).pointerEvents === 'none') return true;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  // Premier ancêtre qui coupe, à trois niveaux au plus ; jamais la page elle-même
  let p = el.parentElement;
  for (let i = 0; i < 3 && p && p !== el.ownerDocument.body; i++) {
    const s = view.getComputedStyle(p);
    const x = s.overflowX === 'hidden' || s.overflowX === 'clip';
    const y = s.overflowY === 'hidden' || s.overflowY === 'clip';
    if (x || y) {
      const q = p.getBoundingClientRect();
      return (
        (x && q.left - r.left >= 4 && r.right - q.right >= 4) ||
        (y && q.top - r.top >= 4 && r.bottom - q.bottom >= 4)
      );
    }
    p = p.parentElement;
  }
  return false;
}
