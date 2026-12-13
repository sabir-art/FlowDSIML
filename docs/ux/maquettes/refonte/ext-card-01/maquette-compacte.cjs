/* EXT-CARD-01 variante compacte : une ligne, à la place de l'entrée « Extension ». Données fictives. */
const E = process.env.WEB_DIR || './apps/web/'; // dossier apps/web
const { chromium } = require(E + 'node_modules/playwright');
const { AxeBuilder } = require(E + 'node_modules/@axe-core/playwright');
const { install, seed } = require(E + 'e2e/fake-supabase.cjs');
const OUT = process.argv[2];
const MOON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
const X = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
const CSS = `
.xc{position:relative;display:flex;align-items:center;margin:4px 0;border-radius:10px;background:var(--fd-color-primary-soft);min-height:48px}
.xc__a{flex:1;display:flex;align-items:center;gap:10px;padding:10px 40px 10px 10px;color:var(--fd-color-text);text-decoration:none;font:600 14px/20px var(--fd-font-sans);border-radius:10px}
.xc__a:hover{background:color-mix(in srgb,var(--fd-color-primary) 8%,transparent)}
.xc__ic{width:28px;height:28px;border-radius:8px;background:var(--fd-color-primary);color:var(--fd-color-on-primary);display:grid;place-items:center;flex:none}
.xc__ic svg{width:16px;height:16px}
.xc .xc__x{position:absolute;right:6px;top:50%;transform:translateY(-50%);width:28px;height:28px}
.xth .xth__sw{margin-left:auto;width:28px;height:16px;border-radius:999px;background:var(--fd-color-border-strong);position:relative;flex:none}
.xth .xth__sw::after{content:"";position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:var(--fd-color-surface)}
.xth[aria-checked=true] .xth__sw{background:var(--fd-color-primary)}
.xth[aria-checked=true] .xth__sw::after{left:14px;background:var(--fd-color-on-primary)}
`;
(async () => {
  const b = await chromium.launch();
  const log = [];
  for (const th of ['light', 'dark']) for (const h of [900, 800]) {
    const c = await b.newContext({ viewport: { width: 1440, height: h }, locale: 'fr-FR', colorScheme: th, deviceScaleFactor: 2 });
    await c.addInitScript((t) => { localStorage.setItem('fd.theme', t); localStorage.setItem('fd.locale', 'fr'); localStorage.setItem('fd.sidebar', 'pinned'); }, th);
    const p = await c.newPage(); await install(p, seed());
    await p.goto('http://localhost:5173/#/'); await p.waitForTimeout(2500);
    for (const x of await p.locator('.toast-close').all()) await x.click().catch(() => {});
    const m = await p.evaluate(([css, MOON, X, th]) => {
      const st = document.createElement('style'); st.textContent = css; document.head.append(st);
      const nav = document.querySelector('.fd-nav--utils');
      const ext = [...nav.querySelectorAll('.fd-nav__item')].find((a) => a.getAttribute('href')?.includes('extension'));
      const puzzle = ext.querySelector('svg').outerHTML;
      // BAS-01 : interrupteur Thème sombre (réalisme de la hauteur)
      if (!nav.querySelector('[role=switch]')) { const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'fd-nav__item xth'; bt.setAttribute('role', 'switch');
      bt.setAttribute('aria-checked', th === 'dark' ? 'true' : 'false'); bt.innerHTML = `${MOON}<span class="fd-nav__label">Thème sombre</span><span class="xth__sw" aria-hidden="true"></span>`; nav.append(bt); }
      const sb = document.querySelector('.sidebar');
      const before = sb.scrollHeight;
      // carte compacte à la place de l'entrée Extension
      const cd = document.createElement('div'); cd.className = 'xc';
      cd.innerHTML = `<a class="xc__a" href="#/extension" data-tip="Chaque clic dans votre logiciel devient une étape de démo."><span class="xc__ic">${puzzle}</span>Installer l’extension</a><button type="button" class="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm xc__x" aria-label="Masquer cette suggestion" data-tip="Masquer cette suggestion">${X}</button>`;
      ext.replaceWith(cd);
      const sp = document.querySelector('.sidebar .spacer').getBoundingClientRect().height; return { need: Math.round(sb.clientHeight - sp), spacer: Math.round(sp), before, after: sb.scrollHeight, client: sb.clientHeight, card: Math.round(cd.getBoundingClientRect().height), extH: 0 };
    }, [CSS, MOON, X, th]);
    const r = await new AxeBuilder({ page: p }).include('.sidebar').analyze();
    log.push(`${th} ${h}: ${JSON.stringify(m)} axe=${r.violations.map((v) => v.id).join(',') || 'vert'}`);
    await p.locator('.xc__a').hover(); await p.waitForTimeout(600);
    await p.screenshot({ path: `${OUT}/compacte-${th}-${h}.png` });
    await p.screenshot({ path: `${OUT}/compacte-${th}-${h}-detail.png`, clip: { x: 0, y: h - 340, width: 300, height: 340 } });
    await c.close();
  }
  console.log(log.join('\n'));
  await b.close();
})();
