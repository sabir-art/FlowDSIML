/**
 * AGENT-01 · Historique de la démo (spec docs/ux/specs/agent-01-historique.md) : menu « … » › Historique, panneau
 * d'outil qui lit demo_agent_log (données fictives).
 *  - par jour (Aujourd'hui, Hier, date), une carte par demande : « Vous, avec l'assistant », un membre, « Ancien membre » ;
 *  - « Voir » : avant barré / après, variables en pastille, jamais {{…}} ; « Aller à l'étape » sélectionne l'étape sans
 *    fermer le panneau ; étape disparue → « Étape supprimée depuis » ;
 *  - états vide et erreur (« Réessayer ») ; « Afficher plus » au-delà de 50 actions ; axe.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/agent-historique.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const day = (offset, h, m) => {
  const d = new Date();
  d.setDate(d.getDate() - offset);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const BODY = 'Bienvenue chez {{company|vous}} : cliquez sur « + Nouvelle opportunité ».';
const SHORT = 'Cliquez sur « + Nouvelle opportunité ».';

function logRows(state, extra = 0) {
  const base = { demo_id: DEMO, workspace_id: state.tables.demos.find((d) => d.id === DEMO).workspace_id };
  const rows = [
    {
      id: 1,
      at: day(0, 10, 42),
      user_id: state.user.id,
      run_id: '0b5c1f0e-0000-4000-8000-0000000000a1',
      tool: 'set_hotspot',
      summary_key: 'agent.history.set_hotspot',
      summary_params: { step: 1, bubble: 1, count: 1 },
      confirm_label: null,
      before: [{ table: 'hotspots', id: 'h1', values: { body: BODY } }],
      after: [{ table: 'hotspots', id: 'h1', values: { body: SHORT } }],
    },
    {
      id: 2,
      at: day(0, 10, 41),
      user_id: state.user.id,
      run_id: '0b5c1f0e-0000-4000-8000-0000000000a1',
      tool: 'set_step',
      summary_key: 'agent.history.set_step',
      summary_params: { step: 2, count: 1 },
      confirm_label: null,
      before: [{ table: 'steps', id: 's-disparue', values: { title: 'Ancien titre' } }],
      after: [{ table: 'steps', id: 's-disparue', values: { title: 'Nouveau titre' } }],
    },
    {
      id: 3,
      at: day(0, 9, 15),
      user_id: 'u-bruno',
      run_id: '0b5c1f0e-0000-4000-8000-0000000000a2',
      tool: 'set_theme',
      summary_key: 'agent.history.set_theme',
      summary_params: {
        step: 0,
        count: 2,
        lines: [
          { field: 'primary', before: '#A3195B', after: '#1F6FEB' },
          { field: 'radius', before: '20', after: '8' },
        ],
      },
      confirm_label: null,
      before: null,
      after: null,
    },
    {
      id: 5,
      at: day(0, 9, 14),
      user_id: 'u-bruno',
      run_id: '0b5c1f0e-0000-4000-8000-0000000000a2',
      tool: 'set_voice_settings',
      summary_key: 'agent.history.set_voice_settings',
      summary_params: { step: 0, count: 1, lines: [{ field: 'player', before: 'bubble', after: 'orb' }] },
      confirm_label: null,
      before: null,
      after: null,
    },
    {
      id: 6,
      at: day(0, 9, 13),
      user_id: 'u-bruno',
      run_id: '0b5c1f0e-0000-4000-8000-0000000000a2',
      tool: 'add_chapter',
      summary_key: 'agent.history.add_chapter',
      summary_params: { step: 0, count: 1, chapter: 'Prise en main' },
      confirm_label: null,
      before: null,
      after: null,
    },
    {
      id: 4,
      at: day(1, 17, 3),
      user_id: 'u-parti',
      run_id: '0b5c1f0e-0000-4000-8000-0000000000a3',
      tool: 'set_cta',
      summary_key: 'agent.history.set_cta',
      summary_params: { step: 1, count: 2 },
      // Action confirmée par un clic (fictive) : « Confirmé : « … » »
      confirm_label: 'Modifier le bouton d’action',
      before: null,
      after: [
        { table: 'steps', id: 's1', values: { cta: { label: 'Essayer', url: 'https://acme.example/' } } },
      ],
    },
  ];
  for (let i = 0; i < extra; i++)
    rows.push({ ...rows[5], id: 100 + i, at: day(30, 8, i % 60), run_id: null });
  return rows.map((r) => ({ ...base, ...r }));
}

const stateOf = (rows) => {
  const s = seed();
  s.tables.demo_agent_log = rows ? rows(s) : [];
  s.memberDirectory = { 'u-bruno': { full_name: 'Bruno', email: 'bruno@acme.example' } };
  s.tables.members = [
    ...(s.tables.members || []),
    {
      user_id: 'u-bruno',
      workspace_id: s.tables.demos[0].workspace_id,
      role: 'editor',
      created_at: day(40, 9, 0),
    },
  ];
  return s;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const open = async (state, fail = false, menuShot = null) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    // Captures stables : sans fondu d'ouverture ni de fermeture
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await install(page, state);
    if (fail)
      await page.route('**/rest/v1/demo_agent_log**', (r) =>
        r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"erreur"}' }),
      );
    await page.goto(`${APP}/#/demos/${DEMO}/edit`);
    await page.waitForSelector('.canvas-frame img');
    await page.getByRole('button', { name: 'Plus d’options' }).first().click();
    if (menuShot && SHOTS) await page.screenshot({ path: `${SHOTS}/${menuShot}${sfx}.png` });
    await page.getByRole('menuitem', { name: 'Historique', exact: true }).click();
    // Le menu « … » est refermé avant toute capture
    await page.getByRole('menu').waitFor({ state: 'hidden' });
    const panel = page.locator('[data-tool-panel="history"]');
    await panel.waitFor();
    return { page, panel };
  };

  // ===== 1. Liste : jours, demandes, personnes, Voir, Aller à l'étape =====
  {
    const state = stateOf((s) => logRows(s));
    const { page, panel } = await open(state, false, 'historique-menu');
    await panel.locator('.hi-run').first().waitFor();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/historique-liste${sfx}.png` });
    const days = await panel.locator('.hi-day').allInnerTexts();
    const people = await panel.locator('.hi-rtx b').allInnerTexts();
    ok(
      days.length === 2 && /aujourd/i.test(days[0]) && /hier/i.test(days[1]),
      `jours : ${JSON.stringify(days)}`,
    );
    ok(
      people[0] === 'Vous, avec l’assistant' &&
        people[1] === 'Bruno, avec l’assistant' &&
        people[2] === 'Ancien membre, avec l’assistant',
      `une carte par demande, personnes : ${JSON.stringify(people)}`,
    );
    // Recette UX : titres de jour en 11 px, intro, jours et cartes sur le même bord gauche
    const geo = await panel.evaluate((p) => {
      const x = (sel) => Math.round(p.querySelector(sel).getBoundingClientRect().left);
      return {
        size: getComputedStyle(p.querySelector('.hi-day')).fontSize,
        intro: x('.hi-intro'),
        day: x('.hi-day'),
        run: x('.hi-run'),
      };
    });
    ok(
      geo.size === '11px' && geo.intro === geo.day && geo.day === geo.run,
      `titres de jour 11 px, bord gauche commun (${JSON.stringify(geo)})`,
    );
    const meta = (await panel.locator('.hi-rtx small').first().innerText()).replace(/\s+/g, ' ');
    ok(/^10 h 42 · 2 modifications$/.test(meta), `en-tête de demande : « ${meta} »`);
    // Aujourd'hui déplié, hier replié
    const chevrons = await panel
      .locator('.hi-rh .hi-ib')
      .evaluateAll((els) => els.map((e) => e.getAttribute('aria-expanded')));
    ok(
      JSON.stringify(chevrons) === '["true","true","false"]',
      `aujourd’hui déplié, hier replié (${chevrons})`,
    );

    const first = panel.locator('.hi-it').first();
    ok(
      (await first.locator('b').innerText()) === 'Bulle modifiée' &&
        (await first.locator('small').innerText()) === 'Étape 1 · Bulle 1',
      'ligne : titre (libellé de la carte de l’agent) et cible',
    );
    await first.getByRole('button', { name: 'Voir' }).click();
    const diff = panel.locator('.hi-diff').first();
    const diffText = (await diff.innerText()).replace(/\s+/g, ' ');
    ok(
      !diffText.includes('{{') &&
        (await diff.locator('.hi-old .var-chip').count()) === 1 &&
        diffText.includes(SHORT) &&
        (await first.getByRole('button', { name: /^Replier le détail : / }).getAttribute('aria-expanded')) ===
          'true',
      `« Voir » : avant barré avec la variable en pastille, après (${diffText.slice(0, 90)}…)`,
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/historique-voir${sfx}.png` });
    // Aller à l'étape : l'étape est sélectionnée, le panneau reste ouvert
    await page
      .locator('#etapes')
      .getByRole('button', { name: /Écran 2/ })
      .first()
      .click();
    await panel.getByRole('button', { name: 'Aller à l’étape 1' }).click();
    const sel = (await page.locator('#etapes [aria-current="step"]').first().innerText()).replace(
      /\s+/g,
      ' ',
    );
    ok(
      sel.startsWith('1 ') && (await panel.isVisible()),
      `« Aller à l’étape 1 » : étape sélectionnée (${sel}), panneau ouvert`,
    );
    // Étape disparue
    await panel.locator('.hi-it').nth(1).getByRole('button', { name: 'Voir' }).click();
    ok(
      (await panel.getByText('Étape supprimée depuis').count()) === 1,
      '« Étape supprimée depuis » quand l’étape n’existe plus',
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/historique-etape-supprimee${sfx}.png` });
    await panel
      .locator('.hi-it')
      .nth(1)
      .getByRole('button', { name: /^Replier le détail : / })
      .click();
    await first.getByRole('button', { name: /^Replier le détail : / }).click();
    // Thème et voix off : cible et « Voir » avec les lignes de la carte (pastilles, mini-bulles, valeurs en mots)
    const theme = panel.locator('.hi-run').nth(1).locator('.hi-it').nth(0);
    const voice = panel.locator('.hi-run').nth(1).locator('.hi-it').nth(1);
    await theme.getByRole('button', { name: 'Voir' }).click();
    await voice.getByRole('button', { name: 'Voir' }).click();
    const sets = (await panel.locator('.hi-set').allInnerTexts()).join(' | ').replace(/\s+/g, ' ');
    ok(
      (await theme.locator('small').innerText()) === 'Thème de la démo' &&
        (await voice.locator('small').innerText()) === 'Voix off de la démo' &&
        (await panel.locator('.hi-set .ai-ag-chip').count()) === 2 &&
        (await panel.locator('.hi-set .ai-ag-bub').count()) === 2 &&
        sets.includes('#1F6FEB') &&
        sets.includes('Bulle') &&
        sets.includes('Bouton flottant'),
      `thème et voix off : cible et « Voir » (« ${sets} »)`,
    );
    const chap = panel.locator('.hi-run').nth(1).locator('.hi-it').nth(2);
    const chapTarget = (await chap.locator('small').innerText()).replace(/[\u00a0\u202f]/g, ' ');
    ok(chapTarget === 'Chapitre « Prise en main »', `« Chapitre ajouté » : sa cible (« ${chapTarget} »)`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/historique-theme${sfx}.png` });
    // Sans avant ni après : pas de « Voir »
    ok(
      (await panel.locator('.hi-run').nth(1).locator('.hi-it').nth(2).getByRole('button').count()) === 0,
      'action sans avant / après : pas de bouton « Voir »',
    );
    const axe = await new AxeBuilder({ page }).include('[data-tool-panel="history"]').analyze();
    ok(axe.violations.length === 0, `axe, Historique (${axe.violations.map((v) => v.id).join(', ')})`);
    // Action confirmée (hier, repliée) : « Confirmé : « … » »
    const yesterday = panel.locator('.hi-run').nth(2);
    await yesterday.locator('.hi-rh .hi-ib').click();
    const conf = (await yesterday.locator('.hi-conf').innerText()).replace(/\s+/g, ' ');
    ok(conf === 'Confirmé : « Modifier le bouton d’action »', `ligne confirmée : « ${conf} »`);
    await yesterday.locator('.hi-conf').scrollIntoViewIfNeeded();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/historique-confirme${sfx}.png` });
    // Échap ferme le panneau et rend le focus à « … »
    await panel.locator('.hi-it').first().getByRole('button', { name: 'Voir' }).focus();
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'detached' });
    const focus = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    ok(focus === 'Plus d’options', `Échap ferme le panneau, focus rendu à « … » (${focus})`);
    await page.close();
  }

  // ===== 2. Vide, erreur, Afficher plus =====
  {
    const { page, panel } = await open(stateOf(null));
    await panel.getByText('Aucune modification de l’assistant').waitFor();
    ok(true, 'vide : « Aucune modification de l’assistant »');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/historique-vide${sfx}.png` });
    await page.close();
  }
  {
    const { page, panel } = await open(
      stateOf((s) => logRows(s)),
      true,
    );
    await panel.getByText('L’historique n’a pas pu être chargé').waitFor();
    ok(
      (await panel.getByRole('button', { name: 'Réessayer' }).count()) === 1,
      'erreur : « L’historique n’a pas pu être chargé » et « Réessayer »',
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/historique-erreur${sfx}.png` });
    await page.close();
  }
  {
    const state = stateOf((s) => logRows(s, 60));
    const { page, panel } = await open(state);
    const more = panel.getByRole('button', { name: 'Afficher plus' });
    await more.waitFor();
    await more.scrollIntoViewIfNeeded();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/historique-plus${sfx}.png` });
    const before = await panel.locator('.hi-run').count();
    await more.click();
    await page.waitForTimeout(500);
    ok(
      (await panel.locator('.hi-run').count()) > before && (await more.count()) === 0,
      `« Afficher plus » charge les 50 suivantes (${before} → ${await panel.locator('.hi-run').count()} demandes)`,
    );
    await page.close();
  }

  // ===== 3. Lecteur : voit l'Historique =====
  {
    const state = stateOf((s) => logRows(s));
    state.role = 'viewer';
    const { page, panel } = await open(state);
    await panel.locator('.hi-run').first().waitFor();
    ok((await panel.locator('.hi-run').count()) === 3, 'Lecteur : l’Historique est visible');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/historique-lecteur${sfx}.png` });
    await page.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
