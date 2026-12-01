/**
 * Éditeur (L48-E) : un rail d'outils à gauche et un seul panneau ouvert. Les anciens onglets
 * (« Étape », « Design », « Réglages »…) sont devenus des outils du rail.
 * openTool(page, 'design') ouvre l'outil s'il ne l'est pas déjà (un clic sur l'outil ouvert le ferme)
 * et renvoie le panneau. Outils : step, cta, hotspots, voice, next, blur, zoom, crop, image, design,
 * assistant, settings. Les Commentaires sont dans le panneau sous le canevas : openComments(page).
 */
async function openTool(page, tool, timeout = 15000, opts = {}) {
  // L'état réel est aria-pressed du bouton du rail. Le panneau mémorisé peut s'ouvrir après le
  // premier rendu, ce qui fermerait l'outil si l'on cliquait trop tôt. On ne clique donc que si
  // l'outil n’est pas actif, et au plus une fois par seconde, jusqu'à ce que son panneau soit visible.
  await page.waitForFunction(
    (id) => {
      const panel = document.querySelector(`[data-tool-panel="${id}"]`);
      if (panel && panel.getClientRects().length > 0) return true;
      const btn = document.querySelector(`.ed-rail button[data-tool="${id}"]`);
      if (!btn || btn.getAttribute('aria-pressed') === 'true') return false;
      const last = Number(btn.dataset.e2eClick || 0);
      if (Date.now() - last > 1000) {
        btn.dataset.e2eClick = String(Date.now());
        btn.click();
      }
      return false;
    },
    tool,
    { timeout, polling: 100 },
  );
  const panel = page.locator(`[data-tool-panel="${tool}"]`);
  // INSPECTOR-01 v1.1 : les réglages rares sont repliés ; les tests qui les manipulent les déplient
  // (l'audit de l'inspecteur passe keepFolds pour mesurer l'état replié par défaut)
  if ((tool === 'settings' || tool === 'design') && !opts.keepFolds) await openFolds(page, tool);
  return panel;
}

/** INSPECTOR-01 v1.1 : déplie les sections repliées des Réglages de la démo. */
async function openFolds(page, tool = 'settings') {
  const closed = page.locator(`[data-tool-panel="${tool}"] .insp-fold[aria-expanded="false"]`);
  await page.locator(`[data-tool-panel="${tool}"] .insp-fold`).first().waitFor();
  for (let i = 0; i < 20 && (await closed.count()) > 0; i++) await closed.first().click();
}

/** L48-E §6 : actions de la démo dans le menu « Plus d’options » de la barre (Présenter, Exporter…). */
async function fromMore(page, label) {
  await page.getByRole('button', { name: 'Plus d’options' }).click();
  await page.getByRole('menuitem', { name: label }).click();
}

/** Retours client 21/11 §1 : déplie le panneau Commentaires sous le canevas (s'il est replié). */
async function openComments(page, timeout = 15000) {
  const toggle = page.locator('.cm-dock__toggle');
  await toggle.waitFor({ timeout });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await page.locator('.cm-dock .cm').waitFor({ timeout });
  return page.locator('.cm-dock');
}

/**
 * Recette INSPECTOR-01 v1.1 du 01/12 : les libellés et options des boutons de la bulle sont dans la section repliée
 * « Boutons de la bulle » du panneau Étape. Ouvre l'outil Étape et déplie cette section.
 */
async function openHsFolds(page) {
  await openTool(page, 'step');
  const f = page.locator('[data-tool-panel="step"] .insp-fold', { hasText: 'Boutons de la bulle' });
  await f.waitFor();
  if ((await f.getAttribute('aria-expanded')) !== 'true') await f.click();
}

module.exports = { openTool, openComments, fromMore, openFolds, openHsFolds };
