/**
 * Copie HTML : état AFFICHÉ des cases à cocher, des boutons radio et des listes déroulantes.
 * `cloneNode` puis `outerHTML` ne gardent que les attributs : une case cochée par la personne ou par un
 * script de la page (sans attribut `checked`) ressortait décochée dans la copie, et une liste revenait à
 * son premier choix (constat du lot 14 sur un vrai site). On recopie donc l'état vivant dans les attributs
 * de la copie ; le nettoyage commun les garde (décision du 20/12, `packages/core`).
 *
 * Le texte tapé dans un champ n'est PAS recopié : il peut contenir une donnée personnelle ou un mot de
 * passe, et le nettoyage commun le retire de toute façon.
 */
export function freezeFormState(map: Map<Node, Node>): number {
  let changed = 0;
  const set = (el: Element, attr: string, on: boolean) => {
    if (on === el.hasAttribute(attr)) return;
    if (on) el.setAttribute(attr, '');
    else el.removeAttribute(attr);
    changed++;
  };
  for (const [live, copy] of map) {
    // Par le type du nœud, pas par `instanceof` : un nœud d'un cadre recopié vient d'une autre fenêtre
    if (live.nodeType !== 1 || copy.nodeType !== 1) continue;
    const tag = (live as Element).tagName;
    if (tag === 'INPUT') {
      const type = ((live as Element).getAttribute('type') ?? '').toLowerCase();
      if (type === 'checkbox' || type === 'radio')
        set(copy as Element, 'checked', (live as HTMLInputElement).checked);
    } else if (tag === 'OPTION') set(copy as Element, 'selected', (live as HTMLOptionElement).selected);
  }
  return changed;
}
