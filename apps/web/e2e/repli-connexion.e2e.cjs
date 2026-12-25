/**
 * r076 (retours du propriétaire du 16/12, ElevenLabs) : une page vivante qui demande une connexion. Sa session n'est
 * jamais publiée : rejouée, l'application montre une page blanche ou sa page de connexion. Le lecteur montre alors la
 * copie fixe. Banc local, données fictives, une démo d'une page par cas, aperçu de l'éditeur :
 *  - A. session dans IndexedDB (comme Firebase) : base vide, redirection vers /sign-in → copie fixe ;
 *  - B. jeton renouvelé par un POST (succès fictif {}) : page « Welcome back » → copie fixe ;
 *  - C. témoin, session lue par un GET enregistré à la capture : la page vivante reste ;
 *  - D. page blanche à la même adresse (le script s'arrête) : mots de la copie absents → copie fixe ;
 *  - F. cadres d'autres sites non admis : ligne neutre dans l'éditeur (spec vivant-cadres §1) ;
 *  - G. erreur du site autour de son menu, donnée non enregistrée (vrais sites du 25/12) → copie fixe ;
 *  - E. redirection au chargement qui garde l'écran (/app/developers → /app/developers/keys) : la page reste vivante,
 *    sans « Aucun lien » (pas de fausse alerte).
 * Éditeur (specs ext-038-retours §r076 et vivant-repli §7) : bande au-dessus du cadre de l'étape, « Cette page demande
 * une connexion… » si la page est partie ailleurs (A) ou montre un champ de mot de passe (B), « Cette page ne fonctionne
 * pas hors de son site… » pour D et G, avec la raison pour G ; jamais pour C et E. Lecteur (§3) : ligne neutre sous la
 * scène quand la copie fixe reste ; role=status, « Pourquoi ? » ouvre l'explication ; axe sans violation.
 * Usage : [THEME=dark] node e2e/repli-connexion.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const STEP = '0b5c1f0e-0000-4000-8000-0000000003f1';
const U = 'https://app.exemple.test';

const ok = (c, l, extra) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}${!c && extra !== undefined ? ` ${JSON.stringify(extra)}` : ''}`);
  if (!c) process.exitCode = 1;
};

/** Copie fixe : l'écran tel que l'auteur, connecté, l'a capturé. */
const FIXED =
  '<!doctype html><html><body><h1>Orbit</h1><p>Clés API du projet, serveurs MCP connectés, journal des appels de la semaine et quotas restants pour toute l’équipe.</p></body></html>';
const RENDER = `const root = document.getElementById('root');
const login = () => { history.replaceState(null, '', '/sign-in'); root.innerHTML = '<h1>Welcome back</h1><button>Sign in with Google</button>'; };
const home = (u) => { root.innerHTML = '<h1>Orbit</h1><p>Bonjour ' + u + '. Clés API du projet, serveurs MCP connectés, journal des appels de la semaine et quotas restants pour toute l’équipe.</p>'; };`;
const CASES = {
  A: `${RENDER}
const r = indexedDB.open('firebaseLocalStorageDb', 1);
r.onupgradeneeded = () => r.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' });
r.onsuccess = () => { const g = r.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll();
  g.onsuccess = () => (g.result.length ? home('Alex') : login()); };`,
  B: `${RENDER}
(async () => { const t = localStorage.getItem('refresh');
  const res = await (await fetch('https://securetoken.exemple.test/v1/token', { method: 'POST', body: 'refresh_token=' + t })).json();
  res.id_token ? home(res.user) : root.innerHTML = '<h1>Welcome back</h1><p>Sign in to continue</p><input type="password">'; })();`,
  C: `${RENDER}
fetch('${U}/api/user').then((r) => r.json()).then((u) => (u.name ? home(u.name) : login()));`,
  D: `${RENDER}
window.__app.start();`,
  E: `${RENDER}
history.replaceState(null, '', '/app/developers/keys'); home('Alex');`,
  G: `${RENDER}
fetch('${U}/api/absente').catch(() => 0).then(() => { root.innerHTML = '<h1>Orbit</h1><p>Clés API du projet, serveurs MCP connectés, journal des appels de la semaine.</p><p>Oops! Something went wrong</p>'; });`,
  // Spec vivant-cadres : deux cadres non admis visibles, un pixel de mesure ; vivant-video : une vidéo lisible, une qui
  // ne l'est pas (comptée avec les contenus non affichés)
  F: `${RENDER}
home('Alex');
[['https://meteo.example/a', 400, 200], ['https://avis.example/b', 200, 120], ['https://pixel.example/c', 1, 1], ['https://www.youtube.com/embed/aB3_-xYz012', 400, 200], ['https://player.vimeo.com/video/1', 400, 200]]
  .forEach((c) => { const f = document.createElement('iframe'); f.width = c[1]; f.height = c[2]; f.src = c[0]; root.appendChild(f); });`,
};

function prepare(state, code) {
  const ws = state.tables.workspaces[0].id;
  const base = state.tables.steps.find((s) => s.demo_id === DEMO);
  const demo = state.tables.demos.find((d) => d.id === DEMO);
  demo.kind = 'sandbox';
  demo.sandbox = { start: STEP, autoLink: true, unlinked: 'toast', guide: false, keyPages: [] };
  const path = `${ws}/${DEMO}/${STEP}.html`;
  const live = `${ws}/${DEMO}/${STEP}.json`;
  state.htmlPages = { [path]: FIXED };
  state.livePages = {
    [live]: {
      url: `${U}/app/developers`,
      html: '<!doctype html><html><body><div id="root"></div><script data-fd-script="s1"></script></body></html>',
      scripts: [{ id: 's1', keep: true, category: 'page', source: 'page', code }],
      responses: [{ url: `${U}/api/user`, status: 200, type: 'application/json', body: '{"name":"Alex"}' }],
    },
  };
  state.tables.steps = state.tables.steps.filter((s) => s.demo_id !== DEMO);
  state.tables.steps.push({
    ...base,
    id: STEP,
    position: 0,
    kind: 'html',
    title: 'Developers',
    image_path: null,
    html_path: path,
    html_live_path: live,
    html_ops: [],
    html_meta: {
      title: 'Developers',
      url: `${U}/app/developers`,
      viewport: { w: 1280, h: 720 },
      links: [],
      live: { scripts: [{ id: 's1', source: 'page', category: 'page', keep: true }], responses: 1 },
    },
  });
}

(async () => {
  const b = await chromium.launch();
  // CAS=AB : seulement ces cas (relance locale en plusieurs morceaux) ; sans CAS, tous
  const cas = process.env.CAS ?? Object.keys(CASES).join('');
  for (const [k, code] of Object.entries(CASES)) {
    if (!cas.includes(k)) continue;
    const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    const state = seed();
    prepare(state, code);
    await install(p, state);
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.frameLocator('.html-stage iframe').locator('h1').waitFor();
    // Éditeur : la page est rejouée en cachette (mesure vers 2,5 s), puis la bande s'affiche ou non
    const band = p.locator('.html-fixed-band');
    const fixedCase = !['C', 'E', 'F'].includes(k);
    if (fixedCase) {
      const shown = await band
        .waitFor({ timeout: 12000 })
        .then(() => true)
        .catch(() => false);
      const login = ['A', 'B'].includes(k);
      const debut = login
        ? 'Cette page demande une connexion'
        : 'Cette page ne fonctionne pas hors de son site';
      const attendu = [
        `${debut}\u00a0: l’aperçu montre sa copie fixe, sans menus ni onglets animés. Vos visiteurs verront la même chose.`,
        ...(k === 'G' ? ['Le site redemande des données qui n’ont pas été enregistrées.'] : []),
      ];
      const lu = shown ? await band.locator('p').allInnerTexts() : [];
      ok(
        shown && (await band.getAttribute('role')) === 'status' && lu.join('|') === attendu.join('|'),
        `${k} : éditeur, bande « ${debut}… » (status)${k === 'G' ? ', avec la raison' : ''}`,
        lu,
      );
      if (shown) {
        await band.getByRole('button', { name: 'Pourquoi\u202f?' }).click();
        const why = p.getByRole('dialog', { name: 'Pourquoi la copie fixe\u202f?' });
        ok(
          (login
            ? /TutoClick ne publie jamais vos identifiants/
            : /ont besoin de leur serveur pour s’afficher/
          ).test(await why.innerText()),
          `${k} : « Pourquoi ? » explique la copie fixe`,
        );
        const a = await new AxeBuilder({ page: p })
          .include('.html-fixed-band')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        ok(
          a.violations.length === 0,
          `${k} : bande, aucune violation axe`,
          a.violations.map((v) => v.id),
        );
        await p.keyboard.press('Escape');
      }
    } else {
      await p.waitForTimeout(5000);
      if (k === 'F') {
        const lignes = (await band.allInnerTexts()).map((x) => x.replace(/[\u00a0\u202f]/g, ' '));
        ok(
          lignes.length === 2 &&
            lignes[0] === '3 contenus externes de cette page ne sont pas affichés dans la démo.' &&
            lignes[1] === '1 vidéo se lira par-dessus la page, avec le bouton « Lire la vidéo ».' &&
            (await band.evaluateAll((l) => l.every((x) => x.getAttribute('role') === 'status'))),
          `F : éditeur, deux lignes neutres, contenus et vidéos comptés à part (« ${lignes.join(' | ')} »)`,
        );
        if (process.env.SHOTS_DIR)
          await p.screenshot({ path: `${process.env.SHOTS_DIR}/vivant-encart-editeur.png` });
      } else ok((await band.count()) === 0, `${k} : éditeur, pas de bande (la page vivante montre l’écran)`);
    }
    await p.getByRole('radio', { name: 'Aperçu' }).click();
    const player = p.frameLocator('iframe.preview-frame');
    // Cadre visible (la page vivante à l'essai, invisible, porte data-fd-probe)
    // Lot A (24/12) : la page vivante est dans une coque, un cadre plus bas ; la copie fixe est directement là. Le
    // cadre montré est choisi une fois, puis lu : entre les deux, la page vivante peut prendre la place de la copie
    const texteVu = async (timeout) => {
      const fin = Date.now() + timeout;
      while (Date.now() < fin) {
        try {
          const el = await player
            .locator('.p-html-frame iframe:not([data-fd-probe])')
            .elementHandle({ timeout: 500 });
          const montre = await el.contentFrame();
          const coque = await montre.$('body > iframe[srcdoc]');
          const lu = coque ? await coque.contentFrame() : montre;
          return await lu.evaluate(() => document.body.innerText);
        } catch {
          // Cadre remplacé pendant la lecture : on relit celui qui a pris sa place
          await p.waitForTimeout(20);
        }
      }
      return '';
    };
    await player.locator('.p-html-frame iframe').first().waitFor({ timeout: 15000 });
    // Recette UX r076 (P2) : copie fixe d'abord ; la page vivante ne se montre que si elle a rendu l'écran.
    // Relevés à 0,3 s, 1,2 s et 2,2 s : jamais la page de connexion ni une page blanche
    const seen = [];
    const heights = [];
    for (const at of [300, 900, 1000]) {
      await p.waitForTimeout(at);
      const t = (await texteVu(2000)).replace(/\s+/g, ' ').trim();
      seen.push(t.slice(0, 24));
      heights.push(
        await player
          .locator('.p-html-step, .p-html-frame')
          .first()
          .evaluate((e) => Math.round(e.getBoundingClientRect().height)),
      );
    }
    ok(
      seen.every((t) => /^Orbit Clés API|Bonjour Alex/.test(t) && !/Welcome back/.test(t)),
      `${k} : r076 P2, copie fixe ou écran vivant dès le début, jamais la connexion ni une page blanche (${seen.join(' | ')})`,
    );
    if (['C', 'E', 'F'].includes(k))
      ok(
        /Bonjour Alex/.test(seen[1]) && (await player.locator('iframe[data-fd-probe]').count()) === 0,
        `${k} : r076 P2, la page vivante prend la place en moins de 1,2 s (${seen.join(' | ')})`,
      );
    // Mesure de la page vivante jusqu'à 6 s, puis copie fixe éventuelle
    if (fixedCase) await player.locator('.p-html-frame[data-fd-fixed]').waitFor({ timeout: 15000 });
    else await p.waitForTimeout(2300);
    heights.push(
      await player
        .locator('.p-html-step, .p-html-frame')
        .first()
        .evaluate((e) => Math.round(e.getBoundingClientRect().height)),
    );
    ok(
      Math.max(...heights) - Math.min(...heights) <= 1,
      `${k} : r076 P3, la scène garde sa hauteur à la bascule (${heights.join(', ')})`,
    );
    const fixed = (await player.locator('.p-html-frame[data-fd-fixed]').count()) === 1;
    const text = await texteVu(5000);
    const flat = text.replace(/\s+/g, ' ').trim();
    if (['C', 'E', 'F'].includes(k))
      ok(
        !fixed &&
          /Bonjour Alex/.test(flat) &&
          (await player.getByText('Aucun lien à cet endroit', { exact: false }).count()) === 0,
        `${k} : ${{ C: 'session lue par un GET enregistré', E: 'redirection qui garde l’écran', F: 'cadres non admis' }[k]}, la page vivante reste (« ${flat.slice(0, 40)} »)`,
      );
    else
      ok(
        fixed && /^Orbit Clés API/.test(flat) && !/Welcome back|Bonjour/.test(flat),
        `${k} : copie fixe montrée à la place de la page ${{ D: 'blanche', G: 'en erreur' }[k] ?? 'de connexion'} (« ${flat.slice(0, 40)} »)`,
      );
    // Spec vivant-repli §3 : la copie fixe ne réagit pas partout, le visiteur le lit sous la scène
    const ligne = player.locator('.p-html-bar .p-html-asis');
    const vue = await ligne.allInnerTexts();
    ok(
      fixedCase
        ? vue.join() ===
            'Cette page s’affiche telle qu’à la capture\u00a0: certains éléments ne réagissent pas.' &&
            (await ligne.locator('[title]').getAttribute('title')) ===
              'La version interactive de cette page n’est pas disponible dans cette démo.'
        : vue.length === 0,
      `${k} : lecteur, ligne « telle qu’à la capture » ${fixedCase ? 'affichée' : 'absente'}`,
      vue,
    );
    if (process.env.SHOTS_DIR) await p.screenshot({ path: `${process.env.SHOTS_DIR}/repli-${k}.png` });
    await ctx.close();
  }
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
