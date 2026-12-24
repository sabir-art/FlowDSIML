/**
 * r109 A3 (spec recette-r109/ameliorations.md, planche r109-lot-a) : le point de la cible est un anneau, et non
 * plus un disque plein qui cache le libellé. 16 px, trait de 2 px de la couleur de la pastille, centre
 * transparent, halo de 6 px à 22 % ; pulsation gardée (même durée) ; fixe si le mouvement est réduit. Même rendu
 * dans l'éditeur (canevas) et dans le lecteur public. Faux Supabase / manifeste fictif. THEME=dark.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { install, seed } = require('./fake-supabase.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';
const png = fs.readFileSync(path.join(__dirname, 'fixture.png'));
const manifest = require('./player-ux.manifest.cjs');

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  /** Rendu de l'anneau : taille, trait, fond, halo, animation, et la couleur du trait. */
  const ring = (page) =>
    page
      .locator('.p-beacon-dot')
      .first()
      .evaluate((e) => {
        const s = getComputedStyle(e);
        const r = e.getBoundingClientRect();
        return {
          w: Math.round(r.width),
          h: Math.round(r.height),
          border: `${s.borderTopWidth} ${s.borderTopStyle}`,
          color: s.borderTopColor,
          bg: s.backgroundColor,
          halo: s.boxShadow,
          anim: s.animationName,
          dur: s.animationDuration,
        };
      });
  const check = (where, m, reduced) => {
    ok(
      m.w === 16 && m.h === 16 && m.border === '2px solid',
      `${where} : anneau de 16 px, trait de 2 px (${JSON.stringify(m)})`,
    );
    ok(/rgba\(0, 0, 0, 0\)|transparent/.test(m.bg), `${where} : centre transparent (${m.bg})`);
    ok(/ 0px 0px 0px 6px/.test(` ${m.halo}`), `${where} : halo de 6 px (${m.halo})`);
    if (reduced) ok(m.anim === 'none', `${where} : mouvement réduit, anneau fixe (${m.anim})`);
    else ok(m.anim === 'p-pulse' && m.dur === '1.8s', `${where} : pulsation gardée (${m.anim} ${m.dur})`);
  };

  for (const reduced of [false, true]) {
    const tag = reduced ? ' (mouvement réduit)' : '';
    const ctx = await b.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: THEME,
      reducedMotion: reduced ? 'reduce' : 'no-preference',
    });
    await ctx.addInitScript((th) => localStorage.setItem('fd.theme', th), THEME);

    // ===== Éditeur : canevas de l'étape 1 (point « Créez une opportunité », animé) =====
    const ed = await ctx.newPage();
    ed.on('pageerror', (e) => errors.push(e.message));
    const s = seed();
    await install(ed, s);
    await ed.goto(`${APP}/#/demos/${s.tables.demos[0].id}/edit`);
    await ed.locator('.p-beacon-dot').first().waitFor();
    const e1 = await ring(ed);
    check(`éditeur${tag}`, e1, reduced);

    // ===== Lecteur public =====
    const pl = await ctx.newPage();
    pl.on('pageerror', (e) => errors.push(e.message));
    await pl.route('**/functions/v1/open-demo', (r) =>
      r.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ status: 'ok', manifest }),
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      }),
    );
    await pl.route('**/assets/a.webp', (r) => r.fulfill({ contentType: 'image/png', body: png }));
    await pl.route('**/functions/v1/track', (r) => r.fulfill({ status: 200, body: '{}' }));
    await pl.goto(`${PLAYER}/#/d/${manifest.demoId}`);
    await pl.locator('.p-beacon-dot').first().waitFor();
    const p1 = await ring(pl);
    check(`lecteur${tag}`, p1, reduced);
    if (!reduced)
      ok(
        e1.w === p1.w && e1.border === p1.border && e1.bg === p1.bg,
        'même rendu dans l’éditeur et dans le lecteur (taille, trait, centre)',
      );
    await ctx.close();
  }

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
