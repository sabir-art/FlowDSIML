/**
 * MOTION-01 §2.3 : copie de sortie d'un élément que React retire d'un coup.
 * La copie est rendue dans une racine fantôme FERMÉE : elle garde l'apparence de l'original (feuilles de
 * style du document adoptées, chaîne des ancêtres recréée), mais ni le code, ni les sélecteurs, ni les tests, ni les
 * technologies d'assistance ne la voient. L'hôte est un `div.fd-exit-ghost` vide, inerte et masqué : c'est
 * lui qui porte l'animation de sortie (une animation dans une racine fermée échappe à
 * `document.getAnimations()`, donc aux contrôles).
 */
let sheet: CSSStyleSheet | null = null;
let sheetCount = -1;

/** Toutes les règles du document, une seule fois (refait si une feuille s'ajoute, ex. page chargée à la demande). */
function documentSheet(): CSSStyleSheet {
  if (sheet && sheetCount === document.styleSheets.length) return sheet;
  const css = Array.from(document.styleSheets)
    .map((s) => {
      try {
        return Array.from(s.cssRules)
          .map((r) => r.cssText)
          .join('\n');
      } catch {
        return '';
      }
    })
    .join('\n');
  const next = new CSSStyleSheet();
  // `:root` ne désigne rien dans une racine fantôme : il vise l'élément qui y tient lieu de <html>
  next.replaceSync(css.replace(/:root\b/g, '[data-fd-root]'));
  sheet = next;
  sheetCount = document.styleSheets.length;
  return next;
}

/**
 * Pose à la place de `el` une copie qui joue sa sortie (`animation`, avec les jetons de mouvement), puis la
 * retire à la fin de l'animation, au plus tard après `maxMs`.
 */
export function exitGhost(
  el: HTMLElement,
  opts: { animation: string; drop?: string[]; maxMs?: number; zIndex?: string },
): void {
  const parent = el.parentElement;
  if (!parent) return;
  const r = el.getBoundingClientRect();
  const host = document.createElement('div');
  host.className = 'fd-exit-ghost';
  host.setAttribute('aria-hidden', 'true');
  host.inert = true;
  Object.assign(host.style, {
    position: 'fixed',
    top: `${r.top}px`,
    left: `${r.left}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    margin: '0',
    zIndex: opts.zIndex ?? '5',
    pointerEvents: 'none',
    animation: opts.animation,
  });
  const root = host.attachShadow({ mode: 'closed' });
  root.adoptedStyleSheets = [documentSheet()];
  const copy = el.cloneNode(true) as HTMLElement;
  // Identifiants et attributs gardés : ils restent enfermés dans la racine fermée et des règles les visent
  for (const c of opts.drop ?? []) copy.classList.remove(c);
  Object.assign(copy.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', margin: '0' });
  // Les règles de style visent souvent les ancêtres (`.mk .ed-body > .ed-tool`, thème sur <html>) : on recrée
  // la chaîne entière (balise, classes, attributs), sans boîte (`display: contents`), autour de la copie.
  let inner: Element = copy;
  for (let a: Element | null = el.parentElement; a; a = a.parentElement) {
    const w = document.createElement(
      a.tagName === 'HTML' || a.tagName === 'BODY' ? 'div' : a.tagName.toLowerCase(),
    );
    for (const at of Array.from(a.attributes)) {
      if (at.name !== 'style') w.setAttribute(at.name, at.value);
    }
    w.setAttribute('style', 'display: contents');
    if (a.tagName === 'HTML') w.setAttribute('data-fd-root', '');
    w.appendChild(inner);
    inner = w;
  }
  root.appendChild(inner);
  parent.appendChild(host);
  const done = () => host.remove();
  host.addEventListener('animationend', done, { once: true });
  window.setTimeout(done, opts.maxMs ?? 400);
}
