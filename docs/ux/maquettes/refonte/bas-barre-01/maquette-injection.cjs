/* Maquette demandes 4 (bouton rapide clair/sombre) et 5 (carte du compte = bouton du menu). Données fictives. */
const E = process.env.WEB_DIR || './apps/web/'; // dossier apps/web
const { chromium } = require(E + 'node_modules/playwright');
const { AxeBuilder } = require(E + 'node_modules/@axe-core/playwright');
const { install, seed } = require(E + 'e2e/fake-supabase.cjs');
const OUT = process.argv[2];
const APP = 'http://localhost:5173';
const MOON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
const CSS = `
.xth .xth__sw{margin-left:auto;width:28px;height:16px;border-radius:999px;background:var(--fd-color-border-strong);position:relative;flex:none;transition:none}
.xth .xth__sw::after{content:"";position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:var(--fd-color-surface)}
.xth[aria-checked=true] .xth__sw{background:var(--fd-color-primary)}
.xth[aria-checked=true] .xth__sw::after{left:14px;background:var(--fd-color-on-primary)}
.shell--rail .sidebar[data-expanded=false] .xth .xth__sw{display:none}
.shell--rail .sidebar[data-expanded=false] .xth[aria-checked=true]{background:var(--fd-color-nav-active)}
.user-block.xhover,.user-block.xfocus{position:relative}
.user-block.xhover>*,.user-block.xfocus>*{position:relative;z-index:1}
.user-block.xhover::before,.user-block.xfocus::before{content:"";position:absolute;inset:4px 0 0;border-radius:var(--fd-radius-control);background:var(--fd-color-nav-hover)}
.user-block.xfocus::before{background:none;box-shadow:inset 0 0 0 2px var(--fd-color-focus)}
.ed-xth[aria-pressed=true]{background:var(--fd-color-nav-active)}
`;
async function ctx(b, vp, th, rail) {
  const c = await b.newContext({ viewport: vp, locale: 'fr-FR', colorScheme: th, deviceScaleFactor: 2 });
  await c.addInitScript(([th, rail]) => { try { localStorage.setItem('fd.theme', th); localStorage.setItem('fd.locale', 'fr'); localStorage.setItem('fd.sidebar', rail ? 'rail' : 'pinned'); } catch {} }, [th, rail]);
  const p = await c.newPage();
  await install(p, seed());
  return p;
}
async function inject(p, th, state) {
  await p.evaluate(([css, MOON, th, state]) => {
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    const nav = document.querySelector('.fd-nav--utils');
    const bt = document.createElement('button');
    bt.type = 'button'; bt.className = 'fd-nav__item xth'; bt.setAttribute('role', 'switch');
    bt.setAttribute('aria-checked', th === 'dark' ? 'true' : 'false');
    if (document.querySelector('.shell--rail')) bt.setAttribute('data-tip', 'Thème sombre');
    bt.innerHTML = `${MOON}<span class="fd-nav__label">Thème sombre</span><span class="xth__sw" aria-hidden="true"></span>`;
    nav.append(bt);
    const ub = document.querySelector('.user-block');
    if (state) ub.classList.add(state);
  }, [CSS, MOON, th, state]);
}
(async () => {
  const b = await chromium.launch();
  const axe = [];
  for (const th of ['light', 'dark']) {
    // déplié 1440 : survol (clair) ou focus (sombre) de toute la carte du compte
    let p = await ctx(b, { width: 1440, height: 900 }, th, false);
    await p.goto(`${APP}/#/`); await p.waitForTimeout(2500);
    await inject(p, th, th === 'light' ? 'xhover' : 'xfocus');
    const r = await new AxeBuilder({ page: p }).include('.sidebar').analyze();
    axe.push(`${th} 1440: ${r.violations.map((v) => v.id + ':' + v.nodes.length).join(',') || 'vert'}`);
    await p.screenshot({ path: `${OUT}/bas-${th}-1440.png` });
    await p.screenshot({ path: `${OUT}/bas-${th}-detail.png`, clip: { x: 0, y: 900 - 330, width: 260, height: 330 } });
    await p.context().close();
    // rail
    p = await ctx(b, { width: 1440, height: 900 }, th, true);
    await p.goto(`${APP}/#/`); await p.waitForTimeout(2500);
    await inject(p, th, null);
    await p.locator('.xth').hover(); await p.waitForTimeout(600);
    await p.screenshot({ path: `${OUT}/bas-${th}-rail.png`, clip: { x: 0, y: 900 - 360, width: 300, height: 360 } });
    await p.context().close();
    // 390 tiroir
    p = await ctx(b, { width: 390, height: 844 }, th, false);
    await p.goto(`${APP}/#/`); await p.waitForTimeout(2500);
    await p.locator('.topbar button').first().click(); await p.waitForTimeout(600);
    await inject(p, th, null);
    await p.evaluate(() => document.querySelector('.sidebar').scrollTo(0, 9999));
    await p.screenshot({ path: `${OUT}/bas-${th}-390.png` });
    await p.context().close();
    // en-tête de l'éditeur
    p = await ctx(b, { width: 1440, height: 900 }, th, false);
    await p.goto(`${APP}/#/demos/0b5c1f0e-0000-4000-8000-000000000001/edit`); await p.waitForTimeout(3500);
    for (const x of await p.locator('.toast-close').all()) await x.click().catch(() => {});
    const ok = await p.evaluate(([css, MOON, th]) => {
      const st = document.createElement('style'); st.textContent = css; document.head.append(st);
      const r = document.querySelector('.ed-bar__r'); if (!r) return false;
      const bt = document.createElement('button'); bt.type = 'button';
      bt.className = 'btn btn-ghost btn-sm btn-icon ed-xth'; bt.setAttribute('aria-label', 'Thème sombre');
      bt.setAttribute('aria-pressed', th === 'dark' ? 'true' : 'false'); bt.setAttribute('data-tip', 'Thème sombre');
      bt.innerHTML = MOON; const sep = document.createElement('span'); sep.className = 'ed-vsep'; sep.setAttribute('aria-hidden','true'); r.prepend(bt, sep); return true;
    }, [CSS, MOON, th]);
    if (ok) { await p.locator('.ed-xth').hover(); await p.waitForTimeout(600);
      await p.screenshot({ path: `${OUT}/editeur-${th}.png`, clip: { x: 700, y: 0, width: 740, height: 140 } }); }
    await p.context().close();
  }
  console.log(axe.join('\n'));
  await b.close();
})();
