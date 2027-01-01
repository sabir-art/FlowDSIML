/**
 * Dates affichées par l'app, calculées pour les tests : l'attendu suit le jour de l'exécution au lieu d'être écrit en dur
 * (CI rouge du 1er janvier 2027 : « 1er », et l'année d'une date de l'an passé). Les noms des mois et les règles sont
 * écrits ici, sans passer par le code de l'app ni par Intl : un défaut de l'app reste visible.
 */
const COURTS = 'janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.'.split(' ');
const LONGS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(
  ' ',
);
const deux = (n) => String(n).padStart(2, '0');

/**
 * « 24 nov. », « 1er janvier », « 24 nov. 2026 ». `annee` : 'auto' (l'année si ce n'est pas l'année en cours), true
 * ou false. Heure locale, comme le navigateur des tests.
 */
function jour(iso, { long = false, annee = 'auto' } = {}) {
  const d = new Date(iso);
  const avec = annee === 'auto' ? d.getFullYear() !== new Date().getFullYear() : annee;
  return [
    d.getDate() === 1 ? '1er' : d.getDate(),
    (long ? LONGS : COURTS)[d.getMonth()],
    ...(avec ? [d.getFullYear()] : []),
  ].join(' ');
}
/** « 09:58 ». */
const heure = (iso) => `${deux(new Date(iso).getHours())}:${deux(new Date(iso).getMinutes())}`;
/** « 9 h 58 » (Historique de l'éditeur). */
const heureH = (iso) => `${new Date(iso).getHours()} h ${deux(new Date(iso).getMinutes())}`;

module.exports = { jour, heure, heureH };
