/**
 * D23 (r105, r118) : TutoClick fonctionne en français seulement. Le bouton de langue du lecteur est caché ; son
 * code reste en place, prêt pour une autre langue (même drapeau que apps/web/src/lib/uneLangue.ts, le lecteur
 * n'importe rien de l'app).
 */
export const ONE_LANGUAGE: boolean = true;

/**
 * Langue d'interface des pages publiques (Centre, page publique, écrans d'accès, lecteur) : le français tant que
 * ONE_LANGUAGE ; la langue du navigateur ne compte plus (décision du chef du 19/12, rattachée à r118). Les
 * analytics gardent, eux, la vraie langue du visiteur (critère « Langue » des segments, api.ts).
 */
export const browserLocale = (): string => (ONE_LANGUAGE ? 'fr-FR' : navigator.language);
