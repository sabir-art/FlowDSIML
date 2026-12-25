/**
 * AGENT-01 §4.3 (lot A1a) : menu « Modèle et effort » du composeur de l'assistant.
 *  - un seul bouton juste avant Envoyer (32 px, même centre, 8 px d'écart depuis la pastille bordée, §18.6) :
 *    « Auto · Équilibré », nommé
 *    « Modèle et effort : Auto, Équilibré » ;
 *  - menu de 288 px au dessin de l'aperçu de la Console (rayon 12, retrait de 6 px, titres alignés sur le texte
 *    des lignes), au-dessus du bouton, aligné sur le bord droit du panneau ; deux groupes séparés par un trait :
 *    Modèle (Auto, puis les vrais noms) et Effort (Rapide, Équilibré, Approfondi) ;
 *  - clavier : flèches, Début, Fin sur les deux groupes, Entrée choisit, Échap ferme et rend le focus ;
 *  - la demande porte le modèle et l'effort ; la mention dit le réglage choisi (« Auto · Approfondi »), jamais le
 *    modèle résolu en coulisse ;
 *  - un niveau que le modèle ne prend pas (Haiku) ou au-dessus du plafond (plan, espace) reste visible mais
 *    désactivé, avec son motif ; le choix est gardé dans le profil et ramené à ce qui est permis.
 * Faux Supabase, aucun appel au fournisseur. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/assistant-modele.e2e.cjs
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

const stateOf = (effort) => {
  const state = seed();
  // L41 étape 4 : liste de la Console ; Haiku proposé avec l'étiquette « Bêta »
  state.aiAssistant = [
    { model: 'claude-sonnet-5-5', position: 1, proposed: true, tag: 'recommended' },
    { model: 'claude-opus-5-5', position: 2, proposed: true, tag: 'recommended' },
    { model: 'claude-haiku-5-5', position: 3, proposed: true, tag: 'beta' },
  ];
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
  if (effort) state.aiEffort = effort;
  state.aiReply = () => ({ text: 'La démo compte 3 étapes.', changes: [] });
  return state;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const openEditor = async (ctx, state) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, state);
    await page.goto(`${APP}/#/demos/${DEMO}/edit`);
    await page.waitForSelector('.canvas-frame img');
    await page.getByRole('button', { name: 'Assistant' }).click();
    const panel = page.locator('[data-tool-panel="assistant"]');
    await panel.waitFor();
    return { page, panel };
  };

  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const state = stateOf();
  const { page, panel } = await openEditor(ctx, state);

  // ===== Bouton =====
  ok((await panel.getByText(/^Modèle$/).count()) === 0, 'plus de sélecteur « Modèle » en haut du panneau');
  const pill = panel.getByRole('button', { name: 'Modèle et effort : Auto, Équilibré' });
  await pill.waitFor();
  // Le panneau s'ouvre avec une animation : mesure une fois les animations finies, en un seul relevé
  const measure = () =>
    panel.evaluate((p) =>
      ['.aim-pill', '.fd-composer__send'].map((sel) => {
        const r = p.querySelector(sel).getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      }),
    );
  let [pb, sb] = await measure();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(150);
    const [p2, s2] = await measure();
    const same = JSON.stringify([p2, s2]) === JSON.stringify([pb, sb]);
    [pb, sb] = [p2, s2];
    if (same) break;
  }
  ok(
    (await pill.innerText()).trim() === 'Auto · Équilibré' &&
      Math.round(pb.height) === 32 &&
      Math.round(sb.height) === 32 &&
      Math.abs(pb.y + pb.height / 2 - (sb.y + sb.height / 2)) < 1 &&
      Math.round(sb.x - (pb.x + pb.width)) === 8 &&
      (await pill.getAttribute('aria-haspopup')) === 'menu',
    `bouton « Auto · Équilibré » de 32 px juste avant Envoyer, même centre, 8 px, pastille bordée §18.6 (${Math.round(sb.x - (pb.x + pb.width))} px)`,
  );
  ok(
    (await pill.evaluate((e) => getComputedStyle(e).fontSize + ' ' + getComputedStyle(e).fontWeight)) ===
      '13px 500',
    'bouton fantôme 13 px / 500',
  );
  // AGENT-01 §4 (recette UX du 08/12) : Composer L43, champ en pleine largeur, barre d'actions de 46 px dessous ;
  // l'invite n'est plus coupée par le bouton « Auto · Équilibré »
  const lay = await panel.evaluate((p) => {
    const r = (s) => p.querySelector(s).getBoundingClientRect();
    const form = r('.fd-composer');
    const input = p.querySelector('.fd-composer__input');
    const ti = input.getBoundingClientRect();
    const bar = r('.fd-composer__bar');
    const send = r('.fd-composer__send');
    const pill = r('.aim-pill');
    // Largeur de l'invite sur une ligne, comparée à la place du champ
    const c = document.createElement('canvas').getContext('2d');
    const cs = getComputedStyle(input);
    c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const room = ti.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return {
      fullWidth: Math.abs(ti.width - (form.width - 2)) <= 2,
      barBelow: bar.top >= ti.bottom - 1,
      barH: Math.round(bar.height),
      pillInBar: pill.top >= bar.top && pill.bottom <= bar.bottom && Math.round(send.left - pill.right) === 8,
      fits: c.measureText(input.placeholder).width <= room,
      placeholder: input.placeholder,
    };
  });
  ok(
    lay.fullWidth && lay.barBelow && lay.barH === 46 && lay.pillInBar && lay.fits,
    `composeur L43 : champ en pleine largeur, barre de 46 px dessous avec « Modèle et effort » avant Envoyer, invite entière (${JSON.stringify(lay)})`,
  );

  if (SHOTS) await page.screenshot({ path: `${SHOTS}/assistant-composeur${sfx}.png` });

  // ===== Menu =====
  await pill.click();
  const menu = page.getByRole('menu', { name: 'Modèle et effort' });
  await menu.waitFor();
  await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'menuitemradio');
  const mb = await menu.boundingBox();
  const panelBox = await panel.boundingBox();
  const geo = await menu.evaluate((m) => ({
    r: getComputedStyle(m).borderRadius,
    pad: getComputedStyle(m).padding,
  }));
  ok(
    (await pill.getAttribute('aria-expanded')) === 'true' &&
      Math.round(mb.width) === 288 &&
      geo.r === '12px' &&
      geo.pad === '6px' &&
      mb.y + mb.height <= pb.y &&
      Math.round(panelBox.x + panelBox.width - (mb.x + mb.width)) === 8,
    `menu 288 px, rayon 12, retrait 6 px, au-dessus du bouton, aligné à droite du panneau (${JSON.stringify({ ...geo, w: Math.round(mb.width), droite: Math.round(panelBox.x + panelBox.width - (mb.x + mb.width)) })})`,
  );
  const groupText = (name) =>
    menu
      .getByRole('group', { name })
      .getByRole('menuitemradio')
      .evaluateAll((l) => l.map((x) => x.querySelector('.aim-tx').textContent.replace(/\s+/g, ' ').trim()));
  const models = await groupText('Modèle');
  const efforts = await groupText('Effort');
  ok(
    models.join(' | ') ===
      'AutoChoisit le modèle selon l’effort | Claude SonnetPour la plupart des textes | Claude OpusPlus précis, plus lent | Claude HaikuBêtaLe plus rapide, pour les textes courts' &&
      !/Anthropic|OpenAI/.test(await menu.innerText()),
    `groupe Modèle : Auto, puis les vrais noms, aucun fournisseur (${models.join(' | ')})`,
  );
  ok(
    efforts.join(' | ') ===
      'RapideRéponses courtes, petites modifications | ÉquilibréLe bon réglage pour la plupart des tâches | ApprofondiPlans longs, toute la démo, vérifications',
    `groupe Effort : Rapide, Équilibré, Approfondi (${efforts.join(' | ')})`,
  );
  const checked = await menu
    .locator('[aria-checked="true"]')
    .evaluateAll((l) => l.map((x) => x.querySelector('.aim-tx b').textContent.trim()));
  ok(
    checked.join(',') === 'Auto,Équilibré' &&
      (await menu.getByRole('separator').count()) === 1 &&
      (await menu.locator('[aria-disabled="true"]').count()) === 0,
    `Auto et Équilibré cochés, un trait entre les groupes, aucun niveau désactivé (${checked.join(', ')})`,
  );
  // Titres de groupe alignés sur le texte des lignes (recette UX de l'aperçu, 08/12)
  const align = await menu.evaluate((m) => {
    const x = (e) => Math.round(e.getBoundingClientRect().left);
    const item = m.querySelector('.aim-item');
    return {
      heads: [...m.querySelectorAll('.aim-head')].map(x),
      text: x(item) + parseFloat(getComputedStyle(item).paddingLeft),
    };
  });
  ok(
    align.heads.length === 2 && align.heads.every((h) => h === align.text),
    `titres MODÈLE et EFFORT alignés sur le texte des lignes (${JSON.stringify(align)})`,
  );
  ok(
    await menu
      .getByRole('menuitemradio')
      .first()
      .evaluate((e) => e === document.activeElement),
    'focus sur le modèle coché à l’ouverture',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/assistant-modele-menu${sfx}.png` });
  const bad = (
    await new AxeBuilder({ page }).include('.aim-menu').withTags(['wcag2a', 'wcag2aa']).analyze()
  ).violations.map((v) => v.id);
  ok(bad.length === 0, `axe, menu ouvert (${bad.join(', ')})`);

  // Clavier : Fin, Début, flèches sur les deux groupes
  const focused = () =>
    page.evaluate(() => document.activeElement?.querySelector('.aim-tx b')?.textContent?.trim());
  await page.keyboard.press('End');
  const atEnd = await focused();
  await page.keyboard.press('Home');
  const atHome = await focused();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
  const atFive = await focused();
  ok(
    atEnd === 'Approfondi' && atHome === 'Auto' && atFive === 'Rapide',
    `clavier : Fin → Approfondi, Début → Auto, 4 × flèche bas → Rapide (${atEnd}, ${atHome}, ${atFive})`,
  );
  // Approfondi au clavier : le bouton suit, le focus revient sur lui
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await menu.waitFor({ state: 'detached' });
  ok(
    (await panel.getByRole('button', { name: 'Modèle et effort : Auto, Approfondi' }).count()) === 1 &&
      (await page.evaluate(() => document.activeElement?.classList.contains('aim-pill'))),
    'Entrée choisit Approfondi : « Auto · Approfondi », focus sur le bouton',
  );
  // Demande : effort « deep », aucun modèle imposé ; mention « Auto · Approfondi »
  await panel.getByLabel('Message à l’assistant').fill('Combien d’étapes ?');
  await page.keyboard.press('Enter');
  await panel.locator('.ai-mention').first().waitFor();
  ok(
    state.agentCalls.at(-1).effort === 'deep' &&
      !('model' in state.agentCalls.at(-1)) &&
      (await panel.locator('.ai-mention').last().innerText()) ===
        'Généré par IA · Auto · Approfondi, à vérifier',
    'demande avec effort deep, sans modèle imposé ; mention « Généré par IA · Auto · Approfondi, à vérifier »',
  );
  // Claude Opus : la demande porte le modèle et l'effort
  await panel.getByRole('button', { name: 'Modèle et effort : Auto, Approfondi' }).click();
  await menu.getByRole('menuitemradio', { name: /^Claude Opus/ }).click();
  await panel.getByLabel('Message à l’assistant').fill('Et le titre ?');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 2);
  ok(
    state.agentCalls.at(-1).model === 'claude-opus-5-5' &&
      state.agentCalls.at(-1).effort === 'deep' &&
      (await panel.locator('.ai-mention').last().innerText()) ===
        'Généré par IA · Claude Opus · Approfondi, à vérifier',
    'Claude Opus : modèle et effort dans la demande ; mention « Claude Opus · Approfondi »',
  );

  // ===== Haiku : Rapide seulement =====
  await panel.getByRole('button', { name: 'Modèle et effort : Claude Opus, Approfondi' }).click();
  await menu.getByRole('menuitemradio', { name: /^Claude Haiku/ }).click();
  await menu.waitFor({ state: 'detached' });
  const hPill = panel.getByRole('button', { name: 'Modèle et effort : Claude Haiku, Rapide' });
  ok(
    (await hPill.count()) === 1,
    'Claude Haiku choisi : l’effort descend à Rapide (« Claude Haiku · Rapide »)',
  );
  await hPill.click();
  await menu.waitFor();
  const offs = await menu
    .locator('[aria-disabled="true"]')
    .evaluateAll((l) => l.map((x) => x.querySelector('.aim-tx').textContent.replace(/\s+/g, ' ').trim()));
  ok(
    offs.join(' | ') === 'ÉquilibréNon disponible avec ce modèle | ApprofondiNon disponible avec ce modèle',
    `Haiku : Équilibré et Approfondi visibles mais désactivés, avec leur motif (${offs.join(' | ')})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/assistant-modele-haiku${sfx}.png` });
  // Un niveau désactivé ne se choisit ni au clic ni au clavier
  await menu.getByRole('menuitemradio', { name: /^Approfondi/ }).click({ force: true });
  await menu.getByRole('menuitemradio', { name: /^Approfondi/ }).focus();
  await page.keyboard.press('Enter');
  ok(
    (await menu.isVisible()) &&
      (await menu.getByRole('menuitemradio', { name: /^Rapide/ }).getAttribute('aria-checked')) === 'true',
    'niveau désactivé : ni le clic ni Entrée ne le choisissent, le menu reste ouvert',
  );
  // Échap ferme le menu et rend le focus ; le panneau reste ouvert
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'detached' });
  ok(
    (await panel.isVisible()) &&
      (await page.evaluate(() => document.activeElement?.classList.contains('aim-pill'))),
    'Échap ferme le menu, focus sur le bouton (le panneau reste ouvert)',
  );
  await panel.getByLabel('Message à l’assistant').fill('Plus court ?');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 3);
  ok(
    state.agentCalls.at(-1).model === 'claude-haiku-5-5' && state.agentCalls.at(-1).effort === 'fast',
    'Haiku : demande avec effort fast',
  );
  // Gardé par personne dans le profil (AGENT-01 §6.4) : enregistré, puis relu à la réouverture
  await page.close();
  const again = await openEditor(ctx, state);
  await again.panel.getByRole('button', { name: /^Modèle et effort/ }).waitFor();
  await again.page.calme();
  const saved = state.tables.profiles[0].prefs?.assistantChoice;
  ok(
    saved?.model === 'claude-haiku-5-5' &&
      saved?.effort === 'fast' &&
      (await again.panel.getByRole('button', { name: 'Modèle et effort : Claude Haiku, Rapide' }).count()) ===
        1,
    `choix enregistré dans le profil et gardé à la réouverture : « Claude Haiku · Rapide » (${JSON.stringify(saved)})`,
  );
  await again.page.close();
  await ctx.close();

  // ===== Plafond du plan, puis de l'espace =====
  for (const [by, why] of [
    ['plan', 'Disponible avec un plan supérieur'],
    ['workspace', 'Limité par votre espace'],
  ]) {
    const c = await themedContext(b, { viewport: { width: 1440, height: 900 } });
    const s = stateOf({ cap: 'balanced', by });
    // Choix gardé au-dessus du plafond : ramené au plafond
    s.tables.profiles[0].prefs = { assistantChoice: { model: 'auto', effort: 'deep' } };
    const { page: p, panel: pn } = await openEditor(c, s);
    const capped = pn.getByRole('button', { name: 'Modèle et effort : Auto, Équilibré' });
    await capped.waitFor();
    await capped.click();
    const m = p.getByRole('menu', { name: 'Modèle et effort' });
    await m.waitFor();
    const off = await m
      .locator('[aria-disabled="true"]')
      .evaluateAll((l) => l.map((x) => x.querySelector('.aim-tx').textContent.replace(/\s+/g, ' ').trim()));
    ok(
      off.join(' | ') === `Approfondi${why}`,
      `plafond ${by} : choix gardé ramené à Équilibré ; Approfondi visible, désactivé, « ${why} » (${off.join(' | ')})`,
    );
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/assistant-modele-plafond-${by}${sfx}.png` });
    await p.keyboard.press('Escape');
    await pn.getByLabel('Message à l’assistant').fill('Combien ?');
    await p.keyboard.press('Enter');
    await pn.locator('.ai-mention').first().waitFor();
    ok(s.agentCalls.at(-1).effort === 'balanced', `plafond ${by} : la demande part en Équilibré`);
    await c.close();
  }
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
