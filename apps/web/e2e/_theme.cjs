/** Thème des scripts e2e : THEME=dark produit les captures en sombre (suffixe « -sombre »). */
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';
const sfx = THEME === 'dark' ? '-sombre' : '';

/** `theme` : pour un test qui parcourt lui-même les deux thèmes. L'app suit son réglage, pas seulement celui du navigateur. */
async function themedContext(b, opts = {}, theme = THEME) {
  const ctx = await b.newContext({ ...opts, colorScheme: theme });
  await ctx.addInitScript((th) => {
    try {
      localStorage.setItem('fd.theme', th);
    } catch {
      /* stockage indisponible */
    }
  }, theme);
  return ctx;
}

module.exports = { THEME, sfx, themedContext };
