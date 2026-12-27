import { $, show } from './base';
import { closeMode, syncFeet } from './modes';
import { spaces } from './espaces';

/** Vues du popup : une seule est montrée à la fois, avec son pied et les entrées du menu qui vont avec. */

// ===== Vues : connexion, réglage de la capture, réglages de l'extension, capture en cours =====
export type View = 'login' | 'setup' | 'dest' | 'settings' | 'recording';
export function view(v: View) {
  // Vue du mode : les réglages déplacés reviennent aux Réglages avant toute autre vue que la destination
  if (v !== 'setup' && v !== 'dest') closeMode(false);
  for (const id of ['login', 'setup', 'dest', 'settings', 'recording']) show(id, id === v);
  show('foot-login', v === 'login');
  // Pied commun aux vues de la capture : Réglages, « Vérification avant l’envoi »
  show('foot-setup', v === 'setup' || v === 'dest' || v === 'settings');
  // Engrenage : connecté, sur l'accueil, le choix de démo et les Réglages (pressé tant qu'ils sont ouverts)
  show('settings-btn', v === 'setup' || v === 'dest' || v === 'settings');
  $('settings-btn').setAttribute('aria-pressed', String(v === 'settings'));
  syncFeet();
  show('foot-recording', v === 'recording');
  // Hors session : ni réglages ni déconnexion dans le menu
  show('open-settings', v !== 'login');
  show('logout', v !== 'login');
  show('logout-sep', v !== 'login');
  show('ws-sec', v !== 'login' && spaces.length > 0);
}
