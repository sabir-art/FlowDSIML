/**
 * Lecture vivante : défilement des zones internes (L21). La copie fixe porte la position de chaque zone au moment de
 * la capture (data-fd-scroll « haut,gauche ») ; la page vivante repart du document du serveur, sans elle. Le lecteur
 * décrit donc ces zones à partir de la copie fixe, et la page vivante les retrouve dans son propre rendu.
 */

export interface ScrollZone {
  /** Sélecteurs de la zone, du plus sûr au plus large ; le premier qui désigne une zone assez grande est gardé. */
  sels: string[];
  top: number;
  left: number;
}

/** Bornes des messages : au-delà, la page n'est pas une page normale. */
const MAX_ZONES = 50;

const quoted = (v: string) => `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** Chemin de `from` (exclu) à l'élément, par balise et rang parmi les balises de même nom. */
function pathTo(el: Element, from: Element): string {
  const parts: string[] = [];
  for (let e: Element | null = el; e && e !== from; e = e.parentElement) {
    let n = 1;
    for (let p = e.previousElementSibling; p; p = p.previousElementSibling) if (p.tagName === e.tagName) n++;
    parts.unshift(`${e.tagName.toLowerCase()}:nth-of-type(${n})`);
  }
  return parts.join(' > ');
}

/** Sélecteurs d'une zone : par le plus proche identifiant, par ses classes si elles sont seules, par son chemin. */
function selectorsOf(el: Element, doc: Document): string[] {
  const out: string[] = [];
  const anchor = el.closest('[id]');
  if (anchor && anchor !== doc.body) {
    const id = `[id=${quoted(anchor.id)}]`;
    if (doc.querySelectorAll(id).length === 1) out.push(anchor === el ? id : `${id} > ${pathTo(el, anchor)}`);
  }
  const classes = [...el.classList].map((c) => `[class~=${quoted(c)}]`).join('');
  if (classes) {
    const byClass = el.tagName.toLowerCase() + classes;
    if (doc.querySelectorAll(byClass).length === 1) out.push(byClass);
  }
  out.push(`body > ${pathTo(el, doc.body)}`);
  return out.filter((s) => s.length <= 2000);
}

/** Zones défilées de la copie fixe (HTML nettoyé), à reposer dans la page vivante. */
export function scrollZonesOf(fixedHtml: string): ScrollZone[] {
  if (!fixedHtml.includes('data-fd-scroll')) return [];
  const doc = new DOMParser().parseFromString(fixedHtml, 'text/html');
  const out: ScrollZone[] = [];
  for (const el of doc.body.querySelectorAll('[data-fd-scroll]')) {
    const m = /^(\d{1,7}),(\d{1,7})$/.exec(el.getAttribute('data-fd-scroll') ?? '');
    if (m && out.length < MAX_ZONES)
      out.push({ sels: selectorsOf(el, doc), top: Number(m[1]), left: Number(m[2]) });
  }
  return out;
}

/**
 * Fonction (texte ES5, écrite dans le script du cadre). Une application dessine sa page après coup, parfois en
 * plusieurs fois : chaque zone est reposée tant qu'elle n'est pas à sa place, pendant 4 s au plus, et jamais après un
 * geste du visiteur. « instant » : un défilement doux se verrait. `page` : défilement de la page entière à la capture
 * (ou null). Rend une fonction qui laisse la page où elle est : une bulle vient de l'amener sur son élément.
 */
export const LIVE_SCROLL = `function (zones, page) {
  var end = Date.now() + 4000, timer = 0;
  function stop() { clearInterval(timer); ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (t) { removeEventListener(t, stop, true); }); }
  function find(z) {
    for (var i = 0; i < z.sels.length; i++) {
      var el = null;
      try { el = document.querySelector(z.sels[i]); } catch (e) {}
      // Assez grande pour la position : sinon ce n'est pas elle, ou elle n'est pas encore remplie
      if (el && el.scrollHeight - el.clientHeight >= z.top - 1 && el.scrollWidth - el.clientWidth >= z.left - 1) return el;
    }
    return null;
  }
  function put() {
    var root = document.scrollingElement || document.documentElement;
    if (page && root) {
      // Page plus courte que prévu, ou pas encore remplie : au plus bas possible
      var y = Math.min(page.y, root.scrollHeight - root.clientHeight), x = Math.min(page.x, root.scrollWidth - root.clientWidth);
      if (Math.abs(root.scrollTop - y) > 1 || Math.abs(root.scrollLeft - x) > 1) root.scrollTo({ top: y, left: x, behavior: 'instant' });
    }
    zones.forEach(function (z) {
      var el = find(z);
      if (el && (Math.abs(el.scrollTop - z.top) > 1 || Math.abs(el.scrollLeft - z.left) > 1)) el.scrollTo({ top: z.top, left: z.left, behavior: 'instant' });
    });
    if (Date.now() > end) stop();
  }
  if (!zones.length && !page) return null;
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (t) { addEventListener(t, stop, true); });
  timer = setInterval(put, 60);
  put();
  return function () { page = null; };
}`;
