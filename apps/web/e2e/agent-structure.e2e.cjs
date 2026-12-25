/**
 * AGENT-01 A3b (docs/tech/assistant-agent.md §1.5, §1.6) : modifications de structure de l'agent, mode « Appliquer ».
 *  - ajout d'une étape de texte, rangement dans un nouveau chapitre, déplacement d'une étape : en base, sans changer
 *    l'étape sélectionnée ni l'URL ;
 *  - « Tout annuler » de l'en-tête (recette UX A3a) : visible seulement avec une action faite, fenêtre MODAL-01 qui
 *    annonce le nombre, puis la démo revient comme avant (étape retirée, chapitre retiré, ordre d'origine) ;
 *  - état rouge définitif de la carte (décision du chef) : écriture refusée, 3 nouveaux essais ratés (horloge simulée)
 *    → « Non enregistré » et « Réessayer », qui enregistre.
 * Faux Supabase et fausse tâche agent (SSE scripté). Usage : [THEME=dark] [SHOTS_DIR=…] node …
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
const { sleep } = require('./_calme.cjs');
const usage = { input: 10, output: 5 };
const toolTurn = (body, u) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r2', mode: body.mode, level: 'balanced' }]]),
  ['card', { cardId: u.id, tool: u.name }],
  ['tool_input', { cardId: u.id, input: u.input }],
  ['done', { stopReason: 'tool_use', usage, content: [{ type: 'tool_use', ...u }], run: 'jeton-fictif-e2e' }],
];
const endTurn = (text) => [
  ['delta', { text }],
  ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text }] }],
];

function script(body) {
  const last = body.messages[body.messages.length - 1];
  if (last.content.some((b) => b.type === 'tool_result')) return endTurn('C’est fait.');
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  if (/ajoute/i.test(text))
    return toolTurn(body, {
      id: 'tu_add',
      name: 'add_step',
      input: { after: 1, title: 'Bienvenue', body: 'Voici la démo.' },
    });
  if (/chapitre/i.test(text))
    return toolTurn(body, {
      id: 'tu_ch',
      name: 'add_chapter',
      input: { title: 'Prise en main', steps: [1, 2] },
    });
  if (/déplace/i.test(text))
    return toolTurn(body, { id: 'tu_mv', name: 'move_steps', input: { steps: [4], after: 0 } });
  if (/raccourcis/i.test(text))
    return toolTurn(body, {
      id: 'tu_h',
      name: 'set_hotspot',
      input: { hotspot: 'h1', body: 'Cliquez ici.' },
    });
  return endTurn('Je ne sais pas.');
}

const stateOf = () => {
  const s = seed();
  s.ai = {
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
    used: 0,
    quota: 500,
    userToday: 0,
    userDailyRequests: 30,
    canEdit: true,
    canManage: true,
  };
  s.agentScript = script;
  return s;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const open = async (state) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, state);
    await page.goto(`${APP}/#/demos/${DEMO}/edit`);
    await page.waitForSelector('.canvas-frame img');
    await page.getByRole('button', { name: 'Assistant' }).click();
    const panel = page.locator('[data-tool-panel="assistant"]');
    await panel.waitFor();
    await panel.getByRole('button', { name: 'Mode : Me demander avant chaque modification' }).click();
    await page.getByRole('menuitemradio', { name: /Appliquer et me laisser annuler/ }).click();
    return { page, panel, field: panel.getByLabel('Message à l’assistant') };
  };
  const ask = async (panel, field, text, n) => {
    await field.fill(text);
    await field.press('Enter');
    await panel
      .locator('.ai-mention')
      .nth(n - 1)
      .waitFor();
    await sleep(300);
  };
  const order = (state) =>
    state.tables.steps
      .filter((s) => s.demo_id === DEMO)
      .sort((a, b) => a.position - b.position)
      .map((s) => s.title);
  const selected = (page) =>
    page
      .locator('[aria-current="step"], .step-item.is-selected, .is-current')
      .first()
      .textContent()
      .catch(() => '');

  // ===== 1. Structure : ajout, chapitre, déplacement ; puis Tout annuler de l'en-tête =====
  {
    const state = stateOf();
    const { page, panel, field } = await open(state);
    const before = order(state);
    const url = page.url();
    const sel = await selected(page);
    const headUndo = page.locator('#ed-tool-menu').getByRole('button', { name: 'Tout annuler' });
    ok((await headUndo.count()) === 0, 'Tout annuler de l’en-tête absent tant qu’aucune action n’est faite');

    await ask(panel, field, 'Ajoute une étape de bienvenue', 1);
    const added = state.tables.steps.find((s) => s.demo_id === DEMO && s.title === 'Bienvenue');
    ok(
      !!added && added.kind === 'text' && added.body === 'Voici la démo.' && order(state)[1] === 'Bienvenue',
      `étape de texte ajoutée en 2e place (${JSON.stringify(order(state))})`,
    );
    ok(
      page.url() === url && (await selected(page)) === sel,
      'nouvelle étape ni sélectionnée ni ouverte : même URL, même étape sélectionnée',
    );

    await ask(panel, field, 'Range les 2 premières étapes dans un chapitre', 2);
    const chapter = (state.tables.chapters || []).find((c) => c.title === 'Prise en main');
    const inChapter = state.tables.steps
      .filter((s) => chapter && s.chapter_id === chapter.id)
      .map((s) => s.title);
    ok(
      !!chapter && inChapter.length === 2 && inChapter.includes('Bienvenue'),
      `chapitre « Prise en main » créé avec 2 étapes (${JSON.stringify(inChapter)})`,
    );

    await ask(panel, field, 'Déplace la dernière étape au début', 3);
    ok(
      order(state)[0] === before[before.length - 1],
      `étape déplacée au début (${JSON.stringify(order(state))})`,
    );
    const selName = async () =>
      (
        await page
          .locator('.step-item.is-selected, [aria-current="step"]')
          .first()
          .innerText()
          .catch(() => '')
      ).replace(/\s+/g, ' ');
    ok(
      (await selName()).includes('Écran 1'),
      `déplacement : la même étape reste sélectionnée, à sa nouvelle place (${await selName()})`,
    );
    // Les cartes gardent leur hauteur dans le journal (elles ne se tassent pas)
    const squeezed = await panel
      .locator('.ai-ag-act')
      .evaluateAll((els) => els.filter((el) => el.scrollHeight > el.clientHeight + 1).length);
    ok(squeezed === 0, `cartes d’actions entières dans le journal (${squeezed} tassée(s))`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-structure${sfx}.png` });

    // Point 1 (25/12) : Ctrl Z défait aussi les actions de l'assistant, une à une, et les nomme ; Ctrl Maj Z les refait
    {
      const apres = order(state);
      const barre = page.locator('.ed-bar__r');
      const pas = async (nom, texte) => {
        await barre.getByRole('button', { name: nom, exact: true }).click();
        await page.getByText(texte).last().waitFor();
        await sleep(300);
      };
      await pas('Annuler', 'Annulé : déplacement de l’étape');
      ok(
        order(state)[0] !== apres[0] && order(state)[1] === 'Bienvenue',
        'Ctrl Z : l’étape reprend sa place',
      );
      await pas('Annuler', 'Annulé : ajout du chapitre');
      ok(
        !(state.tables.chapters || []).some((c) => c.title === 'Prise en main') &&
          !state.tables.steps.some((x) => x.chapter_id === chapter.id),
        'Ctrl Z : le chapitre part, ses étapes en sortent',
      );
      await pas('Annuler', 'Annulé : ajout de l’étape 2');
      const encore = state.tables.steps
        .filter((x) => x.demo_id === DEMO && !x.deleted_at)
        .map((x) => x.title);
      ok(!encore.includes('Bienvenue'), `Ctrl Z : l’étape ajoutée part (${encore})`);
      ok((await panel.locator('.ai-ag-st.is-cancelled').count()) === 3, 'les 3 cartes disent « Annulée »');
      await pas('Rétablir', 'Rétabli : ajout de l’étape 2');
      await pas('Rétablir', 'Rétabli : ajout du chapitre');
      await pas('Rétablir', 'Rétabli : déplacement de l’étape');
      ok(
        JSON.stringify(order(state)) === JSON.stringify(apres) &&
          state.tables.steps.filter((x) => x.chapter_id === chapter.id).length === 2 &&
          (await panel.locator('.ai-ag-st.is-cancelled').count()) === 0,
        `Ctrl Maj Z : tout revient, chapitre compris (${JSON.stringify(order(state))})`,
      );
    }
    ok((await headUndo.count()) === 1, 'Tout annuler de l’en-tête visible avec des actions faites');
    await headUndo.click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    ok(
      (await dialog.innerText()).includes('Tout annuler dans cette conversation') &&
        (await dialog.locator('svg.lucide-undo-2').count()) === 1 &&
        (await dialog.innerText()).includes('3 modifications faites par l’assistant seront annulées'),
      'fenêtre MODAL-01 : titre et nombre de modifications',
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-tout-annuler${sfx}.png` });
    const axe = await new AxeBuilder({ page }).include('dialog[open]').analyze();
    ok(
      axe.violations.length === 0,
      `axe, fenêtre Tout annuler (${axe.violations.map((v) => v.id).join(', ')})`,
    );
    await dialog.getByRole('button', { name: 'Tout annuler' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.ai-ag-st.is-cancelled').length >= 3);
    await sleep(500);
    ok(
      JSON.stringify(order(state)) === JSON.stringify(before) &&
        !(state.tables.chapters || []).some((c) => c.title === 'Prise en main') &&
        !state.tables.steps.some((s) => s.title === 'Bienvenue') &&
        (await headUndo.count()) === 0,
      `Tout annuler : ordre d’origine, étape et chapitre retirés, bouton parti (${JSON.stringify(order(state))})`,
    );
    ok(
      (await selName()).includes('Écran 1'),
      `Tout annuler : la même étape reste sélectionnée (${await selName()})`,
    );
    await page.close();
  }

  // ===== 2. État rouge définitif de la carte : 3 nouveaux essais ratés (horloge simulée), puis Réessayer =====
  {
    const state = stateOf();
    const { page, panel, field } = await open(state);
    let refuse = true;
    const patches = [];
    await page.route('**/rest/v1/hotspots**', (r) => {
      if (r.request().method() !== 'PATCH') return r.fallback();
      patches.push(refuse);
      if (refuse)
        return r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"erreur"}' });
      return r.fallback();
    });
    await page.clock.install();
    await field.fill('Raccourcis la bulle');
    await field.press('Enter');
    const card = panel.locator('.ai-ag-act').last();
    await card.locator('.ai-ag-act__save.is-retry').waitFor();
    const advance = async (ms, n) => {
      await page.clock.runFor(ms);
      for (let i = 0; i < 50 && patches.length < n; i++) await sleep(50);
      await sleep(200);
    };
    await advance(5000, 2);
    await advance(15000, 3);
    ok(
      (await card.locator('.ai-ag-act__save.is-retry').count()) === 1 &&
        (await card.locator('.ai-ag-act__save.is-failed').count()) === 0,
      'essais à 5 s et 20 s ratés : toujours orange (nouvel essai automatique)',
    );
    await advance(30000, 4);
    const failed = card.locator('.ai-ag-act__save.is-failed');
    await failed.waitFor({ timeout: 3000 }).catch(() => undefined);
    ok(
      (await failed.count()) === 1 &&
        (await failed.innerText()).startsWith('Non enregistré') &&
        (await failed.locator('svg.lucide-circle-alert').count()) === 1 &&
        (await failed.getByRole('button', { name: 'Réessayer' }).count()) === 1,
      'échec définitif à 50 s : « Non enregistré » en rouge avec « Réessayer »',
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-non-enregistre-definitif${sfx}.png` });
    refuse = false;
    await failed.getByRole('button', { name: 'Réessayer' }).click();
    await card
      .locator('.ai-ag-act__save.is-saved')
      .waitFor({ timeout: 5000 })
      .catch(() => undefined);
    ok(
      (await card.locator('.ai-ag-act__save.is-saved').count()) === 1 &&
        state.tables.hotspots.find((h) => h.id === 'h1').body === 'Cliquez ici.',
      '« Réessayer » : « Enregistré », la bulle est en base',
    );
    await page.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
