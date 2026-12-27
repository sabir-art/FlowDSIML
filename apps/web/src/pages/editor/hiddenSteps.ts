import type { ChoiceAction, HotspotAction, Manifest, Rule, StepOptions } from '@flowdsiml/manifest';
import { coverStepId } from '../../lib/coverPath';
import { hiddenStep } from '../../lib/hiddenStep';
import { branchIssues } from './branch';
import { asAction, asStepOptions, type HotspotRow, type StepRow } from './types';

/**
 * P2-3 « Masquer l'étape » : `steps.options.hidden`. L'étape reste dans l'éditeur, avec son numéro, et n'est pas publiée du
 * tout. Ce qui y menait mène à l'étape visible suivante, ou à la fin de la démo s'il n'y en a plus. Miroir de la migration
 * 20261227110000 (hidden_next, skip_action, skip_rule, skip_hidden). Fonctions pures, testées par hiddenSteps.test.ts.
 */
type Hideable = { options?: unknown };
type StepLike = Hideable & { id: string; chapter_id: string | null };

// ───────────────────────── Étapes visibles et masquées ─────────────────────────

export const isHidden = (s: Hideable): boolean => hiddenStep(s.options);

export const shownSteps = <T extends Hideable>(steps: readonly T[]): T[] => steps.filter((s) => !isHidden(s));

/** Seule étape encore visible : elle ne se masque pas. */
export const isLastShown = (steps: readonly Hideable[], s: Hideable): boolean =>
  !isHidden(s) && shownSteps(steps).length === 1;

/** Masquer ces étapes ne laisserait aucune étape visible (SEL-M). */
export const wouldHideAll = (
  steps: ReadonlyArray<Hideable & { id: string }>,
  ids: readonly string[],
): boolean => ids.length > 0 && shownSteps(steps).every((s) => ids.includes(s.id));

/** Options de l'étape une fois masquée ou affichée. */
export function hiddenOptions(s: Pick<StepRow, 'options'>, hidden: boolean): StepRow['options'] {
  const { hidden: _was, ...rest } = (s.options ?? {}) as Record<string, unknown>;
  return (hidden ? { ...rest, hidden: true } : rest) as StepRow['options'];
}

/** Rang, parmi les étapes visibles, de l'étape `i` de l'éditeur ; masquée : la visible suivante, sinon la dernière. */
export function shownIndex(steps: readonly Hideable[], i: number): number {
  const before = shownSteps(steps.slice(0, i)).length;
  return Math.max(0, Math.min(before, shownSteps(steps).length - 1));
}

// ───────────────────────── Liens qui mènent à une étape masquée ─────────────────────────

/** Étape (ou chapitre entier) masquée → étape visible suivante, ou null. */
export type HiddenNext = ReadonlyMap<string, string | null>;

export function hiddenNext(steps: readonly StepLike[]): HiddenNext {
  const out = new Map<string, string | null>();
  const chapters = new Map<string, { first: number; hidden: boolean }>();
  const after = (i: number) => steps.slice(i + 1).find((s) => !isHidden(s))?.id ?? null;
  steps.forEach((s, i) => {
    if (isHidden(s)) out.set(s.id, after(i));
    if (!s.chapter_id) return;
    const c = chapters.get(s.chapter_id);
    if (!c) chapters.set(s.chapter_id, { first: i, hidden: isHidden(s) });
    else if (!isHidden(s)) c.hidden = false;
  });
  for (const [id, c] of chapters) if (c.hidden) out.set(id, after(c.first));
  return out;
}

const targetOf = (a: ChoiceAction | HotspotAction): string | null =>
  a.type === 'goto' ? a.stepId : a.type === 'chapter' ? a.chapterId : null;

/** Destination une fois les étapes masquées retirées. */
export function skipAction<A extends ChoiceAction | HotspotAction>(
  a: A,
  next: HiddenNext,
): A | { type: 'goto'; stepId: string } | { type: 'end' } {
  const id = targetOf(a);
  if (id === null || !next.has(id)) return a;
  const to = next.get(id);
  return to ? { type: 'goto', stepId: to } : { type: 'end' };
}

/** Étape dont dépend une règle (réponse à un menu de choix). */
const ruleStep = (r: Rule): string | undefined =>
  'choice' in r.when ? r.when.choice.stepId : 'cond' in r.when ? r.when.cond.stepId : undefined;

/** Une règle qui dépend d'une étape masquée n'est jamais vraie. */
function skipRule(r: Rule, next: HiddenNext): Rule {
  const id = ruleStep(r);
  return {
    when: id && next.has(id) ? { choice: { stepId: id, index: 0 } } : r.when,
    goto: skipAction(r.goto, next),
  };
}

function skipOptions(o: StepOptions, next: HiddenNext): StepOptions {
  const { hidden: _h, ...rest } = o;
  return {
    ...rest,
    choices: o.choices.map((c) => ({ ...c, action: skipAction(c.action, next) })),
    rules: o.rules.map((r) => skipRule(r, next)),
    ...(o.rulesElse ? { rulesElse: skipAction(o.rulesElse, next) } : {}),
    ...(o.branch ? { branch: { ...o.branch, else: skipAction(o.branch.else, next) } } : {}),
  };
}

// ───────────────────────── Manifeste de l'aperçu ─────────────────────────

/** Manifeste du brouillon sans ses étapes masquées, comme `publish_demo` le publie. */
export function skipHidden(m: Manifest, steps: readonly StepLike[]): Manifest {
  const next = hiddenNext(steps);
  if (!next.size) return m;
  const shown = m.steps.filter((s) => !next.has(s.id));
  // Rien de visible : la publication est refusée, l'aperçu garde les étapes plutôt que d'être vide
  if (!shown.length) return m;
  const gates = new Set(m.steps.map((s) => s.gateFormId));
  const shownGates = new Set(shown.map((s) => s.gateFormId));
  return {
    ...m,
    chapters: m.chapters.filter((c) => !next.has(c.id)),
    forms: m.forms.filter((f) => !gates.has(f.id) || shownGates.has(f.id)),
    quiz: m.quiz && {
      ...m.quiz,
      questions: m.quiz.questions.map((q) => (q.stepId && next.has(q.stepId) ? { ...q, stepId: null } : q)),
    },
    sandbox: m.sandbox && {
      ...m.sandbox,
      start: m.sandbox.start && next.has(m.sandbox.start) ? (shown[0]?.id ?? null) : m.sandbox.start,
      keyPages: m.sandbox.keyPages.filter((k) => !next.has(k)),
      guideSteps: m.sandbox.guideSteps.filter((g) => !next.has(g.page)),
    },
    steps: shown.map((s) => ({
      ...s,
      hotspots: s.hotspots.map((h) => ({ ...h, action: skipAction(h.action, next) as HotspotAction })),
      options: skipOptions(s.options, next),
      html: s.html && {
        ...s.html,
        ops: s.html.ops.flatMap((o) => {
          if (o.op !== 'link' || typeof o.value !== 'string' || !next.has(o.value)) return [o];
          const to = next.get(o.value);
          return to ? [{ ...o, value: to }] : [];
        }),
        links: s.html.links.filter((l) => !next.has(l.step)),
      },
    })),
  };
}

// ───────────────────────── Fenêtre Publier ─────────────────────────

type Demo = {
  steps: readonly StepRow[];
  hotspots: readonly HotspotRow[];
  chapters: ReadonlyArray<{ id: string }>;
};

/** Contrôles de branchement sur ce que verra le visiteur ; numéros (base 0) de l'éditeur. */
export function shownBranchIssues(ed: Demo) {
  const next = hiddenNext(ed.steps);
  const at = ed.steps.flatMap((s, i) => (isHidden(s) ? [] : [i]));
  const issues = branchIssues(
    at.map((i) => {
      const s = ed.steps[i]!;
      return {
        id: s.id,
        chapterId: s.chapter_id,
        options: skipOptions(asStepOptions(s.options), next),
        hotspotActions: ed.hotspots
          .filter((h) => h.step_id === s.id)
          .map((h) => skipAction(asAction(h.action), next) as HotspotAction),
      };
    }),
    new Set(ed.chapters.map((c) => c.id)),
  );
  const back = (l: number[]) => l.map((i) => at[i]!);
  return { unreachable: back(issues.unreachable), dead: back(issues.dead), loops: back(issues.loops) };
}

/** Lignes d'information du bilan ; les étapes sont citées par leur numéro dans l'éditeur (à partir de 1). */
export type HiddenNote =
  | { kind: 'steps'; list: number[] }
  /** `to` null : fin de la démo. `label` : texte du bouton (vide : « Suivant ») ou du choix. */
  | { kind: 'button' | 'choice' | 'rule' | 'link'; label: string; from: number; to: number | null }
  | { kind: 'form'; step: number }
  /** `only` : toutes les conditions de l'étape dépendent d'un choix masqué, le visiteur suit toujours « Sinon ». */
  | { kind: 'cond'; step: number; on: number; only: boolean }
  | { kind: 'cover'; step: number; to: number };

export function hiddenNotes(ed: Demo, coverPath: string | null | undefined): HiddenNote[] {
  const next = hiddenNext(ed.steps);
  const list = ed.steps.flatMap((s, i) => (isHidden(s) ? [i + 1] : []));
  if (!list.length) return [];
  const num = (id: string | null | undefined) => ed.steps.findIndex((s) => s.id === id) + 1;
  const out: HiddenNote[] = [{ kind: 'steps', list }];
  const seen = new Set<string>();
  const lead = (
    kind: 'button' | 'choice' | 'rule' | 'link',
    label: string,
    from: number,
    id: string | null,
  ) => {
    if (id === null || !next.has(id)) return;
    const to = num(next.get(id)) || null;
    const key = JSON.stringify([kind, label, from, to]);
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ kind, label, from, to });
  };
  ed.steps.forEach((s, i) => {
    if (isHidden(s)) return;
    const n = i + 1;
    const o = asStepOptions(s.options);
    if (o.choices.length) for (const c of o.choices) lead('choice', c.label, n, targetOf(c.action));
    else {
      // Liens choisis par l'auteur seulement : la simple suite des étapes est couverte par « 1 étape masquée »
      for (const r of o.rules) lead('rule', '', n, targetOf(r.goto));
      if (o.rules.length && o.rulesElse) lead('button', o.buttonLabel, n, targetOf(o.rulesElse));
    }
    for (const h of ed.hotspots) {
      const a = asAction(h.action);
      if (h.step_id === s.id && a.type === 'goto') lead('button', o.buttonLabel, n, a.stepId);
    }
    if (s.kind === 'html')
      for (const op of Array.isArray(s.html_ops)
        ? (s.html_ops as Array<{ op?: string; value?: unknown }>)
        : [])
        if (op?.op === 'link' && typeof op.value === 'string') lead('link', '', n, op.value);
  });
  ed.steps.forEach((s, i) => {
    if (!isHidden(s)) {
      const rules = asStepOptions(s.options).rules;
      const on = [...new Set(rules.map(ruleStep).filter((id): id is string => !!id && next.has(id)))];
      const only = rules.every((r) => next.has(ruleStep(r) ?? ''));
      for (const id of on) out.push({ kind: 'cond', step: i + 1, on: num(id), only });
    } else if (s.gate_form_id && !ed.steps.some((x) => !isHidden(x) && x.gate_form_id === s.gate_form_id))
      out.push({ kind: 'form', step: i + 1 });
  });
  const cover = coverStepId(coverPath);
  const first = ed.steps.findIndex((s) => !isHidden(s)) + 1;
  if (cover && next.has(cover) && first) out.push({ kind: 'cover', step: num(cover), to: first });
  return out;
}
