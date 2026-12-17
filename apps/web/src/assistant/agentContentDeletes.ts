import type { Change, EditResult, EditSnapshot } from './agentEdits';

/**
 * Outils « plus tard », fenêtres C (AGENT-01 confirmations §1 quinquies) : supprimer le bouton d'action d'une étape.
 * Fonction pure, comme les autres suppressions : la ligne de l'étape garde tout le reste, seul `cta` passe à null.
 * Pas de corbeille : « Annuler » (carte, Ctrl + Z, « Tout annuler ») remet le bouton pendant la conversation.
 * Testé par agentContentDeletes.test.ts.
 */
export const CONTENT_DELETE_TOOLS: ReadonlySet<string> = new Set(['delete_cta']);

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
