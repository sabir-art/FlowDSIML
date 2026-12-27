import '@flowdsiml/ui/tokens.css';
import '@flowdsiml/ui/password.css';
import '@/lib/fonts.css';
import './style.css';
import { lang } from '@/lib/i18n';
import { enhancePassword } from '@flowdsiml/ui/password';
import { $, initBase } from './base';
import { initMenu } from './menuPlus';
import { initModes } from './modes';
import { initCaptureSettings } from './reglagesCapture';
import { initMic } from './micro';
import { initBanner } from './bandeau';
import { initSpaces } from './espaces';
import { initDestination } from './destination';
import { initHome, render } from './accueil';
import { initExtensionSettings } from './reglagesExtension';
import { initSession } from './session';
import { initPermissions } from './autorisations';
import { initStart } from './demarrage';
import { initRecording } from './enCours';
import { initHeight } from './hauteur';
import { initSent } from './demoEnvoyee';

/**
 * Popup de l'extension : point d'entrée. Chaque sujet a son fichier ; ils sont mis en place ici dans un ordre
 * fixe (celui où les écoutes sont posées), puis le premier rendu part.
 *
 *  - base.ts : accès aux éléments, icônes, message au service
 *  - menuPlus.ts : en-tête et menu ⋯
 *  - modes.ts : liste des modes, vue d'un mode, règle « Captures HTML »
 *  - reglagesCapture.ts : réglages de capture mémorisés
 *  - bandeau.ts : bandeau d'erreur et d'information, page capturable ou non
 *  - espaces.ts : espace de la capture, espaces du menu ⋯
 *  - destination.ts : nouvelle démo ou ajout à une démo
 *  - vues.ts : la vue montrée
 *  - accueil.ts : rendu d'après l'état du service
 *  - reglagesExtension.ts : réglages de l'extension
 *  - session.ts : connexion et déconnexion
 *  - autorisations.ts : autorisations facultatives de Chrome
 *  - demarrage.ts : démarrage d'une capture
 *  - enCours.ts : capture en cours
 *  - connexion.ts, nonEnvoye.ts, vueMode.ts, ui.ts : composants
 */
initBase();
// Connexion : champ de mot de passe commun (composants.md §20), œil après frappe. Gardé ici, à sa place dans
// l'ordre de mise en place : le garde de packages/ui (password.guard.test.ts) lit cette ligne dans ce fichier.
$<HTMLInputElement>('password').classList.remove('inp');
enhancePassword($<HTMLInputElement>('password'), { lang });
initMenu();
initModes();
initMic();
initCaptureSettings();
initBanner();
initSpaces();
initDestination();
initHome();
initExtensionSettings();
initSession();
initPermissions();
initStart();
initRecording();
initSent();
initHeight();

// ===== Démarrage du popup : premier rendu, puis mise à jour régulière de l'état =====
void render();
setInterval(() => {
  if (!$('recording').hidden) void render();
}, 1000);
