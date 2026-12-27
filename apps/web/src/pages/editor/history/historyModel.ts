/**
 * AGENT-01 · Historique de la démo (spec UX agent-01-historique.md) : lignes de `demo_agent_log` rangées par jour, puis
 * par demande (`run_id`), du plus récent au plus ancien. Fonctions pures (testées par historyModel.test.ts) : aucun
 * texte de conversation n'existe dans ces lignes, seulement les actions, leur cible et l'avant / après.
 */
export interface LogRow {
  id: number;
  at: string;
  user_id: string;
  run_id: string | null;
  tool: string;
  summary_key: string;
  summary_params: unknown;
  confirm_label: string | null;
  before: unknown;
  after: unknown;
  /** AGENT-03 : ce que la ligne permet de rétablir (étapes, questions ou quiz, voix off), et quand ce fut fait. */
  restore_ref?: unknown;
  restored_at?: string | null;
  restored_by?: string | null;
}
export interface RunGroup {
  key: string;
  user: string;
  at: string;
  rows: LogRow[];
}
export interface DayGroup {
  /** « today », « yesterday », ou la date (AAAA-MM-JJ, heure locale). */
  day: string;
  runs: RunGroup[];
}

const pad = (n: number) => String(n).padStart(2, '0');
const localDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Jour d'une action, par rapport à `now` : « today », « yesterday » ou la date locale. */
export function dayOf(at: string, now: Date): string {
  const d = new Date(at);
  const today = localDay(now);
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  const key = localDay(d);
  return key === today ? 'today' : key === localDay(y) ? 'yesterday' : key;
}

/** Heure à la française : « 9 h 57 », sans zéro devant, comme dans la fenêtre Publier (espaces insécables). */
export const timeFr = (at: string) => {
  const d = new Date(at);
  const nb = '\u00a0';
  return `${d.getHours()}${nb}h${nb}${pad(d.getMinutes())}`;
};

/** Lignes (déjà triées du plus récent au plus ancien) → jours → demandes. Une ligne sans `run_id` est seule. */
export function groupLog(rows: LogRow[], now: Date): DayGroup[] {
  const days: DayGroup[] = [];
  for (const r of rows) {
    const day = dayOf(r.at, now);
    let g = days[days.length - 1];
    if (!g || g.day !== day) {
      g = { day, runs: [] };
      days.push(g);
    }
    const last = g.runs[g.runs.length - 1];
    if (r.run_id && last && last.key === r.run_id && last.user === r.user_id) last.rows.push(r);
    else g.runs.push({ key: r.run_id ?? `row-${r.id}`, user: r.user_id, at: r.at, rows: [r] });
  }
  return days;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Cible d'une action, comme la carte de l'agent : numéro d'étape, de bulle, titre de chapitre, nombre. */
export function targetOf(params: unknown): {
  step?: number;
  bubble?: number;
  chapter?: string;
  count?: number;
  /** Langue cible d'une traduction (« en » : « 12 textes traduits en anglais »). */
  lang?: string;
} {
  const p = isObj(params) ? params : {};
  const n = (v: unknown) => (typeof v === 'number' && v > 0 ? v : undefined);
  return {
    step: n(p.step),
    bubble: n(p.bubble),
    chapter: typeof p.chapter === 'string' ? p.chapter : undefined,
    count: n(p.count),
    lang: typeof p.lang === 'string' && /^[a-z]{2}$/.test(p.lang) ? p.lang : undefined,
  };
}

/** Champs jamais montrés par « Voir » : identifiants, chemin et durée de l'audio de la voix off. */
const HIDDEN = /^(id|step_id|stepId|voice_path|voice_duration_ms)$/;

/**
 * Textes montrés par « Voir » : les valeurs texte (ou simples) de chaque ligne modifiée, et le titre de ce qui a été
 * créé. Rien d'autre (identifiants, positions) n'est montré.
 */
export function valuesOf(side: unknown): string[] {
  if (!Array.isArray(side)) return [];
  const out: string[] = [];
  for (const entry of side) {
    if (!isObj(entry)) continue;
    if (isObj(entry.values))
      for (const [k, v] of Object.entries(entry.values)) {
        // Jamais d'identifiant technique (spec §6) : ni identifiants, ni chemin ou durée d'un fichier audio
        if (HIDDEN.test(k)) continue;
        if (typeof v === 'string') out.push(v);
        else if (typeof v === 'number' || typeof v === 'boolean') out.push(String(v));
        else if (isObj(v) && k === 'cta')
          out.push([v.label, v.url].filter((x) => typeof x === 'string').join(' · '));
      }
    if (isObj(entry.struct)) {
      const s = entry.struct;
      if (typeof s.title === 'string') out.push(s.title);
      if (Array.isArray(s.rows))
        for (const q of s.rows) if (isObj(q) && typeof q.prompt === 'string') out.push(q.prompt);
    }
  }
  return out;
}

/** Étape visée (identifiant) pour « Aller à l'étape » : une ligne `steps`, ou l'étape d'une bulle. */
export function stepIdOf(row: LogRow, hotspotStep: (id: string) => string | undefined): string | undefined {
  for (const side of [row.after, row.before]) {
    if (!Array.isArray(side)) continue;
    for (const e of side) {
      if (!isObj(e)) continue;
      if (e.table === 'steps' && typeof e.id === 'string') return e.id;
      if (e.table === 'hotspots' && typeof e.id === 'string') return hotspotStep(e.id);
      if (isObj(e.struct) && typeof e.struct.created === 'string' && e.struct.op === 'add_step')
        return e.struct.created;
    }
  }
  return undefined;
}

/** Icône de l'outil (spec §2.3) : bulle, étape, bouton d'action, textes, suppression. */
export function iconOf(tool: string): 'bubble' | 'step' | 'cta' | 'texts' | 'delete' {
  if (tool.startsWith('delete_')) return 'delete';
  if (tool === 'set_texts') return 'texts';
  if (tool === 'set_cta') return 'cta';
  if (tool === 'set_hotspot' || tool === 'set_link' || tool === 'unlink') return 'bubble';
  return 'step';
}

/**
 * Lignes de réglage gardées au journal (thème, voix off) : champ, avant, après, comme dans la carte d'actions. Une
 * entrée mal formée est ignorée.
 */
export interface SettingLine {
  field: string;
  before: string;
  after: string;
}
export function linesOf(params: unknown): SettingLine[] {
  const p = isObj(params) ? params : {};
  if (!Array.isArray(p.lines)) return [];
  return p.lines.filter(
    (l): l is SettingLine =>
      isObj(l) && typeof l.field === 'string' && typeof l.before === 'string' && typeof l.after === 'string',
  );
}

// ===== AGENT-03 : « Rétablir » d'une ligne =====
/** Délai de la corbeille (jours), le même que côté serveur. */
export const RESTORE_DAYS = 30;
export interface RestoreRef {
  kind: 'steps' | 'quiz' | 'voice' | 'bubbles';
  ids?: string[];
  trash?: string;
  /** Version en ligne qui montre encore une de ces étapes, au moment de la suppression. */
  online?: string;
}
/** Voix off gardée (voice_trash) : l'étape et le fichier, pour savoir si la voix est déjà revenue. */
export interface VoiceTrash {
  id: string;
  step_id: string;
  voice_path: string;
}
export type RestoreState =
  /** Rien à rétablir (pas de corbeille, ou déjà de retour autrement) : aucune mention. */
  | { kind: 'none' }
  | { kind: 'available'; until: Date }
  | { kind: 'blocked'; until: Date; reason: 'step' | 'file' }
  | { kind: 'restored'; at: string; by: string | null }
  /** La même voix est déjà en place (« Annuler » pendant la session) : « Déjà en place. », sans bouton. */
  | { kind: 'back' }
  | { kind: 'purged' };

export function restoreRefOf(row: LogRow): RestoreRef | null {
  const r = row.restore_ref;
  if (!isObj(r) || (r.kind !== 'steps' && r.kind !== 'quiz' && r.kind !== 'voice' && r.kind !== 'bubbles'))
    return null;
  return {
    kind: r.kind,
    ...(Array.isArray(r.ids) ? { ids: r.ids.filter((x): x is string => typeof x === 'string') } : {}),
    ...(typeof r.trash === 'string' ? { trash: r.trash } : {}),
    ...(typeof r.online === 'string' ? { online: r.online } : {}),
  };
}

/**
 * Contexte de « Rétablir » : `steps` les étapes présentes dans l'éditeur (identifiant → voix off actuelle), `voices` les
 * voix gardées lisibles, `blocked` les lignes refusées au clic par le serveur (étape supprimée, audio introuvable).
 */
/** Bulles gardées (hotspot_trash) : leurs identifiants et leurs étapes. */
export interface BubbleTrash {
  id: string;
  ids: string[];
  steps: string[];
}
export interface RestoreContext {
  steps: ReadonlyMap<string, string | null>;
  voices: VoiceTrash[];
  /** Bulles présentes dans l'éditeur, et bulles gardées lisibles. */
  hotspots?: ReadonlySet<string>;
  bubbles?: BubbleTrash[];
  blocked: ReadonlyMap<number, 'step' | 'file'>;
}
/** État de « Rétablir » pour une ligne. */
export function restoreStateOf(row: LogRow, now: Date, ctx: RestoreContext): RestoreState {
  const ref = restoreRefOf(row);
  if (!ref) return { kind: 'none' };
  if (row.restored_at) return { kind: 'restored', at: row.restored_at, by: row.restored_by ?? null };
  const until = new Date(new Date(row.at).getTime() + RESTORE_DAYS * 86_400_000);
  if (until.getTime() <= now.getTime()) return { kind: 'purged' };
  if (ref.kind === 'steps') {
    // Toutes les étapes déjà revenues (Annuler pendant la session) : plus rien à rétablir
    const ids = ref.ids ?? [];
    return ids.length && ids.every((id) => ctx.steps.has(id))
      ? { kind: 'none' }
      : { kind: 'available', until };
  }
  if (ref.kind === 'voice') {
    const v = ctx.voices.find((x) => x.id === ref.trash);
    if (!v) return { kind: 'purged' };
    if (!ctx.steps.has(v.step_id)) return { kind: 'blocked', until, reason: 'step' };
    // La même voix est en place (Annuler pendant la session) : « Rétablir » la reposerait, il n'est pas proposé
    if (ctx.steps.get(v.step_id) === v.voice_path) return { kind: 'back' };
  }
  if (ref.kind === 'bubbles') {
    const b = (ctx.bubbles ?? []).find((x) => x.id === ref.trash);
    if (!b) return { kind: 'purged' };
    // Toutes déjà revenues (« Annuler » pendant la session) : « Déjà en place. »
    if (b.ids.length && b.ids.every((id) => ctx.hotspots?.has(id))) return { kind: 'back' };
    if (b.steps.some((id) => !ctx.steps.has(id))) return { kind: 'blocked', until, reason: 'step' };
  }
  const blocked = ctx.blocked.get(row.id);
  return blocked ? { kind: 'blocked', until, reason: blocked } : { kind: 'available', until };
}

// ===== AG3-6 : étapes supprimées à la main =====
/** Actions gardées par le filtre « Suppressions ». */
export const DELETE_TOOLS = [
  'delete_steps',
  'delete_hotspots',
  'delete_chapter',
  'delete_questions',
  'delete_quiz',
  'delete_voice',
  'delete_cta',
  'delete_image_layer',
  'delete_form',
  'delete_variable',
] as const;
/** Suppression faite à la main : titre et image de la première étape supprimée, détail de chacune s'il y en a plusieurs
 * (SEL-M) ; null pour une action de l'assistant. */
export function manualOf(row: LogRow): {
  title: string;
  image: string | null;
  items: Array<{ step: number; title: string }>;
} | null {
  const p = isObj(row.summary_params) ? row.summary_params : {};
  if (p.manual !== true) return null;
  return {
    title: typeof p.title === 'string' ? p.title : '',
    image: typeof p.image === 'string' ? p.image : null,
    items: (Array.isArray(p.items) ? p.items : []).flatMap((x) =>
      isObj(x) && typeof x.step === 'number'
        ? [{ step: x.step, title: typeof x.title === 'string' ? x.title : '' }]
        : [],
    ),
  };
}
/** L'étape supprimée est encore dans la version en ligne (`live` : cette version, null si la démo n'est pas en ligne). */
export const stillOnline = (row: LogRow, live: string | null): boolean =>
  !row.restored_at && !!live && restoreRefOf(row)?.online === live;
/** Étapes encore rétablissables, pour « Étapes supprimées (2) ». */
export function restorableSteps(rows: LogRow[], now: Date, ctx: RestoreContext): number {
  const ids = rows.flatMap((r) =>
    restoreRefOf(r)?.kind === 'steps' && restoreStateOf(r, now, ctx).kind === 'available'
      ? (restoreRefOf(r)!.ids ?? []).filter((id) => !ctx.steps.has(id))
      : [],
  );
  return new Set(ids).size;
}

/** Accord de « Rétablie / Rétabli / Rétablies » : le quiz au masculin, plusieurs étapes ou questions au pluriel. */
export function restoredContext(row: LogRow): 'm' | 'pl' | undefined {
  const ref = restoreRefOf(row);
  if (row.tool === 'delete_quiz') return 'm';
  if (ref?.kind !== 'voice' && (targetOf(row.summary_params).count ?? 1) > 1) return 'pl';
  return undefined;
}
