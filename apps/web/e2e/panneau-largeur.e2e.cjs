/**
 * AGENT-01 §6 (lot A1b) : largeur du panneau de l'assistant, poignée sur son bord gauche.
 *  - 360 px par défaut, 320 au moins, 560 au plus et jamais plus que ce qui laisse 560 px au canevas
 *    (≈ 408 px à 1 280) ; sous 1 280 px, le panneau est superposé et laisse 400 px de canevas ;
 *  - glisser au-delà des bornes : bloqué ; aimant à ± 8 px de 360 ; double-clic : 360 ;
 *  - clavier : ← élargit, → rétrécit (16 px, 64 avec Maj), Début, Fin, Entrée ; aria-valuenow et valuetext justes ;
 *  - bouton « Élargir le panneau » / « Largeur par défaut » (sans glisser, WCAG 2.5.7) ;
 *  - largeur gardée dans le profil : après rechargement, sur une autre démo ; une fenêtre plus étroite réduit
 *    l'affichage sans écraser la valeur gardée ;
 *  - composeur sur une ligne au minimum, pas de défilement horizontal, autres panneaux à 320 px, mouvement réduit.
 * Faux Supabase. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/panneau-largeur.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const DEMO2 = '0b5c1f0e-0000-4000-8000-000000000002';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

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
  return s;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (ctx, state, demo = DEMO) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, state);
    await page.goto(`${APP}/#/demos/${demo}/edit`);
    // La deuxième démo du faux serveur n'a pas de capture : on attend le rail d'outils
    await page.getByRole('button', { name: 'Assistant' }).waitFor();
    await page.getByRole('button', { name: 'Assistant' }).click();
    const panel = page.locator('[data-tool-panel="assistant"]');
    await panel.waitFor();
    const grip = page.getByRole('separator', { name: 'Largeur du panneau de l’assistant' });
    await grip.waitFor();
    // Fin de l'animation d'entrée du panneau : position et largeur stables
    let last = '';
    for (let i = 0; i < 30; i++) {
      const now = JSON.stringify(await panel.boundingBox());
      if (now === last) break;
      last = now;
      await page.waitForTimeout(120);
    }
    return { page, panel, grip };
  };
  const widthOf = (panel) => panel.evaluate((e) => Math.round(e.getBoundingClientRect().width));
  const aria = (grip) =>
    grip.evaluate((e) => ({
      min: e.getAttribute('aria-valuemin'),
      max: Number(e.getAttribute('aria-valuemax')),
      now: Number(e.getAttribute('aria-valuenow')),
      text: e.getAttribute('aria-valuetext'),
      controls: e.getAttribute('aria-controls'),
      orient: e.getAttribute('aria-orientation'),
    }));
  /** Glisse la poignée de dx pixels (négatif : vers la gauche, donc plus large). */
  const drag = async (page, grip, dx) => {
    const r = await grip.boundingBox();
    const x = r.x + r.width / 2;
    const y = r.y + r.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(x + (dx * i) / 10, y);
    await page.mouse.up();
    await page.waitForTimeout(150);
  };
  const noHScroll = (page) => page.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth);

  for (const [vw, expMax] of [
    [1440, 560],
    [1280, null],
    [1024, null],
  ]) {
    const ctx = await themedContext(b, { viewport: { width: vw, height: 900 } });
    const state = stateOf();
    const { page, panel, grip } = await open(ctx, state);
    const a = await aria(grip);
    // Maximum attendu à 1 280 : la place du panneau et du canevas, moins 560 de canevas
    const room = await page.evaluate(() => {
      const aside = document.querySelector('[data-tool-panel="assistant"]');
      return (
        aside.getBoundingClientRect().width +
        document.querySelector('.ed-body > .stage').getBoundingClientRect().width
      );
    });
    // 1 280 : la place du panneau et du canevas, moins 560 de canevas. 1 024 (superposé) : le canevas seul, colonne
    // des étapes exclue, moins 400 ; jamais sous 360 (recette UX du 08/12)
    const stageW = await page.evaluate(() =>
      Math.round(document.querySelector('.ed-body > .stage').getBoundingClientRect().width),
    );
    const max =
      expMax ??
      (vw < 1280
        ? Math.max(360, Math.min(560, Math.floor(stageW - 400)))
        : Math.max(360, Math.min(560, Math.floor(room - 560))));
    ok(
      (await widthOf(panel)) === 360 &&
        a.min === '320' &&
        a.max === max &&
        a.now === 360 &&
        a.text === '360 pixels' &&
        a.controls === 'ed-tool-panel' &&
        a.orient === 'vertical',
      `${vw} : 360 px par défaut ; séparateur vertical, 320 à ${max}, « 360 pixels » (${JSON.stringify(a)})`,
    );
    if (vw === 1280)
      ok(
        max >= 400 && max <= 430,
        `1280 : maximum réduit pour laisser 560 px au canevas (${max} px, spec ≈ 420)`,
      );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/panneau-largeur-${vw}-defaut${sfx}.png` });

    // Glisser au-delà du maximum : bloqué
    await drag(page, grip, -600);
    ok(
      (await widthOf(panel)) === max && (await aria(grip)).now === max,
      `${vw} : glisser à gauche, bloqué à ${max} px`,
    );
    ok(await noHScroll(page), `${vw} : pas de défilement horizontal de la page au maximum`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/panneau-largeur-${vw}-max${sfx}.png` });
    if (vw === 1024) {
      // Colonne des étapes ouverte : pas la place, maximum 360, « Élargir le panneau » masqué
      ok(
        max === 360 && (await panel.getByRole('button', { name: 'Élargir le panneau' }).count()) === 0,
        `1024, colonne des étapes ouverte : maximum ${max} px (canevas seul ${stageW} px − 400, au moins 360), « Élargir le panneau » masqué`,
      );
      // Colonne repliée : la place revient, le maximum se recalcule
      await page.getByRole('button', { name: 'Replier les étapes' }).click();
      await page.waitForTimeout(500);
      const visible = async () =>
        page.evaluate(() => {
          const st = document.querySelector('.ed-body > .stage').getBoundingClientRect();
          const pa = document.querySelector('[data-tool-panel="assistant"]').getBoundingClientRect();
          return { canvas: Math.round(pa.left - st.left), stage: Math.round(st.width) };
        });
      const v0 = await visible();
      const max2 = Math.max(360, Math.min(560, Math.floor(v0.stage - 400)));
      await drag(page, grip, -600);
      const v1 = await visible();
      ok(
        max2 > 360 &&
          (await aria(grip)).max === max2 &&
          (await widthOf(panel)) === max2 &&
          v1.canvas >= 400 &&
          (await panel.getByRole('button', { name: 'Largeur par défaut' }).count()) === 1,
        `1024, colonne repliée : maximum recalculé (${max2} px), ${v1.canvas} px de canevas seul visibles (≥ 400)`,
      );
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/panneau-largeur-${vw}-max-replie${sfx}.png` });
      await page.getByRole('button', { name: 'Déplier les étapes' }).click();
      await page.waitForTimeout(500);
      ok(
        (await widthOf(panel)) === 360 &&
          (await aria(grip)).max === 360 &&
          state.tables.profiles[0].prefs?.assistantWidth === max2,
        '1024, colonne rouverte : le panneau revient au maximum du moment (360 px), sans écraser la valeur gardée',
      );
    }
    // En deçà du minimum : bloqué
    await drag(page, grip, 600);
    ok((await widthOf(panel)) === 320, `${vw} : glisser à droite, bloqué à 320 px`);
    // Composeur au minimum (Composer L43) : champ en pleine largeur ; barre d'actions sur une ligne, « Auto · Équilibré »
    // et Envoyer dans le panneau
    const row = await panel.evaluate((p) => {
      const r = (s) => p.querySelector(s).getBoundingClientRect();
      const mid = (x) => Math.round(x.top + x.height / 2);
      const [form, input, pill, send] = [
        '.fd-composer',
        '.fd-composer__input',
        '.aim-pill',
        '.fd-composer__send',
      ].map(r);
      return {
        input: Math.round(input.width) >= Math.round(form.width) - 2,
        sameLine: Math.abs(mid(pill) - mid(send)) <= 1,
        inside: send.right <= form.right && pill.left >= form.left,
      };
    });
    ok(
      row.input && row.sameLine && row.inside,
      `${vw} : au minimum, champ en pleine largeur, « Auto · Équilibré » et Envoyer sur une ligne, dans le panneau (${JSON.stringify(row)})`,
    );
    if (SHOTS && vw === 1440) await page.screenshot({ path: `${SHOTS}/panneau-largeur-${vw}-min${sfx}.png` });
    // Aimant : relâché à 366 px, le panneau revient à 360
    await drag(page, grip, -46);
    ok((await widthOf(panel)) === 360, `${vw} : aimant, relâché près de 360 px, le panneau revient à 360`);

    if (vw === 1440) {
      // Clavier
      await grip.focus();
      const seq = [];
      for (const [key, shift] of [
        ['ArrowLeft', false],
        ['ArrowLeft', true],
        ['ArrowRight', false],
        ['End', false],
        ['Home', false],
        ['Enter', false],
      ]) {
        await page.keyboard.press(shift ? `Shift+${key}` : key);
        await page.waitForTimeout(200);
        seq.push((await aria(grip)).now);
      }
      ok(
        seq.join(',') === '376,440,424,560,320,360' && (await widthOf(panel)) === 360,
        `clavier : ← 376, Maj+← 440, → 424, Fin 560, Début 320, Entrée 360 (${seq.join(',')})`,
      );
      ok(
        (await grip.evaluate((e) => getComputedStyle(e, '::after').backgroundColor)) !== 'rgba(0, 0, 0, 0)',
        'focus clavier : trait de focus visible sur la poignée',
      );
      // Infobulle commune
      await grip.hover();
      const tip = page.locator('.fd-tooltip');
      await tip.waitFor();
      ok(
        (await tip.innerText()).replace(/\s+/g, ' ').trim() ===
          'Glisser pour élargir · double-clic : largeur par défaut' &&
          (await grip.evaluate((e) => getComputedStyle(e).cursor)) === 'col-resize',
        `survol : curseur col-resize, infobulle « Glisser pour élargir · double-clic : largeur par défaut » (${JSON.stringify(await tip.innerText())})`,
      );
      // Double-clic : largeur par défaut
      await drag(page, grip, -120);
      await grip.dblclick();
      await page.waitForTimeout(300);
      ok((await widthOf(panel)) === 360, 'double-clic : retour à 360 px');
      // Bouton sans glisser
      const widen = panel.getByRole('button', { name: 'Élargir le panneau' });
      const box = await widen.boundingBox();
      await widen.click();
      await page.waitForTimeout(300);
      const reset = panel.getByRole('button', { name: 'Largeur par défaut' });
      ok(
        (await widthOf(panel)) === 560 && (await reset.count()) === 1 && Math.round(box.height) === 32,
        'bouton « Élargir le panneau » (32 px) : 560 px, puis « Largeur par défaut »',
      );
      // Gardé dans le profil
      ok(
        state.tables.profiles[0].prefs?.assistantWidth === 560,
        `largeur gardée dans le profil (${JSON.stringify(state.tables.profiles[0].prefs)})`,
      );
      const bad = (
        await new AxeBuilder({ page })
          .include('[data-tool-panel="assistant"]')
          .withTags(['wcag2a', 'wcag2aa'])
          .analyze()
      ).violations.map((v) => v.id);
      ok(bad.length === 0, `axe, panneau élargi (${bad.join(', ')})`);
      // Rechargement, puis autre démo
      await page.reload();
      await page.waitForSelector('.canvas-frame img');
      await page.getByRole('button', { name: 'Assistant' }).click();
      await panel.waitFor();
      await page.waitForTimeout(400);
      const afterReload = await widthOf(panel);
      await page.close();
      const other = await open(ctx, state, DEMO2);
      ok(
        afterReload === 560 && (await widthOf(other.panel)) === 560,
        `largeur revenue après rechargement (${afterReload}) et sur une autre démo`,
      );
      await other.page.close();
      // Les autres panneaux gardent 320 px, sans poignée (première démo : elle a des étapes)
      const first = await open(ctx, state);
      await first.page.getByRole('button', { name: 'Étape', exact: true }).first().click();
      const step = first.page.locator('[data-tool-panel="step"]');
      await step.waitFor();
      await first.page.waitForTimeout(400);
      ok(
        (await widthOf(step)) === 320 && (await first.page.locator('.ed-tool__grip').count()) === 0,
        'autre panneau d’outil : 320 px, sans poignée',
      );
      await first.page.close();
      // Fenêtre plus étroite : maximum du moment, sans écraser la valeur gardée
      const narrow = await themedContext(b, { viewport: { width: 1280, height: 900 } });
      const n = await open(narrow, state);
      const nw = await widthOf(n.panel);
      ok(
        nw < 560 && nw === (await aria(n.grip)).max && state.tables.profiles[0].prefs.assistantWidth === 560,
        `1280 avec 560 gardés : le panneau prend le maximum du moment (${nw} px), la valeur gardée reste 560`,
      );
      await narrow.close();
      // Mouvement réduit : pas d'animation de largeur
      const rm = await themedContext(b, { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
      const r = await open(rm, state);
      // La règle commune du mouvement réduit ramène toute transition à 0,01 ms (base-composants.css)
      await r.grip.focus();
      await r.page.keyboard.press('Enter');
      // Deux images : la largeur change à l'image suivante ; une vraie animation (200 ms) resterait visible ici
      await r.page.evaluate(
        () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))),
      );
      ok(
        (await r.panel.evaluate((e) =>
          getComputedStyle(e)
            .transitionDuration.split(',')
            .every((d) => parseFloat(d) < 0.001),
        )) && (await widthOf(r.panel)) === 360,
        `mouvement réduit : retour à 360 px sans animation (${await r.panel.evaluate((e) => getComputedStyle(e).transition)} ; ${await widthOf(r.panel)} px ; classes ${await r.panel.getAttribute('class')})`,
      );
      await rm.close();
    }
    await ctx.close();
  }
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
