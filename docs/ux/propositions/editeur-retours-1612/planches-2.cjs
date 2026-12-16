/**
 * Retours éditeur du 16/12 (suite) : planches r090 (panneau Bulle) et r092 (panneau Voix off),
 * injectées dans l'éditeur réel (claude/dev-mvp 926ada94). Données fictives (faux Supabase).
 * Usage : WEB_DIR=<apps/web/> OUT=<dossier> node planches-2.cjs
 */
const E = process.env.WEB_DIR;
const OUT = process.env.OUT;
const { chromium } = require(E + 'node_modules/playwright');
const { install, seed } = require(E + 'e2e/fake-supabase.cjs');
const I = require('./icones.json');
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const TITLE = 'Bonjour {{first_name}}, commençons par votre première opportunité';

const CSS = `
.uxb-lbl{display:flex;align-items:center;justify-content:space-between;margin:0 0 6px;color:var(--fd-color-text-muted);font:500 12px var(--fd-font-sans)}
.uxb-prev{border-radius:12px;background:var(--fd-color-surface-sunken);padding:14px;cursor:default;user-select:none}
.uxb-card{background:#fff;color:#12141a;border-radius:12px;box-shadow:0 6px 20px rgb(0 0 0 / .12);padding:12px 14px;font:400 13px/1.45 var(--fd-font-sans)}
.uxb-card b{display:block;font-weight:700;font-size:14px;line-height:1.35;margin:0 0 4px}
.uxb-card mark{background:rgb(179 25 95 / .1);color:inherit;border-radius:3px;padding:0 2px}
.uxb-foot{display:flex;align-items:center;justify-content:space-between;margin-top:10px;font-size:12px;color:#4f5562}
.uxb-foot span:last-child{background:#B3195F;color:#fff;font-weight:600;border-radius:999px;padding:4px 12px}
.uxb-f{margin-top:14px;display:block!important;grid-template-columns:none!important}
.uxb-f > .label, .uxb-f > label{display:block!important;position:static!important;width:auto!important;height:auto!important;clip:auto!important;margin:0 0 6px!important;font:600 12.5px var(--fd-font-sans)!important;color:var(--fd-color-text)!important}
.uxb-f .var-rte{border:1px solid var(--fd-color-border-field)!important;border-radius:8px!important;background:var(--fd-color-surface)!important;padding:6px 8px!important;box-shadow:none!important}
.uxb-f .var-rte__area{white-space:normal!important;overflow:visible!important;text-overflow:clip!important;min-height:22px;font:400 13px/1.55 var(--fd-font-sans)!important;color:var(--fd-color-text)!important}
.uxb-f .var-rte__area p{margin:0;white-space:normal!important}
.uxb-f .var-rte, .uxb-f .var-rte *:not(svg):not(.var-chip){height:auto!important;max-height:none!important;min-height:0}
.uxb-f .var-rte__area{padding:2px 4px!important;margin:0!important}
.uxb-f + .field{margin-top:16px}
.uxb-f .var-rte--single{display:flex;align-items:flex-start;gap:6px}
.uxb-f .var-rte--single > div:first-child{flex:1;min-width:0}
.uxb-f .var-rte__area.is-single{font-weight:600!important}
.uxb-f .var-rte__bar{border-bottom:1px solid var(--fd-color-border);margin:-2px -4px 6px;padding:0 0 4px}
.uxv-band{margin:12px -16px 0!important;border-radius:0!important;padding:12px 16px!important;border:0!important;border-top:1px solid var(--fd-color-border)!important;border-bottom:1px solid var(--fd-color-border)!important}
.uxv-ib{width:32px;height:32px;display:inline-grid;place-items:center;border-radius:8px;border:0;background:transparent;color:var(--fd-color-text-muted);cursor:pointer}
.uxv-ib.danger{color:var(--fd-color-danger)}
.uxv-ib.focus{outline:2px solid var(--fd-color-focus);outline-offset:1px}
.uxv-tip{position:fixed;z-index:50;padding:5px 9px;border-radius:7px;background:var(--fd-color-text);color:var(--fd-color-surface);font:500 12px var(--fd-font-sans);white-space:nowrap}
.uxv-ta{border:1px solid var(--fd-color-border-field);border-radius:8px;background:var(--fd-color-surface);padding:9px 12px;min-height:76px;font:400 14px/1.5 var(--fd-font-sans);color:var(--fd-color-text)}
`;

async function boot(b, th) {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR', colorScheme: th });
  await c.addInitScript((th) => {
    localStorage.setItem('fd.locale', 'fr');
    localStorage.setItem('fd.theme', th);
  }, th);
  const p = await c.newPage();
  const st = seed();
  st.tables.hotspots[0].title = TITLE;
  Object.assign(st.tables.steps.find((s) => s.id === 's1'), {
    voice_path: 'ws-1/demo/voix-1.mp3',
    voice_duration_ms: 3000,
    voice_transcript: 'Bonjour {{first_name}}, cliquez sur Nouvelle opportunité.',
  });
  await install(p, st);
  await p.goto(`http://localhost:5173/#/demos/${DEMO}/edit`);
  await p.waitForSelector('.canvas-frame img');
  await p.waitForTimeout(900);
  await p.addStyleTag({ content: CSS });
  return { c, p };
}

async function bulle(b, th, t) {
  const { c, p } = await boot(b, th);
  await p.locator('.ed-rail__btn[data-tool="hotspots"]').click();
  await p.waitForTimeout(700);
  await p.getByText('commençons par').first().click();
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${OUT}/r090-bulle-avant-${t}.png` });
  await p.evaluate(() => {
    const sec = document.querySelector('.st-bubble-sec');
    const box = sec.querySelector('.st-bubble');
    const fields = [...box.querySelectorAll('.var-field')];
    // 1. Aperçu non modifiable, tel que le visiteur le voit (valeurs d'exemple)
    const prev = document.createElement('div');
    prev.innerHTML = `<div class="uxb-lbl"><span>Aperçu · valeurs d’exemple</span></div>
      <div class="uxb-prev" aria-hidden="true"><div class="uxb-card">
        <b>Bonjour <mark>Camille</mark>, commençons par votre première opportunité</b>
        Bienvenue chez <mark>Acme Formation</mark> : cliquez sur « + Nouvelle opportunité ».
        <div class="uxb-foot"><span>1 / 3</span><span>Suivant</span></div></div></div>`;
    box.replaceWith(prev);
    // 2. Champs Titre et Texte, cadrés, sous l'aperçu
    let after = prev;
    for (const f of fields) {
      f.classList.add('uxb-f');
      const l = f.querySelector('.label, label');
      if (l) l.textContent = /hs-title/.test(l.getAttribute('for') || '') ? 'Titre' : 'Texte';
      after.after(f);
      after = f;
    }
    sec.querySelector('.st-bubble__meta')?.remove();
    document.activeElement?.blur();
  });
  await p.mouse.move(700, 820);
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/r090-bulle-apres-${t}.png` });
  await c.close();
}

async function voix(b, th, t) {
  const { c, p } = await boot(b, th);
  await p.locator('.ed-rail__btn[data-tool="voice"]').click();
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${OUT}/r092-voix-avant-${t}.png` });
  await p.evaluate(({ dl, tr }) => {
    const card = document.querySelector('.vo-card');
    card.classList.add('uxv-band');
    const head = card.querySelector('.vo-card__head');
    const menu = head.querySelector('button[aria-haspopup], button:last-of-type');
    const wrap = document.createElement('span');
    wrap.style.cssText = 'display:inline-flex;gap:2px;margin-left:auto';
    wrap.innerHTML = `<button class="uxv-ib" aria-label="Télécharger la voix">${dl}</button><button class="uxv-ib danger focus" aria-label="Retirer la voix">${tr}</button>`;
    (menu.closest('.fd-menu, [class*=menu]') && head.contains(menu.closest('.fd-menu, [class*=menu]')) ? menu.closest('.fd-menu, [class*=menu]') : menu).replaceWith(wrap);
    document.querySelector('.vo-foot')?.remove();
    // Champ de transcription : la variable en puce, jamais {{first_name}} (r091, côté dev)
    const ta = document.querySelector('[data-tool-panel] textarea');
    const div = document.createElement('div');
    div.className = 'uxv-ta';
    const chip = document.querySelector('.var-chip');
    div.innerHTML = `Bonjour <span class="var-chip">Prénom du visiteur</span>, cliquez sur Nouvelle opportunité.`;
    ta.style.display = 'none';
    ta.after(div);
    // Écart sous la zone d'import
    const imp = [...document.querySelectorAll('[data-tool-panel] button')].find((x) => /Importer/.test(x.textContent));
    const zone = imp && imp.parentElement.closest('[class]');
    if (zone) zone.style.marginBottom = '12px';
    const r = wrap.lastElementChild.getBoundingClientRect();
    const tip = document.createElement('div');
    tip.className = 'uxv-tip';
    tip.textContent = 'Retirer la voix';
    document.body.append(tip);
    tip.style.left = r.right - tip.offsetWidth + 'px';
    tip.style.top = r.top - 34 + 'px';
  }, { dl: I.download, tr: I['trash-2'] });
  await p.mouse.move(700, 820);
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/r092-voix-apres-${t}.png` });
  await c.close();
}

(async () => {
  const b = await chromium.launch();
  for (const th of ['light', 'dark']) {
    const t = th === 'light' ? 'clair' : 'sombre';
    await bulle(b, th, t);
    await voix(b, th, t);
  }
  await b.close();
})();
