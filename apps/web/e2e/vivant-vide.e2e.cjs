/**
 * Page vivante vide ou cassée : la copie fixe reste, ou revient, jamais un écran blanc (docs/ux/specs/vivant-repli.md).
 * Cas d'une application qui charge ses écrans à la volée, et dont un morceau manque à la relecture :
 *  1. rien ne s'affiche ;
 *  2. le site a d'abord écrit l'écran, puis l'application l'efface quand son morceau manque ;
 *  3. le texte est dans la page, mais reste invisible (l'application le montre en démarrant) ;
 *  4. écran de peu de mots (graphiques), page vide ;
 *  5. la page marche, puis se vide après un clic du visiteur ;
 *  7. une erreur remplace l'écran au démarrage ;
 * 11. l'application démarre sur sa propre page d'erreur, copie fixe de peu de mots comprise ;
 *  8. un clic attend un script du site absent de la capture : ni écran figé, ni blanc ;
 * 10. l'application n'a pas démarré (script du site absent) : un bouton sans effet donne la copie fixe ; témoins : un
 *     bouton qui réagit, ou une page à laquelle rien ne manque, restent vivants ;
 *  9. témoins : un clic qui demande un script d'un tiers (mesure), un script lié (préchargement), ou qui mène à une autre
 *     page capturée, garde la page vivante ;
 *  6. témoin : une page saine reste vivante, même si elle réagit et change après un clic.
 * SHOTS_DIR=dossier : captures. Serveur attendu : lecteur sur 5174 (e2e/README.md). BROWSER=firefox ou webkit (tâche « Pages vivantes » de la CI).
 */
require('./_delai.cjs');
const fs = require('node:fs');
const { sfx } = require('./_theme.cjs');
const { moteur, ouvre, texte } = require('./vivant-demo.cjs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
/** SHOTS_DIR : une capture par cas, et l'écran d'avant pour les cas avec un clic. */
const SHOTS = process.env.SHOTS_DIR;
const TEXTE =
  'Tableau de bord des ventes Revenu mensuel Abonnements actifs Commandes en attente Clients récents Marge brute Objectif annuel Région Bretagne';
const ECRAN = `<div id="app"><h1>Accueil</h1><p id="texte">${TEXTE}</p><button id="b">Ouvrir</button></div>`;
const FIXE = `<!doctype html><html><head><style>#fixe{position:absolute}</style></head><body>${ECRAN}<i id="fixe"></i></body></html>`;
/** Morceau absent de la capture : le site refuse (partage entre origines), l'application s'arrête là. */
const MORCEAU = `new Function('u', 'return import(u)')('https://site.example/morceau-absent.js')`;

/** Copie fixe affichée, sinon page vivante ; texte vu à l'écran. */
async function vu(p) {
  for (const f of p.frames()) {
    const r = await Promise.race([
      f
        .evaluate(() => {
          if (!document.getElementById('app') && !document.getElementById('fixe')) return null;
          const t = document.getElementById('texte');
          return {
            fixe: !!document.getElementById('fixe'),
            texte: !!t && t.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
          };
        })
        .catch(() => null),
      new Promise((non) => setTimeout(() => non(null), 1000)),
    ]);
    if (r?.fixe) return 'copie fixe';
    if (r) return r.texte ? 'vivante' : 'vivante, écran vide';
  }
  return 'rien';
}
/**
 * Compte les changements de l'écran où aucune page chargée n'est visible pendant le remplacement. Une page qui
 * n'a pas encore fini de se charger compte comme absente : c'est l'écran blanc que verrait le visiteur.
 */
const guetter = (p) =>
  p.evaluate(() => {
    window.__trous = 0;
    const pretes = new WeakSet(document.querySelectorAll('.p-html-frame iframe'));
    document.addEventListener('load', (e) => pretes.add(e.target), true);
    const regarde = () => {
      const l = [...document.querySelectorAll('.p-html-frame iframe')];
      if (!l.some((f) => pretes.has(f) && getComputedStyle(f).visibility === 'visible')) window.__trous++;
    };
    new MutationObserver(regarde).observe(document.querySelector('.p-html-frame'), {
      subtree: true,
      childList: true,
      attributes: true,
    });
  });
const attend = async (p, voulu, ms) => {
  const fin = Date.now() + ms;
  let v = await vu(p);
  while (v !== voulu && Date.now() < fin) {
    await p.waitForTimeout(200);
    v = await vu(p);
  }
  return v;
};

(async () => {
  const b = await moteur.launch();
  const SITE = 'https://site.example';
  const page = (corps, style = '') => ({
    html: `<!doctype html><html lang="fr"><head><title>Accueil</title><style>${style}</style></head><body>${corps}<script data-fd-script="s1"></script></body></html>`,
  });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const image = async (p, label, quand) => {
    if (!SHOTS) return;
    const nom = label
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/gi, '-');
    await p.screenshot({ path: `${SHOTS}/vide-${nom}-${quand}${sfx}.png` });
  };
  const cas = async (label, code, reste, voulu, { fixe = FIXE, suite = {}, clic, apres } = {}) => {
    const { p, ctx } = await ouvre(b, SITE, code, reste, suite, fixe);
    if (clic) {
      ok((await attend(p, 'vivante', 9000)) === 'vivante', `${label} : vivante d’abord`);
      await image(p, label, 'avant');
      if (voulu === 'copie fixe') await guetter(p);
      for (const f of p.frames()) {
        const x = f.locator('#app #b');
        if ((await x.count().catch(() => 0)) && !(await f.locator('#fixe').count())) await x.click();
      }
    } else await p.waitForTimeout(8000);
    const v = await attend(p, voulu, clic ? 5000 : 1000);
    ok(v === voulu, `${label} : ${v}`);
    if (clic && voulu === 'copie fixe') {
      await p.locator('.p-html-asis').waitFor();
      const trous = await p.evaluate(() => window.__trous);
      ok(trous === 0, `${label} : aucun instant sans page affichée (${trous})`);
    }
    await image(p, label, 'apres');
    if (apres) await apres(p);
    await ctx.close();
  };

  await cas(
    '1. rien ne s’affiche',
    `${MORCEAU}.then(function () {});`,
    page('<div id="app"></div>'),
    'copie fixe',
  );
  await cas(
    '2. écran effacé quand le morceau manque',
    `setTimeout(function () { ${MORCEAU}.catch(function () { document.getElementById('app').innerHTML = ''; }); }, 1500);`,
    page(ECRAN),
    'copie fixe',
  );
  await cas(
    '3. texte présent mais invisible',
    `${MORCEAU}.then(function () { document.getElementById('app').style.opacity = 1; });`,
    page(ECRAN, '#app{opacity:0}'),
    'copie fixe',
  );
  await cas('4. écran de peu de mots', `${MORCEAU};`, page('<div id="app"></div>'), 'copie fixe', {
    fixe: '<!doctype html><html><body><div id="app"><p id="texte">Ventes 2026</p><svg width="400" height="200"><rect width="400" height="200"/></svg></div><i id="fixe"></i></body></html>',
  });
  await cas(
    '5. page vidée après un clic',
    `document.getElementById('b').onclick = function () { ${MORCEAU}.catch(function () { document.getElementById('app').innerHTML = ''; }); };`,
    page(ECRAN),
    'copie fixe',
    {
      clic: true,
      // Page suivante : vide elle aussi à la relecture
      suite: page('<div id="app"></div>'),
      apres: async (p) => {
        // Recette UX : la place du visiteur ne bouge pas (étape, focus dans la page) ; la ligne s'annonce une seule fois
        ok(
          await p.evaluate(() => document.activeElement === document.querySelector('.p-html-frame iframe')),
          '5. le focus reste dans la page',
        );
        const ligne = p.locator('.p-html-asis');
        ok(
          (await ligne.count()) === 1 && (await ligne.getAttribute('role')) === 'status',
          '5. ligne annoncée',
        );
        ok((await p.locator('.p-html-toast').innerText()).trim() === '', '5. aucun autre message');
        ok(
          (await p.locator('.p-html-zones').count()) === 0,
          '5. aucune zone : pas de bouton « Zones cliquables 0 »',
        );
        await p.evaluate(() => document.activeElement.blur());
        await p.keyboard.press('ArrowRight');
        ok(await texte(p, 'Suite'), '5. étape suivante');
        await ligne.waitFor({ timeout: 15000 });
        ok(
          (await ligne.getAttribute('role')) === null,
          '5. étape suivante en copie fixe : ligne visible, pas réannoncée',
        );
      },
    },
  );
  await cas(
    '6. page saine, changée par un clic',
    `document.getElementById('b').onclick = function () { document.getElementById('texte').textContent = 'Autre écran'; };`,
    page(ECRAN),
    'vivante',
    {
      clic: true,
      apres: async (p) => {
        await p.waitForTimeout(3000);
        ok((await vu(p)) === 'vivante', '6. toujours vivante trois secondes après');
      },
    },
  );
  await cas(
    '7. écran remplacé par une erreur au démarrage',
    `setTimeout(function () { document.getElementById('app').innerHTML = '<h1>Something went wrong</h1><p>Reload the application</p>'; }, 1500);`,
    page(ECRAN),
    'copie fixe',
  );
  const ERREUR = `document.getElementById('app').innerHTML = '<h1>500</h1><p>Oops! Something went wrong</p><button>Go back</button>';`;
  await cas(
    '11. page d’erreur de l’application au démarrage',
    ERREUR,
    page('<div id="app"></div>'),
    'copie fixe',
  );
  await cas(
    '11. page d’erreur, copie fixe de peu de mots',
    ERREUR,
    page('<div id="app"></div>'),
    'copie fixe',
    {
      fixe: '<!doctype html><html><body><div id="app"><p id="texte">Ventes 2026</p><svg width="400" height="200"><rect width="400" height="200"/></svg></div><i id="fixe"></i></body></html>',
    },
  );
  const demande = (u) =>
    `var s = document.createElement('script'); s.src = '${u}'; document.head.appendChild(s);`;
  for (const [nom, attente, avant] of [
    ['import', `${MORCEAU}.then(function () {});`, ''],
    ['balise', demande('/morceaux/menu-absent.js'), ''],
    ['un autre manquait déjà', demande('/morceaux/menu-absent.js'), demande('/morceaux/avant.js')],
  ])
    await cas(
      `8. clic qui attend un script absent (${nom})`,
      `${avant} document.getElementById('b').onclick = function () { document.getElementById('b').textContent = 'Chargement…'; ${attente} };`,
      page(ECRAN),
      'copie fixe',
      { clic: true },
    );
  // Application qui n'a pas démarré (script du site absent) : l'écran est là, ses boutons ne font rien
  const DEMARRAGE = demande('/morceaux/demarrage.js');
  await cas('10. bouton sans effet, application non démarrée', DEMARRAGE, page(ECRAN), 'copie fixe', {
    clic: true,
  });
  const reste = async (p) => {
    await p.waitForTimeout(3500);
    ok((await vu(p)) === 'vivante', '9. toujours vivante trois secondes après');
  };
  await cas(
    '9. clic qui demande un script d’un tiers',
    `document.getElementById('b').onclick = function () { ${demande('https://mesure.example/m.js')} };`,
    page(ECRAN),
    'vivante',
    { clic: true, apres: reste },
  );
  await cas(
    '9. clic qui précharge un script du site',
    `document.getElementById('b').onclick = function () { var l = document.createElement('link'); l.rel = 'modulepreload'; l.href = '/morceaux/plus-tard.js'; document.head.appendChild(l); };`,
    page(ECRAN),
    'vivante',
    { clic: true, apres: reste },
  );
  await cas(
    '10. témoin : même script absent, le bouton réagit dès l’appui',
    `${DEMARRAGE} document.getElementById('b').onpointerdown = function () { document.getElementById('b').className = 'ouvert'; };`,
    page(ECRAN),
    'vivante',
    { clic: true, apres: reste },
  );
  await cas('10. témoin : bouton sans effet, rien ne manque', 'void 0;', page(ECRAN), 'vivante', {
    clic: true,
    apres: reste,
  });
  await cas(
    '9. clic vers une page capturée dont le morceau manque',
    `document.getElementById('b').onclick = function () { var s = document.createElement('script'); s.src = '/morceaux/suite.js'; s.onerror = function () { location.href = '/suite'; }; document.head.appendChild(s); };`,
    page(ECRAN),
    'rien',
    {
      clic: true,
      apres: async (p) => ok(await texte(p, 'Suite'), '9. la page suivante s’ouvre'),
    },
  );
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
