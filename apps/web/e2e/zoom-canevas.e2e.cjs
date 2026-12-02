/**
 * VIDEO-ZOOM-01 §5 : zoom du canevas de l'éditeur. Ajuster sans plafond (plus de 980 px à 1 920 px), 100 % =
 * taille réelle de la capture, 7 niveaux, raccourcis Ctrl + / − / 0 / 1, Ctrl + molette centrée sur le pointeur,
 * défilement quand la capture dépasse, nom et annonce accessibles. Tout le contenu de la capture suit le zoom
 * (image, cible du hotspot, page HTML) : rapport 2 ± 0,02 entre 200 % et 100 %, aucune bande vide en Ajuster ;
 * la bulle garde sa taille. Faux Supabase, données fictives.
 * Usage : [SHOTS_DIR=…] node e2e/zoom-canevas.e2e.cjs
 */
const path = require('path');
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');

const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const norm = (s) => (s || '').replace(/[\u00a0\u202f]/g, ' ').trim();

/** Largeur du cadre, largeur réelle de la capture, débordement de la zone. */
function measure() {
  const stage = document.querySelector('.stage-inner');
  const frame = stage.querySelector(':scope > .frame');
  const img = frame.querySelector('.shot img');
  return {
    frame: Math.round(frame.getBoundingClientRect().width),
    shot: Math.round(frame.querySelector('.shot').getBoundingClientRect().width),
    natural: img ? img.naturalWidth : 0,
    overflowX: stage.scrollWidth > stage.clientWidth,
    stageW: stage.clientWidth,
    // Contenu de la capture : image affichée, cible du hotspot, bulle
    img: img ? img.getBoundingClientRect().width : 0,
    target: frame.querySelector('.canvas-hotspot')?.getBoundingClientRect().width ?? 0,
    tip: frame.querySelector('.canvas-tip')?.getBoundingClientRect().width ?? 0,
  };
}

/** Étape HTML : largeur de la page affichée (iframe mise à l'échelle) et de la zone qui la contient. */
function measureHtml() {
  const shot = document.querySelector('.stage-inner > .frame .shot');
  const stage = shot.querySelector('.html-stage');
  return {
    shot: shot.getBoundingClientRect().width,
    stage: stage.getBoundingClientRect().width,
    page: stage.querySelector('iframe').getBoundingClientRect().width,
  };
}
const near2 = (a, b) => b > 0 && Math.abs(a / b - 2) <= 0.02;

const HTML_STEP = '0b5c1f0e-0000-4000-8000-0000000000e1';
/** Ajoute une étape HTML fictive (fenêtre capturée de 1 280 px) en tête de la démo. */
function withHtmlStep(state) {
  const base = state.tables.steps.find((s) => s.demo_id === DEMO);
  const ws = state.tables.workspaces[0].id;
  const path = `${ws}/${DEMO}/${HTML_STEP}.html`;
  state.htmlPages = {
    [path]:
      '<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font:16px system-ui}' +
      'h1{margin:24px;width:400px}</style></head><body><h1 id="t">Tableau de bord</h1></body></html>',
  };
  state.tables.steps.unshift({
    ...base,
    id: HTML_STEP,
    position: -1,
    kind: 'html',
    title: 'Tableau de bord',
    image_path: null,
    html_path: path,
    html_ops: [],
    html_meta: { title: 'Tableau de bord', url: 'https://app.acme.example/', viewport: { w: 1280, h: 720 } },
  });
  state.tables.steps.sort((a, b) => a.position - b.position);
  return state;
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (width, height = 1000, state = seed(), html = false) => {
    const ctx = await b.newContext({ viewport: { width, height }, locale: 'fr-FR' });
    // Sans animation pour mesurer tout de suite après un changement de niveau
    await ctx.addInitScript(() => {
      const st = document.createElement('style');
      st.textContent = '.frame{transition:none!important}';
      document.addEventListener('DOMContentLoaded', () => document.head.append(st));
    });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, state);
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    if (html) await p.frameLocator('.html-stage iframe').locator('h1').waitFor();
    else {
      await p.waitForSelector('.canvas-frame img');
      await p.waitForFunction(() => document.querySelector('.shot img')?.naturalWidth > 0);
    }
    await p.waitForTimeout(300);
    return { p, ctx };
  };
  const menuButton = (p) => p.getByRole('button', { name: /^Zoom\s:/ });

  // ===== 1 920 px : Ajuster sans plafond =====
  {
    const { p, ctx } = await open(1920, 1200);
    const m = await p.evaluate(measure);
    ok(m.frame > 980, `Ajuster à 1 920 px : cadre de ${m.frame} px (plus de 980)`);
    ok(
      Math.abs(m.img - m.shot) <= 1,
      `Ajuster : la capture remplit le cadre, aucune bande vide (image ${Math.round(m.img)} / ${m.shot} px)`,
    );
    const name =
      norm(
        await menuButton(p)
          .getAttribute('aria-label')
          .catch(() => null),
      ) || norm(await menuButton(p).innerText());
    const pct = Math.round((m.shot / m.natural) * 100);
    ok(
      new RegExp(`^Zoom : Ajuster, ${pct} %$`).test(
        norm(
          await menuButton(p).evaluate((el) => {
            const sr = el.querySelector('.sr-only');
            return sr ? sr.textContent : el.textContent;
          }),
        ),
      ),
      `bouton nommé « Zoom : Ajuster, ${pct} % » (${name})`,
    );
    ok(
      norm(await menuButton(p).locator('[aria-hidden="true"]').first().innerText()) === `Ajuster · ${pct} %`,
      `texte visible « Ajuster · ${pct} % »`,
    );
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'zoom-ajuster-1920.png') });

    // 7 entrées : Ajuster, 50, 75, 100, 125, 150, 200 %
    await menuButton(p).click();
    const items = (await p.getByRole('menuitemradio').allInnerTexts()).map(norm);
    ok(items.join('|') === 'Ajuster|50 %|75 %|100 %|125 %|150 %|200 %', `7 niveaux (${items.join(', ')})`);
    ok(
      (await p.getByRole('menuitemradio', { name: 'Ajuster' }).getAttribute('aria-checked')) === 'true',
      'Ajuster coché',
    );
    await p.getByRole('menuitemradio', { name: '100\u00a0%' }).click();
    await p.waitForTimeout(200);
    const m100 = await p.evaluate(measure);
    ok(Math.abs(m100.shot - m100.natural) <= 1, `100 % = taille réelle (${m100.shot} / ${m100.natural} px)`);
    // Tout le contenu suit le zoom : 200 % = 2 × 100 % (image et cible du hotspot) ; la bulle garde sa taille
    await menuButton(p).click();
    await p.getByRole('menuitemradio', { name: '200\u00a0%' }).click();
    await p.waitForTimeout(250);
    const m200 = await p.evaluate(measure);
    ok(
      near2(m200.img, m100.img) && near2(m200.target, m100.target),
      `200 % / 100 % : image ${(m200.img / m100.img).toFixed(3)}, cible du hotspot ${(m200.target / m100.target).toFixed(3)} (2 ± 0,02)`,
    );
    ok(
      Math.abs(m200.tip - m100.tip) <= 1,
      `la bulle garde sa taille (${Math.round(m100.tip)} → ${Math.round(m200.tip)} px)`,
    );
    await menuButton(p).click();
    await p.getByRole('menuitemradio', { name: '100\u00a0%' }).click();
    await p.waitForTimeout(250);
    await p.waitForTimeout(400);
    ok(
      (await p.locator('.cz [role="status"]').innerText()).replace(/\s+/g, ' ').includes('Zoom 100'),
      'changement annoncé (« Zoom 100 % »)',
    );

    // Clavier : Ctrl + « + », Ctrl + « − », Ctrl + 0, Ctrl + 1
    await p
      .locator('body')
      .click({ position: { x: 5, y: 5 } })
      .catch(() => {});
    await p.keyboard.press('Control+Equal');
    await p.waitForTimeout(200);
    let k = await p.evaluate(measure);
    ok(
      Math.round((k.shot / k.natural) * 100) === 125,
      `Ctrl + : 125 % (${Math.round((k.shot / k.natural) * 100)} %)`,
    );
    await p.keyboard.press('Control+Minus');
    await p.waitForTimeout(200);
    k = await p.evaluate(measure);
    ok(Math.round((k.shot / k.natural) * 100) === 100, 'Ctrl − : 100 %');
    await p.keyboard.press('Control+0');
    await p.waitForTimeout(200);
    ok((await p.evaluate(measure)).frame === m.frame, 'Ctrl 0 : Ajuster');
    await p.keyboard.press('Control+1');
    await p.waitForTimeout(200);
    k = await p.evaluate(measure);
    ok(Math.abs(k.shot - k.natural) <= 1, 'Ctrl 1 : 100 %');

    // Boutons − et + de 28 px
    const btns = await p
      .locator('.cz-btn')
      .evaluateAll((els) => els.map((e) => [e.offsetWidth, e.offsetHeight]));
    ok(
      btns.length === 2 && btns.every(([w, h]) => w === 28 && h === 28),
      `− et + de 28 px (${JSON.stringify(btns)})`,
    );
    // Les raccourcis du zoom sont dans la liste des raccourcis (« ? »)
    await p
      .locator('body')
      .click({ position: { x: 5, y: 5 } })
      .catch(() => {});
    await p.keyboard.press('?');
    const keys = p.getByRole('dialog', { name: /Raccourcis/ });
    await keys.waitFor();
    const txt = norm(await keys.innerText());
    ok(
      [
        'Zoom du canevas : avant ou arrière',
        'Ajuster la capture à la zone',
        'Taille réelle (100 %)',
        'Zoom centré sur le pointeur',
        'Se déplacer dans la capture agrandie',
      ].every((x) => txt.includes(x)),
      'liste des raccourcis : zoom du canevas',
    );
    await p.keyboard.press('Escape');
    await ctx.close();
  }

  // ===== 1 280 px : 200 % déborde, défilement ; molette centrée sur le pointeur =====
  {
    const { p, ctx } = await open(1280, 800);
    await menuButton(p).click();
    await p.getByRole('menuitemradio', { name: '200\u00a0%' }).click();
    await p.waitForTimeout(250);
    const m = await p.evaluate(measure);
    ok(m.overflowX, `200 % : la capture dépasse, la zone défile (${m.shot} px dans ${m.stageW})`);
    // Le bord gauche reste atteignable
    const left = await p.evaluate(() => {
      const st = document.querySelector('.stage-inner');
      st.scrollLeft = 0;
      return Math.round(
        st.querySelector(':scope > .frame').getBoundingClientRect().left - st.getBoundingClientRect().left,
      );
    });
    ok(left >= 0, `200 % : bord gauche atteignable (${left} px)`);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'zoom-200-1280.png') });

    // Retour à 100 %, puis Ctrl + molette sur un point de la capture : ce point reste sous le pointeur
    await p.keyboard.press('Control+1');
    await p.waitForTimeout(250);
    // Un point visible de la capture : le centre de la zone (la capture la dépasse à 100 %)
    const box = await p.locator('.stage-inner > .frame .shot').boundingBox();
    const zone = await p.locator('.stage-inner').boundingBox();
    const x = Math.round(zone.x + zone.width / 2);
    const y = Math.round(Math.max(box.y, zone.y) + 120);
    const before = { fx: (x - box.x) / box.width, fy: (y - box.y) / box.height };
    await p.mouse.move(x, y);
    await p.keyboard.down('Control');
    await p.mouse.wheel(0, -100);
    await p.keyboard.up('Control');
    await p.waitForTimeout(300);
    const after = await p.locator('.stage-inner > .frame .shot').boundingBox();
    const k = await p.evaluate(measure);
    ok(
      Math.round((k.shot / k.natural) * 100) === 110,
      `Ctrl + molette : + 10 % (${Math.round((k.shot / k.natural) * 100)} %)`,
    );
    const fx = (x - after.x) / after.width;
    const fy = (y - after.y) / after.height;
    ok(
      Math.abs(fx - before.fx) < 0.02 && Math.abs(fy - before.fy) < 0.02,
      `molette centrée sur le pointeur (${fx.toFixed(3)}/${before.fx.toFixed(3)}, ${fy.toFixed(3)}/${before.fy.toFixed(3)})`,
    );

    // Le niveau reste quand on change d'étape
    await p.locator('.step:not(.step--form)').nth(1).click();
    await p.waitForTimeout(300);
    ok(/110 %/.test(norm(await menuButton(p).innerText())), 'le niveau reste en changeant d’étape');
    await ctx.close();
  }

  // ===== Étape HTML, 1 920 px : la page suit le zoom =====
  {
    const { p, ctx } = await open(1920, 1200, withHtmlStep(seed()), true);
    const fit = await p.evaluate(measureHtml);
    ok(
      Math.abs(fit.page - fit.stage) <= 1 && Math.abs(fit.stage - fit.shot) <= 1,
      `HTML, Ajuster : la page remplit le cadre, aucune bande vide (page ${Math.round(fit.page)} / ${Math.round(fit.stage)} px)`,
    );
    const h1 = () => p.frameLocator('.html-stage iframe').locator('h1').boundingBox();
    await p.keyboard.press('Control+1');
    await p.waitForTimeout(300);
    const at100 = await p.evaluate(measureHtml);
    const t100 = await h1();
    ok(
      Math.abs(at100.page - 1280) <= 1,
      `HTML, 100 % = fenêtre capturée (${Math.round(at100.page)} / 1280 px)`,
    );
    await menuButton(p).click();
    await p.getByRole('menuitemradio', { name: '200\u00a0%' }).click();
    await p.waitForTimeout(300);
    const t200 = await h1();
    ok(
      !!t100 && !!t200 && near2(t200.width, t100.width) && near2(t200.height, t100.height),
      `HTML, 200 % / 100 % : titre de la page ${t100 && t200 ? (t200.width / t100.width).toFixed(3) : '?'} (2 ± 0,02)`,
    );
    await ctx.close();
  }

  // Script du harnais injecté dans la page HTML isolée (sandbox) : sans objet
  const real = errors.filter((e) => !/allow-same-origin/.test(e));
  ok(!real.length, `aucune erreur de page (${real.join(' | ')})`);
  await b.close();
})();
