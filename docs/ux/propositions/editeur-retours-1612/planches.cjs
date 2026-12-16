/**
 * Retours éditeur du 16/12 (main 1e1a9d41) : planches r085, r086, r087, r089, injectées dans l'éditeur réel.
 * Données fictives seulement (faux Supabase, acme.example). Aucune modification du code de l'app.
 * Usage : WEB_DIR=<apps/web/> OUT=<dossier> node planches.cjs
 */
const E = process.env.WEB_DIR;
const OUT = process.env.OUT;
const { chromium } = require(E + 'node_modules/playwright');
const { install, seed } = require(E + 'e2e/fake-supabase.cjs');
const I = require('./icones.json');
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const HTML_ID = '0b5c1f0e-0000-4000-8000-0000000000e1';
const page = (h1) => `<!doctype html><html><head><meta charset="utf-8"><title>${h1}</title><style>
  body{margin:0;font:16px system-ui,sans-serif;color:#1c1917;background:#fafaf9}
  nav{display:flex;gap:18px;padding:14px 24px;background:#fff;border-bottom:1px solid #e7e5e4}
  main{padding:24px}.kpi{display:inline-block;margin:0 16px 16px 0;padding:16px 20px;border-radius:12px;background:#fff;border:1px solid #e7e5e4}
  .value{display:block;font-size:28px}</style></head><body>
  <nav id="menu"><b>Acme Analytics</b><a href="https://app.acme.example/">Accueil</a><a href="https://app.acme.example/rapports">Rapports</a><a href="https://app.acme.example/facturation">Facturation</a></nav>
  <main><h1>${h1}</h1>
  <div class="kpi"><span>Rapports publiés</span><b class="value">312</b></div><div class="kpi"><span>Vues cette semaine</span><b class="value">86</b></div>
  <dl><dt>Responsable</dt><dd class="resp">Camille Fictive</dd><dt>Contact</dt><dd class="mail">camille@acme.example</dd></dl>
  </main></body></html>`;

/** Styles communs des panneaux proposés (jetons de l'app). */
const CSS = `
.uxp{display:flex;flex-direction:column;gap:0;font:400 13px var(--fd-font-sans);color:var(--fd-color-text)}
.uxp-sec{padding:14px 16px;border-top:1px solid var(--fd-color-border)}
.uxp-sec:first-child{border-top:0}
.uxp-h{display:flex;align-items:center;gap:8px;font:600 13px var(--fd-font-sans);margin:0 0 10px}
.uxp-h .n{color:var(--fd-color-text-muted);font-weight:500}
.uxp-help{display:flex;gap:8px;align-items:flex-start;color:var(--fd-color-text-muted);font-size:12.5px;line-height:1.45;margin:0}
.uxp-help svg{flex:none;margin-top:1px}
.uxp-row{display:flex;align-items:center;gap:10px;height:40px;padding:0 6px 0 10px;border-radius:8px;border:1px solid transparent}
.uxp-row + .uxp-row{margin-top:4px}
.uxp-row.sel{background:var(--fd-color-primary-soft);border-color:var(--fd-color-border-selected, var(--fd-color-primary))}
.uxp-row .t{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.uxp-row .m{color:var(--fd-color-text-muted)}
.uxp-ib{width:32px;height:32px;display:inline-grid;place-items:center;border-radius:8px;color:var(--fd-color-text-muted)}
.uxp-f{display:grid;grid-template-columns:92px 1fr;align-items:center;gap:8px;margin-top:10px}
.uxp-f > span{color:var(--fd-color-text-muted)}
.uxp-seg{display:flex;padding:2px;border-radius:9px;background:var(--fd-color-surface-sunken)}
.uxp-seg b{flex:1;height:28px;display:grid;place-items:center;border-radius:7px;font-weight:500;color:var(--fd-color-text-muted)}
.uxp-seg b.on{background:var(--fd-color-surface);color:var(--fd-color-text);box-shadow:0 1px 2px rgb(0 0 0 / .12)}
.uxp-rng{display:flex;align-items:center;gap:10px}
.uxp-rng i{flex:1;height:4px;border-radius:4px;background:linear-gradient(90deg,var(--fd-color-primary) 60%,var(--fd-color-border) 60%);position:relative}
.uxp-rng i::after{content:"";position:absolute;left:60%;top:50%;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:var(--fd-color-surface);border:2px solid var(--fd-color-primary)}
.uxp-note{display:flex;gap:8px;padding:10px 12px;border-radius:10px;background:var(--fd-color-info-soft);color:var(--fd-color-text);font-size:12.5px;line-height:1.45}
.uxp-note svg{flex:none;margin-top:1px;color:var(--fd-color-info)}
.uxp-foot{margin-top:auto;padding:12px 16px;border-top:1px solid var(--fd-color-border);color:var(--fd-color-text-muted);font-size:12px}
.uxp-zone{position:fixed;z-index:30;border-radius:4px;pointer-events:none}
.uxp-zone.blur{backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);background:rgb(255 255 255 / .08)}
.uxp-zone.solid{background:#475467}
.uxp-zone.sel{outline:2px solid var(--fd-color-primary);outline-offset:1px}
.uxp-zone.sel i{position:absolute;width:8px;height:8px;background:#fff;border:2px solid var(--fd-color-primary);border-radius:2px}
.uxp-zone .lbl{position:absolute;right:-2px;bottom:-26px;padding:2px 7px;border-radius:6px;background:var(--fd-color-primary);color:var(--fd-color-on-primary);font:600 11px var(--fd-font-sans);white-space:nowrap}
.uxp-pill{position:fixed;z-index:31;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:7px 12px;border-radius:999px;background:var(--fd-color-text);color:var(--fd-color-surface);font:500 12.5px var(--fd-font-sans);white-space:nowrap;box-shadow:0 6px 18px rgb(0 0 0 / .18)}
.uxp-pill kbd{font:600 11px var(--fd-font-sans);padding:1px 5px;border-radius:4px;border:1px solid currentColor;opacity:.8}
`;

async function boot(b, th, { html = false } = {}) {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR', colorScheme: th });
  await c.addInitScript((th) => {
    localStorage.setItem('fd.locale', 'fr');
    localStorage.setItem('fd.theme', th);
    localStorage.setItem('fd.agent', '1');
  }, th);
  const p = await c.newPage();
  const st = seed();
  st.ai = { enabled: true, features: { write: true, translate: true, suggest: true, generate: true, dataset: true, chart: true, assistant: true }, used: 0, quota: 500, userToday: 0, userDailyRequests: 30, canEdit: true, canManage: true };
  if (html) {
    const base = st.tables.steps.find((s) => s.demo_id === DEMO);
    const ws = st.tables.workspaces[0].id;
    const path = `${ws}/${DEMO}/${HTML_ID}.html`;
    st.htmlPages = { [path]: page('Tableau de bord') };
    st.tables.steps.unshift({ ...base, id: HTML_ID, position: -1, kind: 'html', title: 'Tableau de bord', image_path: null, html_path: path, html_ops: [], html_meta: { title: 'Tableau de bord', url: 'https://app.acme.example/', viewport: { w: 1280, h: 720 } } });
    st.tables.steps.sort((a, b) => a.position - b.position);
  }
  await install(p, st);
  await p.goto(`http://localhost:5173/#/demos/${DEMO}/edit`);
  if (html) await p.frameLocator('.html-stage iframe').locator('h1').waitFor();
  else await p.waitForSelector('.canvas-frame img');
  await p.waitForTimeout(900);
  await p.addStyleTag({ content: CSS });
  return { c, p };
}

/** Ouvre un panneau d'outil vide (Réglages de la démo) et y met notre contenu. */
async function panel(p, title, body, tool) {
  await p.getByRole('button', { name: 'Réglages de la démo', exact: true }).first().click();
  await p.waitForTimeout(700);
  await p.evaluate(({ title, body, tool }) => {
    const el = document.querySelector('[data-tool-panel]');
    el.dataset.toolPanel = tool;
    el.querySelector('#ed-tool-title').textContent = title;
    const bd = el.querySelector('.ed-tool__body');
    bd.innerHTML = body;
    bd.style.display = 'flex';
    bd.style.flexDirection = 'column';
    bd.style.padding = '0';
    document.querySelectorAll('.ed-rail__btn').forEach((r) => r.setAttribute('aria-pressed', r.dataset.tool === tool ? 'true' : 'false'));
    const rb = document.querySelector(`.ed-rail__btn[data-tool="${tool}"]`);
    rb.removeAttribute('aria-disabled');
    rb.classList.remove('is-disabled');
  }, { title, body, tool });
  await p.waitForTimeout(300);
}

const segs = (items, on) => `<div class="uxp-seg">${items.map((x) => `<b class="${x === on ? 'on' : ''}">${x}</b>`).join('')}</div>`;

/* ----------------------------------------------------------------- r087 (capture) */
const FLOU_IMG = `
<div class="uxp">
  <div class="uxp-sec"><p class="uxp-help">${I['square-dashed']}<span>Tracez un rectangle sur la capture pour flouter ou masquer une zone.</span></p></div>
  <div class="uxp-sec">
    <div class="uxp-h">Zones de cette étape <span class="n">2</span></div>
    <div class="uxp-row sel">${I.droplet}<span class="t">Zone 1 <span class="m">· Flou</span></span><span class="uxp-ib" title="Supprimer la zone 1">${I['trash-2']}</span></div>
    <div class="uxp-row">${I.square}<span class="t">Zone 2 <span class="m">· Masque</span></span><span class="uxp-ib" title="Supprimer la zone 2">${I['trash-2']}</span></div>
  </div>
  <div class="uxp-sec">
    <div class="uxp-h">Zone 1</div>
    <div class="uxp-f"><span>Style</span>${segs(['Flou', 'Pixels', 'Masque'], 'Flou')}</div>
    <div class="uxp-f"><span>Intensité</span><div class="uxp-rng"><i></i><span>60 %</span></div></div>
    <div class="uxp-f"><span>Appliquer à</span>${segs(['Cette étape', 'Toutes'], 'Cette étape')}</div>
  </div>
  <div class="uxp-sec"><div class="uxp-note">${I.info}<span>Le lecteur applique ce flou par-dessus la capture d’origine. Pour une donnée sensible, floutez-la dès la capture : l’extension l’incruste dans l’image avant l’envoi.</span></div></div>
  <div class="uxp-foot">Chaque zone est enregistrée tout de suite. Ctrl + Z annule.</div>
</div>`;

async function flouCapture(b, th, t) {
  const { c, p } = await boot(b, th);
  await panel(p, 'Flou ou masque', FLOU_IMG, 'blur');
  await p.evaluate(() => {
    const img = document.querySelector('.canvas-frame img');
    const host = document.body;
    const ir = img.getBoundingClientRect();
    const hr = { left: 0, top: 0 };
    const put = (cls, fx, fy, fw, fh, lbl) => {
      const z = document.createElement('div');
      z.className = 'uxp-zone ' + cls;
      Object.assign(z.style, { left: ir.left - hr.left + fx * ir.width + 'px', top: ir.top - hr.top + fy * ir.height + 'px', width: fw * ir.width + 'px', height: fh * ir.height + 'px' });
      if (cls.includes('sel')) {
        for (const [x, y] of [[-5, -5], [null, -5], [-5, null], [null, null]]) {
          const h = document.createElement('i');
          if (x === null) h.style.right = '-5px'; else h.style.left = x + 'px';
          if (y === null) h.style.bottom = '-5px'; else h.style.top = y + 'px';
          z.append(h);
        }
        const l = document.createElement('span');
        l.className = 'lbl';
        l.textContent = lbl;
        z.append(l);
      }
      host.append(z);
    };
    put('blur sel', 0.825, 0.018, 0.16, 0.042, 'Zone 1 · Flou');
    put('solid', 0.255, 0.25, 0.215, 0.055);
    const pill = document.createElement('div');
    pill.className = 'uxp-pill';
    pill.innerHTML = 'Tracez un rectangle pour ajouter une zone <kbd>Échap</kbd> pour terminer';
    pill.style.top = ir.top + ir.height + 14 + 'px';
    pill.style.left = ir.left + ir.width / 2 + 'px';
    host.append(pill);
    document.body.style.cursor = 'crosshair';
  });
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/r087-flou-capture-${t}.png` });
  await c.close();
}

/* ----------------------------------------------------------------- r087 (HTML) */
const FLOU_HTML = `
<div class="uxp">
  <div class="uxp-sec"><p class="uxp-help">${I['mouse-pointer-click']}<span>Cliquez un élément de la page pour le flouter ou le masquer. Sur une page HTML, on choisit des éléments, pas des rectangles.</span></p></div>
  <div class="uxp-sec">
    <div class="uxp-h">Éléments de cette étape <span class="n">1</span></div>
    <div class="uxp-row sel">${I.droplet}<span class="t">« camille@acme.example »</span><span class="uxp-ib" title="Retirer le flou">${I['trash-2']}</span></div>
  </div>
  <div class="uxp-sec">
    <div class="uxp-h">Élément choisi</div>
    <div class="uxp-f"><span>Effet</span>${segs(['Flouter', 'Masquer'], 'Flouter')}</div>
    <div class="uxp-f"><span>Appliquer à</span>${segs(['Cette étape', 'Toutes'], 'Cette étape')}</div>
  </div>
  <div class="uxp-sec"><div class="uxp-note">${I.info}<span>« Masquer » retire l’élément de la page. Les zones libres et les pixels restent réservés aux captures.</span></div></div>
  <div class="uxp-foot">Chaque élément est enregistré tout de suite. Ctrl + Z annule.</div>
</div>`;

async function flouHtml(b, th, t) {
  const { c, p } = await boot(b, th, { html: true });
  await panel(p, 'Flou ou masque', FLOU_HTML, 'blur');
  for (const fr of p.frames()) {
    await fr.evaluate(() => {
      const m = document.querySelector('dd.mail');
      if (!m) return;
      m.style.cssText = 'filter:blur(4px);outline:2px solid #B3195F;outline-offset:3px;border-radius:2px;display:inline-block';
      const v = document.querySelectorAll('.kpi')[1];
      v.style.outline = '2px dashed #B3195F';
      v.style.outlineOffset = '2px';
    }).catch(() => {});
  }
  await p.evaluate(() => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (/Cliquez sur un élément de la page, ou utilisez Tab/.test(n.textContent)) {
        n.textContent = 'Flou : cliquez sur un élément pour le flouter. Échap pour terminer.';
        break;
      }
    }
  });
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/r087-flou-html-${t}.png` });
  await c.close();
}

/* ----------------------------------------------------------------- r089 */
async function reglages(b, th, t) {
  const { c, p } = await boot(b, th);
  await p.getByRole('button', { name: 'Réglages de la démo', exact: true }).first().click();
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${OUT}/r089-reglages-avant-${t}.png` });
  await p.addStyleTag({
    content: `
    [data-tool-panel=settings] .ed-tool__body{padding:0!important}
    [data-tool-panel=settings] .st-panel{gap:0!important;padding:0!important}
    [data-tool-panel=settings] .st-panel > .sec{margin:0!important;padding:14px 16px 16px!important;border:0!important;border-top:1px solid var(--fd-color-border)!important}
    [data-tool-panel=settings] .st-panel > .sec:first-child{border-top:0!important}
    [data-tool-panel=settings] .st-panel > .insp-fold-sec{padding:0 16px!important}
    [data-tool-panel=settings] .st-panel > .insp-fold-sec > .insp-fold{min-height:48px!important}
    [data-tool-panel=settings] .st-panel > .sec > .sec-title{display:flex!important;align-items:center;gap:8px;margin:0 0 10px!important;font:600 13px var(--fd-font-sans)!important;color:var(--fd-color-text)!important;text-transform:none!important;letter-spacing:0!important}
    [data-tool-panel=settings] .st-panel > .sec > .sec-title > svg{color:var(--fd-color-text-muted);flex:none}
    [data-tool-panel=settings] .insp-fold b{font:600 13px var(--fd-font-sans)!important}
    [data-tool-panel=settings] .insp-fold__sum{font-size:12.5px}
    `,
  });
  await p.evaluate(({ lang, prop }) => {
    const secs = document.querySelectorAll('[data-tool-panel=settings] .st-panel > .sec > .sec-title');
    secs[0].insertAdjacentHTML('afterbegin', lang);
    secs[1].insertAdjacentHTML('afterbegin', prop);
  }, { lang: I.languages, prop: I.proportions });
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/r089-reglages-apres-${t}.png` });
  await c.close();
}

/* ----------------------------------------------------------------- r085 + r086 */
async function assistant(b, th, t) {
  const { c, p } = await boot(b, th);
  await p.getByRole('button', { name: 'Assistant', exact: true }).first().click();
  await p.waitForTimeout(1400);
  await p.screenshot({ path: `${OUT}/r085-assistant-avant-${t}.png` });
  await p.evaluate(({ plus, dark }) => {
    const pn = document.querySelector('[data-tool-panel="assistant"]');
    if (dark) {
      pn.style.setProperty('--fd-color-assistant-bg', '#090A0F');
      pn.style.setProperty('--fd-color-surface', 'var(--fd-color-assistant-bg)');
      pn.style.background = 'var(--fd-color-assistant-bg)';
    }
    const cl = pn.querySelector('.ai-as-cleared');
    const ctx = pn.querySelector('.ai-as-context');
    cl.querySelector('svg')?.remove();
    ctx.after(cl);
    const cs = getComputedStyle(ctx);
    Object.assign(cl.style, { margin: '0', padding: `0 ${cs.paddingRight} 0 ${cs.paddingLeft}`, font: cs.font, color: cs.color, display: 'block', marginTop: '-4px' });
    const ta = pn.querySelector('textarea');
    ta.placeholder = 'Posez une question sur cette démo…';
    ta.blur();
    const sh = pn.querySelector('.fd-composer [aria-haspopup]') || pn.querySelector('.fd-composer button');
    const bt = sh.cloneNode(false);
    bt.innerHTML = plus;
    bt.setAttribute('aria-label', 'Ajouter du contexte');
    sh.parentElement.insertBefore(bt, sh);
  }, { plus: I.plus, dark: th === 'dark' });
  await p.mouse.move(700, 600);
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/r085-assistant-apres-${t}.png` });
  await c.close();
}

(async () => {
  const b = await chromium.launch();
  for (const th of ['light', 'dark']) {
    const t = th === 'light' ? 'clair' : 'sombre';
    await assistant(b, th, t);
    await flouCapture(b, th, t);
    await flouHtml(b, th, t);
    await reglages(b, th, t);
  }
  await b.close();
})();
