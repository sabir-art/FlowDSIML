/**
 * Locale des fonctions Intl (dates et nombres) pour une langue d'interface ou de démo. L'anglais du produit est
 * britannique : « en », « en-US » ou « en-GB » donnent toujours « en-GB » ; toute autre langue donne « fr-FR ».
 * Aucun appel à Intl ni à toLocale*String() ne reçoit la langue brute (« en » donnerait le format américain).
 */
export function intlLocale(lang: string | null | undefined): 'en-GB' | 'fr-FR' {
  return (lang ?? '').toLowerCase().startsWith('en') ? 'en-GB' : 'fr-FR';
}

/**
 * Date formatée par Intl, avec « 1er » pour le premier jour du mois en français quand le mois est écrit en lettres
 * (« 1er décembre 2026 », « 1er déc. 2026 ») ; une date tout en chiffres (« 01/12/2026 ») ne change pas. Sert à
 * l'app (formatDate) et à l'attestation (packages/exports).
 */
export function formatDateWith(locale: 'en-GB' | 'fr-FR', opts: Intl.DateTimeFormatOptions, d: Date): string {
  const fmt = new Intl.DateTimeFormat(locale, opts);
  if (locale !== 'fr-FR' || (opts.month !== 'long' && opts.month !== 'short')) return fmt.format(d);
  return fmt
    .formatToParts(d)
    .map((p) => (p.type === 'day' && p.value === '1' ? '1er' : p.value))
    .join('');
}

/**
 * Date courte (arbitrage de l'UX du 01/01/2027) : l'année n'est écrite que si ce n'est pas l'année en cours (« 24 nov. »,
 * « 24 nov. 2026 »). L'année se compare dans le fuseau demandé, celui du lecteur par défaut. `opts` porte le reste :
 * mois en toutes lettres, heure, fuseau.
 */
export function formatShortDate(
  locale: 'en-GB' | 'fr-FR',
  d: Date,
  opts: Intl.DateTimeFormatOptions = {},
  now: Date = new Date(),
): string {
  const year = new Intl.DateTimeFormat('en-GB', { year: 'numeric', timeZone: opts.timeZone });
  const same = year.format(d) === year.format(now);
  return formatDateWith(
    locale,
    { day: 'numeric', month: 'short', ...opts, ...(same ? {} : { year: 'numeric' }) },
    d,
  );
}
