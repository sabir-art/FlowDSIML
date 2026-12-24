/**
 * Recette UX 0.4.3 (EXT-043-02) : adresse e-mail montrée à demi, pour confirmer un envoi sans l'afficher
 * en entier (« c•••@•••.example »). On garde la première lettre et l'extension du domaine.
 */
export function maskEmail(email: string): string {
  const [name, domain] = email.trim().split('@');
  if (!name || !domain) return '•••';
  const dot = domain.lastIndexOf('.');
  const tld = dot > 0 ? domain.slice(dot) : '';
  return `${name[0]}•••@•••${tld}`;
}
