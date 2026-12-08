// Préchargé par node (-r) pendant un e2e : sur les pages du lecteur (port 5174), relève à chaque changement de la page
// les styles calculés de chaque élément, sous la forme « signature § propriétés ». Résultat ajouté à STYLES_OUT.
// Signature : balise, classes, classes des trois ancêtres. Propriétés : celles que la cascade décide (pas les
// dimensions mesurées, ni l'opacité et la transformation, que les animations font varier).
const fs = require('fs');
const OUT = process.env.STYLES_OUT;
const { chromium } = require('/home/user/FlowDSIML/apps/web/node_modules/playwright');
const seen = new Set();
const init = () => {
  if (location.port !== '5174') return;
  const PROPS = ['display', 'position', 'color', 'background-color', 'background-image', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-align', 'text-transform', 'text-decoration-line', 'white-space', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width', 'border-top-style', 'border-top-color', 'border-bottom-color', 'border-left-color', 'border-right-color', 'border-top-left-radius', 'border-bottom-right-radius', 'box-shadow', 'outline-style', 'outline-width', 'row-gap', 'column-gap', 'flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink', 'flex-basis', 'align-items', 'align-self', 'justify-content', 'grid-template-columns', 'overflow-x', 'overflow-y', 'z-index', 'cursor', 'pointer-events', 'box-sizing', 'min-width', 'max-width', 'min-height', 'max-height', 'object-fit', 'visibility', 'list-style-type', 'vertical-align', 'text-overflow', 'filter', 'backdrop-filter', 'content', 'fill', 'stroke', 'stroke-width', 'transition-duration', 'animation-name'];
  const sent = new Set();
  const cls = (el) => (typeof el.className === 'string' ? el.className : (el.getAttribute && el.getAttribute('class')) || '').trim().split(/\s+/).filter(Boolean).sort().join('.');
  const sig = (el) => { let s = el.tagName.toLowerCase() + '.' + cls(el); let p = el.parentElement; for (let i = 0; i < 3 && p; i++, p = p.parentElement) s += ' < ' + p.tagName.toLowerCase() + '.' + cls(p); return s; };
  const one = (el, pseudo) => { const cs = getComputedStyle(el, pseudo); if (pseudo && (cs.content === 'none' || cs.content === 'normal')) return null; return PROPS.map((p) => p + '=' + cs.getPropertyValue(p)).join(';'); };
  const scan = () => {
    const fresh = [];
    for (const el of document.querySelectorAll('body, body *')) {
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
      const s = sig(el);
      for (const ps of [null, '::before', '::after']) { const v = one(el, ps); if (v === null) continue; const k = s + (ps ?? '') + ' § ' + v; if (!sent.has(k)) { sent.add(k); fresh.push(k); } }
    }
    if (fresh.length && window.__fdStyles) window.__fdStyles(fresh.join('\n'));
  };
  let t = null;
  const later = () => { if (t) return; t = setTimeout(() => { t = null; scan(); }, 150); };
  const start = () => { new MutationObserver(later).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'data-theme', 'hidden', 'aria-expanded', 'aria-selected', 'aria-current', 'open'] }); later(); };
  if (document.documentElement) start(); else document.addEventListener('DOMContentLoaded', start);
  window.addEventListener('pagehide', scan);
};
const watch = async (ctx) => {
  if (ctx.__fdStyles) return; ctx.__fdStyles = true;
  await ctx.exposeBinding('__fdStyles', (_s, text) => { for (const l of String(text).split('\n')) if (l && !seen.has(l)) { seen.add(l); fs.appendFileSync(OUT, l + '\n'); } });
  await ctx.addInitScript(init);
};
const launch = chromium.launch.bind(chromium);
chromium.launch = async (...a) => {
  const b = await launch(...a);
  const nc = b.newContext.bind(b);
  b.newContext = async (...x) => { const c = await nc(...x); await watch(c); return c; };
  const np = b.newPage.bind(b);
  b.newPage = async (...x) => { const c = await nc(...x); await watch(c); return c.newPage(); };
  return b;
};
