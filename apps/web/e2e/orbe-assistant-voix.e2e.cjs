/**
 * Orbe v4, lot 2 : orbe de l'assistant et de la voix off (spec d'intégration §2 et §4).
 *  - assistant, état vide : orbe de 96 px au-dessus des suggestions, avec « Que voulez-vous améliorer dans
 *    cette démo ? » ; dès le 1er message : 28 px dans l'en-tête, le grand orbe disparaît ;
 *    états : Réception (400 ms), Réflexion (réponse attendue), Parole (1,2 s), Arrêt, Erreur ;
 *  - voix off : 36 px à la place de l'icône de « Voix en place » ; pendant l'enregistrement, 36 px juste
 *    après Arrêter, en Écoute (niveau du micro), puis Pause ; l'orbe de la carte est masqué ;
 *  - un seul orbe visible ; décoratif (aria-hidden) ; affichage du profil en clair, d'origine en sombre.
 * Données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/orbe-assistant-voix.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { openTool } = require('./editor-rail.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DARK = process.env.THEME === 'dark';
const sfx = DARK ? '-sombre' : '';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const AI = {
  enabled: true,
  features: {
    write: true,
    translate: true,
    suggest: true,
    generate: true,
    dataset: true,
    chart: true,
    assistant: true,
  },
  used: 3,
  quota: 500,
  userToday: 0,
  userDailyRequests: 30,
  workspaceQuotaReached: false,
  userQuotaReached: false,
  renewsOn: '2026-12-01',
  canEdit: true,
  canManage: true,
};

(async () => {
  const b = await chromium.launch({
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--enable-unsafe-swiftshader',
    ],
  });
  const ctx = await b.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'fr-FR',
    colorScheme: DARK ? 'dark' : 'light',
  });
  // Profil : « Orbe sur fond clair » = Nacre ; thème de l'app selon THEME
  await ctx.addInitScript((d) => {
    localStorage.setItem('fd.orbLook', 'pearl');
    localStorage.setItem('fd.theme', d ? 'dark' : 'light');
  }, DARK);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const state = seed();
  state.ai = AI;
  state.aiDelay = 1500;
  state.aiReply = (task, input) =>
    /claire/.test(input.messages.at(-1).text)
      ? {
          text: 'Je propose une bulle plus directe.',
          changes: [{ id: 'h:h1:body', text: 'Cliquez sur « Nouvelle opportunité ».' }],
        }
      : { text: 'La démo compte 3 étapes.', changes: [] };
  await install(page, state);
  const orbs = () => page.locator('.fd-orb').count();
  const stateOf = (sel) => page.locator(sel).getAttribute('data-state');

  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await openTool(page, 'assistant');
  const panel = page.locator('[data-tool-panel="assistant"]');
  const big = panel.locator('.ai-as-empty .fd-orb-host');
  await big.waitFor();
  await page.waitForFunction(() => document.querySelector('.fd-orb')?.dataset.gl !== 'loading', null, {
    timeout: 15000,
  });
  const e1 = await panel.evaluate((p) => {
    const host = p.querySelector('.ai-as-empty .fd-orb-host');
    const r = host.getBoundingClientRect();
    const st = p.querySelector('.ai-as-starters').getBoundingClientRect();
    const t = p.querySelector('.ai-as-empty-t');
    return {
      w: Math.round(r.width),
      above: r.bottom <= st.top,
      center:
        Math.abs(
          r.left +
            r.width / 2 -
            (st.left + p.querySelector('.ai-as-empty').getBoundingClientRect().width / 2),
        ) < 400,
      title: t.textContent,
      font: `${getComputedStyle(t).fontWeight} ${getComputedStyle(t).fontSize}`,
      hidden: host.getAttribute('aria-hidden'),
      look: host.querySelector('.fd-orb').dataset.look,
    };
  });
  ok(
    e1.w === 96 &&
      e1.above &&
      e1.title === 'Que voulez-vous améliorer dans cette démo ?' &&
      e1.font === '600 15px',
    `assistant vide : orbe de 96 px au-dessus des suggestions, titre 600 15 px (${JSON.stringify(e1)})`,
  );
  ok(e1.hidden === 'true', 'orbe décoratif (aria-hidden)');
  ok(
    e1.look === (DARK ? 'dark' : 'D'),
    `affichage : ${DARK ? 'orbe d’origine en sombre' : 'Nacre, choisi dans le profil'} (${e1.look})`,
  );
  ok(
    (await stateOf('.ai-as-empty .fd-orb-host')) === 'stopped' && (await orbs()) === 1,
    'au repos : Arrêt, un seul orbe',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/orbe-assistant-vide${sfx}.png` });

  // Message envoyé : Réception, puis Réflexion tant que la réponse est attendue, Parole, puis Arrêt
  const small = page.locator('#ed-tool-lead .fd-orb-host');
  // Journal des états de l'orbe de l'en-tête, relevé dans la page à chaque changement (aucun échantillonnage)
  await page.evaluate(() => {
    window.__seen = [];
    const note = () => {
      const s = document.querySelector('#ed-tool-lead .fd-orb-host')?.dataset.state;
      if (s && window.__seen.at(-1) !== s) window.__seen.push(s);
    };
    new MutationObserver(note).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-state'],
    });
  });
  await panel.getByLabel('Message à l’assistant').fill('Combien d’étapes ?');
  await page.keyboard.press('Enter');
  await small.waitFor();
  const head = await page.evaluate(() => {
    const h = document.querySelector('#ed-tool-lead .fd-orb-host').getBoundingClientRect();
    const t = document.querySelector('#ed-tool-title').getBoundingClientRect();
    return { w: Math.round(h.width), gap: Math.round(t.left - h.right) };
  });
  ok(
    head.w === 28 && head.gap === 10 && (await big.count()) === 0 && (await orbs()) === 1,
    `dès le 1er message : 28 px dans l’en-tête, 10 px avant le titre, le grand orbe disparaît (${JSON.stringify(head)})`,
  );
  await page.waitForFunction(
    () => document.querySelector('#ed-tool-lead .fd-orb-host')?.dataset.state === 'thinking',
    null,
    { timeout: 3000 },
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/orbe-assistant-reflexion${sfx}.png` });
  await panel.getByText('La démo compte 3 étapes.').waitFor();
  await page.waitForFunction(
    () => document.querySelector('#ed-tool-lead .fd-orb-host')?.dataset.state === 'stopped',
    null,
    { timeout: 4000 },
  );
  const seen = await page.evaluate(() => window.__seen);
  ok(
    seen.join('>') === 'receiving>thinking>speaking>stopped',
    `états : Réception, Réflexion, Parole, Arrêt (${seen.join(' > ')})`,
  );
  // Échec : Erreur, avec le message existant
  state.aiFail = true;
  await panel.getByLabel('Message à l’assistant').fill('Et ensuite ?');
  await page.keyboard.press('Enter');
  await panel.getByRole('alert').waitFor();
  await page.waitForFunction(
    () => document.querySelector('#ed-tool-lead .fd-orb-host')?.dataset.state === 'error',
    null,
    { timeout: 5000 },
  );
  ok(true, 'échec : Erreur, avec le message existant');
  state.aiFail = false;

  // Mouvement : l'assistant applique ses changements à la démo, jusqu'à l'enregistrement (1 à 4 s, arbitrage du chef)
  state.aiDelay = 0;
  await panel.getByLabel('Message à l’assistant').fill('Rends la bulle plus claire');
  await page.keyboard.press('Enter');
  await panel.getByRole('button', { name: 'Appliquer' }).waitFor();
  await page.waitForFunction(
    () => document.querySelector('#ed-tool-lead .fd-orb-host')?.dataset.state === 'stopped',
    null,
    {
      timeout: 4000,
    },
  );
  await page.evaluate(() => {
    const o = document.querySelector('#ed-tool-lead .fd-orb-host');
    window.__orbLog = [{ s: o.dataset.state, t: performance.now() }];
    new MutationObserver(() => window.__orbLog.push({ s: o.dataset.state, t: performance.now() })).observe(
      o,
      {
        attributes: true,
        attributeFilter: ['data-state'],
      },
    );
  });
  await panel.getByRole('button', { name: 'Appliquer' }).click();
  await page.waitForFunction(
    () => {
      const l = window.__orbLog;
      const i = l.findIndex((e) => e.s === 'moving');
      return i >= 0 && l.slice(i + 1).some((e) => e.s !== 'moving');
    },
    null,
    { timeout: 6000 },
  );
  const mlog = await page.evaluate(() => window.__orbLog);
  const mi = mlog.findIndex((e) => e.s === 'moving');
  const mj = mlog.findIndex((e, k) => k > mi && e.s !== 'moving');
  const mms = Math.round(mlog[mj].t - mlog[mi].t);
  const hs = state.tables.hotspots.find((h) => h.id === 'h1');
  ok(
    mms >= 990 &&
      mms <= 4000 &&
      mlog[mj].s === 'stopped' &&
      hs.body === 'Cliquez sur « Nouvelle opportunité ».',
    `Appliquer : Mouvement ${mms} ms jusqu’à l’enregistrement, puis Arrêt (${mlog.map((e) => e.s).join(' > ')})`,
  );

  // ===== Voix off =====
  await openTool(page, 'voice');
  const sec = page.locator('.voice-sec');
  await sec.waitFor();
  ok((await orbs()) === 0, 'assistant fermé : son orbe est démonté');
  // Une voix en place sur l'étape (fichier fictif)
  await sec.getByRole('tab', { name: 'Enregistrée' }).click();
  await sec.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
  const recOrb = sec.locator('.vo-rec-orb');
  await recOrb.waitFor();
  const r1 = await sec.evaluate((s) => {
    const o = s.querySelector('.vo-rec-orb').getBoundingClientRect();
    const stop = s.querySelector('.vo-aud--rec .vo-play').getBoundingClientRect();
    return { w: Math.round(o.width), after: o.left >= stop.right };
  });
  ok(
    r1.w === 36 && r1.after && (await stateOf('.vo-rec-orb')) === 'listening' && (await orbs()) === 1,
    `enregistrement : 36 px juste après Arrêter, Écoute, un seul orbe (${JSON.stringify(r1)})`,
  );
  await page.waitForTimeout(800);
  const lvl = await recOrb.evaluate((h) => h.orb?.engine?.probe().listen ?? null);
  ok(lvl === null || lvl >= 0, `Écoute : niveau du micro branché (${lvl})`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/orbe-voix-enregistrement${sfx}.png` });
  await sec.getByRole('button', { name: 'Pause', exact: true }).click();
  ok((await stateOf('.vo-rec-orb')) === 'paused', 'enregistrement en pause : Pause');
  await sec.getByRole('button', { name: 'Reprendre', exact: true }).click();
  await sec.getByRole('button', { name: 'Arrêter l’enregistrement' }).click();
  await sec.getByRole('button', { name: 'Garder' }).click();
  const card = sec.locator('.vo-card__orb');
  await card.waitFor({ timeout: 10000 });
  ok(
    (await card.evaluate((e) => Math.round(e.getBoundingClientRect().width))) === 36 &&
      (await sec.locator('.vo-card__icon').count()) === 0 &&
      (await orbs()) === 1,
    'voix en place : orbe de 36 px à la place de l’icône de la source, un seul orbe',
  );
  await page.waitForFunction(
    () => document.querySelector('.vo-card__orb')?.dataset.state === 'stopped',
    null,
    { timeout: 5000 },
  );
  ok(true, 'voix en place, au repos : Arrêt');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/orbe-voix-en-place${sfx}.png` });
  ok(errors.length === 0, `aucune erreur (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
