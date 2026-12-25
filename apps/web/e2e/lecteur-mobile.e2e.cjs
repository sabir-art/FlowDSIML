/**
 * Lecteur sur téléphone (passage UX du 25/12/2026).
 *  - LM-01 : en paysage, la bulle reste entière dans la scène et ne couvre pas l'élément montré.
 * Serveur attendu : lecteur sur 5174 (e2e/README.md). Relance locale : SHOTS_DIR=dossier, THEME=dark.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const base = require('./player-maquette.cjs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

/** Élément montré au milieu, puis dans chaque coin ; un texte sur deux est trop long pour tenir. */
const POINTS = [
  [0.46, 0.47],
  [0.05, 0.1],
  [0.95, 0.95],
  [0.05, 0.9],
  [0.95, 0.08],
  [0.3, 0.25],
];
const LONG =
  'Un texte bien plus long pour cette étape : il explique ce que fait le bouton, pourquoi il compte et ce qui se passe ensuite, sur plusieurs lignes.';
const manifest = {
  ...base,
  forms: [],
  steps: base.steps.map((s, i) => ({
    ...s,
    gateFormId: undefined,
    hotspots: s.hotspots.map((h) => ({
      ...h,
      x: POINTS[i][0] - 0.02,
      y: POINTS[i][1] - 0.02,
      body: i % 2 ? LONG : h.body,
    })),
  })),
};

async function ouvre(b, width, height) {
  const p = await b.newPage({
    viewport: { width, height },
    colorScheme: process.env.THEME === 'dark' ? 'dark' : 'light',
    reducedMotion: 'reduce',
  });
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  const json = (body) => ({ contentType: 'application/json', headers, body: JSON.stringify(body) });
  await p.route('**/functions/v1/open-demo', (r) => r.fulfill(json({ status: 'ok', manifest })));
  await p.route('**/rest/v1/rpc/**', (r) => r.fulfill(json('ok')));
  await p.route('**/functions/v1/track', (r) => r.fulfill(json({})));
  await p.route('**/assets/a.webp', (r) =>
    r.fulfill({ contentType: 'image/png', body: fs.readFileSync(path.join(__dirname, 'fixture.png')) }),
  );
  await p.goto(`${PLAYER}/#/d/${manifest.demoId}`);
  await p.waitForSelector('.p-stage');
  return p;
}
const photo = async (p, nom) =>
  process.env.SHOTS_DIR && p.screenshot({ path: path.join(process.env.SHOTS_DIR, `${nom}.png`) });

/** Boîtes utiles de l'étape affichée, une fois la mise en page stable. */
async function mesure(p, n) {
  await p.waitForFunction(
    (t) => document.querySelector('.p-tip .p-tip-count, .p-sheet .p-tip-count')?.textContent.trim() === t,
    `${n} / 6`,
  );
  await p.waitForTimeout(300);
  return p.evaluate(() => {
    const r = (q) => {
      const b = document.querySelector(q)?.getBoundingClientRect();
      return b && { l: b.left, t: b.top, r: b.right, b: b.bottom };
    };
    const btn = document.querySelector('.p-tip .p-btn-primary, .p-sheet .p-btn-primary');
    const b = btn.getBoundingClientRect();
    // Entier : chaque coin du bouton répond au clic (2 px de retrait pour l'arrondi, au milieu des côtés)
    const touche = [
      [b.left + 2, b.top + b.height / 2],
      [b.right - 2, b.top + b.height / 2],
      [b.left + b.width / 2, b.top + 2],
      [b.left + b.width / 2, b.bottom - 2],
    ].every(([x, y]) => btn.contains(document.elementFromPoint(x, y)));
    return {
      touche,
      scene: r('.p-stage'),
      bulle: r('.p-tip, .p-sheet'),
      point: r('.p-beacon-dot'),
      lien: r('.p-autozoom'),
      bandeau: !!document.querySelector('.p-tip-dock'),
    };
  });
}
const dedans = (a, b) => a.l >= b.l - 1 && a.t >= b.t - 1 && a.r <= b.r + 1 && a.b <= b.b + 1;
const croise = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
const suivant = (p) => p.locator('.p-tip .p-btn-primary, .p-sheet .p-btn-primary').click();

(async () => {
  const b = await chromium.launch();

  // ───────────────────────── LM-01 : paysage ─────────────────────────
  for (const [w, h] of [
    [844, 390],
    [667, 375],
  ]) {
    const p = await ouvre(b, w, h);
    for (let n = 1; n <= 6; n++) {
      const m = await mesure(p, n);
      ok(
        m.touche && dedans(m.bulle, m.scene),
        `LM-01 ${w} × ${h}, étape ${n} : bulle entière, bouton cliquable`,
      );
      ok(!croise(m.bulle, m.point), `LM-01 ${w} × ${h}, étape ${n} : l'élément montré reste visible`);
      if (m.bandeau)
        ok(
          m.bulle.b - m.bulle.t <= (m.scene.b - m.scene.t) * 0.4 + 1 &&
            Math.abs(m.bulle.r - m.bulle.l - (m.scene.r - m.scene.l)) <= 1,
          `LM-01 ${w} × ${h}, étape ${n} : bandeau pleine largeur, 40 % de la hauteur au plus`,
        );
      await photo(p, `paysage-${w}-${n}`);
      if (n === 2)
        ok(
          await p.locator('.p-tip-text').evaluate((el) => {
            el.scrollTop = 9999;
            return el.scrollTop > 0 && el.tabIndex === 0;
          }),
          `LM-01 ${w} × ${h} : le texte long défile dans le bandeau, au clavier aussi`,
        );
      if (n < 6) await suivant(p);
    }
    await p.close();
  }
  {
    const p = await ouvre(b, 1440, 900);
    const m = await mesure(p, 1);
    ok(
      !m.bandeau && (await p.locator('.p-tip.p-tip-bottom').count()) === 1,
      'LM-01 : sur grand écran, la bulle garde sa place sous l’élément',
    );
    await p.close();
  }

  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
