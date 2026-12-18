import { PREDEFINED_VARIABLES } from '@flowdsiml/core';
import type { RuleCond } from '@flowdsiml/manifest';
import { asAction, asStepOptions } from '../pages/editor/types';
import { unreachableSteps } from '../pages/editor/reachability';
import type { EditResult, EditSnapshot, PreviewLine } from './agentEdits';

/**
 * Dernier outil « plus tard » : `set_next_rules` (spec agent-01-outils-plus-tard.md §3). Les règles conditionnelles
 * d'une étape (« Suite de l'étape ») sont remplacées par la liste donnée ; les menus de choix sont gardés ; une liste
 * vide retire les règles. Classe M, sans fenêtre : si des étapes deviennent injoignables, l'aperçu le dit dans un encart.
 * Fonction pure ; testé par agentNextRules.test.ts.
 */
export const NEXT_RULES_TOOLS: ReadonlySet<string> = new Set(['set_next_rules']);
export const MAX_RULES = 8;

type Patch = Record<string, unknown>;
const SOURCES = ['var', 'answer', 'score', 'ab'] as const;
const OPS = ['is', 'isNot', 'contains', 'lt', 'gt'] as const;
type Source = (typeof SOURCES)[number];
type Op = (typeof OPS)[number];
const KEY = /^[a-z][a-z0-9_]{0,39}$/;

const objOf = (v: unknown): Patch => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Patch) : {});
const fail = (
  code:
    | 'RULES_MAX'
    | 'RULE_SELF'
    | 'RULE_TARGET'
    | 'RULE_VAR'
    | 'RULE_QUESTION'
    | 'RULE_OP'
    | 'BAD_INPUT'
    | 'UNKNOWN_TARGET',
  params?: Record<string, string | number>,
): EditResult => ({
  ok: false,
  code,
  ...(params ? { params } : {}),
});

function stepIndex(snap: EditSnapshot, ref: unknown): number {
  const s = String(ref ?? '').trim();
  const i = /^\d{1,4}$/.test(s) ? Number(s) - 1 : snap.steps.findIndex((x) => x.id === s);
  // Numéro hors de la démo : introuvable
  return i >= 0 && i < snap.steps.length ? i : -1;
}

/** Étapes injoignables (numéros) avec les options données pour une étape. */
function unreachable(snap: EditSnapshot, stepId: string, options: unknown): number[] {
  return unreachableSteps(
    snap.steps.map((s) => ({
      id: s.id,
      chapterId: s.chapter_id ?? null,
      options: asStepOptions(s.id === stepId ? options : s.options),
      hotspotActions: snap.hotspots.filter((h) => h.step_id === s.id).map((h) => asAction(h.action)),
    })),
  ).map((i) => i + 1);
}

export function planSetNextRules(input: Patch, snap: EditSnapshot): EditResult {
  for (const k of Object.keys(input)) if (k !== 'step' && k !== 'rules') return fail('BAD_INPUT');
  const at = stepIndex(snap, input.step);
  const step = snap.steps[at];
  if (!step) return fail('UNKNOWN_TARGET');
  if (!Array.isArray(input.rules)) return fail('BAD_INPUT');
  if (input.rules.length > MAX_RULES) return fail('RULES_MAX', { max: MAX_RULES });

  const knownVar = (key: string) =>
    (snap.variables ?? []).some((v) => v.key === key) || PREDEFINED_VARIABLES.some((v) => v.key === key);
  const rules: Array<{ cond: RuleCond; goto: { type: 'goto'; stepId: string } }> = [];
  const lines: PreviewLine[] = [];
  for (const raw of input.rules) {
    const r = objOf(raw);
    const source = r.source as Source;
    const op = r.op as Op;
    const value =
      typeof r.value === 'string' ? r.value.trim() : typeof r.value === 'number' ? String(r.value) : null;
    if (
      !SOURCES.includes(source) ||
      !OPS.includes(op) ||
      value === null ||
      value.length > 200 ||
      /[{}]/.test(value)
    )
      return fail('BAD_INPUT');
    // « Est inférieur à » et « est supérieur à » : seulement le score du quiz (un nombre)
    if ((op === 'lt' || op === 'gt') && source !== 'score') return fail('RULE_OP');
    if (source === 'score' && !/^\d{1,3}$/.test(value)) return fail('BAD_INPUT');
    if (source === 'ab' && (!['is', 'isNot'].includes(op) || !['A', 'B'].includes(value)))
      return fail('BAD_INPUT');
    const to = stepIndex(snap, r.goto);
    if (to < 0) return fail('RULE_TARGET', { n: String(r.goto ?? '') });
    if (to === at) return fail('RULE_SELF');
    const cond: RuleCond = { source, op, value };
    let n = 0;
    if (source === 'var') {
      const key = String(r.key ?? '');
      if (!KEY.test(key) || !knownVar(key)) return fail('RULE_VAR', { key });
      cond.key = key;
    }
    if (source === 'answer') {
      // La réponse à un menu de choix d'une autre étape
      const q = stepIndex(snap, r.question);
      const choices = q >= 0 ? asStepOptions(snap.steps[q]!.options).choices : [];
      if (q < 0 || q === at || !choices.length) return fail('RULE_QUESTION', { n: String(r.question ?? '') });
      cond.stepId = snap.steps[q]!.id;
      n = q + 1;
    }
    const target = snap.steps[to]!;
    rules.push({ cond, goto: { type: 'goto', stepId: target.id } });
    lines.push({
      field: 'ruleLine',
      kind: 'setting',
      before: '',
      after: JSON.stringify({
        source,
        key: cond.key ?? '',
        n,
        op,
        value,
        to: to + 1,
        title: target.title ?? '',
      }),
      step: at + 1,
    });
  }

  // Règles conditionnelles remplacées ; menus de choix et réponses au quiz (L22) gardés
  const opts = objOf(step.options);
  const kept = (Array.isArray(opts.rules) ? (opts.rules as Patch[]) : []).filter(
    (x) => !('cond' in objOf(x.when)),
  );
  const after: Patch = {
    ...opts,
    rules: [...kept, ...rules.map((r) => ({ when: { cond: r.cond }, goto: r.goto }))],
  };
  const before = JSON.stringify(opts.rules ?? []);
  if (JSON.stringify(after.rules) === before) return { ok: false, code: 'NO_CHANGE' };

  // « Sinon » : la destination réglée dans l'éditeur (étape suivante par défaut)
  const els = objOf(opts.rulesElse);
  const elseTo = els.type === 'goto' ? stepIndex(snap, els.stepId) + 1 : 0;
  lines.push({
    field: 'ruleElse',
    kind: 'setting',
    before: '',
    after: JSON.stringify({ type: String(els.type ?? 'next'), to: elseTo }),
    step: at + 1,
  });
  // Étapes que ce changement rend injoignables (celles déjà injoignables ne sont pas redites)
  const was = new Set(unreachable(snap, step.id, opts));
  const lost = unreachable(snap, step.id, after).filter((n) => !was.has(n));
  return {
    ok: true,
    edit: {
      tool: 'set_next_rules',
      step: at + 1,
      part: 'step',
      count: rules.length || 1,
      changes: [{ table: 'steps', id: step.id, before: { options: opts }, after: { options: after } }],
      preview: lines,
      ...(rules.length ? {} : { labelKey: 'set_next_rules_clear' }),
      ...(lost.length ? { unreachable: lost } : {}),
    },
  };
}
