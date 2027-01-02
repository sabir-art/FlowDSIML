/**
 * Lot F (F1) : menu « ⋯ » qui mêle des actions et un choix. Relève l'ordre du menu ouvert, « | » pour un filet et
 * « Rôle[○Admin ●Éditeur] » pour le bloc de choix, et la forme de ce bloc.
 */
async function menuMixte(page) {
  const menu = page.getByRole('menu');
  await menu.waitFor();
  // MOTION-01 : le menu s'ouvre de 96 % à 100 % ; les mesures se font une fois l'animation finie
  await menu.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  return menu.evaluate((root) => {
    const cs = (e, p) => getComputedStyle(e, p);
    const couleur = (jeton) => {
      const i = document.createElement('i');
      i.style.color = `var(${jeton})`;
      root.append(i);
      const c = cs(i).color;
      i.remove();
      return c;
    };
    const libelle = (e) => (e.querySelector('.menu-item__txt')?.firstChild ?? e).textContent.trim();
    const radios = [...root.querySelectorAll('[role="menuitemradio"]')];
    const groupes = new Set(radios.map((r) => r.parentElement));
    const g = [...groupes][0];
    const ordre = [...root.children]
      .map((k) =>
        k.getAttribute('role') === 'separator'
          ? '|'
          : k.getAttribute('role') === 'group'
            ? `${document.getElementById(k.getAttribute('aria-labelledby'))?.textContent.trim()}[${[
                ...k.querySelectorAll('[role^="menuitem"]'),
              ]
                .map((r) => (r.getAttribute('aria-checked') === 'true' ? '●' : '○') + libelle(r))
                .join(' ')}]`
            : libelle(k),
      )
      .join(' ');
    const forme =
      groupes.size === 1 &&
      g.getAttribute('role') === 'group' &&
      g.classList.contains('menu-choices') &&
      cs(g).backgroundColor === couleur('--fd-color-surface-sunken') &&
      cs(g.querySelector('.menu-group__label')).textTransform === 'none' &&
      radios.every((r) => {
        const on = r.getAttribute('aria-checked') === 'true';
        const rond = r.querySelector('.menu-radio');
        return (
          cs(r).fontWeight === (on ? '600' : '400') &&
          Math.round(r.getBoundingClientRect().height) === 34 &&
          Math.round(rond.getBoundingClientRect().width) === 16 &&
          rond.getAttribute('aria-hidden') === 'true' &&
          cs(rond).borderTopColor === couleur(on ? '--fd-color-primary' : '--fd-color-border-field') &&
          (cs(rond, '::after').content !== 'none') === on &&
          !r.querySelector('svg')
        );
      });
    return { ordre, forme, detail: g?.outerHTML.slice(0, 400) };
  });
}
module.exports = { menuMixte };
