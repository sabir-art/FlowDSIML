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

export function markMissing(img: Element): void {
  img.setAttribute('src', MISSING_PIXEL);
  img.setAttribute(MISSING_ATTR, 'image');
}
