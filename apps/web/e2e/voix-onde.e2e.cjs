/**
 * r097 : onde des voix dans le panneau Voix off, jamais une barre grise pleine.
 * - voix en place (piste rechargée) : l'onde réelle du son, 32 barres ;
 * - Aperçu de la Synthèse : onde qui bat pendant le calcul, puis l'onde réelle ;
 * - fichier illisible : 32 barres basses et égales, la lecture reste possible ;
 * - deux générations de suite : seule la dernière piste est dessinée (la première, plus lente, ne l'écrase pas) ;
 * - voix fraîchement générée (« À écouter ») : onde réelle.
 * Sons fictifs fabriqués ici (WAV), service de voix simulé. Usage : [THEME=dark] node e2e/voix-onde.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { openTool } = require('./editor-rail.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

// WAV PCM 16 bits mono 8 kHz, 1 s : un bip qui monte puis retombe (fort au milieu, faible aux bords)
function wav() {
  const rate = 8000;
  const n = rate;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++)
    buf.writeInt16LE(Math.round(Math.sin((i / n) * Math.PI) * Math.sin(i * 0.3) * 30000), 44 + i * 2);
  return buf;
}
const GOOD = wav();
const BAD = Buffer.from('ceci n’est pas un son');

function prepare() {
  const state = seed();
  const ws = state.tables.workspaces[0].id;
  const base = state.tables.steps.find((s) => s.demo_id === DEMO && s.position === 0);
  Object.assign(base, {
    voice_path: `${ws}/${DEMO}/0b5c1f0e-0000-4000-8000-0000000000b1.wav`,
    voice_duration_ms: 1000,
    voice_transcript: 'Ouvrez la fiche du jeune.',
  });
  state.ai = {
    enabled: true,
    features: { voice: true, write: true, assistant: true },
    used: 3,
    quota: 500,
    userToday: 0,
    userDailyRequests: 30,
    workspaceQuotaReached: false,
    userQuotaReached: false,
    ttsUsed: 40,
    ttsQuota: 300,
    sttUsed: 20,
    sttQuota: 300,
    renewsOn: '2026-12-01',
    canEdit: true,
    canManage: true,
  };
  // Chaque demande de voix produit une piste différente : la suite des fichiers est fixée par le test
  state.next = [];
  state.aiReply = (task) =>
    task === 'voice'
      ? { path: `${ws}/${DEMO}/${state.next.shift() ?? 'ok-x.wav'}`, durationMs: 1000 }
      : { text: '' };
  return state;
}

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
  const state = prepare();
  await install(page, state);
  // Fichiers des voix : « bad-… » illisible, les autres un vrai son. Délai réglable par fichier.
  const delays = {};
  await page.route('**/storage/v1/object/sign/voices/**', async (r) => {
    // Signature (POST) : faux Supabase ; lecture du fichier (GET) : le son fabriqué ici
    if (r.request().method() !== 'GET') return r.fallback();
    const name = new URL(r.request().url()).pathname.split('/').pop();
    const wait = Object.entries(delays).find(([k]) => name.startsWith(k))?.[1] ?? 0;
    if (wait) await new Promise((res) => setTimeout(res, wait));
    await r
      .fulfill({
        status: 200,
        headers: { 'content-type': 'audio/wav', 'access-control-allow-origin': '*' },
        body: name.startsWith('bad-') ? BAD : GOOD,
      })
      .catch(() => {});
  });
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.locator('[data-step-index="0"]').click();
  await openTool(page, 'voice');
  const sec = page.locator('.voice-sec');
  await sec.waitFor();
  const panel = sec.locator('#vo-panel');

  // Lecture d'une onde : état, nombre de barres, hauteurs, largeur des barres, animation, couleur
  const read = (wave) =>
    wave.evaluate((w) => {
      const bars = [...w.querySelectorAll('i')];
      return {
        state: w.dataset.wave,
        n: bars.length,
        hs: bars.map((i) => Math.round(i.getBoundingClientRect().height)),
        maxW: Math.max(...bars.map((i) => i.getBoundingClientRect().width)),
        anim: getComputedStyle(bars[0]).animationName,
        bg: getComputedStyle(bars[0]).backgroundColor,
        subtle: (() => {
          const s = document.createElement('span');
          s.style.color = 'var(--fd-color-text-subtle)';
          w.appendChild(s);
          const c = getComputedStyle(s).color;
          s.remove();
          return c;
        })(),
      };
    });
  // Une onde réelle du bip : 32 barres, forte au milieu, faible aux bords, la plus haute à 20 px
  const isBeep = (r) =>
    r.state === 'ok' && r.n === 32 && Math.max(...r.hs) === 20 && r.hs[16] > r.hs[0] && r.hs[16] > r.hs[31];
  const notSolid = (r) => r.maxW <= 3 && new Set(r.hs).size >= 1;

  // ===== Voix en place (piste rechargée) =====
  const card = sec.locator('.vo-card, .vo-mini').first();
  await card.waitFor();
  const cardWave = card.locator('.vo-wave');
  await page.waitForFunction(() => document.querySelector('.voice-sec .vo-wave[data-wave="ok"]'));
  const placed = await read(cardWave);
  ok(isBeep(placed), `voix en place : onde réelle du son, 32 barres (${placed.hs.join(',')})`);
  ok(notSolid(placed), 'voix en place : des barres fines, pas une barre pleine');

  // ===== Aperçu de la Synthèse =====
  await sec.getByRole('tab', { name: /^IA/ }).click();
  const synth = panel.getByRole('group', { name: 'Synthèse' });
  const pvWave = synth.locator('.pv .vo-wave');
  await pvWave.waitFor();
  // r098 (19/12) : onglet IA, dans l'ordre : Synthèse (Voix, Aperçu) sans cadre, Texte lu sous un filet, le bouton
  // de génération juste dessous, puis la note « La voix en place n’est pas touchée… » quand elle est affichée
  const ia = await sec.evaluate((x) => {
    const top = (el) => (el ? Math.round(el.getBoundingClientRect().top) : -1);
    const p = x.querySelector('#vo-panel');
    const kids = [...p.children].filter(
      (c) => c.getBoundingClientRect().height > 0 && !c.matches('.sr-only'),
    );
    const synthEl = p.querySelector('.vo-synth');
    const title = synthEl.querySelector('.vo-synth__title');
    const note = [...p.querySelectorAll(':scope > .vo-help')].find((n) =>
      /n’est pas touchée/.test(n.textContent),
    );
    return {
      synthFirst: kids[0] === synthEl,
      title: `${title.textContent} ${getComputedStyle(title).fontWeight} ${getComputedStyle(title).fontSize}`,
      framed: getComputedStyle(synthEl).boxShadow,
      order: [top(synthEl), top(p.querySelector('.vo-read')), top(p.querySelector(':scope > .vo-wide'))],
      note: note ? top(note) : null,
      readLine: getComputedStyle(p.querySelector('.vo-read')).boxShadow,
      voiceThenPreview: top(synthEl.querySelector('.field')) < top(synthEl.querySelector('.pv')),
    };
  });
  ok(
    ia.synthFirst &&
      ia.title === 'Synthèse 600 13px' &&
      ia.framed === 'none' &&
      ia.voiceThenPreview &&
      ia.order.every((v, i) => v > 0 && (i === 0 || v > ia.order[i - 1])) &&
      (ia.note === null || ia.note > ia.order[2]) &&
      /inset/.test(ia.readLine),
    `r098 : Synthèse sans cadre (Voix, Aperçu), Texte lu sous un filet, bouton puis note (${JSON.stringify(ia)})`,
  );
  if (SHOTS) await sec.screenshot({ path: `${SHOTS}/r098-onglet-ia${sfx}.png` });
  const before = await read(pvWave);
  ok(
    before.state === 'ok' && before.n === 32 && new Set(before.hs).size > 5 && before.anim === 'none',
    'Aperçu avant toute demande : 32 barres repères, immobiles',
  );
  // Piste lente : l'onde bat pendant le calcul, en text-subtle
  state.next.push('ok-1.wav');
  delays['ok-1'] = 1500;
  await synth.getByRole('button', { name: /^Écouter un aperçu/ }).click();
  await synth.locator('.pv .vo-wave[data-wave="wait"]').attendreBrut();
  const wait = await read(pvWave);
  ok(
    wait.n === 32 && new Set(wait.hs).size > 5 && wait.anim === 'fd-wait' && wait.bg === wait.subtle,
    `Aperçu pendant le calcul : 32 barres variées qui battent, couleur text-subtle (${wait.anim}, ${wait.bg})`,
  );
  if (SHOTS) await synth.screenshot({ path: `${SHOTS}/r097-onde-calcul${sfx}.png` });
  await synth.locator('.pv .vo-wave[data-wave="ok"]').waitFor({ timeout: 8000 });
  const done = await read(pvWave);
  ok(isBeep(done) && done.anim === 'none', `Aperçu calculé : onde réelle (${done.hs.join(',')})`);
  ok(notSolid(done), 'Aperçu calculé : des barres fines, pas une barre pleine');
  // Lecture : la durée s'allonge (« 0:00 / 0:01 »), l'onde s'affine et ne passe pas dessous
  await synth.locator('.vo-play').click();
  await synth.locator('.pv .vo-time', { hasText: '/' }).waitFor();
  const gapToTime = await synth.locator('.pv').evaluate((pv) => {
    const bars = [...pv.querySelectorAll('.vo-wave i')].map((i) => i.getBoundingClientRect());
    const time = pv.querySelector('.vo-time').getBoundingClientRect();
    return {
      right: Math.max(...bars.map((r) => r.right)),
      time: time.left,
      n: bars.filter((r) => r.width > 0).length,
    };
  });
  ok(
    gapToTime.right <= gapToTime.time && gapToTime.n === 32,
    `pendant la lecture : 32 barres, toutes avant la durée (${Math.round(gapToTime.right)} ≤ ${Math.round(gapToTime.time)})`,
  );
  if (SHOTS) await synth.screenshot({ path: `${SHOTS}/r097-onde-reelle${sfx}.png` });
  await synth.locator('.vo-play').click();

  // ===== Fichier illisible : barres basses et égales, lecture possible =====
  const txt = panel.getByLabel(/^Texte lu/);
  const retype = async (s) => {
    await txt.click();
    await page.keyboard.press('End');
    await page.keyboard.type(s, { delay: 20 });
    await page.waitForTimeout(300);
  };
  await retype(' Merci.');
  state.next.push('bad-1.wav');
  await synth.getByRole('button', { name: /^Écouter un aperçu/ }).click();
  await synth.locator('.pv .vo-wave[data-wave="flat"]').waitFor({ timeout: 8000 });
  const flat = await read(pvWave);
  ok(
    flat.n === 32 && flat.hs.every((h) => h === 4) && flat.anim === 'none' && notSolid(flat),
    `fichier illisible : 32 barres basses et égales (${[...new Set(flat.hs)].join(',')} px)`,
  );
  ok(
    await synth.locator('.vo-play').isEnabled(),
    'fichier illisible : le bouton de lecture reste disponible',
  );
  if (SHOTS) await synth.screenshot({ path: `${SHOTS}/r097-onde-plate${sfx}.png` });

  // ===== Deux générations de suite : la première, lente et illisible, n'écrase pas la seconde =====
  await retype(' Bonne journée.');
  state.next.push('bad-slow.wav');
  delays['bad-slow'] = 2500;
  await synth.getByRole('button', { name: /^Écouter un aperçu/ }).click();
  await synth.locator('.pv .vo-wave[data-wave="wait"]').attendreBrut();
  await retype(' Au revoir.');
  state.next.push('ok-2.wav');
  await synth.getByRole('button', { name: /^Écouter un aperçu/ }).click();
  await synth.locator('.pv .vo-wave[data-wave="ok"]').waitFor({ timeout: 8000 });
  await page.waitForTimeout(3000);
  const race = await read(pvWave);
  ok(isBeep(race), `deux générations : l’onde de la dernière piste reste affichée (${race.state})`);

  // ===== Voix fraîchement générée : onde réelle dans « À écouter » =====
  state.next.push('ok-3.wav');
  await panel.getByRole('button', { name: /Générer la voix|Réessayer/ }).click();
  await panel.locator('.vo-fresh .vo-wave[data-wave="ok"]').waitFor({ timeout: 8000 });
  const fresh = await read(panel.locator('.vo-fresh .vo-wave'));
  ok(isBeep(fresh) && notSolid(fresh), 'voix fraîchement générée : onde réelle, 32 barres fines');
  if (SHOTS) await sec.screenshot({ path: `${SHOTS}/r097-voix-off${sfx}.png` });

  // ===== Mouvement réduit : l'onde en calcul ne bat pas =====
  // Contexte à part, mouvement réduit dès l'ouverture, voix en place lente à charger : son onde reste « en calcul »
  // (indépendant des étapes précédentes ; la CI du 19/12 ratait l'état « en calcul » après une nouvelle saisie)
  {
    const rctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const rp = await rctx.newPage();
    rp.on('pageerror', (e) => errors.push(e.message));
    await install(rp, prepare());
    let release;
    const gate = new Promise((r) => (release = r));
    await rp.route('**/storage/v1/object/sign/voices/**', async (r) => {
      if (r.request().method() !== 'GET') return r.fallback();
      await gate;
      await r
        .fulfill({
          status: 200,
          headers: { 'content-type': 'audio/wav', 'access-control-allow-origin': '*' },
          body: GOOD,
        })
        .catch(() => {});
    });
    await rp.goto(`${APP}/#/demos/${DEMO}/edit`);
    await rp.locator('[data-step-index="0"]').click();
    await openTool(rp, 'voice');
    const w = rp.locator('.voice-sec .vo-wave[data-wave="wait"]').first();
    await w.waitFor();
    const r = await read(w);
    ok(r.anim === 'none' && r.n === 32, `mouvement réduit : l’onde en calcul ne bat pas (${r.anim})`);
    release();
    await rp.locator('.voice-sec .vo-wave[data-wave="ok"]').first().waitFor({ timeout: 8000 });
    await rctx.close();
  }

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
