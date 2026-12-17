import type { Change, EditResult, EditSnapshot } from './agentEdits';

/**
 * Outils « plus tard », fenêtres C (AGENT-01 confirmations §1 quinquies) : supprimer le bouton d'action d'une étape,
 * une image ajoutée par-dessus la capture d'une étape.
 * Fonction pure, comme les autres suppressions : la ligne de l'étape garde tout le reste, seul `cta` passe à null.
 * Pas de corbeille : « Annuler » (carte, Ctrl + Z, « Tout annuler ») remet le bouton pendant la conversation.
 * Testé par agentContentDeletes.test.ts.
 */
export const CONTENT_DELETE_TOOLS: ReadonlySet<string> = new Set([
  'delete_cta',
  'delete_image_layer',
  'delete_form',
]);

type Patch = Record<string, unknown>;
const objOf = (v: unknown): Patch => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Patch) : {});

/** Domaine d'une adresse, sans « www. » ; jamais l'adresse complète (§1 quinquies). */
export function domainOf(url: unknown): string | null {
  if (typeof url !== 'string' || !url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

function stepRef(snap: EditSnapshot, ref: unknown) {
  const s = String(ref ?? '').trim();
  const i = /^\d{1,4}$/.test(s) ? Number(s) - 1 : snap.steps.findIndex((x) => x.id === s);
  const step = snap.steps[i];
  return step ? { step, n: i + 1 } : null;
}

export function planDeleteCta(input: Patch, snap: EditSnapshot): EditResult {
  for (const k of Object.keys(input)) if (k !== 'step') return { ok: false, code: 'BAD_INPUT' };
  const r = stepRef(snap, input.step);
  if (!r) return { ok: false, code: 'UNKNOWN_TARGET' };
  const cta = objOf((r.step as Patch).cta);
  const label = String(cta.label ?? '').trim();
  if (!label) return { ok: false, code: 'NO_CHANGE' };
  const change: Change = {
    table: 'steps',
    id: r.step.id,
    before: { cta: (r.step as Patch).cta },
    after: { cta: null },
  };
  return {
    ok: true,
    edit: {
      tool: 'delete_cta',
      step: r.n,
      part: 'delete',
      count: 1,
      changes: [change],
      preview: [{ field: 'deletedCta', kind: 'text', before: label, after: '', step: r.n }],
      confirm: { kind: 'delete_cta', count: 1, items: [], n: r.n, title: label, domain: domainOf(cta.url) },
    },
  };
}

// ===== Image ajoutée (delete_image_layer) =====
type Layer = { id?: string; name?: string; path?: string };
const layersIn = (step: { options?: unknown }): Layer[] => {
  const raw = objOf(step.options).images;
  return Array.isArray(raw) ? (raw as Layer[]) : [];
};
/** Référence d'une image : son identifiant, sinon « <étape>#<rang> » (images d'avant les identifiants). */
const refOf = (stepId: string, l: Layer, i: number) => l.id || `${stepId}#${i}`;
/** Nom montré : le nom du fichier, sinon la fin de son chemin. */
const nameOf = (l: Layer) => (l.name || (l.path ?? '').split('/').pop() || '').trim();

/** Nom coupé au milieu avec « … », extension gardée, 40 caractères au plus (§1 quinquies). */
export function shortName(name: string, max = 40): string {
  if (name.length <= max) return name;
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 && name.length - dot <= 8 ? name.slice(dot) : '';
  const room = max - ext.length - 1;
  const head = Math.ceil(room * 0.65);
  const base = name.slice(0, name.length - ext.length);
  return `${base.slice(0, head)}…${base.slice(base.length - (room - head))}${ext}`;
}

/** Images d'une étape pour get_step : référence et nom, jamais l'adresse du fichier. */
export function layerRefs(step: { id: string; options?: unknown }): Array<{ id: string; name: string }> {
  return layersIn(step).map((l, i) => ({ id: refOf(step.id, l, i), name: nameOf(l) }));
}

export function planDeleteImageLayer(input: Patch, snap: EditSnapshot): EditResult {
  for (const k of Object.keys(input)) if (k !== 'layer') return { ok: false, code: 'BAD_INPUT' };
  const ref = String(input.layer ?? '').trim();
  if (!ref) return { ok: false, code: 'BAD_INPUT' };
  for (const [si, step] of snap.steps.entries()) {
    const list = layersIn(step);
    const i = list.findIndex((l, j) => refOf(step.id, l, j) === ref);
    if (i < 0) continue;
    const opts = objOf(step.options);
    const rest = list.filter((_, j) => j !== i);
    const after: Patch = { ...opts };
    if (rest.length) after.images = rest;
    else delete after.images;
    const name = shortName(nameOf(list[i]!));
    const n = si + 1;
    return {
      ok: true,
      edit: {
        tool: 'delete_image_layer',
        step: n,
        part: 'delete',
        count: 1,
        // Une seule ligne d'étape : « Annuler » remet l'image à la même place, même taille, même rang de calque
        changes: [{ table: 'steps', id: step.id, before: { options: opts }, after: { options: after } }],
        preview: [{ field: 'deletedImage', kind: 'text', before: name || '…', after: '', step: n }],
        confirm: { kind: 'delete_image_layer', count: 1, items: [], n, title: name },
      },
    };
  }
  return { ok: false, code: 'UNKNOWN_TARGET' };
}

// ===== Formulaire (delete_form) =====
/**
 * Formulaire de la démo supprimé : la ligne part (l'éditeur la garde pour « Annuler »), les étapes qui l'affichaient
 * perdent leur branchement. Les leads restent (ils ne pointent pas vers le formulaire). `form` peut manquer quand la
 * démo n'en a qu'un.
 */
export function planDeleteForm(input: Patch, snap: EditSnapshot): EditResult {
  for (const k of Object.keys(input)) if (k !== 'form') return { ok: false, code: 'BAD_INPUT' };
  const forms = snap.forms ?? [];
  const ref = input.form == null ? '' : String(input.form).trim();
  if (!ref && forms.length > 1) return { ok: false, code: 'BAD_INPUT' };
  const form = ref ? forms.find((f) => f.id === ref) : forms[0];
  if (!form) return { ok: false, code: 'UNKNOWN_TARGET' };
  const fields = Array.isArray(form.fields) ? form.fields.length : 0;
  const title = (form.title ?? '').trim();
  return {
    ok: true,
    edit: {
      tool: 'delete_form',
      step: 0,
      part: 'delete',
      count: 1,
      changes: [],
      preview: [{ field: 'deletedForm', kind: 'text', before: title || '…', after: '', step: 0 }],
      struct: { op: 'delete_form', id: form.id },
      confirm: { kind: 'delete_form', count: fields, items: [], title },
    },
  };
}
