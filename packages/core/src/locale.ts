/**
 * Locale des fonctions Intl (dates et nombres) pour une langue d'interface ou de démo. L'anglais du produit est
 * britannique : « en », « en-US » ou « en-GB » donnent toujours « en-GB » ; toute autre langue donne « fr-FR ».
 * Aucun appel à Intl ni à toLocale*String() ne reçoit la langue brute (« en » donnerait le format américain).
 */
export function intlLocale(lang: string | null | undefined): 'en-GB' | 'fr-FR' {
  return (lang ?? '').toLowerCase().startsWith('en') ? 'en-GB' : 'fr-FR';
}
