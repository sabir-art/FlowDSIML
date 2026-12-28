/**
 * 0.4.34 (demande de l'UX) : image de la page qui n'a pas pu être copiée (serveur trop lent, refus du site). Dans la
 * copie fixe comme dans la page rejouée, elle garde sa place, son texte de remplacement et ses styles, et devient une
 * zone neutre : jamais l'icône « image cassée » du navigateur, qui fait croire à une démo en panne.
 */
export const MISSING_ATTR = 'data-fd-missing';
/** Un pixel transparent : l'image existe, donc ni icône ni texte de remplacement affiché. */
const MISSING_PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
/** Lisible sur fond clair comme sur fond sombre, sans icône ni texte. */
export const MISSING_CSS =
  'img[data-fd-missing]{background:rgba(127,127,127,.12);outline:1px dashed rgba(127,127,127,.45);outline-offset:-1px}';

/** Valeur d'attribut qui ressemble à une adresse de ressource (lien absolu, chemin, fichier d'image). */
const ADDRESS = /^\s*(https?:)?\/\/|^\s*\.{0,2}\/|\.(png|jpe?g|gif|webp|svg|avif|bmp|ico)(\?|#|\s|$)/i;

/**
 * Rien de l'image ne reste : ni son adresse, ni un morceau de la ressource. Les attributs `data-*` de la page qui
 * portent une adresse (images chargées plus tard, variantes) sont retirés avec `srcset` et `sizes`.
 */
export function markMissing(img: Element): void {
  img.setAttribute('src', MISSING_PIXEL);
  img.removeAttribute('srcset');
  img.removeAttribute('sizes');
  for (const a of [...img.attributes]) {
    const name = a.name.toLowerCase();
    if (name.startsWith('data-') && !name.startsWith('data-fd-') && ADDRESS.test(a.value))
      img.removeAttribute(a.name);
  }
  img.setAttribute(MISSING_ATTR, 'image');
}
