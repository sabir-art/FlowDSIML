/** D20 : domaines nommés dans les textes, « ml-exemple.fr et @ml-voisine.fr » (le premier @ est dans le texte). */
export function atDomains(domains: string[]): string {
  return new Intl.ListFormat('fr', { type: 'conjunction' }).format(domains.map((d, i) => (i ? `@${d}` : d)));
}
