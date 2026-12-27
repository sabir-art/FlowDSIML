/**
 * Lecture « vivante » d'une page capturée (D16, 08/12 : aucun script bloqué). Tous les scripts de la page
 * s'exécutent, sans CSP, dans l'iframe à origine opaque (sandbox="allow-scripts", jamais allow-same-origin) :
 * c'est la seule isolation, elle sépare la page du compte TutoClick de la personne qui regarde.
 * Une origine opaque interdit à la page son stockage, son historique et beaucoup de requêtes : la couche de
 * COMPATIBILITÉ ci-dessous la fait tourner quand même. Elle ne bloque aucun script.
 *  - réseau : une lecture (GET) enregistrée à la capture est rejouée (clé : méthode + adresse normalisée,
 *    paramètres triés) ; une lecture non enregistrée ne sort pas : la page reçoit un 404 vide et fait avec
 *    (décision du 25/12 ; la coque le garantit aussi, liveShell.ts) ; une ÉCRITURE (POST, PUT, PATCH, DELETE, sendBeacon,
 *    WebSocket) reçoit un succès fictif et n'est jamais transmise au site du client (décision du 08/12) ;
 *    les détours (Worker, fetch d'un cadre enfant vierge) passent aussi par la couche ou restent inertes ;
 *  - stockage : localStorage, sessionStorage et document.cookie en mémoire, propres à la visite ;
 *    indexedDB en mémoire, vide (liveIdb.ts, r076) ;
 *  - navigation : history et location sont virtuels (adresse d'origine de la page) ; un lien, une
 *    affectation de location ou un envoi de formulaire est transmis au lecteur ({ t: 'nav', url }), qui
 *    affiche la page capturée correspondante ;
 *  - adresses : <base> vers l'adresse d'origine, pour les ressources et les morceaux chargés à la demande.
 * Le mode inerte (htmlFrame.buildSrcdoc) reste celui du canevas d'édition (copie fixe, sans scripts).
 */
import { EMBED_RULES } from '@flowdsiml/core';
import { FRAME_RUNTIME, thumbSrcdoc } from './htmlFrame';
import { dataBlock } from './liveData';
import { LIVE_CHUNKS, type LiveChunk } from './liveChunks';
import { LIVE_FRAMES, type LiveFrameDoc } from './liveFrames';
import { LIVE_IDB } from './liveIdb';
import { LIVE_STUCK } from './liveStuck';
import {
  LIVE_CHILD_DELAY,
  LIVE_HEALTH_DELAY,
  LIVE_HEALTH_EVERY,
  LIVE_TEXT_MAX,
  LIVE_BLANK_EVERY,
  LIVE_VISIBLE,
} from './liveHealth';

/** Script de la page. Dans le HTML, sa place est marquée par <script data-fd-script="id"></script>. */
export interface LiveScript {
  id: string;
  /** Code du script (écrit dans la page, ou téléchargé à la capture). */
  code: string;
  /** Ancien choix de l'auteur (avant D16). Ignoré à la lecture : tous les scripts s'exécutent. */
  keep?: boolean;
  module?: boolean;
  /** Script différé de la page (defer, ou async) : exécuté après la lecture du document, dans l'ordre. */
  defer?: boolean;
  /** Origine affichée (« page », adresse d'un tiers), catégorie (§3.3). */
  source?: string;
  category?: 'page' | 'third' | 'tracking';
}

/** Réponse GET enregistrée pendant la capture. */
export interface LiveResponse {
  method?: string;
  url: string;
  status: number;
  type: string;
  body: string;
}

/** Module chargé par un autre (import statique ou à la demande), servi depuis la capture (pas de CORS). */
export interface LiveModule {
  /** Adresse d'origine du module. */
  url: string;
  code: string;
}

export interface LivePage {
  /** Adresse d'origine de la page (location virtuelle). */
  url: string;
  /** Modules importés par les scripts de la page (morceaux d'une application, chargés à la demande). */
  modules?: LiveModule[];
  /** Scripts classiques chargés à la demande (L23, liveChunks.ts). Absent des captures plus anciennes. */
  chunks?: LiveChunk[];
  /** Cadres du même site (L20, liveFrames.ts), un seul niveau. Absent des captures plus anciennes. */
  frames?: LiveFrameDoc<LivePage>[];
  /** Document, scripts remplacés par leurs marques. */
  html: string;
  scripts: LiveScript[];
  responses: LiveResponse[];
}

/** Statistiques envoyées par la page au lecteur ({ fd: 1, t: 'live', ... }). */
export interface LiveStats {
  replayed: number;
  unreplayed: number;
  writes: number;
}

/**
 * Environnement factice, exécuté avant tout script de la page. ES5 et aucune dépendance : il est écrit
 * tel quel dans le document et désigné par son empreinte dans la CSP.
 */
export const LIVE_SHIM = `(function () {
  'use strict';
  var W = window, P = W.parent, D;
  if (W.__fdLive) return;
  // Texte de la couche : elle se place aussi en tête des cadres que la page écrit (liveFrames.ts)
  var SELF = document.currentScript ? document.currentScript.textContent : '';
  try { D = JSON.parse(document.getElementById('fd-replay').textContent); } catch (e) { D = { url: 'https://page.invalid/', responses: [] }; }
  W.__fdLive = true;
  var realFetch = W.fetch.bind(W);
  // Modules capturés : servis par des adresses blob: (une origine opaque ne peut pas les charger du site,
  // CORS). La carte d'imports, écrite avant tout module de la page, envoie chaque adresse d'origine vers son blob.
  if (D.modules && D.modules.length) {
    var map = {};
    D.modules.forEach(function (m) { map[m.url] = URL.createObjectURL(new Blob([m.code], { type: 'text/javascript' })); });
    document.write('<script type="importmap">' + JSON.stringify({ imports: map }) + '<\\/script>');
  }
  var stats = { replayed: 0, unreplayed: 0, writes: 0 }, statsTimer = 0;
  // Cadre enfant (D.child) : le lecteur n'attend de messages que de la page
  function post(m) { if (D.child) return; m.fd = 1; P.postMessage(m, '*'); }
  function report() { clearTimeout(statsTimer); statsTimer = setTimeout(function () { post({ t: 'live', replayed: stats.replayed, unreplayed: stats.unreplayed, writes: stats.writes }); }, 50); }
  var here = new URL(D.url);
  function abs(u) { try { return new URL(String(u), here.href); } catch (e) { return null; } }
  function key(method, u) {
    var x = abs(u);
    if (!x) return '';
    x.hash = '';
    var ps = [];
    x.searchParams.forEach(function (v, k) { ps.push([k, v]); });
    ps.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0; });
    x.search = '';
    ps.forEach(function (p) { x.searchParams.append(p[0], p[1]); });
    return String(method || 'GET').toUpperCase() + ' ' + x.href;
  }
  var table = {};
  (D.responses || []).forEach(function (r) { table[key(r.method || 'GET', r.url)] = r; });
  // Scripts classiques à la demande : servis depuis la capture (liveChunks.ts)
  var chunkOf = (${LIVE_CHUNKS})(D.chunks, key);
  /** Réponse de la couche : enregistrée, succès fictif d'une écriture, ou null (lecture non enregistrée). */
  function answer(method, u) {
    var m = String(method || 'GET').toUpperCase();
    if (m === 'GET' || m === 'HEAD') {
      var r = table[key('GET', u)];
      if (r) { stats.replayed++; report(); return { status: r.status, type: r.type, body: m === 'HEAD' ? '' : r.body }; }
      // Chargeur qui lit le code d'un script pour l'évaluer lui-même
      var c = chunkOf(u);
      if (c !== null) { stats.replayed++; report(); return { status: 200, type: 'text/javascript', body: m === 'HEAD' ? '' : c }; }
      stats.unreplayed++; report();
      return null;
    }
    stats.writes++; report();
    return m === 'DELETE' ? { status: 204, type: 'text/plain', body: '' } : { status: 200, type: 'application/json', body: '{}' };
  }
  var MISSING = { status: 404, type: 'text/plain', body: '' };
  /** Lecture non enregistrée : un 404 vide, rien ne sort. Seules les données de la page elle-même (blob:, data:) se lisent. */
  function live(u, m) {
    var x = abs(u);
    if (!x || !/^(blob|data):$/.test(x.protocol)) return Promise.resolve(MISSING);
    return realFetch(x.href, { method: m, credentials: 'omit' }).then(function (res) {
      return res.text().then(function (t) { return { status: res.status, type: res.headers.get('content-type') || '', body: t }; });
    }).catch(function () { return MISSING; });
  }

  // ----- Réseau -----
  W.fetch = function (input, init) {
    var u = typeof input === 'string' || input instanceof URL ? String(input) : input && input.url;
    var m = (init && init.method) || (input && typeof input === 'object' && input.method) || 'GET';
    var a = answer(m, u);
    var ready = a ? new Promise(function (res) { setTimeout(function () { res(a); }, 0); }) : live(u, String(m).toUpperCase());
    return ready.then(function (r) {
      var empty = r.status === 204 || r.status === 304 || String(m).toUpperCase() === 'HEAD';
      return new Response(empty ? null : r.body, { status: r.status, headers: { 'content-type': r.type } });
    });
  };
  // Classes : EventTarget ne s'appelle pas comme une fonction (EventTarget.call casse la page)
  class FakeXHR extends EventTarget {
    constructor() {
      super();
      this.readyState = 0; this.status = 0; this.statusText = ''; this.responseText = ''; this.response = '';
      this.responseType = ''; this.responseURL = ''; this.timeout = 0; this.withCredentials = false;
      this._h = {}; this._m = 'GET'; this._u = '';
      this.upload = new EventTarget();
    }
  }
  FakeXHR.UNSENT = 0; FakeXHR.OPENED = 1; FakeXHR.HEADERS_RECEIVED = 2; FakeXHR.LOADING = 3; FakeXHR.DONE = 4;
  FakeXHR.prototype._fire = function (type) {
    var ev = new Event(type);
    var h = this['on' + type];
    if (typeof h === 'function') h.call(this, ev);
    this.dispatchEvent(ev);
  };
  FakeXHR.prototype.open = function (m, u) { this._m = m; this._u = u; this.readyState = 1; this._fire('readystatechange'); };
  FakeXHR.prototype.setRequestHeader = function () {};
  FakeXHR.prototype.overrideMimeType = function () {};
  FakeXHR.prototype.getResponseHeader = function (n) { return String(n).toLowerCase() === 'content-type' ? this._h.type || null : null; };
  FakeXHR.prototype.getAllResponseHeaders = function () { return this._h.type ? 'content-type: ' + this._h.type + '\\r\\n' : ''; };
  FakeXHR.prototype.abort = function () { this._aborted = true; };
  FakeXHR.prototype.send = function () {
    var x = this, a0 = answer(x._m, x._u);
    var ready = a0 ? new Promise(function (res) { setTimeout(function () { res(a0); }, 0); }) : live(x._u, String(x._m).toUpperCase());
    ready.then(function (a) {
      if (x._aborted) return;
      x.status = a.status; x.statusText = a.status === 404 ? 'Not Found' : 'OK'; x._h.type = a.type;
      x.responseURL = (abs(x._u) || here).href;
      x.responseText = a.body;
      if (x.responseType === 'json') { try { x.response = a.body ? JSON.parse(a.body) : null; } catch (e) { x.response = null; } }
      else x.response = a.body;
      x.readyState = 4;
      x._fire('readystatechange'); x._fire('load'); x._fire('loadend');
    });
  };
  W.XMLHttpRequest = FakeXHR;
  // WebSocket : un canal qui écrit vers le site, donc inerte (ses envois sont des écritures fictives)
  class Inert extends EventTarget {
    constructor(u) {
      super();
      var s = this;
      s.url = String(u); s.readyState = 0;
      setTimeout(function () { s.readyState = 1; var ev = new Event('open'); if (typeof s.onopen === 'function') s.onopen(ev); s.dispatchEvent(ev); }, 0);
    }
  }
  Inert.prototype.send = function () { stats.writes++; report(); };
  Inert.prototype.close = function () { this.readyState = 3; var ev = new Event('close'); if (typeof this.onclose === 'function') this.onclose(ev); this.dispatchEvent(ev); };
  W.WebSocket = Inert;
  // Autres canaux d'envoi du navigateur : retirés, une page qui les teste prend son repli
  try { delete W.WebTransport; delete W.fetchLater; delete W.RTCPeerConnection; delete W.webkitRTCPeerConnection; } catch (e) {}
  // Pages et fichiers demandés d'avance au site : sans objet ici, et les règles de la coque ne les couvrent pas
  if (typeof HTMLLinkElement !== 'undefined') {
    var LP = HTMLLinkElement.prototype, relD = Object.getOwnPropertyDescriptor(LP, 'rel'), lset = LP.setAttribute;
    var calm = function (v) { return /\\b(preconnect|dns-prefetch|prefetch|prerender|modulepreload)\\b/i.test(String(v)) ? 'x-' + v : v; };
    if (relD && relD.set) Object.defineProperty(LP, 'rel', { configurable: true, enumerable: true, get: relD.get, set: function (v) { relD.set.call(this, calm(v)); } });
    LP.setAttribute = function (k, v) { return lset.call(this, k, String(k).toLowerCase() === 'rel' ? calm(v) : v); };
  }
  // Feuille de style demandée au site par un chargeur : elle ne part pas (coque) et il refuserait l'écran. Les styles de
  // la page sont déjà dans la capture : il reçoit « load »
  W.addEventListener('error', function (e) {
    var t = e.target;
    if (!t || t.nodeName !== 'LINK' || !/stylesheet/i.test(t.rel)) return;
    e.stopImmediatePropagation();
    t.dispatchEvent(new Event('load'));
  }, true);
  function beacon() { stats.writes++; report(); return true; }
  try { Object.defineProperty(Navigator.prototype, 'sendBeacon', { configurable: true, value: beacon }); } catch (e) {}
  // Worker : son réseau est hors de la couche (une écriture y passerait) ; inerte, il ne répond jamais
  class InertWorker extends EventTarget {}
  InertWorker.prototype.postMessage = function () {};
  InertWorker.prototype.terminate = function () {};
  W.Worker = InertWorker; W.SharedWorker = InertWorker;
  // Cadre enfant (about:blank) : son fetch d'origine serait un détour (certaines bibliothèques y prennent un
  // fetch « propre »). Chrome en refuse déjà l'accès depuis une origine opaque ; si un navigateur l'ouvre, la
  // couche réseau y est recopiée dès que la page touche le cadre
  function arm(cw) {
    try {
      if (!cw || cw === W || cw.__fdArmed) return cw;
      cw.__fdArmed = true;
      cw.fetch = W.fetch; cw.XMLHttpRequest = FakeXHR; cw.WebSocket = Inert;
      cw.Worker = InertWorker; cw.SharedWorker = InertWorker;
      Object.defineProperty(cw.Navigator.prototype, 'sendBeacon', { configurable: true, value: beacon });
    } catch (e) {}
    return cw;
  }
  try {
    var ifWin = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
    var ifDoc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentDocument');
    Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', { configurable: true, get: function () { return arm(ifWin.get.call(this)); } });
    Object.defineProperty(HTMLIFrameElement.prototype, 'contentDocument', { configurable: true, get: function () { var d = ifDoc.get.call(this); if (d) arm(d.defaultView); return d; } });
  } catch (e) {}
  // Cadres que la page ouvre : la couche en tête de ceux qu'elle écrit, un encart si l'adresse n'est pas admise
  var notes = (${LIVE_FRAMES})(abs, function () {
    var data = JSON.stringify({ url: here.href, responses: D.responses || [], child: true }).replace(/</g, '\\u003c');
    return '<script type="application/json" id="fd-replay">' + data + '<\\/script><script>' + SELF + '<\\/script>';
  }, D.frames, key, P);

  // ----- Stockage en mémoire, propre à la visite -----
  function Mem() { this._d = {}; }
  Mem.prototype.getItem = function (k) { k = String(k); return Object.prototype.hasOwnProperty.call(this._d, k) ? this._d[k] : null; };
  Mem.prototype.setItem = function (k, v) { this._d[String(k)] = String(v); };
  Mem.prototype.removeItem = function (k) { delete this._d[String(k)]; };
  Mem.prototype.clear = function () { this._d = {}; };
  Mem.prototype.key = function (i) { var ks = Object.keys(this._d); return i < ks.length ? ks[i] : null; };
  Object.defineProperty(Mem.prototype, 'length', { get: function () { return Object.keys(this._d).length; } });
  function define(o, k, d) { try { Object.defineProperty(o, k, d); } catch (e) {} }
  define(W, 'localStorage', { configurable: true, value: new Mem() });
  define(W, 'sessionStorage', { configurable: true, value: new Mem() });
  define(W, 'indexedDB', { configurable: true, value: (${LIVE_IDB})() });
  var jar = {};
  define(document, 'cookie', {
    configurable: true,
    get: function () { return Object.keys(jar).map(function (k) { return k + '=' + jar[k]; }).join('; '); },
    set: function (v) { var kv = String(v).split(';')[0]; var i = kv.indexOf('='); if (i > 0) jar[kv.slice(0, i).trim()] = kv.slice(i + 1).trim(); }
  });

  // ----- État de la page (r076, liveHealth.ts) -----
  // Sans session (jamais publiée), une application protégée rend une page blanche ou sa page de connexion : le
  // lecteur montre alors la copie fixe. Mesure envoyée toutes les ${LIVE_HEALTH_EVERY} ms jusqu'à ${LIVE_HEALTH_DELAY} ms
  // après le chargement (last : la dernière) ; away : la page a quitté son adresse sans action du visiteur.
  var touched = false, away = false, startPath = here.pathname;
  // Geste qui attend un script du site absent de la capture : le lecteur montre la copie fixe (liveStuck.ts)
  var stuck = (${LIVE_STUCK})(abs, (D.chunks || []).concat(D.modules || []).map(function (c) { return c.url; }), here.origin, function () { post({ t: 'stuck' }); });
  function touch() { touched = true; stuck.touch(); }
  W.addEventListener('pointerdown', touch, true);
  W.addEventListener('keydown', touch, true);
  function leaving(u) { if (touched) return; var x = abs(u); if (x && x.pathname !== startPath) away = true; }
  var healthAt = 0, visible = ${LIVE_VISIBLE}, blanks = 0;
  function health() {
    healthAt += ${LIVE_HEALTH_EVERY};
    var last = healthAt >= ${LIVE_HEALTH_DELAY};
    // Texte des nœuds affichables (innerText renverrait aussi celui des scripts d'une page pas encore rendue)
    var txt = '', b = document.body, skip = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1 };
    try {
      var tw = document.createTreeWalker(b || document.documentElement, NodeFilter.SHOW_TEXT);
      for (var n = tw.nextNode(); n && txt.length < ${LIVE_TEXT_MAX}; n = tw.nextNode())
        if (!(n.parentNode && skip[n.parentNode.nodeName])) txt += ' ' + n.nodeValue;
    } catch (e) {}
    var n = notes();
    post({ t: 'health', away: away, login: !!document.querySelector('input[type=password]'), text: txt.slice(0, ${LIVE_TEXT_MAX}), last: last, blank: !visible(), touched: touched, notes: n.notes, videos: n.videos });
    if (!last) setTimeout(health, ${LIVE_HEALTH_EVERY});
  }
  // Cadre capturé qui a une copie fixe : vide après le même délai, la page mère la montre (liveFrames.ts)
  if (D.fallback) setTimeout(function () {
    var b = document.body;
    if (b && (b.innerText || '').trim() === '' && !b.querySelector('img, svg, canvas, video, input, textarea, select'))
      P.postMessage({ fd: 1, t: 'empty' }, '*');
  }, ${LIVE_CHILD_DELAY});
  if (!D.child) setTimeout(health, ${LIVE_HEALTH_EVERY});
  // Écran vide deux contrôles de suite, même après un clic du visiteur : le lecteur montre la copie fixe
  if (!D.child) setInterval(function () { blanks = visible() ? 0 : blanks + 1; if (blanks === 2) post({ t: 'blank' }); }, ${LIVE_BLANK_EVERY});

  // ----- Navigation virtuelle -----
  function go(u, method) {
    var x = abs(u);
    if (!x) return;
    stuck.leave();
    // auto : sans action du visiteur (redirection au chargement), le lecteur n'affiche pas « Aucun lien »
    var auto = !touched;
    leaving(x.href);
    post({ t: 'nav', url: x.href, method: method || 'GET', auto: auto });
  }
  var entries = [{ url: here.href, state: null }], at = 0;
  function setUrl(u) { var x = abs(u); if (x) here = x; }
  define(document, 'URL', { configurable: true, get: function () { return here.href; } });
  define(document, 'documentURI', { configurable: true, get: function () { return here.href; } });
  define(document, 'referrer', { configurable: true, get: function () { return ''; } });
  var H = W.history;
  define(H, 'state', { configurable: true, get: function () { return entries[at].state; } });
  define(H, 'length', { configurable: true, get: function () { return entries.length; } });
  H.pushState = function (st, t, u) { if (u != null) { leaving(u); setUrl(u); } entries = entries.slice(0, at + 1); entries.push({ url: here.href, state: st }); at++; post({ t: 'route', url: here.href }); };
  H.replaceState = function (st, t, u) { if (u != null) { leaving(u); setUrl(u); } entries[at] = { url: here.href, state: st }; post({ t: 'route', url: here.href }); };
  H.go = function (n) {
    var to = at + (n || 0);
    if (!n || to < 0 || to >= entries.length) return;
    at = to; setUrl(entries[at].url);
    setTimeout(function () { W.dispatchEvent(new PopStateEvent('popstate', { state: entries[at].state })); post({ t: 'route', url: here.href }); }, 0);
  };
  H.back = function () { H.go(-1); };
  H.forward = function () { H.go(1); };
  /** location virtuelle, vue par les scripts gardés (portée « with », ou constante en tête d'un module). */
  var loc = {
    assign: function (u) { go(u); },
    replace: function (u) { go(u); },
    reload: function () { go(here.href); },
    toString: function () { return here.href; }
  };
  ['href', 'origin', 'protocol', 'host', 'hostname', 'port', 'pathname', 'search', 'hash'].forEach(function (k) {
    Object.defineProperty(loc, k, {
      enumerable: true,
      get: function () { return here[k]; },
      set: function (v) {
        if (k === 'hash') {
          // Comme un lien d'ancre dans le navigateur : nouvelle entrée d'historique, popstate puis hashchange
          var old = here.href;
          here.hash = v;
          if (here.href === old) return;
          entries = entries.slice(0, at + 1); entries.push({ url: here.href, state: null }); at++;
          W.dispatchEvent(new PopStateEvent('popstate', { state: null }));
          W.dispatchEvent(new HashChangeEvent('hashchange', { oldURL: old, newURL: here.href }));
          post({ t: 'route', url: here.href });
          return;
        }
        var x = new URL(here.href);
        if (k === 'href') { go(v); return; }
        x[k] = v; go(x.href);
      }
    });
  });
  W.__fdLocation = loc;
  // Notre <base> porte l'adresse de la page. Un routeur (Vue, Angular) la lirait comme la racine du site et montrerait
  // l'accueil à la place de la page capturée : lue par un script, elle vaut « / ».
  var baseEl = document.querySelector('base');
  if (baseEl) {
    var baseGet = baseEl.getAttribute;
    baseEl.getAttribute = function (k) { return String(k).toLowerCase() === 'href' ? '/' : baseGet.call(baseEl, k); };
  }
  // Script de la page écrit dans le document : il reprend son adresse d'origine, depuis la racine si le site est le
  // même (certains chargeurs s'arrêtent sans elle, ou redemandent un script dont ils ne trouvent pas la balise). Il
  // s'exécute déjà : le navigateur ne recharge rien.
  W.__fdOwnSrc = function (u) {
    var el = document.currentScript, x = abs(u);
    stuck.own(u);
    if (el && x) Element.prototype.setAttribute.call(el, 'src', x.origin === here.origin ? x.pathname + x.search : x.href);
  };
  // Fenêtre vue par les scripts de la page : la vraie, sauf location (virtuelle) ; ses méthodes natives restent
  // liées à la vraie fenêtre (sinon « Illegal invocation »). Les routeurs lisent window.location : sans elle,
  // ils voient about:srcdoc et n'affichent rien.
  var bound = new Map();
  var WP = new Proxy(W, {
    get: function (t, k) {
      if (k === 'location') return loc;
      if (k === 'window' || k === 'self' || k === 'globalThis' || k === 'frames') return WP;
      var v = Reflect.get(t, k);
      // window[0], frames[0] : cadre enfant, armé comme par contentWindow
      if (typeof k === 'string' && /^[0-9]+$/.test(k)) return arm(v);
      if (typeof v === 'function' && !v.prototype && /\\[native code\\]/.test(Function.prototype.toString.call(v))) {
        var b = bound.get(v);
        if (!b) { b = v.bind(t); bound.set(v, b); }
        return b;
      }
      return v;
    },
    set: function (t, k, v) { if (k === 'location') { go(v); return true; } t[k] = v; return true; },
    has: function (t, k) { return k in t; }
  });
  W.__fdWindow = WP;
  // Une page peut envelopper addEventListener (suivi des tâches d'Angular, outils de mesure) : l'enveloppe passe la fenêtre
  // qu'elle connaît, WP, à la fonction du navigateur, qui la refuse. Traduite ici, au dernier moment : le code de la page ne
  // reçoit pas la vraie fenêtre. Un Proxy garde le nom et le texte « [native code] » de la fonction.
  ['addEventListener', 'removeEventListener', 'dispatchEvent'].forEach(function (k) {
    EventTarget.prototype[k] = new Proxy(EventTarget.prototype[k], {
      apply: function (f, self, args) { return Reflect.apply(f, self === WP ? W : self, args); }
    });
  });
  define(document, 'defaultView', { configurable: true, get: function () { return WP; } });
  var SCOPED = { location: 1, window: 1, self: 1, globalThis: 1, frames: 1 };
  W.__fdScope = new Proxy({}, {
    has: function (t, k) { return SCOPED[k] === 1; },
    get: function (t, k) { return k === 'location' ? loc : SCOPED[k] === 1 ? WP : undefined; },
    set: function (t, k, v) { if (k === 'location') { go(v); return true; } return false; }
  });
  W.open = function () { return null; };
  // Liens et formulaires : après les gestionnaires de la page (phase de bulle), si elle n'a pas déjà empêché
  W.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0) return;
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href');
    e.preventDefault();
    // Ancre : le fragment change (hashchange pour les routeurs par fragment), puis défilement vers la cible
    if (!href || href.charAt(0) === '#') { if (href && href.length > 1) { loc.hash = href; var t = document.getElementById(href.slice(1)); if (t) t.scrollIntoView(); } return; }
    if (/^(javascript|mailto|tel):/i.test(href)) return;
    go(href);
  });
  // L'iframe n'a pas allow-forms : le navigateur bloque l'envoi AVANT l'évènement submit, donc la page ne
  // le verrait jamais. Le clic sur un bouton d'envoi (ou Entrée, qui le simule) est repris ici : contrôle
  // de validité natif (sauf novalidate), puis évènement submit envoyé à la page.
  document.addEventListener('click', function (e) {
    var t = e.target, b = t && t.closest && t.closest('button, input[type=submit], input[type=image]');
    if (!b || e.defaultPrevented) return;
    var type = (b.getAttribute('type') || (b.tagName === 'BUTTON' ? 'submit' : '')).toLowerCase();
    var f = b.form;
    if (!f || (type !== 'submit' && type !== 'image')) return;
    e.preventDefault();
    if (!f.noValidate && !b.formNoValidate && !f.reportValidity()) return;
    var ev;
    try { ev = new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: b }); } catch (x) { ev = new Event('submit', { bubbles: true, cancelable: true }); }
    f.dispatchEvent(ev);
  }, true);
  W.addEventListener('submit', function (e) {
    // La page a géré l'envoi elle-même (fetch, validation) : rien de plus
    if (e.defaultPrevented) return;
    e.preventDefault();
    var f = e.target;
    var m = String((f && f.getAttribute && f.getAttribute('method')) || 'GET').toUpperCase();
    if (m !== 'GET') { stats.writes++; report(); }
    go((f && f.getAttribute && f.getAttribute('action')) || here.href, m);
  });
  report();
})();`;

/**
 * Réponses rejouées dans une page : les siennes d'abord, puis celles des autres pages capturées de la démo
 * (une application à page unique capturée avant un clic ne connaît pas encore la liste que ce clic charge ;
 * la page suivante l'a relevée). Une même adresse n'apparaît qu'une fois.
 */
export function mergeResponses(page: LivePage, all: readonly LivePage[]): LiveResponse[] {
  const seen = new Set<string>();
  const out: LiveResponse[] = [];
  for (const r of [page.responses, ...all.filter((p) => p !== page).map((p) => p.responses)].flat()) {
    const k = `${(r.method ?? 'GET').toUpperCase()} ${r.url}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out;
}

/**
 * Clé d'adresse pour choisir la page capturée d'une navigation : chemin sans barre finale, paramètres
 * triés, sans fragment (même idée que html_link_key côté base).
 */
export function pageKey(url: string): string {
  try {
    const u = new URL(url);
    const ps = [...u.searchParams.entries()].sort(([a, x], [b, y]) => (a + '=' + x < b + '=' + y ? -1 : 1));
    const q = ps.length ? '?' + ps.map(([k, v]) => `${k}=${v}`).join('&') : '';
    return `${u.host}${u.pathname.replace(/\/+$/, '') || '/'}${q}`;
  } catch {
    return '';
  }
}

/**
 * Corps d'un script : fenêtre et location virtuelles. Script classique : portée « with » (ses var restent
 * globales). Module : constantes en tête (un module est strict, « with » y est interdit).
 */
export function wrapScript(s: LiveScript): string {
  // Un </script> écrit dans le code fermerait la balise : on le coupe (sans changer le sens en JS)
  const code = virtualDocLocation(s.code).replace(/<\/(script)/gi, '<\\/$1');
  if (s.module) return modulePrelude(code) + code;
  const own = /^https?:/.test(s.source ?? '') ? `__fdOwnSrc(${jsonInScript(s.source)});` : '';
  return `${own}with (window.__fdScope) {\n${code}\n}`;
}

/**
 * En-tête d'un module : fenêtre et location virtuelles en constantes de module (un module est strict, « with »
 * y est interdit). Un nom que le module déclare lui-même n'est pas redéclaré (erreur de syntaxe sinon).
 */
export function modulePrelude(code: string): string {
  const own = (n: string) => new RegExp(`\\b(?:var|let|const|function|class)\\s+${n}\\b`).test(code);
  // Lot C r109 (site Vite en « 404 ») : globalThis aussi, et les noms globaux de la couche lus directement (une
  // constante globalThis ne peut pas se lire elle-même dans sa déclaration)
  const parts = [
    own('window') ? '' : 'window = __fdWindow',
    own('self') ? '' : 'self = __fdWindow',
    own('globalThis') ? '' : 'globalThis = __fdWindow',
    own('location') ? '' : 'location = __fdLocation',
  ].filter(Boolean);
  return parts.length ? `const ${parts.join(', ')};\n` : '';
}

/**
 * Lot C r109 : `document.location` ne peut pas être redéfini (propriété figée du navigateur) ; un routeur qui le lit
 * verrait about:srcdoc et afficherait sa page 404. Il est réécrit vers la location virtuelle (lecture et affectation).
 */
export function virtualDocLocation(code: string): string {
  return code.replace(/(?<![\w$.])document\.location\b/g, '__fdScope.location');
}

/** Adresse à résoudre depuis le module (texte d'une expression, écrite dans le code servi). */
const RELATIVE = '/^\\.{0,2}\\//';
/** Import à la demande dont l'adresse est calculée : import(e), import(`./${nom}.js`). Une méthode nommée « import » n'en est pas un. */
const COMPUTED_IMPORT = /(?<![\w$.])import\s*\((?!\s*["')])(?![\w$,\s]*\)\s*\{)/g;

/**
 * Adresses des imports d'un module rendues absolues (base : l'adresse d'origine du module). Un module servi par
 * une adresse blob: ne sait pas résoudre « ./morceau.js » ; une fois absolue, la carte d'imports la trouve.
 * Une adresse calculée l'est au moment de l'import ; import.meta redonne l'adresse d'origine.
 */
export function absoluteImports(code: string, base: string): string {
  const abs = (spec: string) => {
    try {
      return new URL(spec, base).href;
    } catch {
      return spec;
    }
  };
  const out = code
    .replace(
      /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(["'])((?:\.{1,2})?\/[^"'\n]+)\2/g,
      (_m, pre: string, _q: string, spec: string) => `${pre}"${abs(spec)}"`,
    )
    // Accents graves sans partie calculée (outils de compilation récents) : une adresse comme une autre
    .replace(
      /(\bimport\s*\(\s*)`((?:\.{1,2})?\/[^`\n$\\]+)`/g,
      (_m, pre: string, spec: string) => `${pre}"${abs(spec)}"`,
    )
    .replace(/\bimport\.meta\.url\b/g, () => JSON.stringify(base));
  const from = JSON.stringify(base);
  let head = '';
  let body = out.replace(COMPUTED_IMPORT, '__fdImport(');
  if (body !== out)
    head += `const __fdImport = (s) => import(${RELATIVE}.test(s) ? new URL(s, ${from}).href : s);\n`;
  if (/\bimport\.meta\.resolve\b/.test(body)) {
    // Chargeurs récents (Vite) : le navigateur ne résout rien depuis une adresse blob:
    body = body.replace(/\bimport\.meta\.resolve\b/g, '__fdResolve');
    head += `const __fdResolve = (s) => ${RELATIVE}.test(s) ? new URL(s, ${from}).href : import.meta.resolve(s);\n`;
  }
  return head + body;
}

const jsonInScript = (v: unknown) =>
  JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');

const attr = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Vidéos et cartes écrites dans la page : la réception ne garde pas « frameborder », leur bordure en relief est retirée. */
const EMBED_STYLE = `<style>:where(${EMBED_RULES.map((r) => `iframe[src^="${r.out}"]`).join()}){border:0}</style>`;

/**
 * Document srcdoc d'une page vivante : adresse de base et données de rejeu en tête, couche de compatibilité
 * avant tout, chaque script de la page à sa place, script du cadre en fin de corps. Aucune CSP : aucun script
 * n'est bloqué (D16). Les balises <script> sans marque sont retirées, sauf les blocs de données (liveData.ts).
 * Le lecteur l'affiche dans sa coque (buildLiveHost, liveShell.ts), jamais seul.
 * child : document d'un cadre de la page ; même couche, mais il ne parle pas au lecteur (ni messages, ni script du
 * cadre). fallback : il a une copie fixe, montrée s'il reste vide.
 */
export async function buildLiveSrcdoc(page: LivePage, child?: { fallback: boolean }): Promise<string> {
  const byId = new Map(page.scripts.map((s) => [s.id, s]));
  const modules = (page.modules ?? []).map((m) => ({
    url: m.url,
    code: modulePrelude(m.code) + virtualDocLocation(absoluteImports(m.code, m.url)),
  }));
  // Module de la page que d'autres modules importent aussi : une seule copie, sinon l'application tourne en double
  const shared = new Set<string>();
  for (const { source, code, module } of page.scripts) {
    if (!module || !source || !/^https?:/.test(source)) continue;
    const quoted = JSON.stringify(source);
    if (!modules.some((m) => m.url === source || m.code.includes(quoted))) continue;
    shared.add(source);
    if (!modules.some((m) => m.url === source))
      modules.push({
        url: source,
        code: modulePrelude(code) + virtualDocLocation(absoluteImports(code, source)),
      });
  }
  const chunks = (page.chunks ?? []).map((c) => ({ url: c.url, code: wrapScript({ id: '', code: c.code }) }));
  const frames = await Promise.all(
    (child ? [] : (page.frames ?? [])).map(async ({ id, url, el, live, fixed }) => ({
      id,
      url,
      el,
      live: live && url ? await buildLiveSrcdoc({ ...live, url }, { fallback: !!fixed }) : undefined,
      fixed: fixed ? thumbSrcdoc(fixed) : undefined,
    })),
  );
  const head =
    `<base href="${attr(page.url)}">` +
    '<meta name="referrer" content="no-referrer">' +
    EMBED_STYLE +
    `<script type="application/json" id="fd-replay">${jsonInScript({ url: page.url, responses: page.responses, modules, chunks, frames, ...(child ? { child: true, fallback: child.fallback } : {}) })}</script>` +
    `<script>${LIVE_SHIM}</script>`;
  // Les <base> et meta http-equiv de la page sont retirés : la nôtre donne l'adresse d'origine
  let doc = page.html.replace(/<meta[^>]+http-equiv[^>]*>/gi, '').replace(/<base\b[^>]*>/gi, '');
  // Scripts différés (defer, async) : en fin de corps, dans leur ordre, comme le navigateur les exécute
  const later: string[] = [];
  doc = doc.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (_m, attrs: string, text: string) => {
    const id = /\bdata-fd-script="([^"]+)"/.exec(attrs)?.[1];
    const s = id ? byId.get(id) : undefined;
    if (!s) return dataBlock(attrs, text);
    if (s.module && s.source && shared.has(s.source))
      return `<script type="module">import ${jsonInScript(s.source)};</script>`;
    const body = wrapScript(
      s.module && /^https?:/.test(s.source ?? '') ? { ...s, code: absoluteImports(s.code, s.source!) } : s,
    );
    const tag = s.module ? `<script type="module">${body}</script>` : `<script>${body}</script>`;
    if (s.defer && !s.module) {
      later.push(tag);
      return '';
    }
    return tag;
  });
  doc = /<head[^>]*>/i.test(doc) ? doc.replace(/<head([^>]*)>/i, (m) => m + head) : head + doc;
  const runtime = later.join('') + (child ? '' : `<script>${FRAME_RUNTIME}</script>`);
  return /<\/body\s*>/i.test(doc)
    ? doc.replace(/<\/body\s*>(?![\s\S]*<\/body)/i, (m) => runtime + m)
    : doc + runtime;
}
