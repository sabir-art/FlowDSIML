/**
 * VIDEO-ZOOM-01 §5 : zoom du canevas de l'éditeur. Ajuster sans plafond (plus de 980 px à 1 920 px), 100 % =
 * taille réelle de la capture, 7 niveaux, raccourcis Ctrl + / − / 0 / 1, Ctrl + molette centrée sur le pointeur,
 * défilement quand la capture dépasse, nom et annonce accessibles. Faux Supabase, données fictives.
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
  };
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (width, height = 1000) => {
    const ctx = await b.newContext({ viewport: { width, height }, locale: 'fr-FR' });
    // Sans animation pour mesurer tout de suite après un changement de niveau
    await ctx.addInitScript(() => {
      const st = document.createElement('style');
      st.textContent = '.frame{transition:none!important}';
      document.addEventListener('DOMContentLoaded', () => document.head.append(st));
    });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, seed());
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.waitForSelector('.canvas-frame img');
    await p.waitForFunction(() => document.querySelector('.shot img')?.naturalWidth > 0);
    await p.waitForTimeout(300);
    return { p, ctx };
  };
  const menuButton = (p) => p.getByRole('button', { name: /^Zoom\s:/ });

  // ===== 1 920 px : Ajuster sans plafond =====
  {
    const { p, ctx } = await open(1920, 1200);
    const m = await p.evaluate(measure);
    ok(m.frame > 980, `Ajuster à 1 920 px : cadre de ${m.frame} px (plus de 980)`);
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

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
