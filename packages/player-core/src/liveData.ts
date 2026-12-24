/**
 * Lecture vivante : blocs de données écrits dans la page (<script type="application/json">, ld+json). Ils ne
 * s'exécutent pas ; beaucoup d'applications y lisent leur configuration au démarrage. Même règle à la réception
 * (supabase/functions/html-ingest/live.ts), un test y compare les deux.
 */

const TYPES = new Set(['application/json', 'application/ld+json']);
/** Attributs tels que le navigateur les écrit (nom="valeur"), et rien d'autre. */
const ATTRS = /^(?:\s+[a-z][a-z0-9_:.-]*="[^"<>]*")*\s*$/i;
const ATTR = /\s([a-z][a-z0-9_:.-]*)="([^"<>]*)"/gi;
const KEPT = /^(?:type|id|class|name|data-[a-z0-9_.-]+)$/;

/**
 * Bloc de données réécrit, ou chaîne vide. Le type doit être exactement l'un des deux admis (ni autre casse, ni espace,
 * ni paramètre, ni second attribut type), sans src, et le contenu se lire en JSON. Le texte est gardé tel quel (un grand
 * nombre relu puis réécrit perdrait des chiffres), « < » mis à part : il ne peut plus fermer la balise.
 */
export function dataBlock(attrs: string, text: string): string {
  if (!ATTRS.test(attrs)) return '';
  const all = [...attrs.matchAll(ATTR)].map((m) => ({ name: m[1]!.toLowerCase(), value: m[2]! }));
  const types = all.filter((a) => a.name === 'type');
  if (types.length !== 1 || !TYPES.has(types[0]!.value) || all.some((a) => a.name === 'src')) return '';
  try {
    JSON.parse(text);
  } catch {
    return '';
  }
  const kept = all.filter((a) => KEPT.test(a.name)).map((a) => ` ${a.name}="${a.value}"`);
  return `<script${kept.join('')}>${text.replace(/</g, '\\u003c')}</script>`;
}
