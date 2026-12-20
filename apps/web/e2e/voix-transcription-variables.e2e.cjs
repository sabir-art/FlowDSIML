/**
 * r091 (retours du 16/12) : la transcription d'une voix en place montre ses variables en pastille, comme la
 * bulle (« Prénom du visiteur »), jamais {{first_name}}. La valeur enregistrée garde la variable (sous-titres du
 * visiteur). Données fictives. Usage : [THEME=dark] node e2e/voix-transcription-variables.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { openTool } = require('./editor-rail.cjs');
const { themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const state = seed();
  const s1 = () => state.tables.steps.find((s) => s.demo_id === DEMO && s.position === 0);
  Object.assign(s1(), {
    voice_path: `${state.tables.workspaces[0].id}/${DEMO}/voix.wav`,
    voice_duration_ms: 3000,
    voice_transcript: 'Bonjour {{first_name}}, connectez-vous à votre espace.',
    options: { ...(s1().options || {}), aiVoice: false },
  });
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await openTool(page, 'voice');
  const sec = page.locator('.voice-sec');
  await sec.waitFor();
  const tr = sec.getByRole('textbox', { name: /^Transcription/ });
  await tr.waitFor();
  const text = (await tr.textContent()) ?? '';
  ok(!/\{\{/.test(text), `r091 : jamais {{first_name}} dans la transcription (« ${text} »)`);
  ok(
    (await tr.getByText('Prénom du visiteur', { exact: false }).count()) === 1 &&
      /^Bonjour .*connectez-vous à votre espace\.$/.test(text.trim()),
    `r091 : la variable s'affiche en pastille « Prénom du visiteur », comme dans la bulle (« ${text} »)`,
  );
  // Le champ prend la largeur du panneau, libellé au-dessus (il était écrasé à 2 px, imbriqué dans une ligne de champ)
  const geo = await tr.evaluate((e) => {
    const rte = e.closest('.var-rte').getBoundingClientRect();
    const box = e.closest('.voice-sec');
    const cs = getComputedStyle(box);
    const sec = { width: box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) };
    const lab = e.closest('.var-field').querySelector(':scope > .label').getBoundingClientRect();
    return { w: Math.round(rte.width), sec: Math.round(sec.width), above: lab.bottom <= rte.top + 1 };
  });
  ok(
    geo.w >= geo.sec - 2 && geo.above,
    `r091 : champ pleine largeur, libellé au-dessus (${JSON.stringify(geo)})`,
  );
  const count = await sec.locator('.vo-readtext .insp-count').evaluate((e) => ({
    align: getComputedStyle(e).textAlign,
    // Recette r098 : le bloc déborde de 16 px pour porter son filet ; on mesure depuis le bord de son contenu
    right: Math.round(
      e.closest('.vo-readtext').getBoundingClientRect().right -
        parseFloat(getComputedStyle(e.closest('.vo-readtext')).paddingRight) -
        e.getBoundingClientRect().right,
    ),
    text: e.textContent,
  }));
  ok(count.right <= 1, `r091 : compteur aligné à droite (${JSON.stringify(count)})`);
  // La saisie garde la variable dans la valeur enregistrée
  await tr.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' Bienvenue.');
  await page.waitForTimeout(800);
  ok(
    /^Bonjour \{\{first_name\}\}, connectez-vous à votre espace\.\s?Bienvenue\.$/.test(
      s1().voice_transcript || '',
    ),
    `r091 : la valeur enregistrée garde {{first_name}} (« ${s1().voice_transcript} »)`,
  );
  ok(errors.length === 0, `aucune erreur (${errors.join(' ; ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
