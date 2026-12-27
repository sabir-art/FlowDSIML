/**
 * VIDEO-ZOOM-01 §3 : frise de l'étape vidéo. Colonne d'étiquettes de 112 px (Pauses, Son, Sous-titres), règle des
 * temps en haut, tête de lecture sur toutes les lignes ; ligne Son en forme d'onde (au moins 50 barres sur 12 s,
 * partie jouée en couleur principale) ou « Aucun son enregistré » ; « Aucun sous-titre · Générer » qui ouvre la
 * transcription du panneau Étape ; clic sur un sous-titre = les modifier ; raccourcis derrière « Raccourcis ».
 * Faux Supabase, données fictives. Usage : [SHOTS_DIR=…] [THEME=dark] node e2e/frise-video.e2e.cjs
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');

const { AxeBuilder } = require('@axe-core/playwright');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const norm = (s) => (s || '').replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Étape vidéo fictive de 12 s en tête de la démo. */
function withVideo(state, { captions = [] } = {}) {
  const base = state.tables.steps.find((s) => s.demo_id === DEMO);
  const ws = state.tables.workspaces[0].id;
  state.tables.steps.unshift({
    ...base,
    id: 'vid-1',
    position: 0,
    kind: 'video',
    title: 'Saisie de la fiche',
    image_path: null,
    video_path: `${ws}/${DEMO}/0b5c1f0e-0000-4000-8000-0000000000c1.webm`,
    video_duration_ms: 12000,
    video: {
      pauses: [{ id: 'p1', t: 3000, title: 'Ouvrez la fiche', body: 'Cliquez sur « Nouvelle fiche ».' }],
      captions,
      hasVoice: false,
      frames: {},
    },
  });
  state.tables.steps.filter((s) => s.id !== 'vid-1' && s.demo_id === DEMO).forEach((s) => (s.position += 1));
  return state;
}

/** Mesures de la frise. */
function measure() {
  const r = (e) => e && e.getBoundingClientRect();
  const tracks = document.querySelector('.vd-tracks');
  const lbls = [...tracks.querySelectorAll('.vd-labels .vd-lbl:not(.vd-lbl--scale)')];
  const lanes = [...tracks.querySelectorAll('.vd-lanes > .vd-lane')];
  const head = r(tracks.querySelector('.vd-head'));
  const scale = r(tracks.querySelector('.vd-scale'));
  const last = r(lanes[lanes.length - 1]);
  const bars = [...tracks.querySelectorAll('.vd-wave rect')];
  return {
    labelCol: Math.round(r(tracks.querySelector('.vd-labels')).width),
    labels: lbls.map((l) => l.textContent.trim()),
    labelIcons: lbls.map((l) => {
      const svg = l.querySelector('svg');
      return svg
        ? [
            [...svg.classList].find((c) => c.startsWith('lucide-') && c !== 'lucide'),
            Math.round(r(svg).width),
          ]
        : null;
    }),
    labelStyle: lbls.length
      ? [getComputedStyle(lbls[0]).fontSize, getComputedStyle(lbls[0]).fontWeight]
      : null,
    // Chaque étiquette est centrée sur sa ligne
    aligned: lbls.every((l, i) => {
      const a = r(l);
      const b = r(lanes[i]);
      return b && Math.abs(a.top + a.height / 2 - (b.top + b.height / 2)) <= 1;
    }),
    heights: lanes.map((l) => Math.round(r(l).height)),
    scaleAbove: !!scale && scale.bottom <= r(lanes[0]).top,
    ticks: [...tracks.querySelectorAll('.vd-scale span')].map((s) => s.textContent),
    headSpans: !!head && head.top <= r(lanes[0]).top && head.bottom >= last.bottom,
    bars: bars.length,
    barW: bars.length ? Number(bars[0].getAttribute('width')) : 0,
    barStep: bars.length > 1 ? Number(bars[1].getAttribute('x')) - Number(bars[0].getAttribute('x')) : 0,
    played: bars.filter((b) => b.classList.contains('is-played')).length,
    playedFill: bars.find((b) => b.classList.contains('is-played'))
      ? getComputedStyle(bars.find((b) => b.classList.contains('is-played'))).fill
      : null,
    restFill: bars.length ? getComputedStyle(bars[bars.length - 1]).fill : null,
    primary: (() => {
      const s = document.createElement('span');
      s.style.color = 'var(--fd-color-primary)';
      document.body.append(s);
      const c = getComputedStyle(s).color;
      s.remove();
      return c;
    })(),
    subtle: (() => {
      const s = document.createElement('span');
      s.style.color = 'var(--fd-color-text-subtle)';
      document.body.append(s);
      const c = getComputedStyle(s).color;
      s.remove();
      return c;
    })(),
    webcam: tracks.querySelectorAll('.vd-lbl--webcam').length,
    keysShown: !!document.querySelector('.vd-keys'),
  };
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (state, width = 1280, height = 800) => {
    const ctx = await themedContext(b, { viewport: { width, height }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, state);
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.locator('.vd-stage video').waitFor();
    return { p, ctx };
  };

  // ===== Vidéo avec son, sans sous-titre =====
  {
    const { p, ctx } = await open(withVideo(seed()));
    await p.waitForSelector('.vd-wave rect', { timeout: 15000 });
    let m = await p.evaluate(measure);
    ok(m.labelCol === 112, `colonne d'étiquettes de 112 px (${m.labelCol})`);
    ok(m.labels.join('|') === 'Pauses|Son|Sous-titres', `3 étiquettes visibles (${m.labels.join(', ')})`);
    ok(
      JSON.stringify(m.labelIcons) ===
        JSON.stringify([
          ['lucide-milestone', 14],
          ['lucide-audio-lines', 14],
          ['lucide-captions', 14],
        ]),
      `icônes Lucide de 14 px (${JSON.stringify(m.labelIcons)})`,
    );
    ok(
      m.labelStyle?.[0] === '12px' && m.labelStyle?.[1] === '500',
      `étiquettes en 12 px graisse 500 (${m.labelStyle})`,
    );
    ok(m.aligned, 'chaque étiquette en face de sa ligne');
    ok(m.heights.join('/') === '32/40/28', `hauteurs des lignes 32/40/28 px (${m.heights.join('/')})`);
    ok(
      m.scaleAbove &&
        m.ticks.join(' ') === '00:00 00:03 00:06 00:09 00:12' &&
        new Set(m.ticks).size === m.ticks.length,
      `règle des temps en haut, libellés uniques (${m.ticks.join(' ')})`,
    );
    ok(m.headSpans, 'la tête de lecture traverse toutes les lignes');
    ok(m.webcam === 0, 'pas de ligne Webcam sans webcam');
    ok(m.bars >= 50, `forme d'onde : ${m.bars} barres sur 12 s (50 au moins)`);
    ok(m.barW === 2 && m.barStep === 3, `barres de 2 px, écart de 1 px (${m.barW}, pas de ${m.barStep})`);
    ok(m.restFill === m.subtle, `partie non jouée en text-subtle (${m.restFill})`);
    ok(
      !!(await p.getByRole('img', { name: 'Piste son de 00:12' }).count()),
      'ligne Son nommée « Piste son de 00:12 »',
    );

    // Partie jouée en couleur principale : la tête de lecture à 6 s
    const tracks = p.getByRole('group', { name: 'Pistes du montage' });
    await tracks.focus();
    await p.keyboard.press('Shift+ArrowRight');
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(300);
    m = await p.evaluate(measure);
    ok(
      m.played > 0 && Math.abs(m.played / m.bars - 0.5) < 0.03 && m.playedFill === m.primary,
      `partie jouée en couleur principale (${m.played}/${m.bars} barres à 00:06)`,
    );

    // Ligne Pauses : rien n'a changé (une pause, sa pastille et son titre)
    ok((await p.locator('.vd-track .vd-pin').count()) === 1, 'ligne Pauses : la pastille de la pause');
    ok(
      norm(await p.locator('.vd-track .vd-seg').first().innerText()) === 'Ouvrez la fiche',
      'ligne Pauses : titre',
    );

    // Sous-titres vides : « Aucun sous-titre · Générer »
    const sub = p.locator('.vd-subtrack');
    ok(norm(await sub.innerText()) === 'Aucun sous-titre · Générer', `« ${norm(await sub.innerText())} »`);

    // Raccourcis derrière le bouton, plus de ligne de texte sous la frise
    ok(!m.keysShown, 'raccourcis masqués par défaut');
    const keysBtn = p.getByRole('button', { name: 'Raccourcis' });
    ok((await keysBtn.getAttribute('aria-expanded')) === 'false', 'bouton « Raccourcis » (aria-expanded)');
    const desc = await tracks.evaluate(
      (el) => document.getElementById(el.getAttribute('aria-describedby'))?.textContent,
    );
    ok(/Flèches/.test(desc || ''), 'les raccourcis restent annoncés avec les pistes (aria-describedby)');
    if (SHOTS) await p.locator('.vd-tl').screenshot({ path: path.join(SHOTS, `frise-1280${sfx}.png`) });
    // Dette VIDEO-ZOOM-01 §3 : la liste s'ouvre dans un popover (portail), la frise ne bouge pas
    const tracksTop = async () => Math.round((await tracks.boundingBox()).y);
    const before = await tracksTop();
    await keysBtn.click();
    const pop = p.locator('.vd-keys');
    await pop.waitFor();
    await p.waitForTimeout(250);
    const look = await pop.evaluate((el) => ({
      portal: !el.closest('.vd-tl'),
      role: el.getAttribute('role'),
      pop: el.classList.contains('fd-pop'),
      id: el.id,
    }));
    ok(
      (await keysBtn.getAttribute('aria-expanded')) === 'true' &&
        /Flèches : ±1 s/.test(norm(await pop.innerText())) &&
        look.portal &&
        look.pop &&
        look.role === 'dialog' &&
        look.id === (await keysBtn.getAttribute('aria-controls')),
      `Raccourcis : la liste s’affiche dans un popover relié au bouton (${JSON.stringify(look)})`,
    );
    const after = await tracksTop();
    const pb = await pop.boundingBox();
    const bb = await keysBtn.boundingBox();
    ok(
      after === before && pb.y >= bb.y + bb.height && pb.x + pb.width <= bb.x + bb.width + 1,
      `Raccourcis : la frise ne bouge pas (${before} → ${after}), popover sous le bouton, calé à sa droite`,
    );
    if (SHOTS) {
      const tl = await p.locator('.vd-tl').boundingBox();
      await p.screenshot({
        path: path.join(SHOTS, `frise-raccourcis-1280${sfx}.png`),
        clip: {
          x: tl.x,
          y: tl.y,
          width: tl.width,
          height: Math.max(tl.height, pb.y + pb.height + 16 - tl.y),
        },
      });
    }
    await p.keyboard.press('Escape');
    await pop.waitFor({ state: 'detached' });
    ok(
      (await keysBtn.getAttribute('aria-expanded')) === 'false' &&
        (await p.evaluate(() => document.activeElement?.classList.contains('vd-keys-btn'))),
      'Raccourcis : Échap ferme, le focus revient au bouton',
    );
    await keysBtn.click();
    await pop.waitFor();
    await p.mouse.click(5, 5);
    await pop.waitFor({ state: 'detached' });
    ok((await keysBtn.getAttribute('aria-expanded')) === 'false', 'Raccourcis : un clic dehors ferme');

    // « Générer » ouvre le panneau Étape sur la transcription automatique
    await p.getByRole('button', { name: 'Générer', exact: true }).click();
    await p.locator('.vd-ai').waitFor({ timeout: 5000 });
    await p.waitForTimeout(300);
    const focused = await p.evaluate(() => !!document.activeElement?.closest('.vd-ai'));
    ok(focused, 'Générer : le panneau Étape s’ouvre, la transcription automatique a le focus');
    await ctx.close();
  }

  // ===== Sous-titres : pastilles sur leur durée ; clic = les modifier =====
  {
    const caps = [
      { from: 500, to: 3000, text: 'Ouvrez la fiche du client.' },
      { from: 6000, to: 9000, text: 'Enregistrez.' },
    ];
    const { p, ctx } = await open(withVideo(seed(), { captions: caps }), 1920, 1100);
    await p.waitForSelector('.vd-wave rect', { timeout: 15000 });
    const pills = p.locator('.vd-subtrack .vd-subblock');
    ok((await pills.count()) === 2, 'sous-titres en pastilles');
    const geo = await p.evaluate(() => {
      const lane = document.querySelector('.vd-subtrack').getBoundingClientRect();
      const b = document.querySelectorAll('.vd-subtrack .vd-subblock')[1].getBoundingClientRect();
      return { from: (b.left - lane.left) / lane.width, to: (b.right - lane.left) / lane.width };
    });
    ok(
      Math.abs(geo.from - 0.5) < 0.01 && Math.abs(geo.to - 0.75) < 0.01,
      `pastille sur sa durée (${geo.from.toFixed(3)} → ${geo.to.toFixed(3)})`,
    );
    if (SHOTS)
      await p.locator('.vd-tl').screenshot({ path: path.join(SHOTS, `frise-sous-titres-1920${sfx}.png`) });
    // Lignes Pauses et Sous-titres : des groupes nommés, leurs boutons lus par leur nom (dette du 26/12)
    const pauses = p.getByRole('group', {
      name: /^Piste vidéo de 00:12 : 1 segments?, .*pauses-étapes : 00:03$/,
    });
    const textes = p.getByRole('group', { name: /^Piste des sous-titres : 2 sous-titres$/ });
    ok(
      (await pauses.getByRole('button', { name: 'Pause-étape 1 · 00:03', exact: true }).count()) === 1,
      'ligne Pauses : un groupe, la pastille lue « Pause-étape 1 · 00:03 »',
    );
    const lus = (await textes.getByRole('button').allInnerTexts()).map(norm).join('|');
    ok(
      lus === 'Ouvrez la fiche du client.|Enregistrez.',
      `ligne Sous-titres : un groupe, chaque sous-titre lu (${lus})`,
    );
    const axe = await new AxeBuilder({ page: p }).include('.vd-tl').analyze();
    ok(
      !axe.violations.length,
      `frise entière : axe à 0 (${axe.violations.map((v) => `${v.id} ${v.nodes[0].target}`)})`,
    );
    // Au clavier, rien de plus sur le chemin : après les pistes, Tab ne s'arrête sur aucune pastille
    const pistes = p.getByRole('group', { name: 'Pistes du montage' });
    await pistes.focus();
    await p.keyboard.press('Tab');
    ok(
      await p.evaluate(() => !document.activeElement?.closest('.vd-track, .vd-subtrack')),
      'clavier : Tab quitte les pistes sans s’arrêter sur les pastilles',
    );
    await pills.first().click();
    const dlg = p.getByRole('dialog', { name: /sous-titres/i });
    await dlg.waitFor({ timeout: 5000 });
    ok(true, 'clic sur un sous-titre : la fenêtre « Modifier les sous-titres » s’ouvre');
    await ctx.close();
  }

  // ===== §2 : bouton Son de l'éditeur (activé par défaut, gardé par personne), ligne Son « Muet » =====
  {
    const { p, ctx } = await open(withVideo(seed()));
    await p.waitForSelector('.vd-wave rect', { timeout: 15000 });
    const btn = p.getByRole('button', { name: 'Son', exact: true });
    const state = () =>
      p.evaluate(() => {
        const svg = document.querySelector('.vd-wave svg');
        return {
          videoMuted: document.querySelector('.vd-stage video').muted,
          laneMuted: document.querySelector('.vd-wave').classList.contains('is-muted'),
          opacity: svg ? getComputedStyle(svg).opacity : null,
          label: document.querySelector('.vd-lbl--sound .vd-lbl__muted')?.textContent ?? null,
          labelCss: (() => {
            const e = document.querySelector('.vd-lbl--sound .vd-lbl__muted');
            const svg = e?.querySelector('svg');
            return e
              ? [
                  getComputedStyle(e).fontSize,
                  svg && [...svg.classList].includes('lucide-volume-x')
                    ? svg.getBoundingClientRect().width
                    : 0,
                ]
              : null;
          })(),
          inWave: !!document.querySelector('.vd-wave .vd-muted, .vd-wave .vd-lbl__muted'),
          icon: [...document.querySelector('.vd-sound svg').classList].find((c) => /^lucide-volume/.test(c)),
          tip: document.querySelector('.vd-sound').getAttribute('data-tip'),
          after: document.querySelector('.vd-sound').previousElementSibling?.textContent.trim(),
        };
      });
    let s0 = await state();
    ok(
      (await btn.getAttribute('aria-pressed')) === 'true' && !s0.videoMuted && s0.icon === 'lucide-volume2',
      `Son activé par défaut (aria-pressed, vidéo non muette, ${s0.icon}, infobulle « ${s0.tip} »)`,
    );
    ok(s0.after === 'Lire', `bouton Son juste après « Lire » (${s0.after})`);
    await btn.click();
    s0 = await state();
    ok(
      (await btn.getAttribute('aria-pressed')) === 'false' &&
        s0.videoMuted &&
        s0.icon === 'lucide-volume-x' &&
        s0.tip === 'Activer le son',
      'Couper le son : aria-pressed faux, vidéo muette, icône volume-x',
    );
    ok(
      s0.laneMuted &&
        s0.opacity === '0.4' &&
        !s0.inWave &&
        s0.label === 'Muet' &&
        s0.labelCss?.[0] === '11px' &&
        Math.round(s0.labelCss?.[1]) === 12,
      `onde entière à 40 %, « Muet » sous « Son » en 11 px avec volume-x de 12 px (${s0.opacity}, ${JSON.stringify(s0.labelCss)})`,
    );
    if (SHOTS) await p.locator('.vd-tl').screenshot({ path: path.join(SHOTS, `frise-muet-1280${sfx}.png`) });
    await p.reload();
    await p.waitForSelector('.vd-wave rect', { timeout: 15000 });
    ok(
      (await p.getByRole('button', { name: 'Son', exact: true }).getAttribute('aria-pressed')) === 'false',
      'choix gardé après rechargement',
    );
    await ctx.close();
  }

  // ===== Vidéo sans son ni pause : « Aucun son enregistré », « Aucune pause · P pour en ajouter » =====
  {
    const state = withVideo(seed());
    state.tables.steps.find((s) => s.id === 'vid-1').video.pauses = [];
    const ctx = await themedContext(b, { viewport: { width: 1280, height: 800 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, state);
    const mute = fs.readFileSync(path.join(__dirname, 'fixture-video-muette.webm'));
    // Le stockage sert ici une vidéo sans piste son (enregistré après le faux Supabase : il passe en premier)
    await p.route(/\/storage\/v1\/object\/sign\/videos\//, (r) =>
      r.fulfill({
        status: 200,
        contentType: 'video/webm',
        headers: { 'access-control-allow-origin': '*' },
        body: mute,
      }),
    );
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.locator('.vd-stage video').waitFor();
    await p.waitForFunction(
      () => /Aucun son enregistré/.test(document.querySelector('.vd-wave')?.textContent || ''),
      null,
      {
        timeout: 15000,
      },
    );
    ok(
      (await p.locator('.vd-wave rect').count()) === 0,
      'sans son : « Aucun son enregistré », pas de barres',
    );
    const empty = norm(await p.locator('.vd-track .vd-empty').innerText());
    ok(empty === 'Aucune pause · P pour en ajouter', `sans pause : « ${empty} »`);
    const bg = await p.evaluate(() => ({
      segs: document.querySelectorAll('.vd-track .vd-seg').length,
      pauses: getComputedStyle(document.querySelector('.vd-track')).backgroundColor,
      sound: getComputedStyle(document.querySelector('.vd-wave')).backgroundColor,
    }));
    ok(
      bg.segs === 0 && bg.pauses === bg.sound,
      `sans pause : fond neutre des lignes vides, pas de barre rose (${bg.segs} segment, ${bg.pauses})`,
    );
    if (SHOTS)
      await p.locator('.vd-tl').screenshot({ path: path.join(SHOTS, `frise-sans-son-1280${sfx}.png`) });
    await ctx.close();
  }

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
