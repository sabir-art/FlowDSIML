import type { ChapterRow, FormRow, HotspotRow, QuestionRow, StepRow } from '../types';

/**
 * Annuler et rétablir (Ctrl Z, Ctrl Maj Z) : ce que garde l'historique, et comment il se dit. Logique pure ; les écritures
 * sont dans useDemoEditor.ts. Ctrl Z défait la dernière action, quelle qu'elle soit, et l'annonce.
 */
export type Patch = Record<string, unknown>;
/** L12 : modification annulable (valeurs avant / après des seuls champs modifiés). */
export type Change = {
  table: 'demos' | 'steps' | 'hotspots' | 'chapters' | 'quiz_questions' | 'variables' | 'forms';
  id: string;
  before: Patch;
  after: Patch;
};
/** Verbe d'une action sur les étapes : « suppression de l'étape 2 ». */
export type StepVerb = 'delete' | 'add' | 'duplicate' | 'paste' | 'import' | 'capture';
/**
 * Action de structure. Les lignes retirées sont gardées telles quelles : l'étape va à la corbeille (30 jours) et revient
 * avec ses commentaires ; hotspot, chapitre et formulaire sont recréés avec le même identifiant.
 */
export type StructOp =
  | {
      kind: 'steps';
      /** Suppression faite à la main : sa ligne d'Historique suit « Rétablir » (AG3-6). */
      byHand?: boolean;
      /** Vrai : l'action a retiré les étapes ; faux : elle les a ajoutées. */
      removed: boolean;
      verb: StepVerb;
      steps: StepRow[];
      hotspots: HotspotRow[];
      /** Ordre des étapes quand celles-ci sont présentes. */
      order: string[];
      n: number;
    }
  /** `count` : nombre d'étapes déplacées ensemble (SEL-M). */
  | { kind: 'move'; before: string[]; after: string[]; n: number; count?: number }
  | { kind: 'hotspot'; removed: boolean; row: HotspotRow }
  | { kind: 'chapter'; removed: boolean; row: ChapterRow; steps: string[] }
  | { kind: 'form'; removed: boolean; row: FormRow; steps: string[] }
  | { kind: 'question'; removed: boolean; row: QuestionRow }
  /** VE-02 : brouillon remplacé par la version `n` ; `kept` : le brouillon à remettre pour défaire ou refaire. */
  | { kind: 'version'; n: number; kept: string }
  /** Plusieurs lignes d'une même action de l'assistant (bulles, questions). */
  | { kind: 'many'; ops: StructOp[] };
/** Une action sur plusieurs lignes ; une seule ligne : l'action simple. */
export const many = (ops: StructOp[]): StructOp => (ops.length === 1 ? ops[0]! : { kind: 'many', ops });

/** `tag` : carte de l'assistant qui a fait la modification (AGENT-01 A3a), pour que Ctrl + Z mette sa carte à jour. */
export type HistoryEntry = {
  /** Actions de structure : numéro qui les désigne, pour l'« Annuler » de leur notification. */
  id?: number;
  changes: Change[];
  key: string | null;
  at: number;
  tag?: string;
  struct?: StructOp;
};

/** Clé de traduction (sous `editor.undoWhat`) et ses valeurs. */
export interface UndoLabel {
  key: string;
  params?: Record<string, string | number>;
}

const STEP_FIELDS: Record<string, string> = {
  title: 'stepTitle',
  body: 'stepText',
  blurs: 'stepBlur',
  before_blurs: 'stepBlur',
  html_ops: 'stepPage',
  element_meta: 'stepDetection',
  zoom: 'stepZoom',
  cta: 'stepCta',
  image_path: 'stepImage',
  before_image_path: 'stepImage',
  gate_form_id: 'stepForm',
  chapter_id: 'stepChapter',
  presenter_notes: 'stepNotes',
};

/** Ce que défait ou refait une entrée. `stepNumber` : numéro affiché d'une étape, 0 si elle n'est plus là. */
export function describeEntry(
  e: HistoryEntry,
  at: { stepNumber: (id: string) => number; stepOfHotspot: (id: string) => string | undefined },
): UndoLabel {
  const s = e.struct;
  if (s?.kind === 'steps')
    return s.steps.length > 1
      ? { key: `steps_${s.verb}`, params: { count: s.steps.length } }
      : { key: `step_${s.verb}`, params: { n: s.n } };
  if (s?.kind === 'move')
    return (s.count ?? 1) > 1
      ? { key: 'steps_move', params: { count: s.count! } }
      : { key: 'step_move', params: { n: s.n } };
  if (s?.kind === 'version') return { key: 'version', params: { n: s.n } };
  if (s?.kind === 'many') {
    const one = s.ops[0]!;
    if (one.kind !== 'hotspot' && one.kind !== 'question') return { key: 'assistant' };
    return { key: `${one.kind}s_${one.removed ? 'delete' : 'add'}`, params: { count: s.ops.length } };
  }
  if (s) return { key: `${s.kind}_${s.removed ? 'delete' : 'add'}` };
  if (e.tag) return { key: 'assistant' };

  const targets = new Set(
    e.changes.map((c) =>
      c.table === 'steps' ? c.id : c.table === 'hotspots' ? (at.stepOfHotspot(c.id) ?? c.id) : c.table,
    ),
  );
  if (targets.size !== 1) return { key: 'several' };
  const step = (key: string, id: string | undefined): UndoLabel => {
    const n = id ? at.stepNumber(id) : 0;
    return n ? { key, params: { n } } : { key: 'other' };
  };
  const c = e.changes[0]!;
  const fields = new Set(e.changes.filter((x) => x.table === c.table).flatMap((x) => Object.keys(x.after)));
  const mixed = e.changes.some((x) => x.table !== c.table);
  if (c.table === 'steps') {
    // Une image remplacée change aussi sa taille : le champ qui a un nom décide
    // CR-02 : même champ que les données ignorées, mais c'est la vérification qui change
    const at0 = (v: unknown) => (v as { verifiedAt?: string } | null)?.verifiedAt;
    if (
      e.changes.length === 1 &&
      at0(c.before.element_meta) !== at0(c.after.element_meta) &&
      fields.size === 1
    )
      return step('stepVerified', c.id);
    const named = mixed ? [] : [...new Set([...fields].map((f) => STEP_FIELDS[f]).filter(Boolean))];
    return step(named.length === 1 || named.includes('stepImage') ? pickName(named) : 'step', c.id);
  }
  if (c.table === 'hotspots') {
    const id = at.stepOfHotspot(c.id);
    if (mixed) return step('step', id);
    if ([...fields].every((f) => f === 'title' || f === 'body')) return step('bubble', id);
    if ([...fields].every((f) => ['x', 'y', 'w', 'h'].includes(f))) return step('hotspotPlace', id);
    return step('hotspot', id);
  }
  if (c.table === 'demos') return { key: fields.size === 1 && fields.has('title') ? 'demoTitle' : 'demo' };
  if (c.table === 'chapters') return { key: 'chapter' };
  if (c.table === 'forms') return { key: 'form' };
  return { key: 'other' };
}
const pickName = (named: Array<string | undefined>) =>
  named.includes('stepImage') ? 'stepImage' : (named[0] ?? 'step');

/**
 * Remet des lignes dans l'ordre `wanted`. Une ligne inconnue de cet ordre (ajoutée depuis, par une autre personne) reste
 * juste après celle qui la précédait.
 */
export function arrange<T extends { id: string }>(rows: T[], wanted: string[]): T[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const known = new Set(wanted);
  const out = wanted.map((id) => byId.get(id)).filter((r): r is T => !!r);
  rows.forEach((r, i) => {
    if (known.has(r.id)) return;
    const prev = rows[i - 1];
    const at = prev ? out.findIndex((x) => x.id === prev.id) : -1;
    out.splice(at + 1, 0, r);
  });
  return out;
}
