import { PREDEFINED_VARIABLES } from '@flowdsiml/core';
import type { EditResult, EditSnapshot } from './agentEdits';

/**
 * Outils « plus tard », groupe 1 : variables de l'espace (AGENT-01 §1 quater, décision UX du 17/12). Fonctions pures.
 *  - apply_variable (M) : dans un texte de la démo ouverte (même désignation que set_texts), chaque occurrence d'un
 *    passage est remplacée par la variable ; l'aperçu montre la variable en puce, jamais en {{…}}.
 *  - add_variable (M) : variable créée dans l'espace (« Nouvelle variable de l'espace : Entreprise (par défaut :
 *    « votre entreprise ») »). Visible dans toutes les démos, elle n'y change rien tant qu'on ne l'y met pas.
 *  - set_variable : libellé ou valeur par défaut. M si la variable ne sert que dans la démo ouverte ou nulle part ;
 *    C si elle sert aussi dans d'autres démos (fenêtre « dans tout l'espace », le serveur demande le clic).
 *  - delete_variable (C) : variable utilisée nulle part (fenêtre réduite). Utilisée : refus VAR_USED (décision du chef
 *    du 17/12 : pas de remplacement par la valeur par défaut dans tout l'espace pour l'instant).
 *  Usages lus juste avant le calcul (`snap.usage`, fonction variable_usage).
 * Testé par agentVariables.test.ts.
 */
export const VARIABLE_TOOLS: ReadonlySet<string> = new Set([
  'apply_variable',
  'add_variable',
  'set_variable',
  'delete_variable',
]);
/** Outils dont le calcul attend les usages de la variable (variable_usage). */
export const USAGE_TOOLS: ReadonlySet<string> = new Set(['set_variable', 'delete_variable']);

type Patch = Record<string, unknown>;
const bad = (code: 'UNKNOWN_TARGET' | 'BAD_INPUT' | 'NO_CHANGE' | 'VAR_USED'): EditResult => ({
  ok: false,
  code,
});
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

/** Variable de l'espace visée (les variables prédéfinies du catalogue ne se modifient pas) et ses usages lus. */
function target(input: Patch, snap: EditSnapshot) {
  const key = String(input.key ?? '');
  const v = (snap.variables ?? []).find((x) => x.key === key);
  const usage = snap.usage?.key === key ? snap.usage : undefined;
  return v && v.id ? { v: { ...v, id: v.id }, usage } : null;
}

export function planSetVariable(input: Patch, snap: EditSnapshot): EditResult {
  for (const k of Object.keys(input)) if (!['key', 'label', 'value'].includes(k)) return bad('BAD_INPUT');
  const t = target(input, snap);
  if (!t) return bad('UNKNOWN_TARGET');
  const label =
    input.label === undefined ? undefined : typeof input.label === 'string' ? input.label.trim() : null;
  const value =
    input.value === undefined ? undefined : typeof input.value === 'string' ? input.value.trim() : null;
  if (
    label === null ||
    value === null ||
    label === '' ||
    (label?.length ?? 0) > 80 ||
    (value?.length ?? 0) > 200
  )
    return bad('BAD_INPUT');
  if (/[{}]/.test(`${label ?? ''}${value ?? ''}`)) return bad('BAD_INPUT');
  // Usages inconnus : rien n'est fait sans les avoir lus
  if (!t.usage) return bad('UNKNOWN_TARGET');
  const before = { label: t.v.label ?? '', default_value: t.v.default_value ?? '' };
  const after = { label: label ?? before.label, default_value: value ?? before.default_value };
  const preview = [
    ...(after.label !== before.label
      ? [
          {
            field: 'varLabel' as const,
            kind: 'setting' as const,
            before: before.label,
            after: after.label,
            step: 0,
          },
        ]
      : []),
    ...(after.default_value !== before.default_value
      ? [
          {
            field: 'varDefault' as const,
            kind: 'setting' as const,
            before: before.default_value,
            after: after.default_value,
            step: 0,
          },
        ]
      : []),
  ];
  if (!preview.length) return bad('NO_CHANGE');
  // §1 quater : utilisée aussi ailleurs → fenêtre « dans tout l'espace » (titres lisibles seulement)
  const wide = t.usage.elsewhere > 0;
  return {
    ok: true,
    edit: {
      tool: 'set_variable',
      step: 0,
      part: 'variable',
      count: preview.length,
      changes: [{ table: 'variables', id: t.v.id, before, after }],
      preview,
      ...(wide
        ? {
            confirm: {
              kind: 'set_variable' as const,
              count: t.usage.demos?.length ?? 0,
              items: [],
              title: before.label || t.v.key,
              demos: t.usage.demos ?? [],
              hidden: t.usage.hidden ?? 0,
              lines: preview.map((p) => ({
                field: p.field === 'varLabel' ? ('label' as const) : ('value' as const),
                before: p.before,
                after: p.after,
              })),
            },
          }
        : {}),
    },
  };
}

export function planDeleteVariable(input: Patch, snap: EditSnapshot): EditResult {
  for (const k of Object.keys(input)) if (k !== 'key') return bad('BAD_INPUT');
  const t = target(input, snap);
  if (!t || !t.usage) return bad('UNKNOWN_TARGET');
  if (t.usage.here + t.usage.elsewhere > 0) return bad('VAR_USED');
  return {
    ok: true,
    edit: {
      tool: 'delete_variable',
      step: 0,
      part: 'variable',
      count: 1,
      changes: [],
      preview: [
        { field: 'deletedVariable', kind: 'setting', before: t.v.label || t.v.key, after: '', step: 0 },
      ],
      struct: { op: 'delete_variable', id: t.v.id },
      confirm: { kind: 'delete_variable', count: 1, items: [], title: t.v.label || t.v.key },
    },
  };
}
