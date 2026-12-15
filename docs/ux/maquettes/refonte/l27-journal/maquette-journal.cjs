/* Maquette L27 · journal des téléchargements, injectée dans l'app locale (faux backend, données fictives).
 * Usage : WEB_DIR=…/apps/web/ node maquette-journal.cjs <dossier de sortie>   (app sur http://localhost:5173) */
const E = process.env.WEB_DIR || './apps/web/';
const { chromium } = require(E + 'node_modules/playwright');
const { install, seed } = require(E + 'e2e/fake-supabase.cjs');
const I = require('./icones-lucide.json');
const OUT = process.argv[2];
const APP = 'http://localhost:5173';

const CSS = `
.jt-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 16px}
.jt-tools .list-toolbar__filters{display:flex;flex-wrap:wrap;gap:8px;flex:1;min-width:0}
.jt-tools{justify-content:space-between}
.jt-table td{vertical-align:middle}
.jt-date{white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--fd-color-text-muted)}
.jt-demo{color:var(--fd-color-text);text-decoration:none;font-weight:500}
.jt-demo:hover{text-decoration:underline}
.jt-gone{color:var(--fd-color-text-muted);font-style:italic}
.jt-key{display:inline-flex;align-items:center;gap:8px}
.jt-key__ic{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:var(--fd-color-surface-sunken);color:var(--fd-color-text-muted)}
.jt-key__ic svg{width:14px;height:14px}
.jt-res{display:inline-flex;align-items:center;gap:4px}
.jt-res .stg-info-btn svg{width:14px;height:14px}
.jt-more{display:flex;flex-direction:column;align-items:center;gap:4px;margin:16px 0 0}
.jt-more small{font:400 12px var(--fd-font-sans);color:var(--fd-color-text-muted);font-variant-numeric:tabular-nums}
.jt-tip{position:absolute;z-index:50;max-width:260px;padding:8px 10px;border-radius:8px;background:var(--fd-color-text);color:var(--fd-color-surface);font:400 12px/1.4 var(--fd-font-sans);box-shadow:0 4px 12px rgb(0 0 0 / .15)}
.jt-sub{display:none}
@media (max-width:599px){
  .jt-table,.jt-table tbody{display:block;width:100%}
  .jt-table thead{display:none}
  .jt-csv .jt-csv__txt{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
  .stg-page__acts .stg-search{flex:1}
  .jt-table tr{display:grid;grid-template-columns:1fr auto;gap:4px 12px;padding:12px 0;border-bottom:1px solid var(--fd-color-border);grid-template-rows:auto auto;align-items:center;height:auto!important;min-height:0!important}
  .jt-table td{display:block;padding:0!important;border:0!important;height:auto!important;min-height:0!important}
  .jt-table .jt-c-date,.jt-table .jt-c-who{display:none}
  .jt-table .jt-c-demo{grid-column:1;grid-row:1}
  .jt-table .jt-c-fmt{grid-column:2;grid-row:1;justify-self:end}
  .jt-table .jt-c-res{grid-column:2;grid-row:2;justify-self:end}
  .jt-sub{display:block;grid-column:1;grid-row:2;font:400 12px/1.4 var(--fd-font-sans);color:var(--fd-color-text-muted)}
  .jt-tools .fd-segmented{width:100%}
}
`;

const ROWS = [
  ['15 déc. 2026 · 14 h 32', 'Camille Durand', 'C', 'Onboarding CRM', 'SCORM', 'ok'],
  ['15 déc. 2026 · 11 h 05', 'Sami Leroy', 'S', 'Créer une opportunité', 'PDF', 'ok'],
  ['14 déc. 2026 · 17 h 48', 'key:LMS Acme', '', 'Onboarding CRM', 'SCORM', 'ok'],
  ['14 déc. 2026 · 09 h 12', 'Camille Durand', 'C', 'Relances clients', 'HTML', 'refused'],
  ['13 déc. 2026 · 16 h 20', 'Alice', 'A', 'Démo CRM', 'MP4', 'ok'],
  ['13 déc. 2026 · 10 h 02', 'Sami Leroy', 'S', '', 'PDF', 'ok'],
  ['12 déc. 2026 · 15 h 41', 'Camille Durand', 'C', 'Onboarding CRM', 'HTML', 'failed'],
  ['12 déc. 2026 · 08 h 57', 'Alice', 'A', 'Créer une opportunité', 'PDF', 'ok'],
];
const RES = {
  ok: ['success', 'Téléchargé', ''],
  refused: ['danger', 'Refusé', 'Les exports sont désactivés dans Sécurité › Règles de partage.'],
  failed: ['attention', 'Échec', 'Le fichier n’a pas pu être préparé. Rien n’a été téléchargé.'],
};
function rowHtml([date, who, ini, demo, fmt, res]) {
  const key = who.startsWith('key:');
  const whoTxt = key ? `Clé d’accès « ${who.slice(4)} »` : who;
  const whoCell = key
    ? `<span class="jt-key"><span class="jt-key__ic">${I['key-round']}</span><span class="stg-who__name">${whoTxt}</span></span>`
    : `<span class="stg-who"><span class="avatar" aria-hidden="true">${ini}</span><span class="stg-who__name">${who}</span>${who === 'Alice' ? '<span class="stg-muted">Vous</span>' : ''}</span>`;
  const demoCell = demo ? `<a class="jt-demo" href="#/demos">${demo}</a>` : `<span class="jt-gone">Démo supprimée</span>`;
  const [tone, label, why] = RES[res];
  const info = why ? `<button type="button" class="stg-info-btn" aria-label="${why}" data-why="${why}">${I.info}</button>` : '';
  const short = date.replace(' 2026', '');
  return `<tr>
<td class="jt-c-date"><time class="jt-date" datetime="2026-12-15">${date}</time></td>
<td class="jt-c-who">${whoCell}</td>
<td class="jt-c-demo">${demoCell}</td>
<td class="jt-sub">${whoTxt} · ${short}</td>
<td class="jt-c-fmt"><span class="stg-pill">${fmt}</span></td>
<td class="jt-c-res"><span class="jt-res"><span class="fd-status-badge fd-status-badge--${tone}" data-tone="${tone}">${label}</span>${info}</span></td>
</tr>`;
}
const filt = (label, value, active) => `<div class="menu"><button type="button" class="fd-btn fd-filter menu-trigger${active ? ' fd-filter--active' : ''}" aria-haspopup="menu" aria-expanded="false"><span class="fd-filter__label">${label}<span class="fd-filter__colon"> : </span></span><span class="fd-filter__value">${value}</span>${I['chevron-down']}</button></div>`;
function tools(active) {
  const seg = ['7 j', '30 j', '90 j', '12 mois'].map((p) => `<button type="button" role="radio" aria-checked="${p === '30 j'}" class="${p === '30 j' ? 'is-active active' : ''}">${p}</button>`).join('');
  return `<div class="jt-tools">
<div class="list-toolbar__filters">${filt('Format', active ? 'HTML' : 'Tous', active)}${filt('Membre', active ? 'Camille Durand' : 'Tous', active)}${filt('Résultat', 'Tous', false)}</div>
<div class="fd-segmented" role="radiogroup" aria-label="Période">${seg}</div></div>`;
}
const EMPTY_PREVIEW = `<div class="fd-es__base" aria-hidden="true" inert data-gap-exempt=""><div class="fd-es__preview">
<div class="fd-es-row"><span class="fd-es-avatar">C</span><span class="fd-es-main" data-gap-exempt=""><span>Onboarding CRM</span><span class="fd-es-muted">Camille Durand · 15 déc., 14 h 32</span></span><span class="fd-es-tag fd-es-end">SCORM</span></div>
<div class="fd-es-row"><span class="fd-es-avatar">S</span><span class="fd-es-main" data-gap-exempt=""><span>Créer une opportunité</span><span class="fd-es-muted">Sami Leroy · 15 déc., 11 h 05</span></span><span class="fd-es-tag fd-es-end">PDF</span></div>
</div></div>`;

async function build(p, mode) {
  await p.evaluate(([css, I, mode, rows, toolsF, toolsA, emptyPrev]) => {
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    // Navigation : entrée « Téléchargements » après « Confidentialité »
    const items = [...document.querySelectorAll('.st-nav__item')];
    items.forEach((a) => { a.classList.remove('active'); a.removeAttribute('aria-current'); });
    const conf = items.find((a) => a.textContent.trim() === 'Confidentialité');
    const n = conf.cloneNode(true);
    const old = n.querySelector('svg'); old.outerHTML = I['file-down'].replace('width="24" height="24"', 'width="' + old.getAttribute('width') + '" height="' + old.getAttribute('height') + '"');
    n.querySelector('span').textContent = 'Téléchargements';
    n.classList.add('active'); n.setAttribute('aria-current', 'page'); n.setAttribute('href', '#/settings/downloads');
    conf.after(n);
    // En-tête
    document.querySelector('.fd-crumb__current').textContent = 'Téléchargements';
    const h = document.querySelector('.stg-page');
    h.querySelector('h1').textContent = 'Téléchargements';
    h.querySelector('.stg-page__txt p').textContent = 'Chaque fichier exporté depuis l’espace : qui, quelle démo, quel format et quand.';
    const acts = h.querySelector('.stg-page__acts');
    acts.querySelector('input').placeholder = 'Démo ou membre';
    acts.querySelector('.sr-only').textContent = 'Rechercher une démo ou un membre';
    const btn = acts.querySelector('.fd-btn--primary');
    btn.className = 'fd-btn fd-btn--secondary jt-csv';
    btn.innerHTML = `<span class="fd-btn__icon" aria-hidden="true">${I.download}</span><span class="jt-csv__txt">Exporter en CSV</span>`;
    if (mode === 'empty') { btn.setAttribute('aria-disabled', 'true'); btn.style.opacity = '.5'; }
    // Contenu
    const sec = document.querySelector('.stg-sec');
    const head = (t, d) => `<div class="stg-sec__head"><div><h2 id="jt-title">${t}</h2><p>${d}</p></div></div>`;
    const table = (rs) => `<table class="stg-table jt-table"><caption class="sr-only">Journal des téléchargements</caption>
<thead><tr><th scope="col" class="jt-c-date">Date</th><th scope="col" class="jt-c-who">Membre</th><th scope="col" class="jt-c-demo">Démo</th><th class="jt-sub"></th><th scope="col" class="jt-c-fmt">Format</th><th scope="col" class="jt-c-res">Résultat</th></tr></thead>
<tbody data-gap-exempt="">${rs.join('')}</tbody></table>`;
    let html;
    if (mode === 'full') {
      html = tools(false) + head('30 derniers jours', '128 téléchargements, dont 3 refusés. Le journal garde 12 mois.') + table(rows.all) +
        `<div class="jt-more"><button type="button" class="fd-btn fd-btn--ghost">Afficher 50 de plus</button><small>8 sur 128</small></div>`;
    } else if (mode === 'filtered') {
      html = tools(true) + head('30 derniers jours', '2 téléchargements correspondent aux filtres.') + table(rows.filtered);
    } else if (mode === 'noresult') {
      html = tools(true).replace('Tous</span>', 'Refusé</span>').replace('fd-filter menu-trigger" aria-haspopup="menu" aria-expanded="false"><span class="fd-filter__label">Résultat', 'fd-filter menu-trigger fd-filter--active" aria-haspopup="menu" aria-expanded="false"><span class="fd-filter__label">Résultat') +
        `<div class="fd-es" role="status"><span class="fd-es__icon" aria-hidden="true">${I['search-x']}</span><h2 class="fd-es__title">Aucun téléchargement ne correspond à ces filtres</h2><p class="fd-es__body">Changez la période ou retirez un filtre.</p><div class="fd-es__action"><button type="button" class="fd-btn fd-btn--secondary">Effacer les filtres</button></div></div>`;
    } else {
      html = `<div class="fd-es">${emptyPrev}<h2 class="fd-es__title">Aucun téléchargement pour l’instant</h2><p class="fd-es__body">Chaque export d’une démo en PDF, HTML, SCORM ou MP4 s’affichera ici, avec le membre, le format et l’heure.</p></div>`;
    }
    sec.innerHTML = html;
    sec.setAttribute('aria-labelledby', 'jt-title');
    function tools(a) { return a ? toolsA : toolsF; }
  }, [CSS, I, mode, { all: ROWS.map(rowHtml), filtered: [ROWS[3], ROWS[6]].map(rowHtml) }, tools(false), tools(true), EMPTY_PREVIEW]);
  await p.waitForTimeout(300);
}
async function open(b, vp, th) {
  const c = await b.newContext({ viewport: vp, locale: 'fr-FR', colorScheme: th, deviceScaleFactor: 2 });
  await c.addInitScript((th) => { try { localStorage.setItem('fd.theme', th); localStorage.setItem('fd.locale', 'fr'); } catch {} }, th);
  const p = await c.newPage();
  await install(p, seed());
  await p.goto(`${APP}/#/settings/members`); await p.waitForSelector('.stg-sec'); await p.waitForTimeout(1500);
  for (const x of await p.locator('.toast-close').all()) await x.click().catch(() => {});
  return p;
}
(async () => {
  const b = await chromium.launch();
  for (const th of ['light', 'dark']) {
    for (const mode of ['full', 'filtered', 'noresult', 'empty']) {
      const p = await open(b, { width: 1440, height: 900 }, th);
      await build(p, mode);
      if (mode === 'filtered') {
        // Infobulle de la raison d'un refus
        const btn = p.locator('[data-why]').first();
        const box = await btn.boundingBox();
        const why = await btn.getAttribute('data-why');
        await p.evaluate(([x, y, why]) => { const t = document.createElement('div'); t.className = 'jt-tip'; t.setAttribute('role', 'tooltip'); t.textContent = why; t.style.left = (x - 230) + 'px'; t.style.top = (y + 26) + 'px'; document.body.append(t); }, [box.x, box.y, why]);
        await btn.focus();
      }
      await p.screenshot({ path: `${OUT}/journal-${mode}-${th}-1440.png` });
      await p.context().close();
    }
    for (const mode of ['full', 'empty']) {
      const p = await open(b, { width: 390, height: 844 }, th);
      await build(p, mode);
      await p.screenshot({ path: `${OUT}/journal-${mode}-${th}-390.png`, fullPage: true });
      await p.context().close();
    }
  }
  await b.close();
})();
