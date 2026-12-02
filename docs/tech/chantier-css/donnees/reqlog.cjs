// Préchargé par node (-r) : note chaque requête envoyée au faux Supabase pendant un e2e (méthode, chemin, corps).
const fs = require('fs');
const HOST = process.env.FAKE_SUPABASE_HOST || 'https://api.tutoclick.example';
const LOG = process.env.REQ_LOG;
const { chromium } = require(require.resolve('playwright', { paths: [process.cwd()] }));
const watch = (ctx) => {
  if (ctx.__fdLogged) return;
  ctx.__fdLogged = true;
  ctx.on('request', (r) => {
    if (r.url().startsWith(HOST)) fs.appendFileSync(LOG, `${r.method()} ${r.url().slice(HOST.length)} ${r.postData() || ''}\n`);
  });
};
const launch = chromium.launch.bind(chromium);
chromium.launch = async (...a) => {
  const b = await launch(...a);
  const nc = b.newContext.bind(b);
  b.newContext = async (...x) => { const c = await nc(...x); watch(c); return c; };
  const np = b.newPage.bind(b);
  b.newPage = async (...x) => { const p = await np(...x); watch(p.context()); return p; };
  return b;
};
