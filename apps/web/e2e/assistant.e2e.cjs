/**
 * Test e2e L30-08 : Assistant de l'éditeur (bouton de la barre, contexte « Démo · Étape », suggestions de départ,
 * Entrée envoie / Maj+Entrée va à la ligne, journal role=log avec auteurs, réponse explicative sans bouton, mention IA,
 * conversation effacée à la fermeture).
 * A3d : l'assistant de l'éditeur est l'agent (drapeau VITE_AGENT et assistant classique retirés). Les vérifications
 * propres à l'assistant classique sont retirées : carte « Appliquer / Ignorer » de sa réponse (les modifications de
 * l'agent sont testées par agent-modifs), demande `task: 'assistant'`, journal en aria-live polite (l'agent a un
 * journal aria-live="off" et une région d'annonce séparée, assistant-agent.md §5.4, testés par agent-panneau).
 * Données fictives, aucun appel au fournisseur. Usage : SHOTS_DIR=… [THEME=dark] node e2e/assistant.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const shot = async (name) => {
    for (const x of await page.locator('.toast button[aria-label]').all()) await x.click().catch(() => {});
    await page.waitForTimeout(250);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}${sfx}.png` });
  };
  const state = seed();
  state.ai = {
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
  // Réponse explicative de l'agent (fausse tâche, aucun fournisseur)
  const REPLY = 'La démo compte 3 étapes : deux captures et une étape de fin.';
  state.agentScript = (body) => [
    ...(body.run
      ? []
      : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r6', mode: body.mode, level: 'balanced' }]]),
    ['delta', { text: REPLY }],
    [
      'done',
      { stopReason: 'end_turn', usage: { input: 10, output: 5 }, content: [{ type: 'text', text: REPLY }] },
    ],
  ];
  await install(page, state);

  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  ok(
    /Démo\s?: Démo CRM · Étape 1/.test(await panel.locator('.ai-as-context').textContent()),
    'Contexte « Démo : titre · Étape n »',
  );
  // Conformité (audit du 12/12) : à l'accueil, le journal vide est masqué ; il garde son rôle
  ok(
    (await panel.locator('.ai-as-log').getAttribute('role')) === 'log' &&
      !(await panel.locator('.ai-as-log').isVisible()),
    'Journal role=log, masqué à l’accueil',
  );
  ok((await panel.locator('.ai-as-starters button').count()) === 3, 'Trois suggestions de départ');
  {
    // r086 : fond propre à l'Assistant (#090A0F en sombre, surface en clair) ; le rail garde le sien ; le texte
    // atténué reste lisible (4,5:1 au moins)
    const bgs = await page.evaluate(() => {
      const c = (sel, prop = 'backgroundColor') => getComputedStyle(document.querySelector(sel))[prop];
      const rgb = (x) => x.match(/\d+/g).slice(0, 3).map(Number);
      const lum = ([r, g, b]) =>
        [r, g, b]
          .map((v) => v / 255)
          .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
          .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
      const panel = c('.ed-tool[data-tool-panel="assistant"]');
      const muted = c('.ed-tool[data-tool-panel="assistant"] .ai-as-context', 'color');
      const [l1, l2] = [lum(rgb(panel)), lum(rgb(muted))].sort((a, b) => b - a);
      return { panel, rail: c('.rail'), ratio: Math.round(((l1 + 0.05) / (l2 + 0.05)) * 10) / 10 };
    });
    const dark = process.env.THEME === 'dark';
    ok(
      bgs.panel === (dark ? 'rgb(9, 10, 15)' : 'rgb(255, 255, 255)') &&
        (bgs.rail !== bgs.panel) === dark &&
        bgs.ratio >= 4.5,
      `r086 : fond de l’Assistant ${dark ? '#090A0F' : 'surface'}, texte atténué lisible (${JSON.stringify(bgs)})`,
    );
  }
  {
    // r085 : la mention en 2e ligne sous « Démo : … · Étape n », même style, sans icône, avec un point final
    const m = await panel.evaluate((el) => {
      const ctx = el.querySelector('p.ai-as-context');
      const cl = el.querySelector('#ai-as-cleared');
      const a = getComputedStyle(ctx);
      const b = getComputedStyle(cl);
      return {
        text: cl.textContent,
        next: ctx.nextElementSibling === cl,
        below: cl.getBoundingClientRect().top >= ctx.getBoundingClientRect().bottom - 1,
        same: a.fontSize === b.fontSize && a.color === b.color,
        icon: cl.querySelector('svg') !== null,
        described: (
          document.querySelector('[aria-label="Message à l’assistant"]')?.getAttribute('aria-describedby') ??
          ''
        ).includes('ai-as-cleared'),
      };
    });
    ok(
      m.text === 'La conversation est effacée à la fermeture.' &&
        m.next &&
        m.below &&
        m.same &&
        !m.icon &&
        m.described,
      `r085 : mention de l’effacement en haut, sous le contexte, sans icône (${JSON.stringify(m)})`,
    );
  }
  ok(
    await panel.getByLabel('Message à l’assistant').evaluate((e) => e === document.activeElement),
    'Focus dans le champ',
  );
  await shot('l30-08-vide');
  // Question explicative, Maj+Entrée puis Entrée
  const field = panel.getByLabel('Message à l’assistant');
  await field.fill('Combien d’étapes');
  await field.press('Shift+Enter');
  ok((await field.inputValue()).includes('\n'), 'Maj+Entrée : retour à la ligne');
  await field.type('?');
  await field.press('Enter');
  await panel.getByText('La démo compte 3 étapes').waitFor();
  await panel.locator('.ai-mention').waitFor();
  ok(
    (await panel.locator('.ai-as-author').allTextContents()).join('|') === 'Vous|Assistant',
    'Auteurs « Vous » et « Assistant »',
  );
  // AGENT-01 61fbd25 : la mention dit le réglage choisi (« Auto » par défaut), jamais le modèle résolu ;
  // AGENT-01 §4.3 (A1a) : avec l'effort choisi (« Équilibré » par défaut)
  ok(
    /Généré par IA · Auto · Équilibré/.test(await panel.locator('.ai-mention').first().innerText()) &&
      !(await panel.locator('.ai-mention').allTextContents()).some((x) => /Sonnet|Claude|Anthropic/.test(x)),
    'Mention de la règle 2, avec le réglage choisi (Auto · Équilibré), sans le modèle résolu ni le fournisseur',
  );
  ok(
    !/image_path|png|comment|lead/i.test(JSON.stringify(state.agentCalls.at(-1).messages)),
    'Ni image, ni commentaire, ni lead envoyés',
  );
  ok(
    (await panel.locator('.ai-as-msg').last().getByRole('button').count()) === 0,
    'Réponse explicative sans bouton',
  );
  ok(await field.evaluate((e) => e === document.activeElement), 'Focus gardé dans le champ après l’envoi');
  await shot('l30-08-reponse');
  // Deuxième question : l'historique de la session part avec la demande
  await field.fill('Et la dernière ?');
  await field.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 2);
  ok(state.agentCalls.at(-1).messages.length === 3, 'Historique de la session envoyé');
  await page.keyboard.press('Escape');
  ok((await panel.count()) === 0, 'Échap ferme le panneau');
  await page.getByRole('button', { name: 'Assistant' }).click();
  await panel.waitFor();
  ok((await panel.locator('.ai-as-msg').count()) === 0, 'Conversation effacée à la fermeture');

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
