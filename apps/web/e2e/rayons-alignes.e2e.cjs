/**
 * RADIUS-01 §3, contrôle dynamique : sur 6 pages (Équipe, Général, Démos, éditeur, Analytics, lecteur), en clair
 * et en sombre, deux contrôles visibles de même hauteur (±2 px), posés sur la même ligne, ont le même rayon calculé.
 * « Même hauteur, même rayon » (docs/ux/specs/radius-01.md §1). Un contrôle sans fond ni bordure (bouton texte)
 * n'a pas de forme visible et n'est pas comparé ; la famille Rond (rayon ≥ moitié du côté) non plus.
 * Usage : serveurs lancés (e2e/README.md), puis node e2e/rayons-alignes.e2e.cjs
 */
const { chromium } = require('playwright');
const { APP_PAGES, PLAYER_PAGES, appPage, playerPage } = require('./a11y.e2e.cjs');

let failed = 0;
const ok = (cond, msg) => {
  if (!cond) failed++;
  console.log(`${cond ? 'ok' : 'NOT OK'} - ${msg}`);
};

const PAGES = [
  ...['Équipe', 'Général', 'Démos', 'Éditeur', 'Analytics'].map((n) => ({
    s: APP_PAGES.find((p) => p.name === n),
    open: appPage,
  })),
  { s: PLAYER_PAGES.find((p) => p.name === 'Lecteur · démo'), open: playerPage },
];

/** Dans la page : paires de contrôles alignés, de même hauteur, dont les rayons diffèrent. */
function mismatches() {
  const SEL =
    "button, input:not([type='checkbox']):not([type='radio']):not([type='range']):not([type='hidden']), select, textarea, a.fd-btn, a.btn, [role='tab'], [role='button']";
  const name = (e) =>
    `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''}` +
    ` « ${(e.getAttribute('aria-label') || e.textContent || e.getAttribute('placeholder') || '').trim().slice(0, 30)} »`;
  const shown = (e, r, cs) =>
    r.width > 0 &&
    r.height > 0 &&
    cs.visibility !== 'hidden' &&
    Number(cs.opacity) > 0 &&
    r.bottom > 0 &&
    r.top < innerHeight &&
    !e.closest('[inert], [aria-hidden="true"]');
  const shaped = (cs) =>
    parseFloat(cs.borderTopWidth) > 0 || !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor);
  const items = [];
  for (const e of document.querySelectorAll(SEL)) {
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    if (!shown(e, r, cs) || !shaped(cs)) continue;
    const radius = parseFloat(cs.borderTopLeftRadius) || 0;
    if (radius >= Math.min(r.width, r.height) / 2 - 0.5) continue; // famille Rond
    items.push({ e, r, radius });
  }
  const out = [];
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
      const sameLine = Math.abs(a.r.top + a.r.height / 2 - (b.r.top + b.r.height / 2)) <= 2;
      const sameHeight = Math.abs(a.r.height - b.r.height) <= 2;
      if (sameLine && sameHeight && Math.abs(a.radius - b.radius) > 0.5)
        out.push(
          `${name(a.e)} ${a.radius}px / ${name(b.e)} ${b.radius}px (hauteur ${Math.round(a.r.height)} px)`,
        );
    }
  return out;
}

(async () => {
  const b = await chromium.launch();
  for (const { s, open } of PAGES)
    for (const theme of ['light', 'dark']) {
      const bad = await open(b, s, theme, async (p) => {
        await p.waitForTimeout(400);
        return p.evaluate(mismatches);
      });
      ok(bad.length === 0, `${s.name} (${theme}) : contrôles alignés de même hauteur au même rayon`);
      for (const m of bad.slice(0, 8)) console.log(`    ${m}`);
    }
  await b.close();
  if (failed) process.exit(1);
})();
