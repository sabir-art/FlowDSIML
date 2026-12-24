/**
 * L20 : cadres du même site gardés avec la page, dans une page vivante. Cadre écrit dans la page, cadre créé par un
 * script avec une adresse, cadre créé vide et rempli par un script (copie fixe), cadre resté vide (copie fixe). Un
 * serveur témoin joue le vrai site : il ne reçoit rien.
 * Serveur attendu : lecteur sur 5174 (e2e/README.md). Relance locale : WIDTH=390, THEME=dark, SHOTS_DIR=dossier.
 */
const http = require('node:http');
const { chromium } = require('playwright');
const { ouvre, texte, cors } = require('./vivant-demo.cjs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const recu = [];
const temoin = http.createServer((q, r) => {
  recu.push(`${q.method} ${q.url}`);
  r.writeHead(200, { ...cors, 'content-type': 'text/html; charset=utf-8' });
  r.end('<p>Vrai site</p>');
});

(async () => {
  await new Promise((res) => temoin.listen(0, '127.0.0.1', res));
  const SITE = `http://127.0.0.1:${temoin.address().port}`;
  const b = await chromium.launch();

  /** Document vivant d'un cadre : un script, une lecture enregistrée, une écriture. */
  const vivant = (nom, code) => ({
    html: `<!doctype html><html><head><title>${nom}</title></head><body><script data-fd-script="s1"></script></body></html>`,
    scripts: [{ id: 's1', source: 'page', category: 'page', code }],
    responses: [
      { method: 'GET', url: `${SITE}/api/n`, status: 200, type: 'application/json', body: '{"n":7}' },
    ],
  });
  const contenu = (nom) =>
    `var o = function (t) { document.body.appendChild(document.createElement('p')).textContent = t; };
     o('${nom} ' + location.pathname);
     fetch('/api/n').then(function (r) { return r.json(); }).then(function (j) { o('${nom} lu ' + j.n); });
     fetch('/api/n', { method: 'POST' }).then(function (r) { o('${nom} écrit ' + r.status); });
     try { o(parent.document.title); } catch (e) { o('${nom} isolé'); }
     var g = document.createElement('iframe'); g.src = '/profond'; document.body.appendChild(g);`;

  const { p, ctx } = await ouvre(
    b,
    SITE,
    `var c = document.createElement('div'); document.body.appendChild(c);
     c.innerHTML = '<iframe data-fd-frame="f1" title="Écrit"></iframe>';
     var e = document.createElement('iframe'); e.title = 'Créé'; e.setAttribute('sandbox', 'allow-scripts allow-same-origin');
     e.onload = function () { document.body.setAttribute('data-src', e.src); }; e.src = '/graphe?t=' + Date.now(); c.appendChild(e);
     var h = document.createElement('div'); h.style.visibility = 'hidden'; c.appendChild(h);
     var t = document.createElement('iframe'); t.id = 'texte_ifr'; h.appendChild(t);
     try { t.contentDocument.write('<p>saisie</p>'); } catch (x) { document.body.setAttribute('data-refus', '1'); }
     var v = document.createElement('iframe'); v.src = '/muet'; c.appendChild(v);
     var s = document.createElement('iframe'); s.src = '/plus-tard'; c.appendChild(s);
     window.addEventListener('message', function (m) { if (m.data && m.data.t === 'empty') document.body.setAttribute('data-msg', '1'); });`,
    {
      frames: [
        { id: 'f1', url: `${SITE}/ecrit`, live: vivant('Écrit', contenu('Écrit')) },
        { id: 'f2', url: `${SITE}/graphe?t=1`, live: vivant('Graphe', contenu('Graphe')) },
        {
          id: 'f3',
          el: 'texte_ifr',
          fixed:
            '<html><body><p>Texte capturé</p><script>document.body.append("pirate")</script></body></html>',
        },
        {
          id: 'f4',
          url: `${SITE}/muet`,
          live: vivant('Muet', 'parent.document.title;'),
          fixed: '<html><body><p>Copie du cadre muet</p></body></html>',
        },
      ],
    },
    {
      frames: [
        {
          id: 'f1',
          url: `${SITE}/plus-tard`,
          live: vivant('Tard', "document.body.append('Relevé plus tard')"),
        },
      ],
    },
  );
  ok(await texte(p, 'Écrit /ecrit'), 'cadre écrit dans la page : rejoué, à son adresse');
  ok(
    await texte(p, 'Graphe /graphe'),
    'cadre créé par un script : retrouvé par son adresse (paramètre anti-cache)',
  );
  ok(
    (await texte(p, 'Écrit lu 7')) && (await texte(p, 'Graphe lu 7')),
    'lecture enregistrée du cadre rejouée',
  );
  ok(
    (await texte(p, 'Écrit écrit 200')) && (await texte(p, 'Graphe écrit 200')),
    'écriture du cadre : succès fictif',
  );
  ok(
    (await texte(p, 'Écrit isolé')) && (await texte(p, 'Graphe isolé')),
    'cadre et page ne se lisent pas, même si la page demande allow-same-origin',
  );
  ok(await texte(p, 'Texte capturé'), 'cadre rempli par un script : sa copie fixe');
  ok(!(await texte(p, 'pirate', 300)), 'copie fixe : aucun script');
  ok(await texte(p, 'Copie du cadre muet', 6000), 'cadre vivant resté vide : sa copie fixe le remplace');
  ok(await texte(p, 'Relevé plus tard'), 'cadre relevé sur une autre page de la démo');
  let page;
  for (const f of p.frames()) if (await f.locator('body[data-src]').count()) page = f;
  ok(
    await page?.locator('#texte_ifr').isVisible(),
    'copie fixe visible, même si l’éditeur de la page reste masqué faute de démarrer',
  );
  const a = await page?.evaluate(() => ({ ...document.body.dataset }));
  ok(
    new RegExp(`^${SITE}/graphe\\?t=\\d+$`).test(a?.src ?? ''),
    `la page relit l’adresse demandée (${a?.src})`,
  );
  ok(a && a.msg === undefined, 'la page ne voit pas le message « resté vide » de son cadre');
  ok(recu.length === 0, `aucune requête vers le site (${recu.join(', ')})`);
  await ctx.close();
  await b.close();
  temoin.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
