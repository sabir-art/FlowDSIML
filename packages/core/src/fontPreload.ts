/**
 * P2 (docs/tech/poids-lecteur.md) : précharge au build la police du texte, servie par l'application. Sans cela, le
 * navigateur ne la découvre qu'après avoir lu la feuille de style, puis trouvé du texte à afficher. Une seule police
 * (le sous-ensemble latin du texte courant), pour ne pas alourdir le premier écran. Outil de build, hors de l'index
 * du paquet (comme buildEnv.ts) ; aucun import de Vite : le greffon est décrit par sa forme.
 */

/** Ce que Vite donne à `transformIndexHtml` au build : les fichiers produits, par nom. */
interface HtmlContext {
  bundle?: Record<string, { fileName: string }>;
}
interface HtmlTag {
  tag: string;
  attrs: Record<string, string | boolean>;
  injectTo: 'head-prepend';
}

/** Balise de préchargement du fichier de police produit dont le nom contient `match` ; rien si aucun ou plusieurs. */
export function fontPreloadTags(bundle: HtmlContext['bundle'], base: string, match: string): HtmlTag[] {
  const files = Object.values(bundle ?? {})
    .map((f) => f.fileName)
    .filter((f) => f.endsWith('.woff2') && f.includes(match));
  if (files.length !== 1) return [];
  return [
    {
      tag: 'link',
      attrs: {
        rel: 'preload',
        as: 'font',
        type: 'font/woff2',
        crossorigin: true,
        href: `${base}${files[0]}`,
      },
      injectTo: 'head-prepend',
    },
  ];
}

/** Greffon Vite (build seulement) : `match` est un morceau du nom du fichier source, par exemple `latin-wght`. */
export function fontPreload(match: string) {
  let base = '/';
  return {
    name: 'font-preload',
    apply: 'build' as const,
    configResolved(c: { base: string }) {
      base = c.base;
    },
    transformIndexHtml: {
      order: 'post' as const,
      handler: (_html: string, ctx: HtmlContext) => fontPreloadTags(ctx.bundle, base, match),
    },
  };
}
