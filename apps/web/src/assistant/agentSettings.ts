import { themeSchema, voiceSettingsSchema } from '@flowdsiml/manifest';
import type { Edit, EditResult, EditSnapshot, PreviewLine } from './agentEdits';

/**
 * AGENT-01 A3d : quiz, voix off et design de la démo (docs/tech/assistant-agent.md §1.5, §1.6). Fonctions pures : l'entrée
 * du modèle est validée contre la démo ouverte et traduite en changements de champs (script d'une étape, réglages de
 * la démo, énoncé d'une question) ou en création de questions (`StructOp` add_questions, faite par l'éditeur). Les
 * réglages ne touchent que les clés nommées ; le reste de `settings` est gardé. Testé par agentSettings.test.ts.
 */
export const SETTINGS_TOOLS: ReadonlySet<string> = new Set([
  'set_voice_script',
  'set_voice_settings',
  'set_theme',
  'set_question',
  'add_questions',
]);

type Patch = Record<string, unknown>;
const bad = (code: 'UNKNOWN_TARGET' | 'BAD_INPUT' | 'NO_CHANGE'): EditResult => ({ ok: false, code });
const isObj = (v: unknown): v is Patch => typeof v === 'object' && v !== null && !Array.isArray(v);
const HEX = /^#[0-9a-fA-F]{6}$/;
const ENUMS: Record<string, readonly string[]> = {
  player: ['bubble', 'bar', 'orb'],
  orbLook: ['medallion', 'aura', 'pearl'],
  orbPlace: ['auto', 'top-left', 'top-right', 'bottom-left', 'bottom-right'],
};
const edit = (e: Omit<Edit, 'count'>): EditResult =>
  e.preview.length ? { ok: true, edit: { ...e, count: e.preview.length } } : bad('NO_CHANGE');

function stepRef(snap: EditSnapshot, ref: unknown) {
  const s = String(ref ?? '').trim();
  const i = /^\d{1,4}$/.test(s) ? Number(s) - 1 : snap.steps.findIndex((x) => x.id === s);
  const step = i >= 0 ? snap.steps[i] : undefined;
  return step ? { step, n: i + 1 } : null;
}

function setVoiceScript(input: Patch, snap: EditSnapshot): EditResult {
  const r = stepRef(snap, input.step);
  if (!r) return bad('UNKNOWN_TARGET');
  const script = input.script;
  if (typeof script !== 'string' || script.length > 4000) return bad('BAD_INPUT');
  const was = r.step.voice_transcript ?? '';
  if (was === script) return bad('NO_CHANGE');
  return edit({
    tool: 'set_voice_script',
    step: r.n,
    part: 'voice',
    changes: [
      {
        table: 'steps',
        id: r.step.id,
        // Avant : la valeur telle qu'elle est (null compris), pour que l'annulation la remette à l'identique
        before: { voice_transcript: r.step.voice_transcript ?? null },
        after: { voice_transcript: script },
      },
    ],
    preview: [{ field: 'voiceScript', kind: 'text', before: was, after: script, step: r.n }],
  });
}

/** Réglages de la démo (`settings[group]`) : seules les clés données changent. */
function setDemoSettings(
  tool: 'set_voice_settings' | 'set_theme',
  input: Patch,
  snap: EditSnapshot,
): EditResult {
  const demo = snap.demo;
  if (!demo) return bad('UNKNOWN_TARGET');
  const settings = isObj(demo.settings) ? demo.settings : {};
  const group = tool === 'set_theme' ? 'theme' : 'voice';
  const cur = isObj(settings[group]) ? settings[group] : {};
  const next: Patch = { ...cur };
  const shown: Patch = (tool === 'set_theme' ? themeSchema : voiceSettingsSchema).safeParse(cur).data ?? cur;
  const preview: PreviewLine[] = [];
  const keys =
    tool === 'set_theme' ? ['primary', 'hotspot', 'radius'] : ['captions', 'player', 'orbLook', 'orbPlace'];
  for (const k of Object.keys(input)) if (!keys.includes(k)) return bad('BAD_INPUT');
  for (const k of keys) {
    const v = input[k];
    if (v === undefined) continue;
    const valid =
      k === 'primary' || k === 'hotspot'
        ? typeof v === 'string' && HEX.test(v)
        : k === 'radius'
          ? Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 32
          : k === 'captions'
            ? typeof v === 'boolean'
            : typeof v === 'string' && ENUMS[k]!.includes(v);
    if (!valid) return bad('BAD_INPUT');
    const value = typeof v === 'string' && HEX.test(v) ? v.toUpperCase() : v;
    if (cur[k] === value) continue;
    next[k] = value;
    preview.push({
      field: (k === 'hotspot' ? 'hotspotColor' : k) as PreviewLine['field'],
      kind: 'setting',
      // Avant : la valeur appliquée, réglage par défaut compris (jamais une case vide)
      before: String(shown[k] ?? ''),
      after: String(value),
      step: 0,
    });
  }
  return edit({
    tool,
    step: 0,
    part: tool === 'set_theme' ? 'theme' : 'voiceSettings',
    changes: [
      {
        table: 'demos',
        id: demo.id,
        before: { settings },
        after: { settings: { ...settings, [group]: next } },
      },
    ],
    preview,
  });
}

function setQuestion(input: Patch, snap: EditSnapshot): EditResult {
  const list = [...(snap.questions ?? [])].sort((a, b) => a.position - b.position);
  const i = list.findIndex((q) => q.id === input.question);
  if (i < 0) return bad('UNKNOWN_TARGET');
  const q = list[i]!;
  const text = input.text;
  if (typeof text !== 'string' || !text.trim() || text.length > 500) return bad('BAD_INPUT');
  if (text === q.prompt) return bad('NO_CHANGE');
  return edit({
    tool: 'set_question',
    step: 0,
    part: 'question',
    bubble: i + 1,
    changes: [{ table: 'quiz_questions', id: q.id, before: { prompt: q.prompt }, after: { prompt: text } }],
    preview: [{ field: 'question', kind: 'text', before: q.prompt, after: text, step: 0, bubble: i + 1 }],
  });
}

function addQuestions(input: Patch, snap: EditSnapshot): EditResult {
  const qs = input.questions;
  if (!Array.isArray(qs) || !qs.length || qs.length > 25) return bad('BAD_INPUT');
  const rows: Array<{ prompt: string; answers: Array<{ label: string; correct: boolean }> }> = [];
  for (const q of qs) {
    if (!isObj(q) || typeof q.text !== 'string' || !q.text.trim() || q.text.length > 500)
      return bad('BAD_INPUT');
    const answers = q.answers;
    if (!Array.isArray(answers) || answers.length < 2 || answers.length > 8) return bad('BAD_INPUT');
    if (!answers.every((a) => typeof a === 'string' && a.trim() && a.length <= 200)) return bad('BAD_INPUT');
    const correct = q.correct;
    if (!Number.isInteger(correct) || (correct as number) < 0 || (correct as number) >= answers.length)
      return bad('BAD_INPUT');
    rows.push({
      prompt: q.text,
      answers: (answers as string[]).map((label, k) => ({ label, correct: k === correct })),
    });
  }
  const start = (snap.questions ?? []).length;
  return edit({
    tool: 'add_questions',
    step: 0,
    part: 'quiz',
    bubble: start + 1,
    changes: [],
    preview: rows.map((r, k) => ({
      field: 'newQuestion',
      kind: 'text',
      before: '',
      // Énoncé, puis bonne réponse (ligne à part, rendue « Bonne réponse : … » par la carte)
      after: `${r.prompt}\n${r.answers.find((a) => a.correct)!.label}`,
      step: 0,
      bubble: start + k + 1,
    })),
    struct: { op: 'add_questions', rows },
  });
}

export function planSettings(tool: string, input: Patch, snap: EditSnapshot): EditResult {
  switch (tool) {
    case 'set_voice_script':
      return setVoiceScript(input, snap);
    case 'set_voice_settings':
    case 'set_theme':
      return setDemoSettings(tool, input, snap);
    case 'set_question':
      return setQuestion(input, snap);
    default:
      return addQuestions(input, snap);
  }
}
