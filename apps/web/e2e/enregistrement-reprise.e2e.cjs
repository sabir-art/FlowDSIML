/**
 * Éditeur : aucune écriture perdue après une erreur réseau (file d'écriture, saveQueue.ts).
 *  1. le réseau coupe le PATCH du titre d'une étape : l'indicateur passe à « Non enregistré · nouvel essai
 *     automatique » ;
 *  2. nouvelle frappe sur le même champ, réseau revenu : l'indicateur repasse à « Enregistré », et la base
 *     a la valeur la plus récente ;
 *  3. réseau coupé, puis événement `online` sans nouvelle frappe : reprise automatique ;
 *  4. refus 500 du serveur (réseau intact), aucune frappe : l'écriture repart seule (nouvel essai après 5 s) ;
 *  5. largeur 390 px : l'indicateur tient dans l'en-tête, role="status" aria-live="polite".
 * Pas de changement visuel : on vérifie l'indicateur existant (.ed-state). Données fictives, faux Supabase.
 * Usage : node e2e/enregistrement-reprise.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { openTool } = require('./editor-rail.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const state = seed();
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })).newPage();
  p.on('pageerror', (e) => {
    if (!/lacks the 'allow-same-origin' flag/.test(e.message)) errors.push(e.message);
  });
  await install(p, state);
  // Réseau coupé à la demande pour les PATCH des étapes ; chaque PATCH est compté
  let down = false;
  let refuse = false;
  const patches = [];
  await p.route('**/rest/v1/steps**', (r) => {
    if (r.request().method() !== 'PATCH') return r.fallback();
    patches.push({ down, refuse, body: r.request().postDataJSON(), at: Date.now() });
    if (down) return r.abort('internetdisconnected');
    if (refuse)
      return r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"erreur"}' });
    return r.fallback();
  });
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  const panel = await openTool(p, 'step');
  // INSPECTOR v1.1 : le titre de l'étape est le champ « Nom » du panneau Étape
  const title = panel.locator('#st-title');
  await title.waitFor();
  const state1 = () => p.locator('.ed-state').innerText();
  const current = () => state.tables.steps.filter((s) => s.demo_id === DEMO).map((s) => s.title);
  const before = current();

  // 1. Réseau coupé : erreur affichée, rien en base
  down = true;
  await title.fill('Titre envoyé pendant la coupure');
  await p.waitForFunction(
    () => /Non enregistré/.test(document.querySelector('.ed-state')?.textContent ?? ''),
    null,
    {
      timeout: 5000,
    },
  );
  ok(
    /Non enregistré · nouvel essai automatique/.test(await state1()),
    `coupure : « Non enregistré · nouvel essai automatique » (${await state1()})`,
  );
  ok(
    !current().includes('Titre envoyé pendant la coupure'),
    'coupure : le titre n’est pas en base (PATCH refusé)',
  );
  // r075 (décision du client) : quitter l'éditeur avec une écriture en échec demande confirmation au navigateur ;
  // on reste sur la page (dialogue refusé)
  const dialogs = [];
  p.on('dialog', (d) => {
    dialogs.push(d.type());
    void d.dismiss().catch(() => undefined);
  });
  await p.evaluate(() => location.reload()).catch(() => undefined);
  await p.waitForTimeout(800);
  ok(
    dialogs.includes('beforeunload') && /Non enregistré/.test(await state1()),
    `r075 : écriture en échec, quitter la page demande confirmation, la page reste (${dialogs.join(', ')})`,
  );

  // 2. Nouvelle frappe sur le même champ, réseau revenu : la valeur la plus récente gagne
  down = false;
  const n = patches.length;
  await title.fill('Titre final après la reprise');
  await p.waitForFunction(
    () => /Enregistré/.test(document.querySelector('.ed-state')?.textContent ?? ''),
    null,
    { timeout: 5000 },
  );
  ok(/Enregistré/.test(await state1()), `reprise : « Enregistré » (${await state1()})`);
  ok(current().includes('Titre final après la reprise'), 'reprise : la valeur la plus récente est en base');
  ok(
    !current().includes('Titre envoyé pendant la coupure'),
    'reprise : l’ancienne valeur n’écrase pas la récente',
  );
  const after = patches.slice(n);
  ok(
    after.length === 1 && after[0].body?.title === 'Titre final après la reprise',
    `reprise : un seul PATCH, avec la valeur récente, sans doublon (${JSON.stringify(after.map((x) => x.body))})`,
  );
  ok(before.length === current().length, 'aucune étape ajoutée ni perdue');

  // 3. Coupure puis retour du réseau (événement online), sans nouvelle frappe
  down = true;
  await title.fill('Titre repris au retour du réseau');
  await p.waitForFunction(
    () => /Non enregistré/.test(document.querySelector('.ed-state')?.textContent ?? ''),
    null,
    {
      timeout: 5000,
    },
  );
  down = false;
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await p.waitForFunction(
    () => /Enregistré/.test(document.querySelector('.ed-state')?.textContent ?? ''),
    null,
    { timeout: 5000 },
  );
  ok(
    current().includes('Titre repris au retour du réseau'),
    'retour du réseau : écriture reprise sans frappe',
  );

  // 4. Refus 500 du serveur, réseau intact, aucune frappe : nouvel essai automatique
  refuse = true;
  const t0 = Date.now();
  await title.fill('Titre repris seul après un refus');
  await p.waitForFunction(
    () => /Non enregistré/.test(document.querySelector('.ed-state')?.textContent ?? ''),
    null,
    { timeout: 5000 },
  );
  const live = await p.locator('.ed-state [role="status"], .ed-state[role="status"]').first();
  ok(
    (await live.count()) === 1 && (await live.getAttribute('aria-live')) === 'polite',
    'indicateur : role="status" aria-live="polite"',
  );
  refuse = false;
  await p.waitForFunction(
    () => /Enregistré/.test(document.querySelector('.ed-state')?.textContent ?? ''),
    null,
    { timeout: 12000 },
  );
  const retried = patches.filter((x) => x.at > t0 && !x.refuse && !x.down);
  ok(
    current().includes('Titre repris seul après un refus') &&
      retried.length === 1 &&
      retried[0].at - t0 >= 4000,
    `refus 500 : l'écriture repart seule après ~5 s, sans frappe (${retried.map((x) => x.at - t0).join(', ')} ms)`,
  );

  // 5. Largeurs : l'éditeur n'existe qu'à partir de 1 024 px (en dessous, message « sur ordinateur »).
  //    À 1 440 px, le texte d'échec est entier. À 1 024 et 1 280 px, l'en-tête le coupe (constat remonté à
  //    l'UX le 01/12, déjà vrai avec l'ancien texte), en attente de sa décision.
  const fitAt = async (width) => {
    await p.setViewportSize({ width, height: 800 });
    await p.waitForTimeout(300);
    return p.evaluate(() => {
      const el = document.querySelector('.ed-state');
      const live = el?.querySelector('[role="status"]');
      if (!el || !live) return null;
      const r = live.getBoundingClientRect();
      return {
        inside: r.left >= 0 && r.right <= window.innerWidth,
        whole: r.right <= el.getBoundingClientRect().right + 1,
        oneLine: r.height < 2 * parseFloat(getComputedStyle(live).lineHeight || '20'),
        clipped: el.scrollWidth > el.clientWidth + 1,
        pageScroll: document.documentElement.scrollWidth > window.innerWidth,
        text: el.textContent,
      };
    });
  };
  refuse = true;
  await title.fill('Titre à 1 024 px');
  await p.waitForFunction(
    () => /Non enregistré/.test(document.querySelector('.ed-state')?.textContent ?? ''),
    null,
    {
      timeout: 5000,
    },
  );
  const narrow = await fitAt(390);
  ok(
    narrow === null,
    '390 px : l’éditeur n’est pas proposé, donc pas d’indicateur (message « sur ordinateur »)',
  );
  if (process.env.SHOTS_DIR) await p.screenshot({ path: `${process.env.SHOTS_DIR}/enregistrement-390.png` });
  const desk = await fitAt(1440);
  await p.waitForFunction(
    () => /Non enregistré/.test(document.querySelector('.ed-state')?.textContent ?? ''),
    null,
    {
      timeout: 8000,
    },
  );
  const wide = await fitAt(1440);
  ok(
    !!desk && !!wide && wide.whole && wide.oneLine && !wide.pageScroll,
    `1 440 px : « Non enregistré · nouvel essai automatique » entier, sur une ligne (${JSON.stringify(wide)})`,
  );
  if (process.env.SHOTS_DIR)
    await p.locator('.ed-bar').screenshot({ path: `${process.env.SHOTS_DIR}/enregistrement-1440.png` });
  refuse = false;

  // r075 : tout est enregistré, quitter la page ne demande rien (retour du réseau : l'éditeur réécrit tout de suite)
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await p.waitForFunction(
    () => {
      const t = document.querySelector('.ed-state')?.textContent ?? '';
      return /Enregistré/.test(t) && !/Non enregistré/.test(t);
    },
    null,
    { timeout: 10000 },
  );
  dialogs.length = 0;
  await p.reload();
  await p.waitForSelector('.ed-state');
  ok(
    dialogs.length === 0,
    `r075 : tout est enregistré, quitter la page ne demande rien (${dialogs.join(', ')})`,
  );

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
