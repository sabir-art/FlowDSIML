/**
 * Configuration publique de l'extension (injectée au build par WXT via import.meta.env). Adresse et clé
 * Supabase obligatoires au build (wxt.config.ts) : aucune valeur par défaut dans le code.
 */
export const SUPABASE_URL: string = import.meta.env.WXT_SUPABASE_URL || '';
export const SUPABASE_ANON_KEY: string = import.meta.env.WXT_SUPABASE_ANON_KEY || '';
export const APP_URL: string = import.meta.env.WXT_APP_URL || 'http://localhost:5173';
/**
 * 0.4.25 : page de l'app ouverte une fois, à la première installation (elle présente l'extension). La construction
 * des tests ne l'ouvre pas : un onglet de plus au lancement fausserait « l'onglet actif » de chaque e2e ; le
 * comportement est vérifié sur la construction de la boutique (e2e/permissions.e2e.cjs).
 */
export const WELCOME_URL = `${APP_URL.replace(/\/$/, '')}/#/extension`;
export const WELCOME_ON_INSTALL: boolean = import.meta.env.WXT_E2E !== '1';
/**
 * EXT-STORE, option B (décision du chef, 21 novembre) : la version de la boutique n'a pas `debugger`
 * (Chrome ne permet pas de la rendre facultative). Format mobile et page entière restent visibles en
 * « Bientôt » ; la taille d'onglet passe par windows.update. WXT_DEBUGGER=1 au build rétablit l'option A.
 */
/**
 * « Se connecter avec TutoClick » : le bouton du popup n'est montré que si la page de l'app qui donne
 * l'accord existe (WXT_APP_CONNECT=1 au build), et dans les constructions de test. La réception du code, elle,
 * est toujours en place : sans demande ouverte par le popup, elle refuse tout.
 */
export const APP_CONNECT: boolean =
  import.meta.env.WXT_APP_CONNECT === '1' || import.meta.env.WXT_E2E === '1';
export const DEBUGGER: boolean = import.meta.env.WXT_DEBUGGER === '1';
/**
 * L23 : scripts chargés à la demande gardés dans l'enregistrement vivant (`chunks`). Désactivé dans le paquet
 * tant que le lecteur et la réception qui les servent ne sont pas en ligne (WXT_LIVE_CHUNKS=1 au build pour
 * l'activer). Dans une construction de test, un essai l'allume pour lui seul (`fd.e2e.liveChunks`).
 */
export const LIVE_CHUNKS: boolean = import.meta.env.WXT_LIVE_CHUNKS === '1';
/**
 * L20 : cadres du même site gardés dans l'enregistrement vivant (`frames`). Même règle que LIVE_CHUNKS : éteint
 * dans le paquet tant que le lecteur et la réception ne sont pas en ligne (WXT_LIVE_FRAMES=1 au build) ; un
 * essai l'allume pour lui seul (`fd.e2e.liveFrames`).
 */
export const LIVE_FRAMES: boolean = import.meta.env.WXT_LIVE_FRAMES === '1';
/**
 * 0.4.5 : cadres écrits dans la page vers une vidéo ou une carte admise, gardés dans l'enregistrement vivant.
 * Même règle que LIVE_CHUNKS et LIVE_FRAMES : éteint dans le paquet tant que le chef ne l'allume pas
 * (WXT_LIVE_EMBEDS=1 au build) ; un essai l'allume pour lui seul (`fd.e2e.liveEmbeds`).
 */
export const LIVE_EMBEDS: boolean = import.meta.env.WXT_LIVE_EMBEDS === '1';
