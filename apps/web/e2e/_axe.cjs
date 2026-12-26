/**
 * axe mesure la page arrivée, pas une image de passage : à mi-fondu, un texte pâle est signalé à tort (color-contrast, trois
 * CI rouges du 25 au 26/12). Avant chaque `analyze()`, on attend la fin des animations et transitions en cours, 5 s au plus.
 * Les boucles (pulsation, roue d'attente) et les animations en pause ne comptent pas. Aucune règle d'axe n'est changée.
 * Chargé par `_delai.cjs`, donc par tous les tests.
 */
const { AxeBuilder } = require('@axe-core/playwright');

const LIMITE = 5000;
const analyze = AxeBuilder.prototype.analyze;

async function animationsFinies(page) {
  await page
    .evaluate(async (limite) => {
      const enCours = () =>
        document
          .getAnimations()
          .filter((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime));
      const fin = performance.now() + limite;
      // Une animation peut en lancer une autre (entrée du panneau, puis de son contenu) : on relit jusqu'à n'en voir aucune
      for (let l = enCours(); l.length && performance.now() < fin; l = enCours())
        await Promise.race([
          Promise.allSettled(l.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, fin - performance.now())),
        ]);
    }, LIMITE)
    .catch(() => undefined);
}

AxeBuilder.prototype.analyze = async function (...args) {
  await animationsFinies(this.page);
  return analyze.apply(this, args);
};
