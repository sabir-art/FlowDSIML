/**
 * P0 du client (vidéo : ni son ni caméra). Le document hors écran qui enregistre ne peut pas afficher la
 * demande d'autorisation de Chrome : sans autorisation déjà donnée à l'extension, getUserMedia y échoue.
 * Avant un enregistrement avec micro ou webcam, on regarde l'état (navigator.permissions.query) :
 *  - accordé : la capture démarre ;
 *  - à demander : une page de l'extension s'ouvre dans un onglet, affiche la demande de Chrome, puis relance
 *    la capture ;
 *  - refusé : message clair (popup, page, barre), jamais un échec silencieux.
 */
export type PermState = 'granted' | 'prompt' | 'denied';
export interface MediaWant {
  mic: boolean;
  webcam: boolean;
}
export interface MediaStates {
  mic: PermState;
  camera: PermState;
}
export type AccessPlan =
  | { action: 'start' }
  | { action: 'ask'; mic: boolean; camera: boolean }
  | { action: 'blocked'; mic: boolean; camera: boolean };

/** Demande en attente d'autorisation (stockage local), relancée par la page d'autorisation. */
export const PENDING_MEDIA_KEY = 'fd.pendingVideo';

/** État lu par l'API Permissions ; inconnu (API absente, nom refusé) : à demander. */
export function asPermState(s: string | undefined | null): PermState {
  return s === 'granted' || s === 'denied' ? s : 'prompt';
}

export function accessPlan(want: MediaWant, st: MediaStates): AccessPlan {
  const mic = want.mic;
  const camera = want.webcam;
  const blocked = { mic: mic && st.mic === 'denied', camera: camera && st.camera === 'denied' };
  if (blocked.mic || blocked.camera) return { action: 'blocked', ...blocked };
  const ask = { mic: mic && st.mic === 'prompt', camera: camera && st.camera === 'prompt' };
  if (ask.mic || ask.camera) return { action: 'ask', ...ask };
  return { action: 'start' };
}

/** Adresse de la page d'autorisation, avec ce qu'elle doit demander. */
export const accessPagePath = (p: { mic: boolean; camera: boolean }) =>
  `/permissions.html?mic=${p.mic ? 1 : 0}&camera=${p.camera ? 1 : 0}`;
