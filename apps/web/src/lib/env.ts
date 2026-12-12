/** Variables obligatoires au build (vite.config.ts) : aucune valeur par défaut dans le code. */
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || '';
export const SUPABASE_ANON_KEY: string = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
export const PLAYER_URL: string = (import.meta.env.VITE_PLAYER_URL || 'http://localhost:5174').replace(
  /\/$/,
  '',
);
/** URL absolue de l'app (pour les redirections d'auth). */
export const APP_URL = `${window.location.origin}${import.meta.env.BASE_URL}`;
/**
 * L26-10 : adresse publique de l'app pour la télécommande (QR code et adresse courte affichée). Par
 * défaut, l'adresse courante ; à fixer au build quand l'app est servie derrière une autre adresse.
 */
export const REMOTE_ORIGIN: string = (
  import.meta.env.VITE_REMOTE_ORIGIN || `${window.location.origin}${window.location.pathname}`
).replace(/\/$/, '');
/** L48-A §1 : page de l'extension dans la boutique du navigateur (variable de build ; vide : pas de lien). */
export const EXTENSION_URL: string = (import.meta.env.VITE_EXTENSION_URL || '').trim();
/** Dernière version publiée de l'extension (variable de build ; à défaut, la dernière version connue). */
export const EXTENSION_LATEST: string = (import.meta.env.VITE_EXTENSION_VERSION || '0.3.1').trim();
/**
 * EXT-CONNECT : identifiant de l'extension (Chrome Web Store, ou chargée en développement). Vide :
 * « Capturer cette page » du Sandbox explique comment installer l'extension.
 */
export const EXTENSION_ID: string = (import.meta.env.VITE_EXTENSION_ID || '').trim();
/**
 * AGENT-01 A2b : l'assistant de l'éditeur parle à l'agent (seul endroit qui lit ce drapeau). Variable de build
 * VITE_AGENT=1 ; en développement seulement (serveur Vite des e2e), `localStorage['fd.agent'] = '1'` l'allume aussi.
 * Absent en production jusqu'à A3 (décision du chef, 08/12 ; dette « retirer VITE_AGENT en A3 »).
 */
export const AGENT_ENABLED: boolean =
  import.meta.env.VITE_AGENT === '1' ||
  (import.meta.env.DEV &&
    (() => {
      try {
        return localStorage.getItem('fd.agent') === '1';
      } catch {
        return false;
      }
    })());
/**
 * VER-01 : version de l'outil, « 2026.12.12 · e4c41b9 » (date du commit à l'heure de Paris et ses 7 premiers
 * caractères), passée par deploy.yml au build. Vide en local et en CI : « Version de développement ».
 */
export const APP_VERSION: string = (import.meta.env.VITE_APP_VERSION || '').trim();
