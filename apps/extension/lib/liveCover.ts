/**
 * Masquage en direct pendant un enregistrement vidéo : l'élément masqué devient un aplat gris uni. Un flou laisse
 * lire un grand texte ; un aplat ne laisse rien lire, à aucune taille. Le masque reste porté par le contenu
 * (attribut posé par l'extension, règle CSS de l'extension) : il défile avec lui, sans retard, et rien n'est
 * écrit dans le style de l'élément.
 * La règle est posée deux fois : par le service de fond comme feuille de l'utilisateur (une règle « !important »
 * de la page ne peut pas l'emporter), et par la barre comme secours. Fonction pure, testée ; contrôles :
 * e2e/masque-lisibilite.e2e.cjs et e2e/video-masque.e2e.cjs.
 */

/** Attribut posé sur un élément masqué en direct. */
export const COVER_ATTR = 'data-fd-masked';

/** Gris neutre du masque (aucune couleur de marque), le même que le surlignage des portions de texte. */
export const COVER_GRAY = '#8f8f8f';

/** Débord du rectangle autour de la boîte de l'élément, en pixels (jambages, accents). */
export const COVER_PAD = 2;

/**
 * Le contraste à zéro rend tout en gris moyen (la moitié de l'échelle, 127,5 sur 255) ; ce facteur de luminosité
 * le ramène au gris du masque (143 sur 255, #8f8f8f).
 */
const TO_GRAY = 1.1216;

/**
 * Règle CSS de l'aplat : fond gris imposé (les parties transparentes de l'élément deviennent opaques), coins
 * droits, débord de 2 px, puis contraste à zéro (texte, image, bordure et fond prennent le même gris) ramené au
 * gris du masque.
 */
export function coverCss(attr = COVER_ATTR): string {
  return (
    `[${attr}]{background-color:${COVER_GRAY}!important;border-radius:0!important;` +
    `box-shadow:0 0 0 ${COVER_PAD}px ${COVER_GRAY}!important;` +
    `filter:contrast(0) brightness(${TO_GRAY})!important}`
  );
}
