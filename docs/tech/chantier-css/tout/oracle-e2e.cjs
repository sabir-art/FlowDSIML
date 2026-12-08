// Préchargé par node (-r) pendant un e2e : relève, à chaque changement de la page, les classes vues sur un même
// élément (co) et les préfixes vus sur une même lignée (lin). Résultat ajouté à ORACLE_OUT (une paire par ligne).
const fs = require('fs');
const OUT = process.env.ORACLE_OUT;
const { chromium } = require('/home/user/FlowDSIML/apps/web/node_modules/playwright');
const seen = new Set();
const init = () => {
  const pref = (c) => c.split(/[-_]/)[0];
  const sent = new Set();
  const cl = (el) => (typeof el.className === 'string' ? el.className : (el.getAttribute && el.getAttribute('class')) || '').trim().split(/\s+/).filter(Boolean);
  const scan = () => {
    const fresh = [];
    const add = (k) => { if (!sent.has(k)) { sent.add(k); fresh.push(k); } };
    const walk = (el, anc) => {
      const c = cl(el);
      for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) add('co ' + (c[i] < c[j] ? `${c[i]} ${c[j]}` : `${c[j]} ${c[i]}`));
      const mine = new Set(c.map(pref));
      for (const a of anc) for (const m of mine) if (a !== m) add('lin ' + (a < m ? `${a} ${m}` : `${m} ${a}`));
      const next = new Set([...anc, ...mine]);
      for (const k of el.children) walk(k, next);
    };
    if (document.documentElement) walk(document.documentElement, new Set());
    if (fresh.length && window.__fdOracle) window.__fdOracle(fresh.join('\n'));
  };
  let t = null;
  const later = () => { if (t) return; t = setTimeout(() => { t = null; scan(); }, 120); };
  const start = () => { new MutationObserver(later).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }); later(); };
  if (document.documentElement) start(); else document.addEventListener('DOMContentLoaded', start);
  window.addEventListener('pagehide', scan);
};
const watch = async (ctx) => {
  if (ctx.__fdOracle) return; ctx.__fdOracle = true;
  await ctx.exposeBinding('__fdOracle', (_s, text) => { for (const l of String(text).split('\n')) if (l && !seen.has(l)) { seen.add(l); fs.appendFileSync(OUT, l + '\n'); } });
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
