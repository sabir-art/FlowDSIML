import { PREDEFINED_VARIABLES } from '@flowdsiml/core';
import type { EditResult, EditSnapshot } from './agentEdits';

/**
 * Outils « plus tard », groupe 1 : variables de l'espace (AGENT-01 §1 quater, décision UX du 17/12). Fonctions pures.
 *  - apply_variable (M) : dans un texte de la démo ouverte (même désignation que set_texts), chaque occurrence d'un
 *    passage est remplacée par la variable ; l'aperçu montre la variable en puce, jamais en {{…}}.
 *  - add_variable (M) : variable créée dans l'espace (« Nouvelle variable de l'espace : Entreprise (par défaut :
 *    « votre entreprise ») »). Visible dans toutes les démos, elle n'y change rien tant qu'on ne l'y met pas.
 * Testé par agentVariables.test.ts.
 */
export const VARIABLE_TOOLS: ReadonlySet<string> = new Set(['apply_variable', 'add_variable']);

type Patch = Record<string, unknown>;
const bad = (code: 'UNKNOWN_TARGET' | 'BAD_INPUT' | 'NO_CHANGE'): EditResult => ({ ok: false, code });
const KEY = /^[a-z][a-z0-9_]{0,39}$/;

/** Clés connues : variables de l'espace et variables prédéfinies du catalogue. */
export function knownKey(snap: EditSnapshot, key: string): boolean {
  return (
    KEY.test(key) &&
    ((snap.variables ?? []).some((v) => v.key === key) || PREDEFINED_VARIABLES.some((v) => v.key === key))
  );
}

/** Texte actuel désigné comme dans set_texts (« s:<étape>:title », « h:<bulle>:body »). */
function currentText(snap: EditSnapshot, item: string): string | null {
  const [kind, id, field] = item.split(':');
  if (field !== 'title' && field !== 'body') return null;
  const row: Patch | undefined =
    kind === 's'
      ? (snap.steps.find((s) => s.id === id) as Patch | undefined)
      : kind === 'h'
        ? (snap.hotspots.find((h) => h.id === id) as Patch | undefined)
        : undefined;
  return row ? String(row[field] ?? '') : null;
}

export function planApplyVariable(
  input: Patch,
  snap: EditSnapshot,
  setTexts: (input: Patch, snap: EditSnapshot) => EditResult,
): EditResult {
  for (const k of Object.keys(input)) if (!['key', 'item', 'find'].includes(k)) return bad('BAD_INPUT');
  const key = String(input.key ?? '');
  const item = String(input.item ?? '');
  const find = typeof input.find === 'string' ? input.find : '';
  if (!knownKey(snap, key)) return bad('UNKNOWN_TARGET');
  const text = currentText(snap, item);
  if (text === null) return bad('UNKNOWN_TARGET');
  // Le passage remplacé est en clair ; une autre variable n'est jamais réécrite
  if (!find.trim() || find.length > 200 || /[{}]/.test(find)) return bad('BAD_INPUT');
  if (!text.includes(find)) return bad('NO_CHANGE');
  const r = setTexts({ items: [{ id: item, text: text.split(find).join(`{{${key}}}`) }] }, snap);
  return r.ok ? { ok: true, edit: { ...r.edit, tool: 'apply_variable' } } : r;
}

export function planAddVariable(input: Patch, snap: EditSnapshot): EditResult {
  for (const k of Object.keys(input)) if (!['key', 'label', 'value'].includes(k)) return bad('BAD_INPUT');
  const key = String(input.key ?? '');
  const label = typeof input.label === 'string' ? input.label.trim() : '';
  const value = typeof input.value === 'string' ? input.value.trim() : '';
  if (!KEY.test(key) || !label || label.length > 80 || value.length > 200 || /[{}]/.test(label + value))
    return bad('BAD_INPUT');
  // Une clé déjà prise (espace ou catalogue) n'est pas recréée
  if (knownKey(snap, key)) return bad('NO_CHANGE');
  return {
    ok: true,
    edit: {
      tool: 'add_variable',
      step: 0,
      part: 'variable',
      count: 1,
      changes: [],
      preview: [{ field: 'newVariable', kind: 'setting', before: '', after: `${label}|${value}`, step: 0 }],
      struct: { op: 'add_variable', key, label, value },
    },
  };
}
