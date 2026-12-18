import type { EditResult, EditSnapshot, PreviewLine } from './agentEdits';

/**
 * Derniers outils « plus tard » : champs du formulaire de la démo (spec agent-01-outils-plus-tard.md §4). Les 3 types
 * de l'éditeur seulement (e-mail, texte, téléphone) ; l'e-mail reste unique et obligatoire. Classe M, sur la ligne du
 * formulaire (`forms.fields`) : « Annuler » remet la liste d'avant. Les leads déjà reçus ne changent pas.
 * Fonctions pures ; testé par agentFormFields.test.ts.
 */
export const FORM_FIELD_TOOLS: ReadonlySet<string> = new Set(['add_form_field', 'set_form_field']);
export const MAX_FIELDS = 8;

type Patch = Record<string, unknown>;
type Field = { key: string; label: string; type: 'email' | 'text' | 'tel'; required: boolean };
const fieldsOf = (v: unknown): Field[] => (Array.isArray(v) ? (v as Field[]) : []);
const bad = (
  code:
    | 'NO_FORM'
    | 'FORM_EMAIL_DUP'
    | 'FORM_EMAIL_REQUIRED'
    | 'FORM_FIELDS_MAX'
    | 'BAD_INPUT'
    | 'UNKNOWN_TARGET'
    | 'NO_CHANGE',
  params?: Record<string, string | number>,
): EditResult => ({ ok: false, code, ...(params ? { params } : {}) });

/** Clé d'un nouveau champ, tirée du libellé (« Téléphone » → « telephone »), unique dans le formulaire. */
export function fieldKey(label: string, taken: readonly string[]): string {
  const base =
    label
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 30) || 'champ';
  const key = /^[a-z]/.test(base) ? base : `champ_${base}`;
  let out = key;
  for (let i = 2; taken.includes(out); i++) out = `${key}_${i}`;
  return out;
}

function formOf(snap: EditSnapshot) {
  const form = (snap.forms ?? [])[0];
  return form ? { form, fields: fieldsOf(form.fields) } : null;
}

export function planAddFormField(input: Patch, snap: EditSnapshot): EditResult {
  for (const k of Object.keys(input)) if (!['label', 'type', 'required'].includes(k)) return bad('BAD_INPUT');
  const f = formOf(snap);
  if (!f) return bad('NO_FORM');
  // Un seul e-mail : celui qui reçoit les leads
  if (input.type === 'email') return bad('FORM_EMAIL_DUP');
  if (input.type !== 'text' && input.type !== 'tel') return bad('BAD_INPUT');
  const label = typeof input.label === 'string' ? input.label.trim() : '';
  if (!label || label.length > 120 || /[{}]/.test(label)) return bad('BAD_INPUT');
  if (input.required !== undefined && typeof input.required !== 'boolean') return bad('BAD_INPUT');
  if (f.fields.length >= MAX_FIELDS) return bad('FORM_FIELDS_MAX', { max: MAX_FIELDS });
  const field: Field = {
    key: fieldKey(
      label,
      f.fields.map((x) => x.key),
    ),
    label,
    type: input.type,
    required: input.required === true,
  };
  const preview: PreviewLine[] = [
    {
      field: 'formFieldNew',
      kind: 'setting',
      before: '',
      after: JSON.stringify({ label, type: field.type, required: field.required }),
      step: 0,
    },
  ];
  return {
    ok: true,
    edit: {
      tool: 'add_form_field',
      step: 0,
      part: 'form',
      count: 1,
      changes: [
        {
          table: 'forms',
          id: f.form.id,
          before: { fields: f.fields },
          after: { fields: [...f.fields, field] },
        },
      ],
      preview,
    },
  };
}

export function planSetFormField(input: Patch, snap: EditSnapshot): EditResult {
  for (const k of Object.keys(input))
    if (!['field', 'label', 'required'].includes(k)) return bad('BAD_INPUT');
  const f = formOf(snap);
  if (!f) return bad('NO_FORM');
  const i = f.fields.findIndex((x) => x.key === input.field);
  const cur = f.fields[i];
  if (!cur) return bad('UNKNOWN_TARGET');
  const label =
    input.label === undefined ? cur.label : typeof input.label === 'string' ? input.label.trim() : '';
  if (!label || label.length > 120 || /[{}]/.test(label)) return bad('BAD_INPUT');
  if (input.required !== undefined && typeof input.required !== 'boolean') return bad('BAD_INPUT');
  const required = input.required === undefined ? cur.required : input.required;
  // L'e-mail reçoit les leads : il reste obligatoire
  if (cur.type === 'email' && !required) return bad('FORM_EMAIL_REQUIRED', { name: cur.label });
  const preview: PreviewLine[] = [];
  if (label !== cur.label)
    preview.push({ field: 'formFieldLabel', kind: 'setting', before: cur.label, after: label, step: 0 });
  if (required !== cur.required)
    preview.push({
      field: 'formFieldRequired',
      kind: 'setting',
      before: String(cur.required),
      after: String(required),
      step: 0,
    });
  if (!preview.length) return bad('NO_CHANGE');
  const next = f.fields.map((x, j) => (j === i ? { ...x, label, required } : x));
  return {
    ok: true,
    edit: {
      tool: 'set_form_field',
      step: 0,
      part: 'form',
      count: preview.length,
      changes: [{ table: 'forms', id: f.form.id, before: { fields: f.fields }, after: { fields: next } }],
      preview,
      // « Modifier le champ « Téléphone » » → « Champ « Téléphone » modifié » : le nom d'avant
      labelParams: { name: cur.label },
    },
  };
}
