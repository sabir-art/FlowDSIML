/**
 * Orbe, état « Mouvement », option A (décision D19 ; spec-orbe-a.md §1 à §4, e2e du §7), dans le panneau de l'agent :
 *  1. action de plus de 150 ms (voix off d'une étape) : `moving` pendant l'action, 0,6 s à 4 s, puis Réflexion (réponse
 *     attendue), Parole ou Arrêt, et Arrêt à la fin (spec corrigée 52c9f98b) ;
 *     action plus courte (textes) : jamais `moving` ;
 *  2. voix off sur 3 étapes : thinking > moving > thinking > moving > thinking pendant la génération, chaque `moving`
 *     dure 0,6 s au moins ; Arrêt à la fin ;
 *  3. mouvement réduit : le moteur de l'orbe a un déplacement nul et un écrasement nul en `moving` ;
 *  4. l'orbe reste aria-hidden et hors de l'ordre de tabulation.
 * Faux Supabase et fausse tâche agent (SSE scripté), données fictives. Usage : [THEME=dark] node …
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const usage = { input: 10, output: 5 };
let asked = 0;
let steps = [];
const toolTurn = (body, u, confirm) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000m4', mode: body.mode, level: 'balanced' }]]),
  ['card', { cardId: u.id, tool: u.name }],
  ['tool_input', { cardId: u.id, input: u.input, ...(confirm ? { confirm } : {}) }],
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
  asked += 1;
  if (/titre/i.test(text))
    return toolTurn(body, {
      id: `tu_t${asked}`,
      name: 'set_texts',
      input: { items: [{ id: `s:${steps[0].id}:title`, text: `Tableau de bord ${asked}` }] },
    });
  const which = /1, 2 et 3/.test(text) ? ['1', '2', '3'] : ['1'];
  return toolTurn(
    body,
    { id: `tu_v${asked}`, name: 'generate_voice', input: { steps: which } },
    `conf-v${asked}`,
  );
}

/** Journal des états de l'orbe du panneau (grande orbe d'accueil, puis orbe de l'en-tête), à chaque changement. */
const watch = (page) =>
  page.evaluate(() => {
    const cur = () =>
      (
        document.querySelector('#ed-tool-lead .fd-orb-host') ||
        document.querySelector('[data-tool-panel="assistant"] .fd-orb-host')
      )?.dataset.state;
    window.__orbLog = [{ s: cur(), t: performance.now() }];
    // Durée réelle de l'action : pastille « En cours » d'une ligne de la carte d'actions, de son apparition à sa fin
    window.__run = { from: null, ms: 0 };
    window.__orbObs?.disconnect();
    window.__orbObs = new MutationObserver(() => {
      const s = cur();
      // `at` : instant posé par le code au changement d'état, sur l'horloge de ses minuteries
      const at = Number(document.querySelector('#ed-tool-lead .fd-orb-host')?.dataset.at ?? NaN);
      if (s && s !== window.__orbLog.at(-1).s) window.__orbLog.push({ s, t: performance.now(), at });
      const running = !!document.querySelector('[data-tool-panel="assistant"] .ai-ag-st.is-running');
      const r = window.__run;
      if (running && r.from === null) r.from = performance.now();
      if (!running && r.from !== null) {
        r.ms += performance.now() - r.from;
        r.from = null;
      }
    });
    window.__orbObs.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-state'],
    });
  });
const settled = (page) =>
  page
    .waitForFunction(
      () => {
        const l = window.__orbLog;
        return l.length > 1 && l.at(-1).s === 'stopped' && performance.now() - l.at(-1).t > 300;
      },
      null,
      { timeout: 20000 },
    )
    .catch(async (e) => {
      console.log('LOG', JSON.stringify(await page.evaluate(() => window.__orbLog)));
      console.log('PANEL', (await page.locator('[data-tool-panel="assistant"]').innerText()).slice(-600));
      throw e;
    });
/**
 * Durées des passages par `moving` (horodatages posés par le code, même horloge que la minuterie des 0,6 s ;
 * arrondies vers le bas), et l'état qui suit chacun.
 */
const moves = (log) =>
  log.flatMap((e, i) =>
    e.s === 'moving' && log[i + 1] ? [{ ms: Math.floor(log[i + 1].at - e.at), next: log[i + 1].s }] : [],
  );
/** Suite des états sans répétition. */
const seqOf = (log) => log.map((e) => e.s).filter((s, i, a) => i === 0 || s !== a[i - 1]);

(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const errors = [];
  for (const reduced of [false, true]) {
    const tag = reduced ? 'mouvement réduit · ' : '';
    const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    // CPU=4 : processeur ralenti (comme une machine de CI chargée)
    if (Number(process.env.CPU) > 1)
      await (
        await ctx.newCDPSession(page)
      ).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU) });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    const state = seed();
    state.ai = {
      enabled: true,
      features: { write: true, translate: true, assistant: true, voice: true },
      used: 0,
      quota: 500,
      userToday: 0,
      userDailyRequests: 30,
      canEdit: true,
      canManage: true,
      ttsUsed: 0,
      ttsQuota: 900,
    };
    let made = 0;
    state.aiReply = (task, input) =>
      task === 'voice'
        ? { path: `ws/${input.stepId}/agent-${++made}.mp3`, durationMs: 9000 }
        : { text: `${input.text || input.title} (proposition)` };
    state.agentScript = script;
    steps = state.tables.steps.filter((s) => s.demo_id === DEMO).sort((x, y) => x.position - y.position);
    steps.slice(0, 3).forEach((s, i) => (s.voice_transcript = `Script fictif de l’étape ${i + 1}.`));
    await install(page, state);
    await page.goto(`${APP}/#/demos/${DEMO}/edit`);
    await page.waitForSelector('.canvas-frame img');
    await page.getByRole('button', { name: 'Assistant' }).click();
    const panel = page.locator('[data-tool-panel="assistant"]');
    await panel.waitFor();
    const field = panel.getByLabel('Message à l’assistant');
    const ask = async (text) => {
      await field.fill(text);
      await field.press('Enter');
    };
    const generate = async () => {
      const dlg = page.getByRole('dialog', { name: /^Générer la voix off/ });
      await dlg.waitFor();
      await dlg.getByRole('button', { name: /^Générer · environ/ }).click();
    };

    // ===== 0. Envoi du premier message : l'orbe de la réponse reprend le moteur de l'orbe d'accueil =====
    await page.waitForFunction(
      () => document.querySelector('[data-tool-panel="assistant"] .fd-orb')?.dataset.gl === 'on',
      null,
      { timeout: 20000 },
    );
    await page.evaluate(() => {
      const accueil = document.querySelector('[data-tool-panel="assistant"] .fd-orb-host');
      window.__moteur = accueil.orb.engine;
      new MutationObserver((_, o) => {
        const h = document.querySelector('#ed-tool-lead .fd-orb-host');
        if (!h?.orb) return;
        // Relevé au montage, avant la première image
        window.__reprise = {
          meme: h.orb.engine === window.__moteur,
          etat: h.dataset.state,
          gap: h.orb.engine?.probe().gap,
        };
        o.disconnect();
      }).observe(document.body, { childList: true, subtree: true });
    });

    // ===== 1 bis. Action courte (textes) : jamais Mouvement =====
    await ask('Change le titre de l’étape 1');
    await page.waitForFunction(() => window.__reprise);
    const rep = await page.evaluate(() => window.__reprise);
    ok(
      rep.meme && (reduced ? rep.gap === 0 : rep.gap > 0),
      `${tag}premier message : même moteur, ${reduced ? 'nouvel état affiché sans transition' : 'transition vers le nouvel état'} (${rep.etat}, écart ${rep.gap?.toFixed(3)})`,
    );
    const apply = panel.getByRole('button', { name: 'Appliquer', exact: true });
    await apply.waitFor();
    await watch(page);
    await apply.click();
    await settled(page);
    const short = await page.evaluate(() => window.__orbLog);
    const shortMs = Math.round(await page.evaluate(() => window.__run.ms));
    // Spec §2 : une action finie en moins de 150 ms ne passe jamais par Mouvement, et il n'y a jamais de
    // Mouvement de quelques ms. Sur une machine très lente (CPU=4), la même action occupe le fil principal
    // ~300 ms : la minuterie des 150 ms ne peut pas partir pendant ce blocage (l'orbe ne bougerait pas non
    // plus) ; si Mouvement a lieu, il dure 0,6 s au moins
    const ms = moves(short);
    ok(
      (shortMs < 150 ? ms.length === 0 : ms.every((m) => m.ms >= 600 && m.ms <= 4000)) &&
        short.at(-1).s === 'stopped',
      `${tag}action de ${shortMs} ms (textes) : ${ms.length ? `Mouvement ${ms.map((m) => m.ms).join(', ')} ms` : 'jamais Mouvement'} (${seqOf(short).join(' > ')})`,
    );

    // ===== 1. Action de plus de 150 ms : voix off d'une étape =====
    await ask('Génère la voix off de l’étape 1');
    await page.getByRole('dialog', { name: /^Générer la voix off/ }).waitFor();
    await watch(page);
    state.aiDelay = 900;
    await generate();
    await settled(page);
    state.aiDelay = 0;
    const one = await page.evaluate(() => window.__orbLog);
    const m1 = moves(one);
    ok(
      m1.length === 1 &&
        m1[0].ms >= 600 &&
        m1[0].ms <= 4000 &&
        ['thinking', 'speaking', 'stopped'].includes(m1[0].next) &&
        one.at(-1).s === 'stopped',
      `${tag}action de plus de 150 ms : Mouvement ${m1.map((m) => m.ms).join(', ')} ms puis ${m1[0]?.next} (${seqOf(one).join(' > ')})`,
    );

    // ===== 2. Voix off sur 3 étapes =====
    await ask('Génère la voix off des étapes 1, 2 et 3');
    await page.getByRole('dialog', { name: /^Générer la voix off/ }).waitFor();
    await watch(page);
    state.aiDelay = 1200;
    await generate();
    await page.waitForFunction(() =>
      /En cours/.test(document.querySelectorAll('.ai-ag-act')[2]?.innerText || ''),
    );
    await page.waitForFunction(
      () => !/En cours/.test([...document.querySelectorAll('.ai-ag-act')].at(-1)?.innerText || ''),
      null,
      { timeout: 20000 },
    );
    const during = await page.evaluate(() => window.__orbLog);
    state.aiDelay = 0;
    await settled(page);
    const three = await page.evaluate(() => window.__orbLog);
    // Pendant la génération : à partir de la première Réflexion après le clic
    const start = during.findIndex((e) => e.s === 'thinking');
    const gen = seqOf(during.slice(start));
    const m3 = moves(three);
    ok(
      gen.slice(0, 5).join(' > ') === 'thinking > moving > thinking > moving > thinking' &&
        m3.length === 2 &&
        m3.every((m) => m.ms >= 600) &&
        three.at(-1).s === 'stopped',
      `${tag}voix off sur 3 étapes : ${gen.join(' > ')} ; Mouvement ${m3.map((m) => m.ms).join(', ')} ms ; fin ${three.at(-1).s}`,
    );

    // ===== 3. Mouvement réduit : déplacement et écrasement nuls =====
    if (reduced) {
      const gl = await page
        .waitForFunction(() => document.querySelector('#ed-tool-lead .fd-orb')?.dataset.gl === 'on', null, {
          timeout: 15000,
        })
        .then(
          () => true,
          () => false,
        );
      if (gl) {
        const pr = await page.locator('#ed-tool-lead .fd-orb-host').evaluate((e) => {
          const g = e.orb.engine;
          g.manual(true);
          e.orb.update({ state: 'moving' });
          g.advance(3);
          return g.probe();
        });
        ok(
          pr.reduced === true &&
            Math.abs(pr.x) < 1e-3 &&
            Math.abs(pr.y) < 0.02 &&
            Math.abs(pr.sx - pr.sy) < 1e-3,
          `mouvement réduit : déplacement et écrasement nuls (x ${pr.x.toFixed(4)}, y ${pr.y.toFixed(4)}, sx-sy ${(pr.sx - pr.sy).toFixed(4)})`,
        );
      } else ok(false, 'mouvement réduit : orbe WebGL affichée (data-gl="on")');
    }

    // ===== 4. Orbe décorative : aria-hidden, hors de la tabulation =====
    const deco = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          '[data-tool-panel="assistant"] .fd-orb-host, #ed-tool-lead .fd-orb-host',
        ),
      ].map((o) => ({
        hidden: o.getAttribute('aria-hidden') === 'true',
        tab: !!o.querySelector('[tabindex]:not([tabindex="-1"]), button, a[href], input'),
      })),
    );
    ok(
      deco.length > 0 && deco.every((o) => o.hidden && !o.tab),
      `${tag}orbe aria-hidden, aucun élément focalisable (${JSON.stringify(deco)})`,
    );
    await ctx.close();
  }
  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
