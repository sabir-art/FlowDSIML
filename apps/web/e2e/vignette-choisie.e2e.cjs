/**
 * r108 §2 (spec mes-demos-selection-vignettes) : vignette choisie depuis Mes démos (faux Supabase).
 * Menu « ⋯ » d'une carte → « Changer la vignette… » (fenêtre de 640 px : vignette actuelle, « Vignette par
 * défaut » puis les étapes avec image) → « Utiliser cette vignette » : fichier copié dans l'espace, cover_path
 * posé, toast, carte qui montre la vignette choisie ; « Revenir à la vignette par défaut », puis « Annuler » ;
 * démo sans étape : seule la vignette par défaut, avec l'aide ; lecteur : aucune entrée.
 * THEME=dark, WIDTH=390, SHOTS_DIR.
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { demosPretes } = require('./_demos.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';
const WIDTH = Number(process.env.WIDTH || 1440);
const norm = (x) => (x || '').replace(/[\u202f\u00a0]/g, ' ').trim();

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const open = async (s) => {
    const ctx = await b.newContext({
      viewport: { width: WIDTH, height: 900 },
      locale: 'fr-FR',
      colorScheme: THEME,
    });
    await ctx.addInitScript((th) => localStorage.setItem('fd.theme', th), THEME);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => errors.push(`dialog natif : ${d.message()}`) && d.dismiss());
    const state = await install(page, s);
    await page.goto(`${APP}/#/`);
    await demosPretes(page);
    return { page, state };
  };
  const shot = async (page, n) => {
    if (!SHOTS) return;
    await page.evaluate(() =>
      Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))),
    );
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${SHOTS}/vignette-${n}-${THEME}-${WIDTH}.png` });
  };
  const toastText = (page) =>
    page
      .locator('.toasts .toast-text')
      .allTextContents()
      .then((l) => norm(l.join(' | ')));

  const s = seed();
  const { page, state } = await open(s);
  const crm = state.tables.demos.find((d) => d.title === 'Démo CRM');
  const card = (title) => page.locator('.demo-card').filter({ has: page.getByRole('link', { name: title }) });
  const menu = async (title) => {
    await card(title)
      .getByRole('button', { name: new RegExp(`Actions.*${title}`) })
      .click();
    return page.getByRole('menu');
  };

  // ===== Menu et fenêtre =====
  let m = await menu('Démo CRM');
  ok(
    (await m.getByRole('menuitem', { name: 'Changer la vignette…' }).count()) === 1,
    'menu : « Changer la vignette… »',
  );
  ok(
    (await m.getByRole('menuitem', { name: 'Revenir à la vignette par défaut' }).count()) === 0,
    'menu : pas de « Revenir à la vignette par défaut » sans vignette choisie',
  );
  await m.getByRole('menuitem', { name: 'Changer la vignette…' }).click();
  const dlg = page.getByRole('dialog', { name: 'Changer la vignette' });
  await dlg.waitFor();
  // Après l'animation d'ouverture (la fenêtre entre à 98 %)
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))),
  );
  const w = await dlg.evaluate((e) => Math.round(e.getBoundingClientRect().width));
  ok(WIDTH < 700 || w === 640, `fenêtre de 640 px (${w})`);
  ok((await dlg.locator('.cov-now img').count()) === 1, 'en tête : la vignette actuelle (première capture)');
  const radios = dlg.getByRole('radio');
  await page.waitForFunction(() => document.querySelectorAll('.cov-tile').length >= 3);
  const names = (await radios.allTextContents()).map(norm);
  ok(
    JSON.stringify(names) === JSON.stringify(['Vignette par défaut', '1. Écran 1', '2. Écran 2']),
    `choix : défaut puis les étapes avec image, numérotées (${JSON.stringify(names)})`,
  );
  ok((await radios.first().getAttribute('aria-checked')) === 'true', 'choix actuel : la vignette par défaut');
  const apply = dlg.getByRole('button', { name: 'Utiliser cette vignette' });
  ok(await apply.isDisabled(), '« Utiliser cette vignette » inactif tant que rien ne change');
  await radios.nth(2).click();
  ok((await radios.nth(2).getAttribute('aria-checked')) === 'true', 'sélection simple : étape 2 cochée');
  const ring = await dlg
    .locator('.cov-tile.is-on .cov-thumb')
    .evaluate((e) => [getComputedStyle(e).outlineWidth, getComputedStyle(e).outlineStyle]);
  ok(ring[0] === '2px' && ring[1] === 'solid', `contour de r095 sur le choix (${ring})`);
  await shot(page, 'fenetre');
  const axe = await new AxeBuilder({ page })
    .include('.cov-dlg')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  const bad = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  ok(bad.length === 0, `axe : fenêtre sans violation grave (${bad.map((v) => v.id).join(', ')})`);
  await apply.click();
  await dlg.waitFor({ state: 'detached' });

  // ===== Résultat =====
  const row = () => state.tables.demos.find((d) => d.id === crm.id);
  const path = row().cover_path || '';
  ok(
    new RegExp(`^${crm.workspace_id}/${crm.id}/cover-s2-[a-z0-9]+\\.webp$`).test(path),
    `cover_path : fichier copié dans l'espace, nommé d'après l'étape (${path})`,
  );
  ok(!!state.storage[`captures/${path}`], 'fichier de la vignette déposé dans captures');
  await page
    .waitForFunction(() =>
      [...document.querySelectorAll('.toasts .toast-text')].some((x) =>
        /Vignette de la démo mise à jour\./.test(x.textContent),
      ),
    )
    .catch(() => undefined);
  ok(
    /Vignette de la démo mise à jour\./.test(await toastText(page)),
    'toast « Vignette de la démo mise à jour. »',
  );
  await page.waitForFunction(
    (p) => [...document.querySelectorAll('.demo-cover img')].some((i) => i.src.includes(p)),
    path.split('/').pop(),
  );
  ok(true, 'la carte montre la vignette choisie');
  await shot(page, 'carte');

  // Réouverture : l'étape choisie est cochée, la vignette choisie en tête
  m = await menu('Démo CRM');
  await m.getByRole('menuitem', { name: 'Changer la vignette…' }).click();
  await dlg.waitFor();
  await page.waitForFunction(() => document.querySelectorAll('.cov-tile').length >= 3);
  ok(
    (await radios.nth(2).getAttribute('aria-checked')) === 'true' &&
      (await dlg.locator('.cov-now img').getAttribute('src')).includes(path.split('/').pop()),
    'réouverture : étape 2 cochée, vignette choisie en tête',
  );
  await page.keyboard.press('Escape');
  await dlg.waitFor({ state: 'detached' });

  // ===== Revenir à la vignette par défaut, puis Annuler =====
  m = await menu('Démo CRM');
  await m.getByRole('menuitem', { name: 'Revenir à la vignette par défaut' }).click();
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.toasts .toast-text')].some((x) =>
      /Vignette par défaut rétablie/.test(x.textContent),
    ),
  );
  ok(row().cover_path === null, 'retour : cover_path effacé');
  await page.locator('.toasts').getByRole('button', { name: 'Annuler' }).click();
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.toasts .toast-text')].some((x) => /annul/i.test(x.textContent)),
  );
  ok(row().cover_path === path, 'Annuler : la vignette choisie revient');

  // ===== Démo sans étape =====
  m = await menu('Onboarding');
  await m.getByRole('menuitem', { name: 'Changer la vignette…' }).click();
  await dlg.waitFor();
  await page.waitForSelector('.cov-dlg .fd-help');
  ok((await dlg.getByRole('radio').count()) === 1, 'démo vide : seule « Vignette par défaut »');
  ok(
    norm(await dlg.locator('.fd-help').textContent()) === 'Ajoutez des étapes pour choisir une image.',
    'démo vide : aide « Ajoutez des étapes pour choisir une image. »',
  );
  const now = await dlg.locator('.cov-now').evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), art: !!e.querySelector('svg[data-art]') };
  });
  ok(
    now.art && now.w >= Math.min(320, WIDTH - 64) && Math.abs(now.w / now.h - 1.6) < 0.02,
    `démo vide : en tête, l’illustration du type en grand, 16:10 (${JSON.stringify(now)})`,
  );
  await shot(page, 'vide');
  await page.keyboard.press('Escape');

  // ===== Éditeur =====
  // Sous 1024 px, l'éditeur n'est pas disponible (LOT3-01 : « L’éditeur s’utilise sur ordinateur ») : ses menus
  // d'étape n'existent pas, on vérifie seulement l'avis.
  if (WIDTH < 1024) {
    await page.goto(`${APP}/#/demos/${crm.id}/edit`);
    await page.getByText('L’éditeur s’utilise sur ordinateur').waitFor();
    ok(
      (await page.getByRole('button', { name: /Actions de l’étape/ }).count()) === 0,
      'éditeur étroit : avis, sans menu d’étape',
    );
  } else {
    // ===== Éditeur : menu « ⋯ » d'une étape =====
    await page.goto(`${APP}/#/demos/${crm.id}/edit`);
    const stepMenu = async (n) => {
      await page
        .getByRole('button', { name: `Actions de l’étape ${n}` })
        .first()
        .click();
      return page.getByRole('menu');
    };
    m = await stepMenu(2);
    ok(
      (await m.getByRole('menuitem', { name: 'Revenir à la vignette par défaut' }).count()) === 1 &&
        (await m.getByRole('menuitem', { name: 'Utiliser comme vignette' }).count()) === 0,
      'éditeur : l’étape qui sert de vignette propose « Revenir à la vignette par défaut »',
    );
    await page.keyboard.press('Escape');
    m = await stepMenu(1);
    await m.getByRole('menuitem', { name: 'Utiliser comme vignette' }).click();
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.toasts .toast-text')].some((x) =>
        /Vignette de la démo mise à jour\./.test(x.textContent),
      ),
    );
    const saved = async () => {
      for (let i = 0; i < 40 && !/\/cover-s1-/.test(row().cover_path || ''); i++)
        await page.waitForTimeout(100);
      return row().cover_path || '';
    };
    ok(
      /\/cover-s1-[a-z0-9]+\.webp$/.test(await saved()),
      `éditeur : étape 1 en vignette, enregistrée (${row().cover_path})`,
    );
    m = await stepMenu(1);
    ok(
      (await m.getByRole('menuitem', { name: 'Revenir à la vignette par défaut' }).count()) === 1,
      'éditeur : le menu de l’étape 1 propose ensuite le retour',
    );
    await page.keyboard.press('Escape');
    m = await stepMenu(3);
    ok(
      (await m.getByRole('menuitem', { name: /vignette/ }).count()) === 0,
      'éditeur : étape sans image (texte), aucune entrée de vignette',
    );
    await page.keyboard.press('Escape');

    // ===== Éditeur : étape vidéo, image affichée =====
    const vs = seed();
    const vbase = vs.tables.steps.find((x) => x.demo_id === crm.id);
    vs.tables.steps.unshift({
      ...vbase,
      id: 'vid-1',
      position: 0,
      kind: 'video',
      title: 'Saisie filmée',
      image_path: null,
      video_path: `${crm.workspace_id}/${crm.id}/0b5c1f0e-0000-4000-8000-0000000000c1.webm`,
      video_duration_ms: 12000,
      video: { pauses: [], captions: [], frames: {} },
    });
    vs.tables.steps.filter((x) => x.id !== 'vid-1' && x.demo_id === crm.id).forEach((x) => (x.position += 1));
    const vp = await open(vs);
    await vp.page.goto(`${APP}/#/demos/${crm.id}/edit`);
    const video = vp.page.locator('.vd-stage video');
    await video.waitFor();
    await vp.page.waitForFunction(() => document.querySelector('.vd-stage video')?.readyState >= 2);
    await vp.page.getByRole('button', { name: 'Actions de l’étape 1' }).first().click();
    const frameItem = vp.page.getByRole('menuitem', { name: 'Utiliser l’image affichée comme vignette' });
    ok(
      (await frameItem.count()) === 1,
      'éditeur, vidéo affichée : « Utiliser l’image affichée comme vignette »',
    );
    await frameItem.click();
    const vrow = () => vp.state.tables.demos.find((d) => d.id === crm.id);
    for (let i = 0; i < 40 && !/\/cover-vid-1-/.test(vrow().cover_path || ''); i++)
      await vp.page.waitForTimeout(100);
    ok(
      /\/cover-vid-1-[a-z0-9]+\.webp$/.test(vrow().cover_path || '') &&
        !!vp.state.storage[`captures/${vrow().cover_path}`],
      `éditeur, vidéo : image de la vidéo enregistrée en vignette (${vrow().cover_path})`,
    );
    await vp.page.getByRole('button', { name: 'Actions de l’étape 2' }).first().click();
    ok(
      (await vp.page.getByRole('menuitem', { name: 'Utiliser l’image affichée comme vignette' }).count()) ===
        0,
      'éditeur : l’entrée vidéo n’est pas proposée sur une autre étape',
    );
    await vp.page.keyboard.press('Escape');
  }

  // ===== Lecteur : aucune entrée =====
  const v = seed();
  v.tables.members[0].role = 'viewer';
  const viewer = await open(v);
  await viewer.page
    .locator('.demo-card')
    .first()
    .getByRole('button', { name: /Actions/ })
    .click();
  ok(
    (await viewer.page.getByRole('menuitem', { name: 'Changer la vignette…' }).count()) === 0,
    'lecteur : pas de « Changer la vignette… »',
  );

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
