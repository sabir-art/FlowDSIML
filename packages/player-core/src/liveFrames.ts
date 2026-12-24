/**
 * Lecture vivante : cadres enfants de la page rejouée, adresses admises et garde (D16, lot A ; voir liveShell.ts).
 */
import { VIDEO_NOTE, VIDEO_OF, VIDEO_OFF_NOTE } from './liveVideo';

// ───────────────────────── Cadres capturés ─────────────────────────

/**
 * Cadre du même site gardé avec la page (L20). On le retrouve par sa marque dans le document (data-fd-frame), par son
 * adresse (cadre créé par un script) ou par l'identifiant de son élément (cadre créé vide et rempli par un script).
 */
export interface LiveFrameDoc<Page> {
  id: string;
  /** Adresse d'origine du document (absente d'un cadre rempli par un script). */
  url?: string;
  /** Attribut id de l'élément, pour un cadre sans adresse. */
  el?: string;
  /** Document rejoué avec ses scripts. */
  live?: Page;
  /** Copie fixe, sans script : seule, ou montrée si le document vivant reste vide. */
  fixed?: string;
}

/**
 * Cadres d'une page : les siens, puis ceux des autres pages de la démo, par leur adresse seulement (leurs marques et
 * leurs identifiants n'ont de sens que dans leur page).
 */
export function mergeFrames<Page, T extends { frames?: LiveFrameDoc<Page>[] }>(
  page: T,
  all: readonly T[],
): LiveFrameDoc<Page>[] {
  const out = [...(page.frames ?? [])];
  const seen = new Set(out.map((f) => f.url));
  for (const p of all)
    for (const f of p === page ? [] : (p.frames ?? [])) {
      if (!f.url || seen.has(f.url)) continue;
      seen.add(f.url);
      const { el: _el, ...rest } = f;
      out.push({ ...rest, id: '' });
    }
  return out;
}

// ───────────────────────── Adresses admises ─────────────────────────

/** Pays de Google Maps admis : une règle « frame-src » ne sait pas écrire « google.* ». */
const GOOGLE = ['com', 'fr', 'be', 'ch', 'ca', 'lu', 'de', 'es', 'it', 'nl', 'pt', 'ma', 'tn', 'dz', 'co.uk'];

/**
 * Cartes affichées dans une page vivante, toutes admises aussi dans la copie fixe (allowedFrame de packages/core, le
 * test vérifie l'accord). Une vidéo n'y est jamais : elle prend un encart (liveVideo.ts). Forme commune à la règle
 * « frame-src » et à la garde : début d'adresse.
 */
export const FRAME_SOURCES: readonly string[] = [
  'https://www.openstreetmap.org/export/embed.html',
  'https://openstreetmap.org/export/embed.html',
  ...GOOGLE.flatMap((d) => [`https://www.google.${d}/maps/embed`, `https://google.${d}/maps/embed`]),
];

/**
 * Encart d'un cadre non admis, copié tel quel de docs/ux/specs/vivant-cadres.md §1 : sans script, sans lien, sans
 * l'adresse du site. Rien sous 120 × 60, l'icône seule sous 240 px de large.
 */
export const FRAME_NOTE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Contenu externe non affiché dans la démo</title>
<style>html,body{margin:0;height:100%}body{display:flex;align-items:center;justify-content:center;gap:8px;background:#eceef1;color:#4b5563;font:13px/1.4 system-ui,sans-serif;text-align:center;padding:8px;box-sizing:border-box}
svg{flex:none;width:20px;height:20px}@media (max-width:239px){span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}}
@media (max-width:119px),(max-height:59px){body{display:none}html{background:transparent}}</style></head>
<body><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3a2 2 0 0 0-2 2"/><path d="M19 3a2 2 0 0 1 2 2"/><path d="M21 19a2 2 0 0 1-2 2"/><path d="M5 21a2 2 0 0 1-2-2"/><path d="M9 3h1"/><path d="M9 21h1"/><path d="M14 3h1"/><path d="M14 21h1"/><path d="M3 9v1"/><path d="M21 9v1"/><path d="M3 14v1"/><path d="M21 14v1"/></svg><span>Contenu externe non affiché dans la démo</span></body></html>`;

// ───────────────────────── Garde des cadres ─────────────────────────

/** Texte écrit dans un script : une fin de script y couperait la couche. */
const inScript = (v: string) => JSON.stringify(v).replace(/<\//g, '<\\/');

/**
 * Fonction (texte ES5, écrite dans LIVE_SHIM) appelée avec la fonction qui rend absolue une adresse, celle qui
 * fabrique la tête d'un document enfant, les cadres capturés ({ id, url, el, live, fixed } : documents prêts à écrire)
 * la fonction qui normalise une adresse et la fenêtre parente. Les accès directs (src, srcdoc, setAttribute) sont traités sur le moment ; un
 * Rend une fonction qui compte les encarts visibles ({ notes, videos }). Un
 * cadre écrit en HTML, cloné ou modifié autrement l'est par l'observateur, avant que le navigateur ne l'ouvre.
 */
export const LIVE_FRAMES = `function (abs, headOf, kept, key, up) {
  function none() { return { notes: 0, videos: 0 }; }
  if (typeof HTMLIFrameElement === 'undefined') return none;
  var NOTE = ${JSON.stringify(FRAME_NOTE)}, VIDEO = ${inScript(VIDEO_NOTE)}, OFF = ${JSON.stringify(VIDEO_OFF_NOTE)};
  var videoOf = ${VIDEO_OF}, ids = new WeakMap(), written = [], asker = null;
  var OK = ${JSON.stringify(FRAME_SOURCES)};
  var IP = HTMLIFrameElement.prototype, set0 = Element.prototype.setAttribute, get0 = Element.prototype.getAttribute;
  var srcD = Object.getOwnPropertyDescriptor(IP, 'src'), docD = Object.getOwnPropertyDescriptor(IP, 'srcdoc');
  if (!srcD || !docD) return none;
  // Cadres capturés : par marque, par adresse (exacte, sinon même chemin s'il est seul) et par identifiant d'élément
  var byMark = {}, byUrl = {}, byPath = {}, byEl = {}, shown = [];
  (kept || []).forEach(function (f) {
    if (f.id) byMark[f.id] = f;
    if (f.el) byEl[f.el] = f;
    if (f.url) { var k = key('GET', f.url), p = k.split('?')[0]; byUrl[k] = f; byPath[p] = p in byPath ? null : f; }
  });
  function byAddress(u) { var k = key('GET', u); return byUrl[k] || byPath[k.split('?')[0]] || null; }
  function show(el, f) {
    shown = shown.filter(function (x) { return x.el !== el; });
    if (f.live && f.fixed) shown.push({ el: el, f: f });
    // Cadre rempli par un script : l'éditeur qui l'a créé reste souvent masqué, faute d'avoir pu démarrer
    if (!f.url) el.style.setProperty('visibility', 'visible', 'important');
    put(el, f.live || f.fixed);
  }
  // Document vivant resté vide (il lisait sa page directement, ce que l'isolation interdit) : sa copie fixe
  addEventListener('message', function (e) {
    if (!e.data || e.data.fd !== 1 || e.data.t !== 'empty') return;
    e.stopImmediatePropagation();
    shown.forEach(function (x) { if (x.el.contentWindow === e.source) put(x.el, x.f.fixed); });
  });
  // « Lire la vidéo » : la garde joint l'identifiant (ou relaie celui d'un cadre enfant) et la page ne reçoit rien ; le
  // lecteur contrôle tout (htmlFrame.ts, HtmlStep). Au retour, le focus reprend le même chemin jusqu'au bouton.
  addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.fd !== 1 || (d.t !== 'video' && d.t !== 'video-focus')) return;
    e.stopImmediatePropagation();
    if (d.t === 'video') {
      var el = written.filter(function (x) { return x.isConnected && x.contentWindow === e.source; })[0];
      if (!el) return;
      asker = el;
      up.postMessage({ fd: 1, t: 'video', id: done.get(el) === VIDEO ? ids.get(el) : d.id }, '*');
    } else if (e.source === up && asker && asker.isConnected) { asker.focus(); asker.contentWindow.postMessage(d, '*'); }
  });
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
  function put(el, doc) { if (written.indexOf(el) < 0) written.push(el); done.set(el, doc); set0.call(el, 'srcdoc', doc); }
  function setDoc(el, v) {
    v = String(v); ask(el).srcdoc = v;
    if (el.id && byEl[el.id]) show(el, byEl[el.id]); else put(el, guarded(v));
  }
  function setSrc(el, v) {
    v = String(v);
    var a = ask(el), u = abs(v), href = u ? u.href : '';
    a.src = v;
    if (a.srcdoc !== undefined) return;
    var f = byAddress(v);
    if (v.trim() && f) { show(el, f); return; }
    if (!v.trim() || /^about:blank/i.test(href)) { drop(el); set0.call(el, 'src', v); return; }
    if (/^javascript:/i.test(href)) { drop(el); set0.call(el, 'src', 'about:blank'); return; }
    if (OK.some(function (p) { return href.indexOf(p) === 0; })) { drop(el); set0.call(el, 'src', href); return; }
    var v1 = videoOf(href);
    if (v1) ids.set(el, v1);
    put(el, v1 ? VIDEO : v1 === '' ? OFF : NOTE);
  }
  /** Retire le contenu que la garde avait posé. */
  function drop(el) { if (done.has(el)) { done.delete(el); el.removeAttribute('srcdoc'); } }
  function check(el) {
    var d = get0.call(el, 'srcdoc'), s = get0.call(el, 'src'), a = ask(el);
    if (d !== null) { if (d !== done.get(el)) setDoc(el, d); return; }
    // Marque écrite à la capture : le document gardé, et l'adresse d'origine que la page relit
    var f = byMark[get0.call(el, 'data-fd-frame')];
    if (f && a.src === undefined && s === null) { if (f.url) a.src = f.url; show(el, f); return; }
    if ((s === null || s === '' || s === 'about:blank') && el.id && byEl[el.id]) { show(el, byEl[el.id]); return; }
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
  /** Encarts qui se voient (mêmes seuils que l'encart) : contenus non affichés d'un côté, vidéos à lire de l'autre. */
  return function () {
    var n = none();
    written.forEach(function (el) {
      if (!el.isConnected || el.clientWidth < 120 || el.clientHeight < 60) return;
      var d = done.get(el);
      if (d === VIDEO) n.videos++; else if (d === NOTE || d === OFF) n.notes++;
    });
    return n;
  };
}`;
