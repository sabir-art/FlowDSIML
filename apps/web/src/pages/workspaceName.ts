import { PUBLIC_MAIL_DOMAINS } from './learners/progress';

/** Terminaisons en deux parties (« .co.uk », « .asso.fr ») : la première partie devant un code de pays. */
const SECOND_LEVEL = new Set(['co', 'com', 'net', 'org', 'gov', 'gouv', 'ac', 'edu', 'asso', 'or', 'ne']);

/**
 * N-06 : nom proposé pour le premier espace, tiré du domaine de l'adresse e-mail (« camille@crm.acme-formation.example » →
 * « Acme Formation »). Vide pour une messagerie grand public, ou si le nom trouvé a moins de deux lettres.
 */
export function spaceNameFrom(email: string | null | undefined): string {
  const domain = (email ?? '').split('@')[1]?.trim().toLowerCase() ?? '';
  if (PUBLIC_MAIL_DOMAINS.has(domain) || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) return '';
  const parts = domain.split('.');
  const country = parts.at(-1)!.length === 2;
  const label = parts.at(country && parts.length > 2 && SECOND_LEVEL.has(parts.at(-2)!) ? -3 : -2)!;
  // Nom écrit dans un autre alphabet, codé pour l'adresse (« xn--… ») : illisible
  if (label.startsWith('xn--') || label.replace(/[^a-z]/g, '').length < 2) return '';
  return label
    .split('-')
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * « de » s'élide-t-il devant ce prénom ? Oui devant une voyelle, et devant un « y » suivi d'une consonne (« d’Yves », mais
 * « de Yann »). Devant un « h », l'usage hésite (« de Hugo », « d’Hélène ») : « de ».
 */
export function elides(name: string): boolean {
  const plain = name.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  return /^([aeiouœæ]|y[^aeiouœæ])/.test(plain);
}
