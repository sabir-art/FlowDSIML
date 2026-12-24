/**
 * Mes démos prête : vraies cartes affichées et squelette parti. Le squelette a la même classe `.demo-card` et reste le temps
 * d'un fondu : attendre `.demo-card` seul comptait parfois 8 cartes (6 grises et 2 vraies, main du 24/12/2026).
 */
async function demosPretes(page, options) {
  await page.waitForSelector('.demo-grid:not([aria-hidden]) .demo-card', options);
  await page.waitForFunction(() => !document.querySelector('.demo-grid[aria-hidden="true"]'), null, options);
}

module.exports = { demosPretes };
