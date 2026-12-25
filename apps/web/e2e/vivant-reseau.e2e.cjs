/**
 * Page vivante : aucun appel de données ne sort de la démo (décision du 25/12). Un serveur témoin joue le vrai site et
 * note ce qu'il reçoit : ni lecture, ni écriture, par aucun canal, y compris depuis un cadre écrit par la page. Les
 * réponses enregistrées et les données de la page (blob:, data:) se lisent ; scripts, styles et images se chargent.
 * Serveur attendu : lecteur sur 5174 (e2e/README.md). BROWSER=firefox ou webkit (tâche « Pages vivantes » de la CI).
 */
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
  essai(function () { var s = document.createElement('script'); s.src = '/affichage/a.js'; document.head.appendChild(s); });
  essai(function () { lien('stylesheet', '/affichage/a.css'); });
  essai(function () { var i = new Image(); i.src = '/affichage/a.png'; document.body.appendChild(i); });`;

(async () => {
  await new Promise((res) => temoin.listen(0, '127.0.0.1', res));
  const SITE = `http://127.0.0.1:${temoin.address().port}`;
  const b = await moteur.launch();
  const { p, ctx } = await ouvre(b, SITE, CODE, {
    responses: [
      { url: `${SITE}/api/enregistree`, status: 200, type: 'text/plain', body: 'réponse enregistrée' },
    ],
  });
  ok(await texte(p, 'réponse enregistrée'), 'une réponse enregistrée est rejouée');
  ok(await texte(p, 'non enregistrée 404'), 'fetch non enregistré : 404 vide');
  ok(await texte(p, 'xhr 404'), 'XMLHttpRequest non enregistré : 404 vide');
  ok(await texte(p, 'lu dans un blob'), 'données de la page : blob: se lit');
  ok(await texte(p, 'lu en data'), 'données de la page : data: se lit');
  ok(await texte(p, 'script du site'), 'un script du site se charge toujours');
  await p.waitForTimeout(1500);
  const vus = [...recu].sort();
  const donnees = vus.filter((x) => !x.includes('/affichage/'));
  ok(donnees.length === 0, `aucun appel de données ne parvient au site (${donnees.join(', ')})`);
  ok(
    ['a.css', 'a.js', 'a.png'].every((f) => vus.includes(`GET /affichage/${f}`)),
    `scripts, styles et images demandés au site (${vus.join(', ')})`,
  );
  await ctx.close();
  await b.close();
  temoin.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
