/**
 * D20 : domaines nommés dans les textes. Le premier « @ » est dans le texte lui-même (« @{{domains}} ») : à l'écran,
 * « @ml-exemple.fr et @ml-voisine.fr ».
 */
export function atDomains(domains: string[]): string {
  return new Intl.ListFormat('fr', { type: 'conjunction' }).format(domains.map((d, i) => (i ? `@${d}` : d)));
}
