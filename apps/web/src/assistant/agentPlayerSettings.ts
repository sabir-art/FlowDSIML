import type { EditResult, EditSnapshot, PreviewLine } from './agentEdits';
import { ONE_LANGUAGE } from '../lib/uneLangue';

/**
 * AGENT-01 A3d : réglages du lecteur de la démo ouverte (spec agent-01-confirmations.md §3.5, liste fermée, classe M).
 * Fonction pure : langue du lecteur (pas une traduction des textes), lecture automatique et son délai, barre de
 * progression, checklist (affichée, titre, position). Les clés données remplacent celles de `settings` ; le reste est
 * gardé. Voix off, sous-titres et orbe restent à `set_voice_settings`. Testé par agentPlayerSettings.test.ts.
 */
export const PLAYER_SETTINGS_TOOLS: ReadonlySet<string> = new Set(['set_player_settings']);

type Patch = Record<string, unknown>;
const isObj = (v: unknown): v is Patch => typeof v === 'object' && v !== null && !Array.isArray(v);
const bad = (code: 'UNKNOWN_TARGET' | 'BAD_INPUT' | 'NO_CHANGE'): EditResult => ({ ok: false, code });

const LANGS = ['fr', 'en', 'es', 'de', 'it', 'pt', 'ar'];
const POSITIONS = ['left', 'right', 'collapsed'];
// D23 (r105) : une seule langue, le champ « language » n'est plus accepté (refusé comme une clé inconnue)
const KEYS = new Set([
  ...(ONE_LANGUAGE ? [] : ['language']),
  'autoplay',
  'autoplaySeconds',
  'progress',
  'checklist',
  'checklistTitle',
  'checklistPosition',
]);
/** Délai de la lecture automatique (ms), bornes de l'onglet Réglages. */
const DELAY = { min: 1500, max: 30000, base: 4000 };

export function planPlayerSettings(input: Patch, snap: EditSnapshot): EditResult {
  const demo = snap.demo;
  if (!demo) return bad('UNKNOWN_TARGET');
  for (const k of Object.keys(input)) if (!KEYS.has(k)) return bad('BAD_INPUT');
  const settings = isObj(demo.settings) ? demo.settings : {};
  const next: Patch = { ...settings };
  const preview: PreviewLine[] = [];
  const line = (field: PreviewLine['field'], before: unknown, after: unknown) =>
    preview.push({
      field,
      kind: 'setting',
      before: String(before ?? ''),
      after: String(after ?? ''),
      step: 0,
    });
  const bool = (k: string) => input[k] === undefined || typeof input[k] === 'boolean';
  if (!bool('autoplay') || !bool('progress') || !bool('checklist')) return bad('BAD_INPUT');

  // ----- Langue du lecteur -----
  if (input.language !== undefined) {
    if (typeof input.language !== 'string' || !LANGS.includes(input.language)) return bad('BAD_INPUT');
    const was = typeof settings.locale === 'string' ? settings.locale : 'fr';
    if (was !== input.language) {
      next.locale = input.language;
      line('language', was, input.language);
    }
  }

  // ----- Lecture automatique : une ligne (« non → 5 s par étape ») -----
  if (input.autoplay !== undefined || input.autoplaySeconds !== undefined) {
    const cur = {
      enabled: false,
      delayMs: DELAY.base,
      ...(isObj(settings.autoplay) ? settings.autoplay : {}),
    };
    let delayMs = cur.delayMs as number;
    if (input.autoplaySeconds !== undefined) {
      const s = input.autoplaySeconds;
      if (typeof s !== 'number' || !Number.isFinite(s)) return bad('BAD_INPUT');
      delayMs = Math.round(s * 1000);
      if (delayMs < DELAY.min || delayMs > DELAY.max) return bad('BAD_INPUT');
    }
    // Un délai donné seul allume la lecture automatique
    const enabled = input.autoplay === undefined ? true : input.autoplay === true;
    const shown = (on: boolean, ms: number) => (on ? String(ms / 1000) : 'off');
    const before = shown(cur.enabled === true, cur.delayMs as number);
    const after = shown(enabled, delayMs);
    if (before !== after) {
      next.autoplay = { ...cur, enabled, delayMs };
      line('autoplay', before, after);
    }
  }

  // ----- Barre de progression (rangée dans le thème) -----
  if (input.progress !== undefined) {
    const theme = isObj(settings.theme) ? settings.theme : {};
    const was = theme.progress !== false;
    if (was !== input.progress) {
      next.theme = { ...theme, progress: input.progress };
      line('progress', was, input.progress);
    }
  }

  // ----- Checklist -----
  if (
    input.checklist !== undefined ||
    input.checklistTitle !== undefined ||
    input.checklistPosition !== undefined
  ) {
    const cur = {
      enabled: false,
      title: '',
      position: 'right',
      ...(isObj(settings.checklist) ? settings.checklist : {}),
    } as { enabled: boolean; title: string; position: string };
    const out = { ...cur };
    if (input.checklist !== undefined && cur.enabled !== input.checklist) {
      out.enabled = input.checklist as boolean;
      line('checklist', cur.enabled, out.enabled);
    }
    if (input.checklistTitle !== undefined) {
      if (typeof input.checklistTitle !== 'string' || input.checklistTitle.length > 80)
        return bad('BAD_INPUT');
      if (cur.title !== input.checklistTitle) {
        out.title = input.checklistTitle;
        line('checklistTitle', cur.title, out.title);
      }
    }
    if (input.checklistPosition !== undefined) {
      if (typeof input.checklistPosition !== 'string' || !POSITIONS.includes(input.checklistPosition))
        return bad('BAD_INPUT');
      if (cur.position !== input.checklistPosition) {
        out.position = input.checklistPosition;
        line('checklistPosition', cur.position, out.position);
      }
    }
    next.checklist = out;
  }

  if (!preview.length) return bad('NO_CHANGE');
  return {
    ok: true,
    edit: {
      tool: 'set_player_settings',
      step: 0,
      part: 'playerSettings',
      count: preview.length,
      changes: [{ table: 'demos', id: demo.id, before: { settings }, after: { settings: next } }],
      preview,
    },
  };
}
