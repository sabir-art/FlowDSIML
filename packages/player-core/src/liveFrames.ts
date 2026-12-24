/**
 * Lecture vivante : cadres enfants de la page rejouée, adresses admises et garde (D16, lot A ; voir liveShell.ts).
 */

// ───────────────────────── Adresses admises ─────────────────────────

/** Pays de Google Maps admis : une règle « frame-src » ne sait pas écrire « google.* ». */
const GOOGLE = ['com', 'fr', 'be', 'ch', 'ca', 'lu', 'de', 'es', 'it', 'nl', 'pt', 'ma', 'tn', 'dz', 'co.uk'];

/**
 * Lecteurs vidéo et cartes admis dans une page vivante : les mêmes que dans la copie fixe (allowedFrame de
 * packages/core, le test vérifie l'accord). Forme commune à la règle « frame-src » et à la garde : début d'adresse.
 */
export const FRAME_SOURCES: readonly string[] = [
  'https://www.youtube.com/embed/',
  'https://youtube.com/embed/',
  'https://www.youtube-nocookie.com/embed/',
  'https://youtube-nocookie.com/embed/',
  'https://player.vimeo.com/video/',
  'https://www.loom.com/embed/',
  'https://loom.com/embed/',
  'https://www.openstreetmap.org/export/embed.html',
  'https://openstreetmap.org/export/embed.html',
  ...GOOGLE.flatMap((d) => [`https://www.google.${d}/maps/embed`, `https://google.${d}/maps/embed`]),
];

// ───────────────────────── Garde des cadres ─────────────────────────

/**
 * Fonction (texte ES5, écrite dans LIVE_SHIM) appelée avec la fonction qui rend absolue une adresse et celle qui
 * fabrique la tête d'un document enfant. Les accès directs (src, srcdoc, setAttribute) sont traités sur le moment ; un
 * cadre écrit en HTML, cloné ou modifié autrement l'est par l'observateur, avant que le navigateur ne l'ouvre.
 */
export const LIVE_FRAMES = `function (abs, headOf) {
  if (typeof HTMLIFrameElement === 'undefined') return;
  var OK = ${JSON.stringify(FRAME_SOURCES)};
  var IP = HTMLIFrameElement.prototype, set0 = Element.prototype.setAttribute, get0 = Element.prototype.getAttribute;
  var srcD = Object.getOwnPropertyDescriptor(IP, 'src'), docD = Object.getOwnPropertyDescriptor(IP, 'srcdoc');
  if (!srcD || !docD) return;
  /** Ce que la page a demandé, par cadre : { src, srcdoc } (elle relit ses propres valeurs). */
  var asked = new WeakMap(), done = new WeakMap(), head = null;
  function ask(el) { var a = asked.get(el); if (!a) asked.set(el, a = {}); return a; }
  /** Contenu écrit par la page : la couche passe en tête, après un éventuel doctype (sinon mode de compatibilité). */
  function guarded(html) {
    if (head === null) head = headOf();
    // « <!-{2} » : un début de commentaire écrit tel quel dans un script en changerait la lecture
    var m = /^\\s*(?:<!-{2}[\\s\\S]*?-->\\s*)*<!doctype[^>]*>/i.exec(html), at = m ? m[0].length : 0;
    return html.slice(0, at) + head + html.slice(at);
  }
  function put(el, doc) { done.set(el, doc); set0.call(el, 'srcdoc', doc); }
  function setDoc(el, v) { v = String(v); ask(el).srcdoc = v; put(el, guarded(v)); }
  function setSrc(el, v) {
    v = String(v);
    var a = ask(el), u = abs(v), href = u ? u.href : '';
    a.src = v;
    if (a.srcdoc !== undefined) return;
    if (!v.trim() || /^about:blank/i.test(href)) { drop(el); set0.call(el, 'src', v); return; }
    if (/^javascript:/i.test(href)) { drop(el); set0.call(el, 'src', 'about:blank'); return; }
    if (OK.some(function (p) { return href.indexOf(p) === 0; })) { drop(el); set0.call(el, 'src', href); return; }
    put(el, '<!doctype html>');
  }
  /** Retire le contenu que la garde avait posé. */
  function drop(el) { if (done.has(el)) { done.delete(el); el.removeAttribute('srcdoc'); } }
  function check(el) {
    var d = get0.call(el, 'srcdoc'), s = get0.call(el, 'src'), a = ask(el);
    if (d !== null) { if (d !== done.get(el)) setDoc(el, d); return; }
    if (s !== null && !(a.src !== undefined && (s === a.src || s === 'about:blank' || OK.some(function (p) { return s.indexOf(p) === 0; })))) setSrc(el, s);
  }
  Object.defineProperty(IP, 'src', {
    configurable: true, enumerable: true,
    get: function () { var a = asked.get(this); if (!a || a.src === undefined) return srcD.get.call(this); var u = abs(a.src); return u ? u.href : a.src; },
    set: function (v) { setSrc(this, v); }
  });
  Object.defineProperty(IP, 'srcdoc', {
    configurable: true, enumerable: true,
    get: function () { var a = asked.get(this); return (a && a.srcdoc) || ''; },
    set: function (v) { setDoc(this, v); }
  });
  IP.setAttribute = function (k, v) {
    var n = String(k).toLowerCase();
    if (n === 'src') setSrc(this, v); else if (n === 'srcdoc') setDoc(this, v); else set0.call(this, k, v);
  };
  IP.getAttribute = function (k) {
    var n = String(k).toLowerCase(), a = asked.get(this);
    if (a && (n === 'src' || n === 'srcdoc')) return a[n] === undefined ? null : a[n];
    return get0.call(this, k);
  };
  function scan(n) {
    if (n.nodeType !== 1) return;
    if (n instanceof HTMLIFrameElement) check(n);
    var l = n.querySelectorAll('iframe');
    for (var i = 0; i < l.length; i++) check(l[i]);
  }
  var ob = new MutationObserver(function (ms) {
    ms.forEach(function (m) {
      if (m.type === 'attributes') { if (m.target instanceof HTMLIFrameElement) check(m.target); }
      else m.addedNodes.forEach(scan);
    });
  });
  function watch(root) { ob.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'srcdoc'] }); }
  watch(document);
  // Racine d'un composant (shadow DOM) : invisible de l'observateur du document, suivie à sa création
  var shadow = Element.prototype.attachShadow;
  if (shadow) Element.prototype.attachShadow = function () { var r = shadow.apply(this, arguments); watch(r); return r; };
}`;
