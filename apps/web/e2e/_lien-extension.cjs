/**
 * Lien d'installation de l'extension (VITE_EXTENSION_URL) dans un test. Le serveur de dev des e2e tourne sans lien
 * (« extension pas encore disponible ») ; en ligne, il est réglé. `avecLien(ctx)` rend le lien à ce navigateur seul, en
 * réécrivant la constante du module servi par Vite : le code de l'app n'est pas modifié.
 */
const LIEN = 'https://boutique.example/extension-tutoclick';
async function avecLien(ctx, url = LIEN) {
  await ctx.route(/\/src\/lib\/env\.ts(\?|$)/, async (route) => {
    const res = await route.fetch();
    const body = await res.text();
    const next = body.replace(
      /export const EXTENSION_URL\s*=[^;]*;/,
      `export const EXTENSION_URL = ${JSON.stringify(url)};`,
    );
    if (next === body) throw new Error('EXTENSION_URL introuvable dans src/lib/env.ts');
    await route.fulfill({ response: res, body: next });
  });
}
module.exports = { avecLien, LIEN };
