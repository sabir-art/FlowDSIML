/** VT-08 et VT-09 : ce que le formulaire dit et propose pour chaque champ, d'après son libellé. */

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u2011/g, '-')
    .trim()
    .toLowerCase();

/** Autocomplétion proposée par le téléphone : connue par le type, la clé ou le libellé ; sinon « on ». */
export function autoCompleteOf(
  f: { key: string; type: string; label: string },
  labels: readonly string[],
): string {
  if (f.type === 'email') return 'email';
  if (f.key === 'full_name') return 'name';
  if (f.key === 'company') return 'organization';
  if (f.type === 'tel') return 'tel';
  const label = plain(f.label);
  if (label === 'prenom') return 'given-name';
  // « Nom » seul demande souvent le nom complet
  if (label === 'nom') return labels.some((l) => plain(l) === 'prenom') ? 'family-name' : 'name';
  if (label === 'poste' || label === 'fonction') return 'organization-title';
  return 'on';
}

/**
 * Libellé dans la phrase « Indiquez votre … » : première lettre en minuscule (un sigle reste), sans « Votre » en tête. Une question
 * ou une phrase ne s'y prête pas : null, le message est alors général.
 */
export function labelInSentence(label: string): string | null {
  const s = label.trim().replace(/^(votre|your)\s+/i, '');
  if (!s || s.length > 40 || /[?!:.,;]/.test(s)) return null;
  return /^\p{Lu}(?!\p{Lu})/u.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s;
}
