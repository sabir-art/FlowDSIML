/**
 * Bandeau d'erreur de l'éditeur et nouvel essai automatique (recette UX et décision du chef, 08/12).
 *  - écriture refusée : « Non enregistré · nouvel essai automatique » dans l'en-tête, sans bandeau rouge ;
 *  - nouveaux essais à 5, 20 et 50 s : le 3e raté rend l'échec définitif → bandeau et « Réessayer » ;
 *  - les essais continuent toutes les 30 s : le premier qui passe efface le bandeau seul ;
 *  - après un nouvel échec définitif, « Réessayer » enregistre tout de suite et efface le bandeau.
 * Horloge simulée (page.clock) : aucune attente réelle de 50 s. Usage : [THEME=dark] [SHOTS_DIR=…] node …
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { openTool } = require('./editor-rail.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const state = seed();
  await install(p, state);
  // PATCH des étapes refusés à la demande ; chaque PATCH compté
  let refuse = true;
  const patches = [];
  await p.route('**/rest/v1/steps**', (r) => {
    if (r.request().method() !== 'PATCH') return r.fallback();
    patches.push(refuse);
    if (refuse)
      return r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"erreur"}' });
    return r.fallback();
  });
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  await openTool(p, 'step');
  const title = p.locator('#st-title');
  await title.waitFor();
  await p.clock.install();
  const banner = p.locator('.ed-error [role="alert"]');
  const head = async () => (await p.locator('.ed-state').innerText()).replace(/\s+/g, ' ');
  const inBase = (t) => state.tables.steps.some((s) => s.demo_id === DEMO && s.title === t);
  /** Avance l'horloge de la page, puis laisse la requête aboutir (temps réel court). */
  const advance = async (ms, n) => {
    await p.clock.runFor(ms);
    for (let i = 0; i < 50 && patches.length < n; i++) await sleep(50);
    await sleep(150);
  };

  // 1. Écriture refusée, puis 2 nouveaux essais ratés (5 s, 20 s) : pas de bandeau
  await title.fill('Titre pendant la panne');
  await advance(700, 1);
  ok(
    patches.length === 1 &&
      /Non enregistré · nouvel essai automatique/.test(await head()) &&
      (await p.locator('.ed-save--failed').count()) === 0 &&
      (await banner.count()) === 0,
    `1er échec : « Non enregistré · nouvel essai automatique », pas de bandeau (${await head()})`,
  );
  await advance(5000, 2);
  await advance(15000, 3);
  ok(
    patches.length === 3 && (await banner.count()) === 0,
    `essais à 5 s et 20 s ratés : toujours pas de bandeau (${patches.length} écritures)`,
  );

  // 2. 3e nouvel essai raté (50 s) : échec définitif, bandeau et « Réessayer »
  await advance(30000, 4);
  await banner.waitFor({ timeout: 3000 }).catch(() => undefined);
  ok(
    patches.length === 4 &&
      (await banner.count()) === 1 &&
      (await banner.getByRole('button', { name: 'Réessayer' }).count()) === 1,
    'échec définitif à 50 s : bandeau rouge avec « Réessayer »',
  );
  // Recette UX : texte fixe (jamais celui du serveur), icône au début, « Réessayer » à droite ; en-tête en rouge
  const text = await banner.innerText();
  const box = async (loc) => loc.boundingBox();
  const [bb, mb, rb] = [
    await box(banner),
    await box(banner.locator('.ed-error__msg')),
    await box(banner.getByRole('button', { name: 'Réessayer' })),
  ];
  ok(
    text.includes('Vos dernières modifications ne sont pas enregistrées. Nouvel essai toutes les 30') &&
      !text.includes('erreur') &&
      (await banner.locator('svg.lucide-circle-alert').count()) === 1 &&
      rb.x + rb.width > bb.x + bb.width - 24 &&
      rb.x > mb.x + mb.width,
    `bandeau : texte fixe sans message du serveur, icône d’alerte, « Réessayer » à droite (${text})`,
  );
  const failedColor = await p.locator('.ed-save').evaluate((el) => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--fd-color-danger)';
    el.append(probe);
    const want = getComputedStyle(probe).color;
    probe.remove();
    return getComputedStyle(el).color === want;
  });
  ok(
    (await p.locator('.ed-save--failed').count()) === 1 && failedColor,
    'en-tête : « Non enregistré » en rouge (danger) à l’échec définitif',
  );
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/enregistrement-echec-definitif${sfx}.png` });

  // 3. Les essais continuent toutes les 30 s : le premier qui passe efface le bandeau seul
  refuse = false;
  await advance(30000, 5);
  await banner.waitFor({ state: 'detached', timeout: 3000 }).catch(() => undefined);
  ok(
    patches.length === 5 && (await banner.count()) === 0 && inBase('Titre pendant la panne'),
    'essai suivant réussi (30 s plus tard) : bandeau effacé, titre en base',
  );

  // 4. Nouvel échec définitif, puis « Réessayer » : enregistré tout de suite
  refuse = true;
  await title.fill('Titre réessayé');
  await advance(700, 6);
  await advance(5000, 7);
  await advance(15000, 8);
  await advance(30000, 9);
  await banner.waitFor({ timeout: 3000 }).catch(() => undefined);
  refuse = false;
  const n = patches.length;
  await banner.getByRole('button', { name: 'Réessayer' }).click();
  for (let i = 0; i < 50 && patches.length === n; i++) await sleep(50);
  await banner.waitFor({ state: 'detached', timeout: 3000 }).catch(() => undefined);
  ok(
    (await banner.count()) === 0 && inBase('Titre réessayé') && /Enregistré/.test(await head()),
    `« Réessayer » : enregistré tout de suite, bandeau effacé (${await head()})`,
  );
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
