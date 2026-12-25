/**
 * D20 : domaines nommés dans les textes. Le premier « @ » est dans le texte lui-même (« @{{domains}} ») : à l'écran,
 * « @ml-exemple.fr et @ml-voisine.fr ».
 */
export function atDomains(domains: string[]): string {
  return new Intl.ListFormat('fr', { type: 'conjunction' }).format(domains.map((d, i) => (i ? `@${d}` : d)));
}

/** Un gluon de mots (U+2060) après chaque trait d'union : « @mon-domaine » ne se coupe pas (recette D20). */
export const glued = (s: string) => s.replace(/-/g, '-\u2060');

/** Lot E : domaines nommés sur la carte d'accès, trois au plus, puis « et 2 autres ». */
export function bandDomains(domains: string[], others: (count: number) => string): string {
  if (domains.length <= 3) return atDomains(domains);
  return `${domains
    .slice(0, 3)
    .map((d, i) => (i ? `@${d}` : d))
    .join(', ')} ${others(domains.length - 3)}`;
}
