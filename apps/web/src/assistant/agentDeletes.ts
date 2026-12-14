import type { ConfirmSpec, Edit, EditResult, EditSnapshot, PreviewLine } from './agentEdits';

/**
 * AGENT-01 C1 : suppressions de classe C (docs/tech/assistant-agent.md §3.2, spec agent-01-confirmations.md §1, §3).
 * Fonctions pures : l'entrée du modèle est validée contre la démo ouverte et traduite en une suppression faite par
 * l'éditeur (`DeleteOp`), et en la fenêtre de confirmation à ouvrir (`ConfirmSpec`). Aucune suppression ne part sans le
 * clic de la personne dans cette fenêtre, quel que soit le mode. Testé par agentDeletes.test.ts.
 */
export type DeleteOp =
  /** Étapes mises à la corbeille (restaurables 30 jours) ; `order` : l'ordre d'avant, rempli par l'éditeur. */
  | { op: 'delete_steps'; ids: string[]; order?: string[]; log?: number }
  /** Bulles supprimées ; `removed` : leurs lignes complètes, gardées pour l'annulation. */
  /** Bulles mises à la corbeille ; `removed` gardé pour l'annulation, `trash` et `log` pour rétablir (AGENT-03 §7). */
  | {
      op: 'delete_hotspots';
      ids: string[];
      removed?: Array<Record<string, unknown>>;
      trash?: string;
      log?: number;
    }
  /** Chapitre supprimé (ses étapes restent) ; `removed` et `steps` gardés pour l'annulation. */
  | { op: 'delete_chapter'; id: string; removed?: Record<string, unknown>; steps?: string[] }
  /**
   * Questions mises à la corbeille (les réponses reçues sont gardées) ; `removed` gardé pour l'annulation. AGENT-03 :
   * `whole` pour le quiz entier, `trash` l'entrée de corbeille, `log` la ligne d'Historique qui la rétablit.
   */
  | {
      op: 'delete_questions';
      ids: string[];
      whole?: boolean;
      removed?: Array<Record<string, unknown>>;
      trash?: string;
      log?: number;
    };

export const DELETE_TOOLS: ReadonlySet<string> = new Set([
  'delete_steps',
  'delete_hotspots',
  'delete_chapter',
  'delete_questions',
  'delete_quiz',
]);

const bad = (code: 'UNKNOWN_TARGET' | 'BAD_INPUT'): EditResult => ({ ok: false, code });
/** Texte de la ligne de l'aperçu : le titre, sinon « … » (le numéro est dans la cible de la carte). */
const stepName = (x: { text: string }) => x.text || '…';

/** Identifiants distincts, tous connus ; null sinon. */
function idList(v: unknown, known: (id: string) => boolean): string[] | null {
  if (!Array.isArray(v) || !v.length || v.length > 100) return null;
  const out = [...new Set(v.map(String))];
  return out.every(known) ? out : null;
}

function done(
  tool: string,
  count: number,
  struct: DeleteOp,
  confirm: ConfirmSpec,
  preview: PreviewLine[],
  at: { step?: number; bubble?: number; chapter?: string } = {},
): EditResult {
  const edit: Edit = {
    tool,
    step: at.step ?? 0,
    part: 'delete',
    ...(at.bubble ? { bubble: at.bubble } : {}),
    ...(at.chapter ? { chapter: at.chapter } : {}),
    count,
    changes: [],
    preview,
    struct,
    confirm,
  };
  return { ok: true, edit };
}

export function planDelete(tool: string, input: Record<string, unknown>, snap: EditSnapshot): EditResult {
  switch (tool) {
    case 'delete_steps': {
      // Numéro (« 3 ») ou identifiant
      const refs = Array.isArray(input.steps)
        ? input.steps.map((r) => {
            const s = String(r).trim();
            return /^\d{1,4}$/.test(s) ? (snap.steps[Number(s) - 1]?.id ?? '') : s;
          })
        : input.steps;
      const ids = idList(refs, (id) => snap.steps.some((s) => s.id === id));
      if (!ids) return Array.isArray(input.steps) ? bad('UNKNOWN_TARGET') : bad('BAD_INPUT');
      const items = ids.map((id) => {
        const i = snap.steps.findIndex((s) => s.id === id);
        return { n: i + 1, text: (snap.steps[i]!.title ?? '').trim() };
      });
      const first = Math.min(...ids.map((id) => snap.steps.findIndex((s) => s.id === id) + 1));
      return done(
        tool,
        ids.length,
        { op: 'delete_steps', ids },
        { kind: 'delete_steps', count: ids.length, items },
        items.map((x) => ({ field: 'deletedStep', kind: 'text', before: stepName(x), after: '', step: x.n })),
        { step: first },
      );
    }
    case 'delete_hotspots': {
      const ids = idList(input.hotspots, (id) => snap.hotspots.some((h) => h.id === id));
      if (!ids) return Array.isArray(input.hotspots) ? bad('UNKNOWN_TARGET') : bad('BAD_INPUT');
      const where = ids.map((id) => {
        const h = snap.hotspots.find((x) => x.id === id)!;
        const n = snap.steps.findIndex((s) => s.id === h.step_id) + 1;
        const b =
          snap.hotspots
            .filter((x) => x.step_id === h.step_id)
            .sort((a, c) => a.position - c.position)
            .indexOf(h) + 1;
        return { n, b, title: (h.title ?? '').trim() };
      });
      const items = where.map((w) => ({ n: w.n, b: w.b, text: w.title }));
      return done(
        tool,
        ids.length,
        { op: 'delete_hotspots', ids },
        { kind: 'delete_hotspots', count: ids.length, items },
        items.map((x) => ({
          field: 'deletedBubble',
          kind: 'text',
          before: stepName(x),
          after: '',
          step: x.n,
          bubble: x.b,
        })),
        { step: where[0]!.n, bubble: ids.length === 1 ? where[0]!.b : undefined },
      );
    }
    case 'delete_chapter': {
      const c = (snap.chapters ?? []).find((x) => x.id === input.chapter);
      if (!c) return bad(typeof input.chapter === 'string' ? 'UNKNOWN_TARGET' : 'BAD_INPUT');
      return done(
        tool,
        1,
        { op: 'delete_chapter', id: c.id },
        { kind: 'delete_chapter', count: 1, items: [{ n: 0, text: c.title }], title: c.title },
        [{ field: 'deletedChapter', kind: 'text', before: c.title, after: '', step: 0 }],
        { chapter: c.title },
      );
    }
    case 'delete_questions': {
      const list = [...(snap.questions ?? [])].sort((a, b) => a.position - b.position);
      const ids = idList(input.questions, (id) => list.some((q) => q.id === id));
      if (!ids) return Array.isArray(input.questions) ? bad('UNKNOWN_TARGET') : bad('BAD_INPUT');
      const nums = ids.map((id) => list.findIndex((q) => q.id === id) + 1);
      const items = ids.map((id, k) => ({ n: nums[k]!, text: list.find((q) => q.id === id)!.prompt }));
      return done(
        tool,
        ids.length,
        { op: 'delete_questions', ids },
        { kind: 'delete_questions', count: ids.length, items, ...(ids.length === 1 ? { n: nums[0] } : {}) },
        items.map((x) => ({
          field: 'deletedQuestion',
          kind: 'text',
          before: x.text,
          after: '',
          step: 0,
          bubble: x.n,
        })),
        { bubble: nums[0] },
      );
    }
    case 'delete_quiz': {
      // A3d : toutes les questions, même exécution et même annulation que delete_questions ; fenêtre propre
      // (questions, participations, attestations et formations, spec agent-01-confirmations.md §1)
      const list = [...(snap.questions ?? [])].sort((a, b) => a.position - b.position);
      if (!list.length) return { ok: false, code: 'NO_CHANGE' };
      return done(
        tool,
        list.length,
        { op: 'delete_questions', ids: list.map((q) => q.id), whole: true },
        { kind: 'delete_quiz', count: list.length, items: [] },
        list.map((q, k) => ({
          field: 'deletedQuestion',
          kind: 'text',
          before: q.prompt,
          after: '',
          step: 0,
          bubble: k + 1,
        })),
      );
    }
    default:
      return { ok: false, code: 'NOT_YET' };
  }
}
