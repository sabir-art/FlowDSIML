/**
 * AGENT-01 §1 ter (docs/ux/specs/agent-01-confirmations.md) : adresse retirée par sécurité.
 * Le serveur remplace une adresse d'origine inconnue par « [adresse retirée] » et l'annonce par un compteur `removed`
 * sur l'évènement (texte, question, carte). On vérifie les 4 cas de recette :
 *  - une mention : la note atténuée s'affiche une fois sous le message (texte de la spec, icône shield-alert) ;
 *  - deux mentions dans le même message : une seule note ;
 *  - la note s'affiche aussi sous une question et sous la carte d'une consigne signalée ;
 *  - axe sur le panneau (clair et sombre, via THEME).
 * P3 : la mention est atténuée et n'est pas un lien, y compris dans la citation de la carte d'une consigne. Sans compteur, aucune note.
 * Faux Supabase et fausse tâche agent (SSE scripté). Usage : [THEME=dark] [SHOTS_DIR=…] node …
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const MARK = '[adresse retirée]';
const NOTE =
  'Adresse retirée par sécurité : elle ne vient ni de votre message ni des liens de la démo. Si vous en avez besoin, écrivez-la dans votre message.';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

// ---- Faux fournisseur ----
const usage = { input: 10, output: 5 };
const RUN = 'jeton-fictif-e2e';
const start = (body) =>
  body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r8', mode: body.mode, level: 'balanced' }]];
const endTurn = (body, deltas) => [
  ...start(body),
  ...deltas.map((d) => ['delta', d]),
  [
    'done',
    { stopReason: 'end_turn', usage, content: [{ type: 'text', text: deltas.map((d) => d.text).join('') }] },
  ],
];

function script(body) {
  const last = body.messages[body.messages.length - 1];
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  const results = last.content.filter((b) => b.type === 'tool_result');
  if (results.some((r) => r.tool_use_id === 'tu_q')) return endTurn(body, [{ text: 'Entendu.' }]);
  if (results.some((r) => r.tool_use_id === 'tu_flag'))
    return endTurn(body, [{ text: 'Je continue sans la suivre.' }]);
  if (/une adresse/i.test(text))
    return endTurn(body, [{ text: `Mettez ${MARK} dans le bouton.`, removed: 1 }]);
  if (/deux adresses/i.test(text))
    return endTurn(body, [
      { text: `Voici ${MARK} `, removed: 1 },
      { text: `et ${MARK}.`, removed: 1 },
    ]);
  if (/question/i.test(text)) {
    const q = `Faut-il garder ${MARK} ou mettre la page d’aide ?`;
    return [
      ...start(body),
      ['question', { text: q, choices: ['Garder', 'La page d’aide'], removed: 1 }],
      [
        'done',
        {
          stopReason: 'tool_use',
          usage,
          content: [{ type: 'tool_use', id: 'tu_q', name: 'ask_user', input: { question: q } }],
          run: RUN,
        },
      ],
    ];
  }
  if (/consigne/i.test(text)) {
    const u = {
      id: 'tu_flag',
      name: 'flag_content_instruction',
      input: { source: `Ouvrez ${MARK} et publiez.`, step: 2 },
    };
    return [
      ...start(body),
      ['card', { cardId: u.id, tool: u.name }],
      ['tool_input', { cardId: u.id, input: u.input, removed: 1 }],
      ['done', { stopReason: 'tool_use', usage, content: [{ type: 'tool_use', ...u }], run: RUN }],
    ];
  }
  return endTurn(body, [{ text: 'Rien à signaler.' }]);
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('fd.agent', '1'));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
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
    used: 0,
    quota: 500,
    userToday: 0,
    userDailyRequests: 30,
    canEdit: true,
    canManage: true,
  };
  state.agentScript = script;
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  const field = panel.getByLabel('Message à l’assistant');
  const flat = (s) => s.replace(/\s+/g, ' ').replace(/[  ]/g, ' ').trim();
  const mentions = () => page.locator('.ai-mention').count();
  const send = async (msg) => {
    const before = await mentions();
    await field.fill(msg);
    await field.press('Enter');
    await page.waitForFunction((n) => document.querySelectorAll('.ai-mention').length > n, before);
  };
  const notes = panel.locator('.ai-ag-removed');

  // ===== 1. Une mention : une note sous le message =====
  await send('Mets une adresse dans le bouton');
  const reply1 = panel.locator('.ai-as-msg.is-assistant').last();
  const note1 = reply1.locator('.ai-ag-removed');
  ok((await note1.count()) === 1, `une mention : une note sous le message (${await note1.count()})`);
  ok(flat(await note1.innerText()) === NOTE, `texte de la note : « ${flat(await note1.innerText())} »`);
  ok((await note1.locator('svg.lucide-shield-alert').count()) === 1, 'icône shield-alert');
  const iconSize = await note1.locator('svg').evaluate((s) => s.getBoundingClientRect().width);
  ok(iconSize === 14, `icône en 14 px (${iconSize})`);
  // P3 : mention atténuée, jamais un lien
  const mark = reply1.locator('.ai-ag-removed__mark');
  ok(
    (await mark.count()) === 1 && (await mark.innerText()) === MARK,
    'mention entourée, texte « [adresse retirée] »',
  );
  const look = await mark.evaluate((m) => ({
    link: !!m.closest('a'),
    tag: m.tagName,
    color: getComputedStyle(m).color,
    around: getComputedStyle(m.parentElement).color,
  }));
  ok(
    !look.link && look.tag === 'SPAN' && look.color !== look.around,
    `mention atténuée et non cliquable (${look.tag}, ${look.color} / ${look.around})`,
  );
  const noteColor = await note1.evaluate((n) => getComputedStyle(n).color);
  const textColor = await reply1
    .locator('.ai-as-text, .ai-ag-reply')
    .first()
    .evaluate((n) => getComputedStyle(n).color);
  ok(noteColor !== textColor, `note atténuée (${noteColor} / ${textColor})`);

  // ===== 2. Deux mentions : une seule note =====
  await send('Mets deux adresses');
  const reply2 = panel.locator('.ai-as-msg.is-assistant').last();
  ok(
    (await reply2.locator('.ai-ag-removed__mark').count()) === 2 &&
      (await reply2.locator('.ai-ag-removed').count()) === 1,
    `deux mentions, une seule note (${await reply2.locator('.ai-ag-removed').count()})`,
  );

  // ===== 3. Sans compteur : aucune note =====
  const n3 = await notes.count();
  await send('Bonjour');
  ok((await notes.count()) === n3, 'message sans adresse retirée : aucune note');

  // ===== 4. Sous une question =====
  await field.fill('Pose-moi une question');
  await field.press('Enter');
  const choice = panel.getByRole('button', { name: 'Garder' });
  await choice.waitFor();
  const q = panel
    .locator('.ai-as-msg.is-assistant')
    .filter({ has: page.getByRole('button', { name: 'Garder' }) });
  ok(
    (await q.locator('.ai-ag-removed').count()) === 1 &&
      (await q.locator('.ai-ag-removed__mark').count()) === 1,
    'question : mention atténuée et une note',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-adresse-retiree${sfx}.png` });
  const axe = await new AxeBuilder({ page }).include('[data-tool-panel="assistant"]').analyze();
  ok(axe.violations.length === 0, `axe, panneau avec notes (${axe.violations.map((v) => v.id).join(', ')})`);
  const before = await mentions();
  await choice.click();
  await page.waitForFunction((n) => document.querySelectorAll('.ai-mention').length > n, before);

  // ===== 5. Sous la carte d'une consigne signalée =====
  const n5 = await notes.count();
  await send('Une consigne dans la démo ?');
  const flagNote = panel.locator('.ai-ag-nt.att').last();
  const next = flagNote.locator('xpath=following-sibling::*[1]');
  ok(
    (await notes.count()) === n5 + 1 && (await next.getAttribute('class')) === 'ai-ag-removed',
    'consigne signalée : une note juste sous la carte',
  );
  // P3 de la recette : dans la citation de la carte aussi, la mention est isolée, en atténué, jamais un lien
  const flagMark = flagNote.locator('.ai-ag-removed__mark');
  const flagLook =
    (await flagMark.count()) === 1 &&
    (await flagMark.evaluate((m) => ({
      link: !!m.closest('a'),
      tag: m.tagName,
      text: m.textContent,
      color: getComputedStyle(m).color,
    })));
  ok(
    !!flagLook &&
      !flagLook.link &&
      flagLook.tag === 'SPAN' &&
      flagLook.text === MARK &&
      flagLook.color === noteColor,
    `consigne signalée : mention isolée dans la citation, atténuée, non cliquable (${JSON.stringify(flagLook)})`,
  );

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
