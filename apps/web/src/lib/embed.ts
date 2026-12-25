import { PLAYER_URL } from './env';

export const publicDemoUrl = (demoId: string) => `${PLAYER_URL}/#/d/${demoId}`;
/** L28 082 : adresse personnalisée (partie lisible + suffixe tiré par le serveur). */
export const addressUrl = (address: string) => `${PLAYER_URL}/#/l/${address}`;
/** Adresse affichée sans « https:// » (la copie garde l'adresse entière). */
const withoutScheme = (url: string) => url.replace(/^https?:\/\//, '');
/** Aperçu de l'adresse personnalisée, telle qu'on peut la recopier à la main. */
export const addressPreview = (address: string) => withoutScheme(addressUrl(address));
/**
 * SH-02 : lien raccourci à l'écran, « demos.exemple/#/d/0b5c1f…0001 ». L'identifiant est coupé au milieu ; une adresse
 * personnalisée reste lisible en entier. « /#/ » est gardé : une adresse affichée doit s'ouvrir si on la recopie.
 */
export const shortUrl = (url: string) =>
  withoutScheme(url).replace(
    /\b([0-9a-f]{6})[0-9a-f]{2}(?:-[0-9a-f]{4}){3}-[0-9a-f]{8}([0-9a-f]{4})\b/i,
    '$1…$2',
  );
export const shareLinkUrl = (token: string) => `${PLAYER_URL}/#/l/${token}`;

/** Snippet d'intégration responsive (ratio 16:10 + barre du player). */
export function embedSnippet(url: string, title: string): string {
  const safeTitle = title.replace(/[<>"&]/g, '');
  return `<div style="position:relative;width:100%;padding-bottom:calc(62.5% + 44px);height:0">
  <iframe src="${url}" title="${safeTitle}" loading="lazy" allow="fullscreen; clipboard-write"
    style="position:absolute;inset:0;width:100%;height:100%;border:0;border-radius:12px"></iframe>
</div>`;
}

/** L19b : page publique d'une démo. */
export const publicPageUrl = (demoId: string) => `${PLAYER_URL}/#/p/${demoId}`;

/** L25-14 : page personnalisée d'un lien (code de 12 caractères tiré par la base). */
export const personalPageUrl = (demoId: string, code: string) => `${PLAYER_URL}/#/p/${demoId}/${code}`;
