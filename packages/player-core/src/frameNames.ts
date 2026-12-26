/**
 * Éditeur : place des noms repérés dans le texte d'une page HTML (ED-07). L'éditeur donne les noms, la page dit où ils
 * s'affichent ; l'éditeur pose le contour et l'étiquette par-dessus, jamais dans la page.
 */

export interface NameSpot {
  name: string;
  /** Sélecteur de l'élément qui porte le nom (« Masquer »). */
  sel: string;
  /** Texte de cet élément s'il ne contient que du texte : le nom seul peut y être remplacé. */
  text?: string;
  rect: { x: number; y: number; w: number; h: number };
}

/** Au-delà, la page n'est pas une page normale. */
export const MAX_NAMES = 200;

/**
 * Fonction (texte ES5, écrite dans FRAME_RUNTIME). Reçoit l'envoi et le calcul du sélecteur ; rend { set, show }. Un nom
 * déjà flouté, masqué ou supprimé n'a pas de place. `set(noms, true)` amène le premier à l'écran.
 */
export const FRAME_NAMES = `function (post, selectorOf) {
  var list = [], wait = 0, reveal = false, OFF = 'script,style,noscript,template,[data-fd-ui],[data-fd-blurred],[data-fd-hidden],[data-fd-removed]';
  function find() {
    wait = 0;
    var items = [], w = document.createTreeWalker(document.body, 4), r = document.createRange();
    for (var n = w.nextNode(); n && list.length; n = w.nextNode()) {
      var v = n.nodeValue || '', p = n.parentElement;
      for (var i = 0; i < list.length; i++)
        for (var at = v.indexOf(list[i]); at >= 0; at = v.indexOf(list[i], at + list[i].length)) {
          if (items.length >= ${MAX_NAMES} || !p || p.closest(OFF)) break;
          r.setStart(n, at); r.setEnd(n, at + list[i].length);
          if (reveal && !items.length) (p.scrollIntoView({ block: 'center', behavior: 'instant' }), reveal = false);
          var b = r.getBoundingClientRect();
          if (b.width && b.height) items.push({ name: list[i], sel: selectorOf(p), text: p.childElementCount || p.textContent.length > 5000 ? undefined : p.textContent, rect: { x: b.left, y: b.top, w: b.width, h: b.height } });
        }
    }
    post({ t: 'names', items: items });
  }
  function show() { if (list.length && !wait) wait = requestAnimationFrame(find); }
  addEventListener('scroll', show, { passive: true, capture: true });
  addEventListener('resize', show);
  addEventListener('load', show);
  return { show: show, set: function (l, show1) {
    reveal = show1 === true;
    list = Array.isArray(l) ? l.filter(function (x) { return typeof x === 'string' && x && x.length <= 200; }).slice(0, ${MAX_NAMES}) : [];
    find();
  } };
}`;
