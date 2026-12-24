/**
 * Carte d'un lien partagé dans une messagerie (Teams, Slack, WhatsApp) : balises Open Graph du lecteur, les mêmes pour
 * tous les liens et tous les espaces (docs/ux/propositions/carte-partage). Le lecteur est un fichier fixe et l'adresse
 * porte la démo après « # » : la messagerie ne transmet pas cette partie, le titre de la démo n'est donc pas possible.
 * Jamais la marque : certains espaces l'ont retirée. Outil de build, hors de l'index du paquet (comme fontPreload.ts).
 */
export const SHARE_CARD = {
  title: 'Parcours interactif',
  description: 'Ouvrez le lien pour le suivre à votre rythme, étape par étape.',
  imageAlt: 'Aperçu d’une page avec une bulle d’étape',
  image: 'carte-partage.png',
  width: 1200,
  height: 630,
} as const;

interface MetaTag {
  tag: 'meta';
  attrs: Record<string, string>;
  injectTo: 'head';
}

/**
 * Balises de la carte. `origin` : origine publique du lecteur ; une messagerie n'accepte l'image qu'avec une adresse
 * complète, donc sans origine connue la carte n'a pas d'image.
 */
export function shareCardTags(origin: string | undefined, base: string): MetaTag[] {
  const og = (property: string, content: string): MetaTag => ({
    tag: 'meta',
    attrs: { property, content },
    injectTo: 'head',
  });
  const tags = [
    og('og:type', 'website'),
    og('og:locale', 'fr_FR'),
    og('og:title', SHARE_CARD.title),
    og('og:description', SHARE_CARD.description),
    {
      tag: 'meta' as const,
      attrs: { name: 'description', content: SHARE_CARD.description },
      injectTo: 'head' as const,
    },
  ];
  if (!origin || !/^https:\/\//.test(origin)) return tags;
  return [
    ...tags,
    og('og:image', new URL(base + SHARE_CARD.image, origin).href),
    og('og:image:type', 'image/png'),
    og('og:image:width', String(SHARE_CARD.width)),
    og('og:image:height', String(SHARE_CARD.height)),
    og('og:image:alt', SHARE_CARD.imageAlt),
    { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' }, injectTo: 'head' },
  ];
}

/** Greffon Vite : l'origine est VITE_APP_ORIGIN (l'app et le lecteur sont servis par la même origine). */
export function shareCard() {
  let base = '/';
  let origin: string | undefined;
  return {
    name: 'share-card',
    configResolved(c: { base: string; env: Record<string, unknown> }) {
      base = c.base;
      origin = typeof c.env.VITE_APP_ORIGIN === 'string' ? c.env.VITE_APP_ORIGIN : undefined;
    },
    transformIndexHtml: () => shareCardTags(origin, base),
  };
}
