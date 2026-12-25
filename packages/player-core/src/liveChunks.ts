/**
 * Lecture vivante : scripts classiques chargés à la demande (chargeurs AMD, morceaux d'une application), servis
 * depuis la capture (L23, docs/tech/vivant-scripts-et-cadres.md §3.1). Aucun script n'est bloqué : un script absent de
 * la capture échoue : il n'est pas demandé au site (liveShell.ts).
 */

/** Script classique qu'un script de la page a ajouté, ou lu (fetch, XHR) pour l'évaluer. */
export interface LiveChunk {
  /** Adresse d'origine du script. */
  url: string;
  code: string;
}

/**
 * Scripts à la demande d'une page : les siens d'abord, puis ceux des autres pages capturées de la démo (un morceau
 * chargé par un clic n'a été relevé que sur la page suivante). Une même adresse n'apparaît qu'une fois.
 */
export function mergeChunks<T extends { chunks?: LiveChunk[] }>(page: T, all: readonly T[]): LiveChunk[] {
  const byUrl = new Map<string, LiveChunk>();
  for (const p of [page, ...all.filter((x) => x !== page)])
    for (const c of p.chunks ?? []) if (!byUrl.has(c.url)) byUrl.set(c.url, c);
  return [...byUrl.values()];
}

/**
 * Fonction (texte ES5, écrite dans LIVE_SHIM). Reçoit les scripts gardés et la fonction qui normalise une adresse ; rend
 * celle qui donne le code d'une adresse (ou null), pour les lectures par fetch et XHR.
 *  - src, setAttribute('src') : l'adresse devient un blob: du code gardé ; le navigateur gère l'ordre, « load » et
 *    « error ». La page relit l'adresse d'origine (src, getAttribute, document.currentScript.src) ;
 *  - integrity : sans objet, le code est enveloppé (fenêtre et location virtuelles) ;
 *  - document.write : l'adresse est remplacée dans le texte écrit.
 */
export const LIVE_CHUNKS = `function (chunks, key) {
  var code = {}, byPath = {}, blobs = {}, from = {}, asked = new WeakMap();
  if (!chunks || !chunks.length || typeof HTMLScriptElement === 'undefined') return function () { return null; };
  function path(k) { return k.split('?')[0]; }
  chunks.forEach(function (c) {
    var k = key('GET', c.url), p = path(k);
    if (!k || k in code) return;
    code[k] = c.code;
    // Même chemin pour deux scripts (paramètre utile) : seule l'adresse exacte les distingue
    byPath[p] = p in byPath ? null : k;
  });
  /** Clé d'un script gardé : adresse exacte, sinon même chemin (paramètre anti-cache, différent à chaque visite). */
  function find(u) {
    var k = key('GET', u);
    if (!k) return null;
    return k in code ? k : byPath[path(k)] || null;
  }
  function blob(k, u) {
    if (!blobs[k]) blobs[k] = URL.createObjectURL(new Blob([code[k]], { type: 'text/javascript' }));
    if (!from[blobs[k]]) from[blobs[k]] = u;
    return blobs[k];
  }
  var SP = HTMLScriptElement.prototype, set0 = Element.prototype.setAttribute, get0 = Element.prototype.getAttribute;
  var intD = Object.getOwnPropertyDescriptor(SP, 'integrity');
  function full(u) { return key('GET', u) ? new URL(String(u), document.baseURI).href : String(u); }
  function setSrc(el, u) {
    // Un module passe par la carte d'imports (liveFrame.ts)
    var k = el.type === 'module' ? null : find(u);
    if (!k) { asked.delete(el); set0.call(el, 'src', u); return; }
    asked.set(el, String(u));
    el.removeAttribute('integrity');
    set0.call(el, 'src', blob(k, full(u)));
  }
  /** Adresse demandée par la page, si le script est servi depuis la capture. */
  function origin(el) {
    if (asked.has(el)) return asked.get(el);
    return from[get0.call(el, 'src')];
  }
  Object.defineProperty(SP, 'src', {
    configurable: true, enumerable: true,
    get: function () { var o = origin(this), v = o === undefined ? get0.call(this, 'src') : o; return v ? full(v) : ''; },
    set: function (v) { setSrc(this, v); }
  });
  if (intD) Object.defineProperty(SP, 'integrity', {
    configurable: true, enumerable: true, get: intD.get,
    set: function (v) { if (origin(this) === undefined) intD.set.call(this, v); }
  });
  SP.setAttribute = function (k, v) {
    var n = String(k).toLowerCase();
    if (n === 'src') setSrc(this, v);
    else if (n !== 'integrity' || origin(this) === undefined) set0.call(this, k, v);
  };
  SP.getAttribute = function (k) {
    var o = String(k).toLowerCase() === 'src' ? origin(this) : undefined;
    return o === undefined ? get0.call(this, k) : o;
  };
  ['write', 'writeln'].forEach(function (m) {
    var w = document[m];
    document[m] = function () {
      var html = Array.prototype.join.call(arguments, '');
      return w.call(document, html.replace(/(<script\\b[^>]*?\\ssrc\\s*=\\s*)("[^"]*"|'[^']*'|[^\\s>]+)([^>]*>)/gi, function (all, a, q, z) {
        var u = q.replace(/^["']|["']$/g, '').replace(/&amp;/g, '&'), k = /type\\s*=\\s*["']?module/i.test(a + z) ? null : find(u);
        return k ? (a + '"' + blob(k, full(u)) + '"' + z).replace(/\\sintegrity\\s*=\\s*("[^"]*"|'[^']*'|[^\\s>]+)/i, '') : all;
      }));
    };
  });
  return function (u) { var k = find(u); return k ? code[k] : null; };
}`;
