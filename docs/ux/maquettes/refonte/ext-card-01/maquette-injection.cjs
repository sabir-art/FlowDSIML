/* Maquette carte Extension + version, injectées dans l'app locale (faux backend, données fictives). */
const E = process.env.WEB_DIR || './apps/web/'; // dossier apps/web
const { chromium } = require(E + 'node_modules/playwright');
const { install, seed } = require(E + 'e2e/fake-supabase.cjs');
const OUT = process.argv[2];
const APP = 'http://localhost:5173';
const CSS = `
.xcard{position:relative;margin:8px 0 6px;padding:12px;border-radius:12px;background:var(--fd-color-primary-soft);display:grid;gap:4px;}
.xcard__ic{width:32px;height:32px;border-radius:8px;background:var(--fd-color-primary);color:var(--fd-color-on-primary);display:grid;place-items:center;margin-bottom:6px}
.xcard__ic svg{width:18px;height:18px}
.xcard__t{font:600 14px/20px var(--fd-font-sans);color:var(--fd-color-text);margin:0;padding-right:24px}
.xcard__p{font:400 13px/18px var(--fd-font-sans);color:var(--fd-color-text-muted);margin:0 0 8px}
.xcard .fd-btn{width:100%;justify-content:center}
.xcard .xcard__x{position:absolute;top:8px;right:8px;width:28px;height:28px;margin:0}
.xcard__x svg{width:16px;height:16px}
.shell--rail .fd-nav__item.xhint svg{color:var(--fd-color-primary)}
.shell--rail .fd-nav__item.xhint{background:var(--fd-color-primary-soft)}
.xver{display:flex;align-items:center;gap:8px;padding:6px 10px 4px;font:400 12px/16px var(--fd-font-sans);color:var(--fd-color-text-subtle);font-variant-numeric:tabular-nums}
.xver span{flex:1}
.xver svg{width:14px;height:14px}
`;
const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
const COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';
async function inject(p, { rail = false } = {}) {
  await p.evaluate(([css, X, rail]) => {
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    const ext = [...document.querySelectorAll('.fd-nav--utils .fd-nav__item')].find((a) => a.getAttribute('href')?.includes('extension'));
    if (rail) { ext.classList.add('xhint'); ext.setAttribute('data-tip', 'Installer l’extension'); return; }
    const puzzle = ext.querySelector('svg').outerHTML;
    const c = document.createElement('section');
    c.className = 'xcard'; c.setAttribute('aria-labelledby', 'xcard-t');
    c.innerHTML = `<div class="xcard__ic">${puzzle}</div><h2 class="xcard__t" id="xcard-t">Installez l’extension</h2>
<p class="xcard__p">Chaque clic dans votre logiciel devient une étape de démo.</p>
<a class="fd-btn fd-btn--primary fd-btn--sm" href="#/extension">Installer l’extension</a>
<button type="button" class="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm xcard__x" aria-label="Masquer cette suggestion">${X}</button>`;
    document.querySelector('.sidebar .spacer').after(c);
  }, [CSS, X, rail]);
}
async function ctx(b, vp, th, rail) {
  const c = await b.newContext({ viewport: vp, locale: 'fr-FR', colorScheme: th, deviceScaleFactor: 2 });
  await c.addInitScript(([th, rail]) => { try { localStorage.setItem('fd.theme', th); localStorage.setItem('fd.locale', 'fr'); localStorage.setItem('fd.sidebar', rail ? 'rail' : 'pinned'); } catch {} }, [th, rail]);
  const p = await c.newPage();
  await install(p, seed());
  await p.goto(`${APP}/#/`); await p.waitForTimeout(2500);
  for (const x of await p.locator('.toast-close').all()) await x.click().catch(() => {});
  return p;
}
(async () => {
  const b = await chromium.launch();
  for (const th of ['light', 'dark']) {
    let p = await ctx(b, { width: 1440, height: 900 }, th, false);
    await inject(p);
    await p.screenshot({ path: `${OUT}/carte-${th}-1440.png` });
    const box = await p.locator('.sidebar').boundingBox();
    await p.screenshot({ path: `${OUT}/carte-${th}-detail.png`, clip: { x: 0, y: box.height - 420, width: box.width, height: 420 } });
    // version dans le menu du compte
    await p.locator('.user-block button').last().click(); await p.waitForTimeout(500);
    await p.evaluate(([COPY]) => {
      const m = document.querySelector('#fd-portal [role=menu]');
      const sep = document.createElement('div'); sep.setAttribute('role', 'separator'); sep.className = [...m.querySelectorAll('[role=separator]')].pop()?.className || '';
      const v = document.createElement('div'); v.className = 'xver';
      v.innerHTML = `<span>Version 2026.12.12 · e4c41b9</span><button type="button" class="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm" aria-label="Copier la version">${COPY}</button>`;
      m.append(sep, v);
    }, [COPY]);
    await p.waitForTimeout(200);
    const mb = await p.locator('#fd-portal [role=menu]').boundingBox();
    await p.screenshot({ path: `${OUT}/version-menu-${th}.png`, clip: { x: 0, y: Math.max(0, mb.y - 16), width: Math.max(mb.x + mb.width + 24, 300), height: 900 - Math.max(0, mb.y - 16) } });
    await p.context().close();
    p = await ctx(b, { width: 1440, height: 900 }, th, true);
    await inject(p, { rail: true });
    const ext = p.locator('.fd-nav--utils .xhint');
    await ext.hover(); await p.waitForTimeout(600);
    await p.screenshot({ path: `${OUT}/carte-${th}-rail.png`, clip: { x: 0, y: 420, width: 420, height: 480 } });
    await p.context().close();
    p = await ctx(b, { width: 390, height: 844 }, th, false);
    await p.locator('.topbar button').first().click(); await p.waitForTimeout(600);
    await inject(p);
    await p.screenshot({ path: `${OUT}/carte-${th}-390.png` });
    await p.context().close();
  }
  await b.close();
})();
