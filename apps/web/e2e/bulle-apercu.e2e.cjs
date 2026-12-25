/**
 * Test e2e r090 (retours éditeur du 16/12, planche r090-bulle) : panneau Bulle. Aperçu en lecture seule avec les
 * valeurs d'exemple (ou de repli, selon le choix du canevas), titre jamais coupé, puis les champs Titre et Texte
 * cadrés, variables en puces ; plus de « Modifier dans l'aperçu » ; jamais de {{clé}} visible.
 * Données fictives (faux Supabase). Usage : [THEME=dark] node e2e/bulle-apercu.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const state = seed();
  state.tables.hotspots[0].title = 'Bonjour {{first_name}}, commençons par votre première opportunité';
  await install(p, state);
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  await p.waitForSelector('.canvas-frame img');
  await p.locator('.ed-rail__btn[data-tool="hotspots"]').click();
  await p.getByText('commençons par').first().click();
  const sec = p.locator('.st-bubble-sec');
  await sec.waitFor();
  await p.waitForTimeout(500);

  // 1. Aperçu en lecture seule, valeurs d'exemple
  ok(
    (await sec.locator('.st-bubble__lbl').allInnerTexts()).join('') === 'Aperçu · valeurs d’exemple',
    'mention « Aperçu · valeurs d’exemple »',
  );
  const prev = sec.locator('.st-bubble');
  ok((await prev.getAttribute('aria-hidden')) === 'true', 'aperçu aria-hidden');
  ok(
    (await prev.locator('[contenteditable], input, textarea, button, [tabindex]').count()) === 0,
    'aperçu sans champ ni contrôle (pas de curseur, pas de focus)',
  );
  const title = prev.locator('.st-bubble__title');
  ok(
    (await title.innerText()) === 'Bonjour Camille, commençons par votre première opportunité',
    'titre avec la valeur d’exemple',
  );
  ok((await title.locator('mark').innerText()) === 'Camille', 'valeur d’exemple surlignée');
  const geo = await title.evaluate((e) => ({
    lines: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)),
    cut: e.scrollWidth > e.clientWidth + 1,
  }));
  ok(geo.lines >= 2 && !geo.cut, `titre à la ligne, jamais coupé (${geo.lines} lignes)`);

  // 2. Champs Titre et Texte sous l'aperçu, puces de variables
  const fields = sec.locator('.st-bubble__fields');
  const labels = await fields.locator('.var-field > .label').allInnerTexts();
  ok(labels.join('|') === 'Titre|Texte', `libellés « Titre » et « Texte » (${labels.join('|')})`);
  const t = p.getByRole('textbox', { name: 'Titre de la bulle' });
  ok(
    (await fields.getByRole('textbox', { name: 'Titre de la bulle' }).count()) === 1,
    'champ Titre hors de l’aperçu',
  );
  ok(
    (await fields.getByRole('textbox', { name: 'Texte de la bulle' }).count()) === 1,
    'champ Texte hors de l’aperçu',
  );
  ok((await t.locator('.var-chip').innerText()).includes('Prénom du visiteur'), 'variable du titre en puce');
  ok(
    (await fields.locator('.var-field').nth(1).getByRole('button', { name: 'Gras' }).count()) === 1,
    'barre de mise en forme du Texte visible au-dessus du texte',
  );
  const tbox = await t.evaluate((e) => {
    const r = e.closest('.var-rte');
    const c = getComputedStyle(r);
    return {
      border: c.borderTopWidth,
      radius: c.borderTopLeftRadius,
      h: Math.round(r.getBoundingClientRect().height),
    };
  });
  ok(
    tbox.border === '1px' && tbox.radius === '8px' && tbox.h > 50,
    `Titre cadré, sur plusieurs lignes (${JSON.stringify(tbox)})`,
  );
  ok((await sec.getByText('Modifier dans l’aperçu').count()) === 0, '« Modifier dans l’aperçu » retiré');
  ok(!/\{\{/.test(await sec.innerText()), 'aucune {{clé}} visible dans la rubrique');

  // Position et Bouton 16 px sous les champs
  const gap = await sec.evaluate((s) => {
    const f = s.querySelector('.st-bubble__fields').getBoundingClientRect();
    const next = [...s.querySelectorAll(':scope > .field')][0].getBoundingClientRect();
    return Math.round(next.top - f.bottom);
  });
  ok(gap === 16, `Position 16 px sous les champs (${gap})`);

  // Saisie : l'aperçu suit
  // Focus direct : un clic au milieu tomberait sur la puce (réglages de la variable)
  await p.getByRole('textbox', { name: 'Texte de la bulle' }).focus();
  await p.keyboard.press('Control+End');
  await p.keyboard.type(' Merci');
  await p.waitForTimeout(300);
  ok(
    (await prev.locator('.st-bubble__text').innerText()).includes('Merci'),
    'l’aperçu suit la saisie du texte',
  );
  ok((await t.locator('.var-chip').count()) === 1, 'Entrée ne casse pas le titre (un seul paragraphe)');
  await t.focus();
  await p.keyboard.press('Control+End');
  await p.keyboard.press('Enter');
  ok((await t.locator('p').count()) === 1, 'Entrée dans le Titre ne passe pas à la ligne');

  // Valeurs de repli : l'aperçu suit le choix du canevas
  await p.getByRole('radio', { name: 'Valeurs par défaut' }).click();
  await p.waitForTimeout(200);
  ok(
    (await sec.locator('.st-bubble__lbl').innerText()) === 'Aperçu · valeurs par défaut',
    'mention « valeurs par défaut »',
  );
  ok(!(await title.innerText()).includes('Camille'), 'aperçu en valeurs de repli');

  // r109 B2 (Z2-03) : panneau Étape (outil Sélection) : la bulle du canevas suffit, plus d'aperçu en double ;
  // le Hotspot garde le sien, le canevas n'y montrant pas la bulle
  await p.getByRole('radio', { name: 'Exemples' }).click();
  await p.locator('.ed-rail [data-tool="step"]').click();
  const stepSec = p.locator('[data-tool-panel="step"] .st-bubble-sec');
  await stepSec.waitFor();
  ok(
    (await stepSec.locator('.st-bubble, .st-bubble__lbl').count()) === 0 &&
      (await stepSec.getByRole('textbox', { name: 'Titre de la bulle' }).count()) === 1,
    'r109 B2 (Z2-03) : panneau Étape sans aperçu de la bulle, champs Titre et Texte gardés',
  );
  ok(
    (await p.locator('.canvas-tip .p-tip-title').innerText()).includes('commençons par'),
    'r109 B2 (Z2-03) : la bulle reste visible sur le canevas',
  );
  ok(errors.length === 0, `aucune erreur de page${errors.length ? ` : ${errors.join(' | ')}` : ''}`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
