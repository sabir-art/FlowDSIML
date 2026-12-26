/**
 * Page vivante : elle ne demande rien au site d'origine : ni donnée, ni script, style, image, police ou média (25/12). Un
 * serveur témoin joue le vrai site et note ce qu'il reçoit, par tous les canaux, y compris depuis un cadre écrit par la
 * page. Aucun script absent de la capture non plus ; ceux de la capture s'exécutent tous (D16). Les réponses
 * enregistrées et les données de la page
 * (blob:, data:) se lisent et s'affichent.
 * Serveur attendu : lecteur sur 5174 (e2e/README.md). BROWSER=firefox ou webkit (tâche « Pages vivantes » de la CI).
 */
require('./_delai.cjs');
const http = require('node:http');
const { moteur, ouvre, texte, cors } = require('./vivant-demo.cjs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

const recu = new Set();
const note = (q) => recu.add(`${q.method} ${q.url.split('?')[0]}`);
const temoin = http.createServer((q, r) => {
  note(q);
  const type = q.url.startsWith('/sse')
    ? 'text/event-stream'
    : q.url.endsWith('.js')
      ? 'text/javascript'
      : q.url.endsWith('.css')
        ? 'text/css'
        : 'text/plain';
  r.writeHead(200, { ...cors, 'content-type': type });
  r.end(
    type === 'text/event-stream' ? 'data: x\n\n' : type === 'text/javascript' ? "dire('script du site')" : '',
  );
});
/** Deuxième site, jamais demandé : seule une connexion ouverte d'avance l'atteindrait. */
let connexions = 0;
const voisin = http.createServer((q, r) => r.end());
voisin.on('connection', () => connexions++);
temoin.on('upgrade', (q, s) => {
  note(q);
  s.destroy();
});

/** Chaque canal, essayé à part : l'échec de l'un n'arrête pas les autres. */
const CODE = `
  window.dire = function (t) { var p = document.createElement('p'); p.textContent = t; document.body.appendChild(p); };
  function essai(f) { try { f(); } catch (e) {} }
  function lien(rel, href, as) { var l = document.createElement('link'); l.rel = rel; if (as) { l.as = as; l.crossOrigin = ''; } l.href = href; document.head.appendChild(l); }
  var S = location.origin;
  essai(function () { fetch('/donnees/fetch').then(function (r) { dire('non enregistrée ' + r.status); }); });
  essai(function () { fetch('/donnees/ecriture', { method: 'POST', body: 'x' }); });
  essai(function () { var x = new XMLHttpRequest(); x.open('GET', '/donnees/xhr'); x.onload = function () { dire('xhr ' + x.status); }; x.send(); });
  essai(function () { new EventSource(S + '/sse'); });
  essai(function () { new WebSocket(S.replace('http', 'ws') + '/ws'); });
  essai(function () { navigator.sendBeacon(S + '/donnees/beacon', 'x'); });
  essai(function () { new Worker(URL.createObjectURL(new Blob(['fetch("' + S + '/donnees/worker")']))); });
  essai(function () { lien('preload', S + '/donnees/preload', 'fetch'); });
  essai(function () {
    var f = document.createElement('iframe');
    f.srcdoc = '<script>fetch("' + S + '/donnees/cadre");new EventSource("' + S + '/sse-cadre")<\\/script>';
    document.body.appendChild(f);
  });
  essai(function () { fetch('/api/enregistree').then(function (r) { return r.text(); }).then(function (t) { dire(t); }); });
  essai(function () { fetch(URL.createObjectURL(new Blob(['lu dans un blob']))).then(function (r) { return r.text(); }).then(dire); });
  essai(function () { fetch('data:text/plain,lu%20en%20data').then(function (r) { return r.text(); }).then(dire); });
  essai(function () { var s = document.createElement('script'); s.src = '/affichage/a.js'; s.onerror = function () { dire('script absent'); }; document.head.appendChild(s); });
  essai(function () { var s = document.createElement('script'); s.src = '/affichage/garde.js'; document.head.appendChild(s); });
  essai(function () { lien('stylesheet', '/affichage/a.css'); });
  essai(function () { var i = new Image(); i.src = '/affichage/a.png'; document.body.appendChild(i); });
  essai(function () { var s = document.createElement('script'); s.type = 'module'; s.src = S + '/affichage/m.js'; document.head.appendChild(s); });
  essai(function () { new Function('u', 'return import(u)')(S + '/affichage/dyn.js').catch(function () { dire('import refusé'); }); });
  essai(function () { var s = document.createElement('style'); s.textContent = '@import "' + S + '/affichage/i.css";@font-face{font-family:X;src:url(' + S + '/affichage/p.woff2)}body{font-family:X;background:url(' + S + '/affichage/f.png)}'; document.head.appendChild(s); });
  essai(function () {
    var d = document.createElement('div');
    d.innerHTML = '<img srcset="' + S + '/affichage/s.png 1x"><video src="' + S + '/affichage/v.mp4" poster="' + S + '/affichage/v.png" autoplay muted></video><audio src="' + S + '/affichage/a.mp3" autoplay></audio><svg><image href="' + S + '/affichage/svg.png"/></svg><input type="image" src="' + S + '/affichage/in.png">';
    document.body.appendChild(d);
  });
  ['icon', 'prefetch', 'manifest'].forEach(function (r) { essai(function () { lien(r, S + '/affichage/lien-' + r); }); });
  ['script', 'style', 'image', 'font'].forEach(function (a) { essai(function () { lien('preload', S + '/affichage/pre-' + a, a); }); });
  ['preconnect', 'dns-prefetch'].forEach(function (r) { essai(function () { lien(r, VOISIN); }); essai(function () { var l = document.createElement('link'); l.rel = r; l.href = VOISIN; document.head.appendChild(l); }); });
  essai(function () { dire('rtc ' + typeof window.RTCPeerConnection); });
  essai(function () { var i = new Image(); i.onload = function () { dire('image en data'); }; i.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'; });
  essai(function () { var s = document.createElement('script'); s.src = URL.createObjectURL(new Blob(["dire('script en blob')"], { type: 'text/javascript' })); document.head.appendChild(s); });`;

(async () => {
  await new Promise((res) => temoin.listen(0, '127.0.0.1', res));
  const SITE = `http://127.0.0.1:${temoin.address().port}`;
  await new Promise((res) => voisin.listen(0, '127.0.0.1', res));
  const code = `var VOISIN = 'http://127.0.0.1:${voisin.address().port}';${CODE}`;
  const b = await moteur.launch();
  const { p, ctx } = await ouvre(b, SITE, code, {
    responses: [
      { url: `${SITE}/api/enregistree`, status: 200, type: 'text/plain', body: 'réponse enregistrée' },
    ],
    chunks: [{ url: `${SITE}/affichage/garde.js`, code: "dire('script de la capture')" }],
  });
  ok(await texte(p, 'réponse enregistrée'), 'une réponse enregistrée est rejouée');
  ok(await texte(p, 'non enregistrée 404'), 'fetch non enregistré : 404 vide');
  ok(await texte(p, 'xhr 404'), 'XMLHttpRequest non enregistré : 404 vide');
  ok(await texte(p, 'lu dans un blob'), 'données de la page : blob: se lit');
  ok(await texte(p, 'lu en data'), 'données de la page : data: se lit');
  ok(await texte(p, 'image en data'), 'image de la page : data: s’affiche');
  ok(await texte(p, 'script en blob'), 'script de la page : blob: s’exécute');
  ok(await texte(p, 'script de la capture'), 'un script à la demande gardé dans la capture s’exécute (D16)');
  ok(await texte(p, 'import refusé'), 'un import absent de la capture échoue, la page le sait');
  ok(await texte(p, 'script absent'), 'un script absent de la capture échoue, la page le sait');
  ok(await texte(p, 'rtc undefined'), 'pas de liaison directe vers un tiers (WebRTC)');
  await p.waitForTimeout(1500);
  const vus = [...recu].sort();
  ok(vus.length === 0, `rien ne parvient au site (${vus.join(', ')})`);
  ok(!(await texte(p, 'script du site', 300)), 'aucun script du site ne s’exécute');
  ok(connexions === 0, `aucune connexion ouverte d’avance (${connexions})`);
  await ctx.close();
  await b.close();
  temoin.close();
  voisin.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
