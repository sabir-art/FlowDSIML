import type { EditResult, EditSnapshot } from './agentEdits';

/**
 * AGENT-01 · `translate_texts` (spec agent-01-outils-reportes.md §3) : la carte de « Textes réécrits », avec la langue
 * cible. Le modèle traduit lui-même (quota de l'assistant, aucun coût affiché) ; ce planificateur vérifie la langue et
 * que chaque variable {{…}} reste telle quelle, puis reprend la réécriture de textes (aperçu, seuil des 25, annulation).
 * La traduction de toute la démo, qui crée une version dans une autre langue, reste dans la fenêtre Traduire.
 * Fonction pure. Testé par agentTranslate.test.ts.
 */
export const TRANSLATE_TOOLS: ReadonlySet<string> = new Set(['translate_texts']);
export const TRANSLATE_LANGS = ['fr', 'en', 'de', 'es', 'it', 'nl', 'pt'] as const;

/** Variables d'un texte, triées : une traduction ne les traduit, ne les ajoute ni ne les retire. */
const varsOf = (s: string) =>
  [...s.matchAll(/\{\{\s*([^{}\s]+)\s*\}\}/g)]
    .map((m) => m[1])
    .sort()
    .join('|');

export function planTranslate(
  input: Record<string, unknown>,
  snap: EditSnapshot,
  texts: (input: Record<string, unknown>, snap: EditSnapshot) => EditResult,
): EditResult {
  const lang = input.lang;
  if (typeof lang !== 'string' || !(TRANSLATE_LANGS as readonly string[]).includes(lang))
    return { ok: false, code: 'BAD_INPUT' };
  const r = texts({ items: input.items }, snap);
  if (!r.ok) return r;
  if (r.edit.preview.some((l) => varsOf(l.before) !== varsOf(l.after)))
    return { ok: false, code: 'VARS_CHANGED' };
  return { ok: true, edit: { ...r.edit, tool: 'translate_texts', lang } };
}
