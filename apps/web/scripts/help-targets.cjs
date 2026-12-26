/**
 * Correspondance entre les cibles des scénarios (hypothèses d'après les maquettes) et les noms
 * accessibles réels de l'app. Clé : « visite#n° d'étape ». `before` : clics de préparation.
 * Les textes des bulles ne changent pas ; les écarts de sens sont signalés à la Lead UX.
 * `nth` : rang parmi les éléments de même nom. `exact: false` : début ou partie du nom.
 */
const LIST = { role: 'list', name: 'Étapes, réordonnables avec Espace puis les flèches' };
const TEXT = { name: 'Texte de la bulle' };
const BLUR_STEP = { role: 'button', name: '2 Écran 2 1 zone masquée' };
const BLUR_TOOL = { role: 'button', name: 'Masquer des zones' };
const BLUR_ZONE = [BLUR_STEP, BLUR_TOOL, { role: 'button', name: 'Zone 1 · Flou' }];
/** Vue d'ensemble : les quatre indicateurs sont des onglets (Vues, Visiteurs, Complétion, Leads). */
const KPIS = { role: 'tablist', name: 'Indicateur affiché' };
const STEPS = { role: 'region', name: 'Étape par étape', exact: false };

module.exports = {
  // ===== Visites de page =====
  'page:demos#4': { role: 'group' },
  'page:editor#1': LIST,
  'page:editor#3': { ...TEXT, reload: true },
  'page:share#1': { role: 'button' },
  'page:share#2': { role: 'button' },
  'page:share#3': { role: 'button' },
  'page:share#4': { role: 'button' },
  'page:distribution#1': { before: [{ role: 'tab', name: 'SCORM' }] },
  'page:distribution#4': { exact: false },
  'page:analytics#1': KPIS,
  'page:analytics#2': { role: 'group', name: 'Filtres' },
  'page:analytics#3': STEPS,
  'page:learners#1': { selector: '.l13-table' },
  'page:learners#2': { selector: '.l13-table .l13-name:has-text("Léa Exemple")' },
  'page:center#1': { role: 'region', name: 'Type de centre' },
  'page:center#2': { name: 'Adresse de la page' },
  'page:center#3': { role: 'region', name: 'Sections' },
  // ===== Modules « Apprendre TutoClick » =====
  'learn:edit#1': LIST,
  'learn:edit#2': { role: 'button', name: 'Hotspot 1 : Créez une opportunité' },
  'learn:edit#3': { ...TEXT, reload: true },
  // Le deuxième : celui du texte de la bulle (le premier est celui du titre)
  'learn:edit#4': { name: 'Insérer une variable', nth: 1 },
  'learn:edit#5': { role: 'radiogroup', name: 'Position' },
  // La zone déjà posée sur l'adresse : le cadre entoure la donnée à masquer, pas tout le canevas
  'learn:blur#2': { selector: '.canvas-blur', before: [BLUR_STEP, BLUR_TOOL] },
  'learn:blur#3': { role: 'radiogroup', name: 'Effet', reload: true, before: BLUR_ZONE },
  'learn:blur#4': {
    selector: 'label:has-text("Appliquer à toutes les étapes")',
    before: [{ role: 'button', name: 'Forme et position', exact: false }],
  },
  // Insécables du nom réel (U+202F) : le scénario écrit les siennes
  'learn:blur#5': {
    name: 'Publier «',
    exact: false,
    reload: true,
    before: [{ role: 'button', name: 'Publier' }],
  },
  'learn:share#4': { role: 'button' },
  'learn:share#5': { role: 'button' },
  'learn:distribute#1': { name: 'Plus d’options' },
  'learn:distribute#2': { before: [{ role: 'tab', name: 'SCORM' }] },
  'learn:distribute#6': { name: 'Copier le code d’intégration', before: [{ role: 'tab', name: 'Intranet' }] },
  'learn:distribute#7': { exact: false },
  'learn:analytics#1': KPIS,
  'learn:analytics#2': STEPS,
};
