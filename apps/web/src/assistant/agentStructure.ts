import type { Change, Edit, EditResult, EditSnapshot, PreviewLine } from './agentEdits';

/**
 * AGENT-01 A3b : modifications de structure (docs/tech/assistant-agent.md §1.5, §1.6) : ajouter une étape de texte,
 * déplacer des étapes, ajouter ou modifier un chapitre. Fonctions pures : l'entrée du modèle est validée contre la
 * démo ouverte et traduite en une action de structure (`StructOp`, faite par l'éditeur, qui sait créer une ligne ou
 * changer l'ordre) et en changements de champs (`changes`, comme pour les textes). Rien ne sélectionne la nouvelle
 * étape ni ne fait défiler la liste (§1.9). Testé par agentStructure.test.ts.
 */
export type StructOp =
  /** Étape de texte insérée à l'index `at` ; `created` : son identifiant, connu après la création. */
  | { op: 'add_step'; at: number; title: string; body: string; created?: string }
  /** Ordre complet des étapes avant et après le déplacement. */
  | { op: 'move_steps'; before: string[]; after: string[] }
  /** Chapitre créé ; `steps` y sont rangées (leurs `chapter_id` d'avant sont gardés pour l'annulation). */
  | {
      op: 'add_chapter';
      title: string;
      steps: string[];
      previous: Record<string, string | null>;
      created?: string;
    }
  /** Variable de l'espace créée (AGENT-01 §1 quater) ; `created` : son identifiant. */
  | { op: 'add_variable'; key: string; label: string; value: string; created?: string }
  /** Variable de l'espace supprimée (utilisée nulle part) ; `removed` : la ligne, pour l'annulation. */
  | { op: 'delete_variable'; id: string; removed?: Record<string, unknown> }
  /** Formulaire supprimé (§1 quinquies) ; `removed` : la ligne, `steps` : les étapes qui l'affichaient. */
  | { op: 'delete_form'; id: string; removed?: Record<string, unknown>; steps?: string[] }
  /** Questions à choix unique ajoutées au quiz (A3d) ; `created` : leurs identifiants. */
  | {
      op: 'add_questions';
      rows: Array<{ prompt: string; answers: Array<{ label: string; correct: boolean }> }>;
      created?: string[];
    }
  /** Bulle posée sur un élément désigné (agentAddHotspot.ts) ; `created` : son identifiant. */
  | {
      op: 'add_hotspot';
      stepId: string;
      rect: { x: number; y: number; w: number; h: number };
      sel: string | null;
      title: string;
      body: string;
      created?: string;
    };

export const STRUCTURE_TOOLS: ReadonlySet<string> = new Set([
  'add_step',
  'move_steps',
  'add_chapter',
  'set_chapter',
]);

const LIMITS = { title: 200, body: 2000 } as const;
type Out = EditResult;
const bad = (code: 'UNKNOWN_TARGET' | 'BAD_INPUT' | 'NO_CHANGE'): Out => ({ ok: false, code });

/** Numéro d'étape « d'avant » : 0 (au début) à n. */
function afterIndex(v: unknown, n: number): number | null {
  return Number.isInteger(v) && (v as number) >= 0 && (v as number) <= n ? (v as number) : null;
}
/** Étape désignée par son numéro (« 3 ») ou son identifiant. */
function stepIndex(snap: EditSnapshot, ref: unknown): number {
  const s = String(ref ?? '').trim();
  if (/^\d{1,4}$/.test(s)) {
    const i = Number(s) - 1;
    return i >= 0 && i < snap.steps.length ? i : -1;
  }
  return snap.steps.findIndex((x) => x.id === s);
}
/** Liste d'étapes distinctes et existantes, dans l'ordre donné ; null si une est inconnue. */
function stepList(snap: EditSnapshot, v: unknown, required: boolean): number[] | null {
  if (v === undefined && !required) return [];
  if (!Array.isArray(v) || v.length > 100 || (required && !v.length)) return null;
  const out: number[] = [];
  for (const ref of v) {
    const i = stepIndex(snap, ref);
    if (i < 0) return null;
    if (!out.includes(i)) out.push(i);
  }
  return out;
}
const nums = (xs: number[]) =>
  xs
    .map((i) => i + 1)
    .sort((a, b) => a - b)
    .join(', ');
const edit = (e: Omit<Edit, 'count'>): Out => ({ ok: true, edit: { ...e, count: e.preview.length } });

function addStep(input: Record<string, unknown>, snap: EditSnapshot): Out {
  const at = afterIndex(input.after, snap.steps.length);
  if (at === null) return bad('UNKNOWN_TARGET');
  const title = input.title;
  const body = input.body ?? '';
  if (typeof title !== 'string' || !title.trim() || title.length > LIMITS.title) return bad('BAD_INPUT');
  if (typeof body !== 'string' || body.length > LIMITS.body) return bad('BAD_INPUT');
  const preview: PreviewLine[] = [{ field: 'newStep', kind: 'text', before: '', after: title, step: at + 1 }];
  if (body) preview.push({ field: 'newStepBody', kind: 'text', before: '', after: body, step: at + 1 });
  return edit({
    tool: 'add_step',
    step: at + 1,
    part: 'newStep',
    changes: [],
    preview,
    struct: { op: 'add_step', at, title, body },
  });
}

function moveSteps(input: Record<string, unknown>, snap: EditSnapshot): Out {
  const moved = stepList(snap, input.steps, true);
  const at = afterIndex(input.after, snap.steps.length);
  if (!moved) return bad('UNKNOWN_TARGET');
  if (at === null) return bad('UNKNOWN_TARGET');
  const ids = snap.steps.map((s) => s.id);
  const movedIds = moved.map((i) => ids[i]!);
  // Point d'insertion : après l'étape n° `at` de l'ordre actuel, hors des étapes déplacées
  const anchor = at === 0 ? null : ids[at - 1]!;
  if (anchor && movedIds.includes(anchor)) return bad('BAD_INPUT');
  const rest = ids.filter((id) => !movedIds.includes(id));
  const pos = anchor ? rest.indexOf(anchor) + 1 : 0;
  const next = [...rest.slice(0, pos), ...movedIds, ...rest.slice(pos)];
  if (next.join() === ids.join()) return bad('NO_CHANGE');
  const preview: PreviewLine[] = movedIds.map((id) => ({
    field: 'position',
    kind: 'setting',
    before: String(ids.indexOf(id) + 1),
    after: String(next.indexOf(id) + 1),
    step: ids.indexOf(id) + 1,
  }));
  return edit({
    tool: 'move_steps',
    step: next.indexOf(movedIds[0]!) + 1,
    part: 'move',
    changes: [],
    preview,
    struct: { op: 'move_steps', before: ids, after: next },
  });
}

function addChapter(input: Record<string, unknown>, snap: EditSnapshot): Out {
  const title = input.title;
  if (typeof title !== 'string' || !title.trim() || title.length > LIMITS.title) return bad('BAD_INPUT');
  const list = stepList(snap, input.steps, false);
  if (!list) return bad('UNKNOWN_TARGET');
  const steps = list.map((i) => snap.steps[i]!);
  const preview: PreviewLine[] = [{ field: 'chapterTitle', kind: 'text', before: '', after: title, step: 0 }];
  if (list.length)
    preview.push({ field: 'chapterSteps', kind: 'setting', before: '', after: nums(list), step: 0 });
  return edit({
    tool: 'add_chapter',
    step: list.length ? Math.min(...list) + 1 : 0,
    part: 'chapter',
    chapter: title,
    changes: [],
    preview,
    struct: {
      op: 'add_chapter',
      title,
      steps: steps.map((s) => s.id),
      previous: Object.fromEntries(steps.map((s) => [s.id, s.chapter_id ?? null])),
    },
  });
}

function setChapter(input: Record<string, unknown>, snap: EditSnapshot): Out {
  const chapter = (snap.chapters ?? []).find((c) => c.id === input.chapter);
  if (!chapter) return bad('UNKNOWN_TARGET');
  const title = input.title;
  if (title !== undefined && (typeof title !== 'string' || !title.trim() || title.length > LIMITS.title))
    return bad('BAD_INPUT');
  const list = input.steps === undefined ? null : stepList(snap, input.steps, false);
  if (input.steps !== undefined && !list) return bad('UNKNOWN_TARGET');
  const changes: Change[] = [];
  const preview: PreviewLine[] = [];
  if (typeof title === 'string' && title !== chapter.title) {
    changes.push({ table: 'chapters', id: chapter.id, before: { title: chapter.title }, after: { title } });
    preview.push({ field: 'chapterTitle', kind: 'text', before: chapter.title, after: title, step: 0 });
  }
  if (list) {
    // `steps` remplace la liste : celles qui y entrent prennent le chapitre, celles qui en sortent n'en ont plus
    const chapterOf = (s: EditSnapshot['steps'][number]) => s.chapter_id ?? null;
    const was = snap.steps.flatMap((s, i) => (chapterOf(s) === chapter.id ? [i] : []));
    snap.steps.forEach((s, i) => {
      const inside = list.includes(i);
      const cur = chapterOf(s);
      if (inside && cur !== chapter.id)
        changes.push({
          table: 'steps',
          id: s.id,
          before: { chapter_id: cur },
          after: { chapter_id: chapter.id },
        });
      if (!inside && cur === chapter.id)
        changes.push({ table: 'steps', id: s.id, before: { chapter_id: cur }, after: { chapter_id: null } });
    });
    if (nums(was) !== nums(list))
      preview.push({ field: 'chapterSteps', kind: 'setting', before: nums(was), after: nums(list), step: 0 });
  }
  if (!changes.length) return bad('NO_CHANGE');
  return edit({ tool: 'set_chapter', step: 0, part: 'chapter', chapter: chapter.title, changes, preview });
}

export function planStructure(tool: string, input: Record<string, unknown>, snap: EditSnapshot): Out {
  switch (tool) {
    case 'add_step':
      return addStep(input, snap);
    case 'move_steps':
      return moveSteps(input, snap);
    case 'add_chapter':
      return addChapter(input, snap);
    default:
      return setChapter(input, snap);
  }
}
