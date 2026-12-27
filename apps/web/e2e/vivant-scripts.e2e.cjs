/**
 * L23 : scripts classiques chargés à la demande (chargeur AMD, morceaux), servis depuis la capture à la lecture. Un
 * serveur témoin joue le vrai site : il ne reçoit rien, même pour un script absent de la capture (25/12).
 * Serveur attendu : lecteur sur 5174 (e2e/README.md). Relance locale : WIDTH=390, THEME=dark, SHOTS_DIR=dossier.
 */
require('./_delai.cjs');
const http = require('node:http');
const { moteur, ouvre, texte, cors } = require('./vivant-demo.cjs');

const N = 1200;
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

const recu = [];
const temoin = http.createServer((q, r) => {
  recu.push(`${q.method} ${q.url}`);
  r.writeHead(200, { ...cors, 'content-type': 'text/javascript; charset=utf-8' });
  r.end(q.url.startsWith('/js/absent.js') ? "dire('absent du site')" : "dire('vrai site')");
});

/** Petit chargeur AMD : un script par module, dépendances demandées à l'arrivée du code (comme RequireJS). */
const CHARGEUR = `
  window.dire = function (t) { var p = document.createElement('p'); p.textContent = t; document.body.appendChild(p); };
  var mods = {}, attente = {}, file = [];
  window.define = function (deps, f) { file.push([deps, f]); };
  function charger(nom, suite) {
    if (mods[nom]) return suite(mods[nom]);
    if (attente[nom]) return attente[nom].push(suite);
    attente[nom] = [suite];
    var s = document.createElement('script');
    s.async = true;
    s.src = '/app/' + nom + '.js?bust=' + Date.now();
    s.onload = function () {
      var d = file.shift(), reste = d[0].length, args = [];
      function fini() { mods[nom] = d[1].apply(null, args); attente[nom].forEach(function (x) { x(mods[nom]); }); }
      if (!reste) return fini();
      d[0].forEach(function (n, i) { charger(n, function (m) { args[i] = m; if (!--reste) fini(); }); });
    };
    s.onerror = function () { dire('échec ' + nom); };
    document.head.appendChild(s);
  }
  window.charger = charger;`;

(async () => {
  await new Promise((res) => temoin.listen(0, '127.0.0.1', res));
  const SITE = `http://127.0.0.1:${temoin.address().port}`;
  const b = await moteur.launch();

  // ───────────────────────── Chargeur AMD, 1 200 fichiers ─────────────────────────
  const modules = Array.from({ length: N }, (_, i) => ({
    url: `${SITE}/app/m${i}.js?bust=1`,
    code: `define([${i < N - 1 ? `'m${i + 1}'` : ''}], function (n) { return { total: 1 + (n ? n.total : 0), ici: window.location.pathname }; });`,
  }));
  {
    const { p, ctx } = await ouvre(
      b,
      SITE,
      `${CHARGEUR} charger('m0', function (m) { dire(m.total + ' modules, page ' + m.ici); });`,
      { chunks: modules },
    );
    ok(
      await texte(p, `${N} modules, page /accueil`, 15000),
      `${N} modules chargés l'un par l'autre, adresse virtuelle`,
    );
    ok(recu.length === 0, `aucune requête vers le site (${recu.slice(0, 3).join(', ')})`);
    await ctx.close();
  }

  // ───────────────────────── Autres façons de charger un script ─────────────────────────
  recu.length = 0;
  const js = (n, code) => ({ url: `${SITE}/js/${n}.js`, code });
  {
    const { p, ctx } = await ouvre(
      b,
      SITE,
      `${CHARGEUR.split('var mods')[0]}
       window.ordre = [];
       ['a', 'b', 'c'].forEach(function (n) {
         var s = document.createElement('script');
         s.async = false; s.src = 'js/' + n + '.js'; s.integrity = 'sha384-AAAA'; s.crossOrigin = 'anonymous';
         s.onload = function () { ordre.push('fin ' + n); if (n === 'c') dire(ordre.join(' ') + ' ' + s.getAttribute('src')); };
         document.head.appendChild(s);
       });
       document.write('<script src="/js/ecrit.js" integrity="sha384-AAAA"><\\/script>');
       fetch('/js/lu.js').then(function (r) { return r.text(); }).then(function (t) { (0, eval)(t); });
       var x = new XMLHttpRequest(); x.open('GET', '/js/lu2.js'); x.onload = function () { new Function(x.responseText)(); }; x.send();
       var v = document.createElement('script'); v.setAttribute('src', '/js/v.js?v=2'); document.head.appendChild(v);
       var z = document.createElement('script'); z.src = '/js/absent.js'; z.onerror = function () { dire('absent en erreur'); }; document.head.appendChild(z);
       var y = document.createElement('script'); y.src = '/js/suite.js'; document.head.appendChild(y);`,
      {
        chunks: [
          ...['a', 'b', 'c'].map((n) => js(n, `ordre.push('${n}');`)),
          js('ecrit', "dire('écrit ' + document.currentScript.src.replace(/^.*:\\d+/, ''));"),
          js('lu', "dire('lu par fetch ' + location.pathname)"),
          js('lu2', "dire('lu par XHR')"),
          { url: `${SITE}/js/v.js?v=1`, code: "dire('version 1')" },
          { url: `${SITE}/js/v.js?v=2`, code: "dire('version 2')" },
        ],
      },
      { chunks: [js('suite', "dire('relevé sur la page suivante')")] },
    );
    ok(await texte(p, 'a fin a b fin b c fin c js/c.js'), 'ordre, « load », empreinte et adresse d’origine');
    ok(await texte(p, 'écrit /js/ecrit.js'), 'script écrit par document.write ; currentScript.src d’origine');
    ok(await texte(p, 'lu par fetch /accueil'), 'code lu par fetch puis évalué : adresse virtuelle');
    ok(await texte(p, 'lu par XHR'), 'code lu par XHR puis évalué');
    ok(
      (await texte(p, 'version 2')) && !(await texte(p, 'version 1', 200)),
      'même chemin, paramètre utile : le bon',
    );
    ok(await texte(p, 'relevé sur la page suivante'), 'script relevé sur une autre page de la démo');
    ok(await texte(p, 'absent en erreur'), 'script absent de la capture : en erreur, la page le sait');
    ok(recu.length === 0, `le site ne reçoit rien (${recu.join(', ')})`);
    await ctx.close();
  }

  // ───────────────────────── Configuration écrite dans la page ─────────────────────────
  recu.length = 0;
  {
    const { p, ctx } = await ouvre(
      b,
      SITE,
      `${CHARGEUR.split('var mods')[0]}
       var c = JSON.parse(document.querySelector('script[data-name=loader-params]').textContent);
       var s = document.createElement('script'); s.src = c.basePath + c.aliasMap['intl-tel-input'] + '.js'; document.head.appendChild(s);`,
      {
        html: '<!doctype html><html lang="fr"><head><title>Accueil</title><script type="application/json" data-name="loader-params">{"basePath":"/js/","aliasMap":{"intl-tel-input":"tel"}}</script></head><body><h1>Accueil</h1><p>Écran capturé de la page</p><script data-fd-script="s1"></script></body></html>',
        chunks: [js('tel', "dire('chargeur configuré')")],
      },
    );
    ok(await texte(p, 'chargeur configuré'), 'un chargeur lit sa configuration dans un bloc JSON de la page');
    ok(recu.length === 0, `aucune requête vers le site (${recu.join(', ')})`);
    await ctx.close();
  }

  // ───────────────────────── Site qui enveloppe addEventListener ─────────────────────────
  // Angular (suivi des tâches), outils de mesure : l'enveloppe transmet la fenêtre vue par la page au navigateur
  recu.length = 0;
  {
    const { p, ctx } = await ouvre(
      b,
      SITE,
      `${CHARGEUR.split('var mods')[0]}
       var natif = /native code/.test(Function.prototype.toString.call(EventTarget.prototype.addEventListener));
       ['addEventListener', 'removeEventListener', 'dispatchEvent'].forEach(function (k) {
         var avant = EventTarget.prototype[k];
         EventTarget.prototype[k] = function () { return avant.apply(this, arguments); };
       });
       var n = 0, compte = function () { n++; };
       window.addEventListener('essai', compte);
       window.dispatchEvent(new Event('essai'));
       window.removeEventListener('essai', compte);
       window.dispatchEvent(new Event('essai'));
       fetch('/api/ecrire', { method: 'POST', body: '1' }).then(function (r) {
         dire('démarrée, ' + n + ' évènement, natif ' + natif + ', écriture ' + r.status);
       });`,
    );
    ok(
      await texte(p, 'démarrée, 1 évènement, natif true, écriture 200'),
      'addEventListener enveloppé par le site : l’application démarre',
    );
    ok(recu.length === 0, `écriture fictive, rien vers le site (${recu.join(', ')})`);
    await ctx.close();
  }

  // ───────────────────────── Routeur et chargeur qui lisent leurs balises ─────────────────────────
  // Vrais sites du 25/12 : un routeur (Vue) prend la <base> pour la racine du site ; un chargeur (Ant Design Pro) lit
  // l'adresse de sa balise, et redemande un script dont il ne trouve pas la balise
  recu.length = 0;
  {
    const code = `${CHARGEUR.split('var mods')[0]}
       var racine = document.querySelector('base').getAttribute('href') || '/';
       dire('racine ' + racine + ', page ' + location.pathname);
       var moi = document.currentScript.getAttribute('src');
       dire('balise ' + moi + ' ' + document.querySelectorAll('script[src="' + moi + '"]').length);`;
    const { p, ctx } = await ouvre(b, SITE, code, {
      scripts: [{ id: 's1', source: `${SITE}/js/principal.js`, category: 'page', code }],
    });
    ok(
      await texte(p, 'racine /, page /accueil'),
      'un routeur lit la racine du site, pas l’adresse de la page',
    );
    ok(await texte(p, 'balise /js/principal.js 1'), 'un script retrouve sa balise par son adresse d’origine');
    ok(recu.length === 0, `aucune requête vers le site (${recu.join(', ')})`);
    await ctx.close();
  }

  // ───────────────────────── Application Vite récente ─────────────────────────
  // Tableau de bord public du 26/12 : imports à la demande entre accents graves, chargeur qui passe par
  // import.meta.resolve, morceau qui importe le module d'entrée (une seconde copie n'aurait pas son contexte), styles
  recu.length = 0;
  {
    const entree = `
      export const contexte = { nom: '' };
      const dire = (t) => { const p = document.createElement('p'); p.textContent = t; document.body.append(p); };
      const charger = (suite, deps) => Promise.all(deps.map((d) => {
        const u = import.meta.resolve ? import.meta.resolve('/' + d) : new URL('/' + d, import.meta.url).href;
        const css = u.endsWith('.css'), l = document.createElement('link');
        l.rel = css ? 'stylesheet' : 'modulepreload'; l.href = u;
        document.head.append(l);
        if (css) return new Promise((oui, non) => { l.onload = oui; l.addEventListener('error', () => non(Error('Unable to preload CSS'))); });
      })).then(suite);
      contexte.nom = 'partagé';
      const nom = 'calcul';
      charger(() => import(\`./ecran.js\`), ['assets/ecran.js', 'assets/ecran.css'])
        .then((m) => dire(m.ecran()))
        .then(() => import(\`./${'${nom}'}.js\`))
        .then((m) => dire(m.lieu))
        .catch((e) => dire('500 ' + e.message));`;
    const { p, ctx } = await ouvre(b, SITE, '', {
      html: '<!doctype html><html lang="fr"><head><title>Accueil</title><script data-fd-script="s1"></script></head><body><h1>Accueil</h1><p>Écran capturé de la page</p></body></html>',
      scripts: [
        { id: 's1', source: `${SITE}/assets/index.js`, category: 'page', module: true, code: entree },
      ],
      modules: [
        {
          url: `${SITE}/assets/ecran.js`,
          code: "import{contexte as c}from'./index.js';export const ecran=()=>'écran '+c.nom+', '+document.querySelectorAll('p').length+' ligne';",
        },
        { url: `${SITE}/assets/calcul.js`, code: 'export const lieu=new URL(import.meta.url).pathname;' },
      ],
    });
    ok(
      await texte(p, 'écran partagé, 1 ligne'),
      'Vite : écran chargé à la demande, module d’entrée exécuté une seule fois',
    );
    ok(await texte(p, '/assets/calcul.js'), 'Vite : adresse calculée, import.meta.url du site');
    ok(!(await texte(p, '500 ', 300)), 'Vite : aucune page d’erreur');
    ok(recu.length === 0, `aucune requête vers le site (${recu.join(', ')})`);
    await ctx.close();
  }

  await b.close();
  temoin.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
