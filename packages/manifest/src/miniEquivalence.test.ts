/**
 * P3 (plan « poids du lecteur ») : les schémas en zod/mini doivent rendre EXACTEMENT ce que rendaient les
 * schémas en zod classique (copie figée dans ./classic), sur une démo complète dégradée champ par champ.
 * Même succès ou échec, même sortie (valeurs par défaut, valeurs de repli, champs retirés), mêmes types.
 */
import { describe, expect, expectTypeOf, it } from 'vitest';
import * as zClassic from 'zod';
import * as zMini from 'zod/mini';
import * as classic from './classic/index';
import * as mini from './index';
import {
  casesFor,
  clone,
  fullManifest,
  minimalManifest,
  MUTATIONS,
  MUTATIONS_LIGHT,
  trackBatch,
} from './testing/corpus';

// ─── Entrées de base de chaque schéma exporté ───────────────────────────────

const steps = fullManifest.steps as Record<string, unknown>[];
const step0 = steps[0] as Record<string, unknown> & { options: Record<string, unknown>; hotspots: unknown[] };
const opts = step0.options as Record<string, unknown> & {
  choices: { action: unknown }[];
  rules: { when: Record<string, unknown> }[];
};
const html = (steps[2] as { html: Record<string, unknown> & { ops: unknown[] } }).html;
const ds = fullManifest.dataset;
const quiz = fullManifest.quiz;

const BASES: Record<string, unknown[]> = {
  rectSchema: [{ x: 0, y: 0.5, w: 1, h: 0.25 }],
  maskSchema: (step0.blurs as unknown[]).slice(),
  placementSchema: ['top'],
  hotspotActionSchema: step0.hotspots.map((h) => (h as { action: unknown }).action),
  ctaSchema: [step0.cta, { label: 'x', url: 'http://ko.example' }],
  hotspotSchema: step0.hotspots,
  zoomSchema: [step0.zoom],
  imageRefSchema: [step0.image],
  choiceActionSchema: opts.choices.map((c) => c.action),
  choiceSchema: opts.choices,
  condSchema: [{ source: 'var', key: 'role', stepId: 's1', op: 'contains', value: 'rh' }],
  ruleSchema: opts.rules,
  branchSchema: [opts.branch],
  imageLayerSchema: opts.images as unknown[],
  stepOptionsSchema: [opts, (steps[1] as { options: unknown }).options],
  beforeAfterSchema: [(steps[3] as { beforeAfter: unknown }).beforeAfter],
  glossaryTermSchema: fullManifest.glossary,
  htmlStyleSchema: [(html.ops[1] as { value: unknown }).value],
  htmlChartSchema: [(html.ops[2] as { value: unknown }).value],
  htmlOpSchema: html.ops,
  htmlStepSchema: [html],
  sandboxSchema: [fullManifest.sandbox],
  voiceSchema: [step0.voice],
  voiceSettingsSchema: [fullManifest.voice],
  freeSpotlightSchema: [fullManifest.spotlight],
  stepSchema: steps,
  quizQuestionSchema: quiz.questions,
  quizSchema: [quiz],
  chapterSchema: fullManifest.chapters,
  frameSchema: [fullManifest.theme.frame],
  themeSchema: [fullManifest.theme],
  variableSchema: fullManifest.variables,
  formFieldSchema: fullManifest.forms[0]?.fields ?? [],
  formSchema: fullManifest.forms,
  datasetBindingSchema: ds.bindings,
  datasetSchema: [ds],
  manifestSchema: [fullManifest, minimalManifest],
  eventTypeSchema: ['guide_done'],
  trackEventSchema: trackBatch.events,
  trackBatchSchema: [trackBatch],
  videoSchema: [(steps[4] as { video: unknown }).video],
};

type Parser = { safeParse: (v: unknown) => { success: boolean; data?: unknown } };
const isParser = (v: unknown): v is Parser =>
  typeof v === 'object' && v !== null && typeof (v as { safeParse?: unknown }).safeParse === 'function';

const schemaNames = Object.keys(classic).filter((k) => isParser((classic as Record<string, unknown>)[k]));

/** Résultat comparable : succès et sortie, sans les messages d'erreur (jamais affichés). */
function run(p: Parser, input: unknown) {
  const r = p.safeParse(clone(input));
  return r.success ? { success: true, data: r.data } : { success: false };
}

// ─── Comportement ────────────────────────────────────────────────────────────

describe('zod/mini rend exactement ce que rendait zod classique', () => {
  it('chaque schéma exporté a une entrée de base, et les deux versions exportent les mêmes noms', () => {
    expect(schemaNames.sort()).toEqual(Object.keys(BASES).sort());
    expect(Object.keys(mini).sort()).toEqual(Object.keys(classic).sort());
  });

  for (const name of Object.keys(BASES)) {
    it(
      name,
      () => {
        const a = (classic as Record<string, unknown>)[name];
        const b = (mini as Record<string, unknown>)[name];
        if (!isParser(a) || !isParser(b)) throw new Error(`${name} : pas un schéma`);
        let n = 0;
        for (const base of BASES[name] ?? []) {
          for (const c of casesFor(base, name === 'manifestSchema' ? MUTATIONS_LIGHT : MUTATIONS)) {
            const want = run(a, c.input);
            const got = run(b, c.input);
            expect(got, c.id).toStrictEqual(want);
            n += 1;
          }
        }
        expect(n).toBeGreaterThan(0);
      },
      60_000,
    );
  }

  it('même schéma JSON (bornes, formats, valeurs permises, valeurs par défaut), en entrée et en sortie', () => {
    for (const name of Object.keys(BASES)) {
      for (const io of ['input', 'output'] as const) {
        const opts = { unrepresentable: 'any', io } as const;
        const a = zClassic.toJSONSchema((classic as Record<string, unknown>)[name] as never, opts);
        const b = zMini.toJSONSchema((mini as Record<string, unknown>)[name] as never, opts);
        expect(b, `${name} (${io})`).toStrictEqual(a);
      }
    }
  });

  it('les constantes et fonctions exportées sont identiques', () => {
    for (const k of Object.keys(classic)) {
      const a = (classic as Record<string, unknown>)[k];
      if (isParser(a)) continue;
      const b = (mini as Record<string, unknown>)[k];
      if (typeof a === 'function') expect(typeof b, k).toBe('function');
      else expect(b, k).toStrictEqual(a);
    }
  });
});

// ─── Types ───────────────────────────────────────────────────────────────────

describe('types exportés identiques', () => {
  it('compile', () => {
    expectTypeOf<mini.Rect>().toEqualTypeOf<classic.Rect>();
    expectTypeOf<mini.MaskTint>().toEqualTypeOf<classic.MaskTint>();
    expectTypeOf<mini.MaskShape>().toEqualTypeOf<classic.MaskShape>();
    expectTypeOf<mini.Mask>().toEqualTypeOf<classic.Mask>();
    expectTypeOf<mini.HotspotAction>().toEqualTypeOf<classic.HotspotAction>();
    expectTypeOf<mini.Cta>().toEqualTypeOf<classic.Cta>();
    expectTypeOf<mini.Hotspot>().toEqualTypeOf<classic.Hotspot>();
    expectTypeOf<mini.Zoom>().toEqualTypeOf<classic.Zoom>();
    expectTypeOf<mini.ImageRef>().toEqualTypeOf<classic.ImageRef>();
    expectTypeOf<mini.ChoiceAction>().toEqualTypeOf<classic.ChoiceAction>();
    expectTypeOf<mini.Choice>().toEqualTypeOf<classic.Choice>();
    expectTypeOf<mini.RuleOp>().toEqualTypeOf<classic.RuleOp>();
    expectTypeOf<mini.RuleCond>().toEqualTypeOf<classic.RuleCond>();
    expectTypeOf<mini.Rule>().toEqualTypeOf<classic.Rule>();
    expectTypeOf<mini.Branch>().toEqualTypeOf<classic.Branch>();
    expectTypeOf<mini.ImageLayer>().toEqualTypeOf<classic.ImageLayer>();
    expectTypeOf<mini.StepOptions>().toEqualTypeOf<classic.StepOptions>();
    expectTypeOf<mini.StepAnimation>().toEqualTypeOf<classic.StepAnimation>();
    expectTypeOf<mini.BeforeAfter>().toEqualTypeOf<classic.BeforeAfter>();
    expectTypeOf<mini.GlossaryTerm>().toEqualTypeOf<classic.GlossaryTerm>();
    expectTypeOf<mini.HtmlChartValue>().toEqualTypeOf<classic.HtmlChartValue>();
    expectTypeOf<mini.HtmlOp>().toEqualTypeOf<classic.HtmlOp>();
    expectTypeOf<mini.HtmlStep>().toEqualTypeOf<classic.HtmlStep>();
    expectTypeOf<mini.GuideStep>().toEqualTypeOf<classic.GuideStep>();
    expectTypeOf<mini.SandboxSettings>().toEqualTypeOf<classic.SandboxSettings>();
    expectTypeOf<mini.Voice>().toEqualTypeOf<classic.Voice>();
    expectTypeOf<mini.OrbPlace>().toEqualTypeOf<classic.OrbPlace>();
    expectTypeOf<mini.VoiceSettings>().toEqualTypeOf<classic.VoiceSettings>();
    expectTypeOf<mini.FreeSpotlight>().toEqualTypeOf<classic.FreeSpotlight>();
    expectTypeOf<mini.Step>().toEqualTypeOf<classic.Step>();
    expectTypeOf<mini.QuizQuestion>().toEqualTypeOf<classic.QuizQuestion>();
    expectTypeOf<mini.Quiz>().toEqualTypeOf<classic.Quiz>();
    expectTypeOf<mini.Chapter>().toEqualTypeOf<classic.Chapter>();
    expectTypeOf<mini.Frame>().toEqualTypeOf<classic.Frame>();
    expectTypeOf<mini.Theme>().toEqualTypeOf<classic.Theme>();
    expectTypeOf<mini.Variable>().toEqualTypeOf<classic.Variable>();
    expectTypeOf<mini.LeadForm>().toEqualTypeOf<classic.LeadForm>();
    expectTypeOf<mini.DatasetBinding>().toEqualTypeOf<classic.DatasetBinding>();
    expectTypeOf<mini.Dataset>().toEqualTypeOf<classic.Dataset>();
    expectTypeOf<mini.Manifest>().toEqualTypeOf<classic.Manifest>();
    expectTypeOf<mini.EventType>().toEqualTypeOf<classic.EventType>();
    expectTypeOf<mini.TrackBatch>().toEqualTypeOf<classic.TrackBatch>();
    expectTypeOf<mini.VideoStep>().toEqualTypeOf<classic.VideoStep>();
  });
});
