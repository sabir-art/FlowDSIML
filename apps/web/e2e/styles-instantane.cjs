/**
 * Chantier CSS (docs/tech/plan-css.md §4.2) : preuve « aucun changement visuel ». Ouvre chaque écran de
 * a11y.e2e.cjs deux fois, sur la base (BASE_URL) et sur la version à vérifier (APP_URL), en clair et en
 * sombre, à 1 440 et 390 px, plus chaque outil du rail de l'éditeur et le panneau Commentaires. Pour chaque
 * élément de la page (et ses ::before, ::after, ::placeholder), compare tous les styles calculés par le
 * navigateur, animations terminées. Échoue en donnant l'élément, la propriété, la valeur avant et après.
 *
 * La base est servie à l'adresse de l'app : les requêtes de la page « base » sont redirigées vers BASE_URL,
 * les deux côtés ont donc la même origine et le même faux Supabase. Sans BASE_URL, l'app est comparée à
 * elle-même (contrôle de stabilité de l'instantané).
 *
 * Usage : deux builds servis (vite preview), le lecteur sur :5174, puis
 *   BASE_URL=http://localhost:5183 node e2e/styles-instantane.cjs [filtre…]
 * LECTEUR=1 : écrans du lecteur public (démo, porte, page publique, Centre) au lieu de l'app ; PLAYER_URL et BASE_URL sont alors
 *   deux builds du lecteur servis, faits avec « vite build --assetsDir code » (les tests répondent à la place de /assets/).
 * Variables : THEMES=light,dark  WIDTHS=1440,390  CONC=3 (écrans en parallèle)  ESSAIS=3
 *   PARCOURS=liste        la version à vérifier arrive sur l'écran depuis la liste des démos (ordre de
 *   PARCOURS_BASE=liste   chargement des feuilles différent d'une arrivée directe) ; idem pour la base.
 * Chaque page est comparée une fois stable (settle). Un écran qui diffère au premier passage est rouvert à la
 * fin, seul, ESSAIS fois au plus : seule une différence qui se répète est un échec.
 */
const { chromium } = require('playwright');
const { APP_PAGES, PLAYER_PAGES, appPage, playerPage } = require('./a11y.e2e.cjs');

const LECTEUR = !!process.env.LECTEUR;
const APP = LECTEUR
  ? process.env.PLAYER_URL || 'http://localhost:5174'
  : process.env.APP_URL || 'http://localhost:5173';
const BASE = process.env.BASE_URL || '';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const THEMES = (process.env.THEMES || 'light,dark').split(',');
const WIDTHS = (process.env.WIDTHS || '1440,390').split(',').map(Number);
const CONC = Number(process.env.CONC || 3);
const ESSAIS = Number(process.env.ESSAIS || 3);
/** Routes dont l'ouverture passe par la colonne Dossiers, absente sous 1 024 px (comme defilement-horizontal). */
const DESKTOP_ONLY = new Set(['Démos · accès au dossier']);

/** Dans la page : termine les animations, puis relève une empreinte des styles calculés de chaque élément. */
async function collect() {
  for (const a of document.getAnimations()) {
    try {
      a.finish();
    } catch {
      // animation sans fin : figée à son début
      a.pause();
      a.currentTime = 0;
    }
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  // Empreinte indépendante de l'ordre : le navigateur n'énumère pas toujours les propriétés
  // personnalisées (--fd-*) dans le même ordre d'une page à l'autre
  const print = (el, pseudo) => {
    const cs = getComputedStyle(el, pseudo);
    let x = 0;
    let y = 0;
    for (let i = 0; i < cs.length; i++) {
      const s = `${cs[i]}:${cs.getPropertyValue(cs[i])}`;
      let a = 0x811c9dc5;
      let b = 5381;
      for (let k = 0; k < s.length; k++) {
        const c = s.charCodeAt(k);
        a = Math.imul(a ^ c, 0x01000193);
        b = (Math.imul(b, 33) + c) | 0;
      }
      x = (x + a) | 0;
      y = (y + Math.imul(b, 31) + (a >>> 7)) | 0;
    }
    return `${cs.length}.${(x >>> 0).toString(36)}.${(y >>> 0).toString(36)}`;
  };
  const out = [];
  const els = [document.documentElement, ...document.body.querySelectorAll('*')];
  els.forEach((el, i) => {
    const cls = typeof el.className === 'string' ? el.className : el.getAttribute('class') || '';
    const sig = `${el.tagName.toLowerCase()}${cls.trim() ? `.${cls.trim().split(/\s+/).join('.')}` : ''}`;
    out.push([i, '', sig, print(el)]);
    for (const pseudo of ['::before', '::after']) {
      const content = getComputedStyle(el, pseudo).content;
      if (content !== 'none' && content !== 'normal') out.push([i, pseudo, sig, print(el, pseudo)]);
    }
    if (el.matches('input, textarea')) out.push([i, '::placeholder', sig, print(el, '::placeholder')]);
  });
  return out;
}

/** Dans la page : styles complets des éléments demandés ([indice, pseudo]). */
function detail(wanted) {
  const els = [document.documentElement, ...document.body.querySelectorAll('*')];
  return wanted.map(([i, pseudo]) => {
    const cs = getComputedStyle(els[i], pseudo || undefined);
    const o = {};
    for (let k = 0; k < cs.length; k++) o[cs[k]] = cs.getPropertyValue(cs[k]);
    return o;
  });
}

/**
 * Attend que la page ne bouge plus : même nombre d'éléments et mêmes classes sur trois relevés de suite, à
 * 250 ms d'écart (8 s au plus). Sans cela, deux pages saisies à des instants différents de leur chargement
 * (liste pas encore arrivée, « Enregistrement… » pas encore passé à « Enregistré ») paraissent différentes.
 */
async function settle(p) {
  let last = '';
  let same = 0;
  for (let i = 0; i < 32 && same < 2; i++) {
    const sig = await p.evaluate(() => {
      let h = 0;
      const els = document.body.querySelectorAll('*');
      for (const el of els) {
        const c = typeof el.className === 'string' ? el.className : '';
        for (let k = 0; k < c.length; k++) h = (Math.imul(h, 31) + c.charCodeAt(k)) | 0;
        h = (Math.imul(h, 31) + el.tagName.length) | 0;
      }
      return `${els.length}.${h}`;
    });
    same = sig === last ? same + 1 : 0;
    last = sig;
    if (same < 2) await p.waitForTimeout(250);
  }
}

/** Compare deux pages ouvertes sur le même écran. Renvoie { n, diffs } (diffs : lignes lisibles). */
async function comparePages(pa, pb) {
  // Les deux pages n'arrivent pas au même instant au même état (fenêtre qui s'ouvre, liste qui arrive,
  // « Enregistrement… » puis « Enregistré »). Une différence est donc relue, sur les mêmes pages, jusqu'à
  // 6 fois en 10 s environ : une vraie différence de style ou de structure, elle, ne disparaît pas.
  let r;
  for (let n = 0; n < 6; n++) {
    await Promise.all([settle(pa), settle(pb)]);
    r = await compareOnce(pa, pb);
    if (!r.diffs.length) break;
    await pa.waitForTimeout(700);
  }
  return r;
}

async function compareOnce(pa, pb) {
  const [a, b] = await Promise.all([pa.evaluate(collect), pb.evaluate(collect)]);
  if (a.length !== b.length || a.some((x, i) => x[2] !== b[i][2] || x[1] !== b[i][1])) {
    const i = a.findIndex((x, k) => !b[k] || x[2] !== b[k][2] || x[1] !== b[k][1]);
    return {
      n: a.length,
      diffs: [
        `structure différente : ${a.length} éléments avant, ${b.length} après ; premier écart : ` +
          `« ${a[i]?.[2] ?? 'rien'}${a[i]?.[1] ?? ''} » avant, « ${b[i]?.[2] ?? 'rien'}${b[i]?.[1] ?? ''} » après`,
      ],
    };
  }
  const bad = a.filter((x, i) => x[3] !== b[i][3]);
  if (!bad.length) return { n: a.length, diffs: [] };
  const wanted = bad.slice(0, 40).map((x) => [x[0], x[1]]);
  const [da, db] = await Promise.all([pa.evaluate(detail, wanted), pb.evaluate(detail, wanted)]);
  const diffs = [];
  bad.slice(0, 40).forEach((x, k) => {
    const props = Object.keys({ ...da[k], ...db[k] }).filter((p) => da[k][p] !== db[k][p]);
    for (const p of props.slice(0, 8))
      diffs.push(`${x[2]}${x[1]} [n° ${x[0]}] ${p} : « ${da[k][p]} » avant, « ${db[k][p]} » après`);
    if (props.length > 8)
      diffs.push(`${x[2]}${x[1]} [n° ${x[0]}] … et ${props.length - 8} autres propriétés`);
  });
  if (bad.length > 40) diffs.push(`… et ${bad.length - 40} autres éléments`);
  return { n: a.length, diffs };
}

/**
 * Un « navigateur » pour appPage : même API, mais le contexte créé sert la base (requêtes de l'app
 * redirigées vers BASE_URL) ou arrive sur l'écran depuis la liste des démos (parcours « liste »).
 */
function side(b, baseUrl, parcours, viewport) {
  return {
    newContext: async (opts) => {
      const ctx = await b.newContext({ ...opts, ...(LECTEUR && viewport ? { viewport } : {}) });
      if (baseUrl)
        await ctx.route(`${APP}/**`, async (r) => {
          try {
            const response = await r.fetch({ url: r.request().url().replace(APP, baseUrl) });
            await r.fulfill({ response });
          } catch {
            await r.abort().catch(() => {});
          }
        });
      if (parcours === 'liste') {
        const newPage = ctx.newPage.bind(ctx);
        ctx.newPage = async () => {
          const p = await newPage();
          const goto = p.goto.bind(p);
          p.goto = async (url, o) => {
            const at = url.indexOf('#');
            if (at < 0) return goto(url, o);
            const r = await goto(`${url.slice(0, at)}#/`, o);
            await p.waitForTimeout(1200);
            await p.evaluate((h) => {
              location.hash = h;
            }, url.slice(at));
            return r;
          };
          return p;
        };
      }
      return ctx;
    },
  };
}

/** Ouvre un écran avec appPage et rend la page ouverte ; close() laisse appPage fermer son contexte. */
function hold(b, s, theme) {
  let release;
  return new Promise((resolve, reject) => {
    const done = (LECTEUR ? playerPage : appPage)(
      b,
      s,
      theme,
      (p) =>
        new Promise((r) => {
          release = r;
          resolve({
            page: p,
            close: async () => {
              release([]);
              await done.catch(() => {});
            },
          });
        }),
    );
    done.catch(reject);
  });
}

/** Outils actifs du rail de l'éditeur. */
const editorTools = (p) =>
  p.$$eval('.ed-rail button[data-tool]', (bs) =>
    bs.filter((x) => !x.disabled && x.getAttribute('aria-disabled') !== 'true').map((x) => x.dataset.tool),
  );

/**
 * Compare un écran entre la base et la version à vérifier. « steps » (facultatif) rejoue des états
 * supplémentaires sur les deux pages (outils du rail). Renvoie [{ label, n, diffs }].
 */
async function compareScreen(b, s, theme) {
  const sides = [
    side(b, BASE, s.signedOut ? '' : process.env.PARCOURS_BASE, s.viewport),
    side(b, '', s.signedOut ? '' : process.env.PARCOURS, s.viewport),
  ];
  const [a, c] = await Promise.all(sides.map((x) => hold(x, s, theme).catch((e) => ({ error: e }))));
  try {
    if (a.error || c.error) throw a.error || c.error;
    // Écran d'attente du lecteur : son code n'est pas arrivé, il n'y a rien à comparer
    if (LECTEUR && (await c.page.locator('.sk').count())) throw new Error('le lecteur n’a pas démarré');
    if (!s.tools) return [{ label: '', ...(await comparePages(a.page, c.page)) }];
    const out = [];
    for (const tool of await editorTools(c.page)) {
      for (const p of [a.page, c.page]) await p.click(`.ed-rail button[data-tool="${tool}"]`);
      for (const p of [a.page, c.page]) await p.waitForTimeout(400);
      out.push({ label: ` · outil ${tool}`, ...(await comparePages(a.page, c.page)) });
      for (const p of [a.page, c.page]) await p.keyboard.press('Escape');
      for (const p of [a.page, c.page]) await p.waitForTimeout(200);
    }
    for (const p of [a.page, c.page]) {
      const toggle = p.locator('.cm-dock__toggle');
      if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
      await p.locator('.cm-dock .cm').waitFor({ timeout: 15000 });
      await p.waitForTimeout(300);
    }
    out.push({ label: ' · commentaires', ...(await comparePages(a.page, c.page)) });
    return out;
  } finally {
    await Promise.all([a, c].map((x) => x.close?.()));
  }
}

(async () => {
  const only = process.argv.slice(2);
  const jobs = [];
  for (const theme of THEMES)
    for (const width of WIDTHS) {
      for (const s of LECTEUR ? PLAYER_PAGES : APP_PAGES) {
        // Mêmes exclusions que defilement-horizontal : sous 1 024 px l'éditeur passe en écran étroit
        if (
          !LECTEUR &&
          width === 390 &&
          ((s.open && (/\/demos\/[^/]+\/(edit|distribute)\b/.test(s.route) || DESKTOP_ONLY.has(s.name))) ||
            s.viewport)
        )
          continue;
        jobs.push({
          ...s,
          label: `${s.name} (${theme}, ${width} px)`,
          theme,
          viewport: width === 390 ? { width: 390, height: 844 } : s.viewport,
        });
      }
      if (width !== 390 && !LECTEUR)
        jobs.push({
          name: 'Éditeur · outils du rail',
          route: `/#/demos/${DEMO}/edit`,
          tools: true,
          label: `Éditeur · outils du rail (${theme}, ${width} px)`,
          theme,
        });
    }
  const todo = jobs.filter(
    (s) => !only.length || only.some((o) => s.name.toLowerCase().includes(o.toLowerCase())),
  );
  const b = await chromium.launch();
  let bad = 0;
  let elements = 0;
  let states = 0;
  let retried = 0;
  const attempt = async (s) => {
    try {
      return await compareScreen(b, s, s.theme);
    } catch (e) {
      return [{ label: '', n: 0, diffs: [`comparaison impossible (${e.message.split('\n')[0]})`] }];
    }
  };
  const report = (s, last) => {
    for (const r of last) {
      states++;
      elements += r.n;
      if (r.diffs.length) bad++;
      console.log(`${r.diffs.length ? 'NOT OK' : 'ok'} - ${s.label}${r.label} : ${r.n} styles comparés`);
      for (const d of r.diffs) console.log(`    ${d}`);
    }
  };
  // Premier passage : CONC écrans à la fois. Un écran qui diffère n'est pas encore un échec : sous charge,
  // les deux pages peuvent finir dans deux états différents (fenêtre pas ouverte, onglet pas encore actif).
  const later = [];
  const run = async (s) => {
    const last = await attempt(s);
    if (last.every((r) => !r.diffs.length)) report(s, last);
    else later.push(s);
  };
  const queue = [...todo];
  await Promise.all(
    Array.from({ length: CONC }, async () => {
      for (let s = queue.shift(); s; s = queue.shift()) await run(s);
    }),
  );
  // Second passage : les écrans qui différaient sont rouverts un par un, machine au calme, ESSAIS fois au
  // plus. Une vraie différence se répète à chaque fois ; elle seule est un échec.
  for (const s of later) {
    let last;
    for (let n = 1; n <= ESSAIS; n++) {
      retried++;
      console.log(`    (réouverture au calme : ${s.label}, essai ${n} sur ${ESSAIS})`);
      last = await attempt(s);
      if (last.every((r) => !r.diffs.length)) break;
    }
    report(s, last);
  }
  await b.close();
  console.log(
    `\n${bad} état(s) différent(s) sur ${states} (${elements} styles d'éléments comparés, ${retried} réouverture(s)) ; ` +
      `base : ${BASE || `${APP} (comparée à elle-même)`}` +
      (process.env.PARCOURS || process.env.PARCOURS_BASE
        ? ` ; parcours base « ${process.env.PARCOURS_BASE || 'direct'} », vérifié « ${process.env.PARCOURS || 'direct'} »`
        : ''),
  );
  if (bad) process.exitCode = 1;
})();
