/**
 * Délai d'un test : un test bloqué (navigateur ou serveur qui ne se ferme pas, attente sans fin) échoue ici, avec son nom,
 * au lieu d'occuper sa part de CI jusqu'au plafond du job. Le minuteur ne retient pas un test terminé (`unref`).
 * Chargé par `_calme.cjs`, donc par tout test au faux Supabase, sinon à charger en tête du test (gardé par
 * scripts/e2e-delai.test.mjs). E2E_DELAI_MIN pour le changer. Charge aussi l'attente d'axe (`_axe.cjs`).
 */
const { basename } = require('node:path');
require('./_axe.cjs');

/** Tests qui parcourent toutes les pages : 8 à 14 min mesurées en CI le 26/12. */
const LONGS = [
  'a11y',
  'boutons-natifs',
  'champs-focus',
  'controles-natifs',
  'defilement-horizontal',
  'espacements',
];
const nom = basename(process.argv[1] || 'test').replace('.e2e.cjs', '');
const minutes = Number(process.env.E2E_DELAI_MIN) || (LONGS.includes(nom) ? 20 : 8);

setTimeout(() => {
  console.log(`NOT OK - ${nom} : arrêté, pas terminé au bout de ${minutes} min`);
  process.exit(1);
}, minutes * 60_000).unref();
