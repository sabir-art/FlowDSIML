import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';

/**
 * L30 : client de l'Assistance IA. État de l'espace (ai_status, sans appel au fournisseur) et
 * demandes à l'Edge Function `ai`. Aucun texte n'est envoyé si l'espace est désactivé ou si le
 * quota est atteint (vérifié ici avant l'appel, puis par la base).
 */
export type AiFeature =
  | 'write'
  | 'translate'
  | 'suggest'
  | 'generate'
  | 'dataset'
  | 'chart'
  | 'assistant'
  // AGENT-01 §4.1 (c) : réglage d'espace « Fichiers joints à l'Assistant », activé par défaut
  | 'agentFiles'
  | 'voice'
  | 'captions';
export const AI_FEATURES: AiFeature[] = [
  'write',
  'translate',
  'suggest',
  'generate',
  'dataset',
  'chart',
  'assistant',
  'agentFiles',
  'voice',
  'captions',
];
export type AiTask = AiFeature | 'write_all' | 'voice_sample' | 'voice_list';
/** 065/066 : fonctions audio (ElevenLabs), quota en secondes. */
export const AUDIO_FEATURES: AiFeature[] = ['voice', 'captions'];

export interface AiStatus {
  enabled: boolean;
  features: Record<AiFeature, boolean>;
  used: number;
  quota: number | null;
  userToday: number;
  userDailyRequests: number;
  workspaceQuotaReached: boolean;
  userQuotaReached: boolean;
  /** 065/066 : secondes utilisées ce mois-ci et quota (null : non défini). */
  ttsUsed?: number;
  ttsQuota?: number | null;
  sttUsed?: number;
  sttQuota?: number | null;
  renewsOn: string | null;
  canEdit: boolean;
  canManage: boolean;
  /** L41 étape 3 : fonctions coupées pour tous les espaces par TutoClick (clé du fournisseur absente). */
  unavailable?: AiFeature[];
}

/**
 * L48-B §5 : date de remise à zéro des quotas du mois, le 1er du mois suivant. On prend celle de l'état
 * (`renewsOn`, « AAAA-MM-JJ », lue comme une date locale, sans décalage de fuseau) si elle est encore à
 * venir ; sinon on la calcule depuis aujourd'hui (le 1er janvier de l'année suivante en décembre).
 */
export function quotaRenewal(renewsOn: string | null | undefined, now: Date = new Date()): Date {
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(renewsOn ?? '');
  if (!m) return next;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d > now ? d : next;
}

/** Secondes restantes ce mois-ci pour la voix ou les sous-titres (null : quota non défini). */
export function audioLeft(s: AiStatus | null, feature: AiFeature): number | null {
  if (!s) return null;
  const [used, quota] = feature === 'voice' ? [s.ttsUsed, s.ttsQuota] : [s.sttUsed, s.sttQuota];
  if (quota == null) return null;
  return Math.max(0, quota - (used ?? 0));
}

/** « 45 s », au-delà de 120 s « 4 min 10 s » (spec L30b §2). */
export function formatSeconds(n: number): string {
  if (n <= 120) return `${n}\u00a0s`;
  const m = Math.floor(n / 60);
  const r = n % 60;
  return r ? `${m}\u00a0min ${r}\u00a0s` : `${m}\u00a0min`;
}

/** Pourquoi une entrée IA est indisponible (null : disponible). */
export type AiBlock = 'disabled' | 'unavailable' | 'quota' | 'userQuota' | 'role' | null;

export function aiBlock(s: AiStatus | null, feature: AiFeature): AiBlock {
  if (!s || !s.enabled || !s.features[feature]) return 'disabled';
  // Coupée par TutoClick : « Indisponible pour le moment », sans décompter de quota
  if (s.unavailable?.includes(feature)) return 'unavailable';
  if (!s.canEdit) return 'role';
  if (s.workspaceQuotaReached) return 'quota';
  if (AUDIO_FEATURES.includes(feature) && audioLeft(s, feature) === 0) return 'quota';
  if (s.userQuotaReached) return 'userQuota';
  return null;
}

const listeners = new Set<() => Promise<void>>();
/** Recharger l'état après une demande (compteurs) ou un changement de réglage. */
export const refreshAiStatus = () => Promise.all([...listeners].map((l) => l())).then(() => undefined);

/** Délai maximal d'attente du statut par une action, au-delà il est traité comme en erreur (L30 §0 7 bis). */
export const AI_STATUS_MAX_MS = 10_000;

export function useAiStatus(ws: string | undefined) {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [error, setError] = useState(false);
  // Dernier statut reçu et premier chargement en cours : une action lancée avant son arrivée l'attend (sinon
  // aiBlock(null) la croirait « désactivée » alors que l'IA est activée ; défaut corrigé le 09/12)
  const latest = useRef<AiStatus | null>(null);
  const first = useRef<Promise<void> | null>(null);
  const load = useCallback(async () => {
    if (!ws) return;
    const { data, error: e } = await supabase.rpc('ai_status', { p_ws: ws });
    if (e) return setError(true);
    setError(false);
    latest.current = data as unknown as AiStatus;
    setStatus(latest.current);
  }, [ws]);
  useEffect(() => {
    first.current = load();
    listeners.add(load);
    return () => void listeners.delete(load);
  }, [load]);
  /**
   * Statut à jour pour une action (L30 §0 7 bis) : attend le premier chargement s'il n'est pas arrivé, 10 s au
   * plus. null = statut en erreur ou trop lent : l'action part quand même et le serveur décide (7 ter).
   */
  const ready = useCallback(async (): Promise<AiStatus | null> => {
    if (!latest.current && first.current) {
      let timer = 0;
      const late = new Promise<void>((r) => (timer = window.setTimeout(r, AI_STATUS_MAX_MS)));
      await Promise.race([first.current.catch(() => undefined), late]);
      window.clearTimeout(timer);
    }
    return latest.current;
  }, []);
  return { status, error, reload: load, ready };
}

export class AiRequestError extends Error {
  constructor(
    public code: string,
    public renewsOn: string | null = null,
  ) {
    super(code);
  }
}

/** Envoie une demande ; lève AiRequestError (AI_DISABLED, AI_QUOTA_WORKSPACE, AI_QUOTA_USER, ABORTED, …). */
export async function callAi<T>(
  ws: string,
  task: AiTask,
  lang: string,
  input: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  return (await callAiWith<T>(ws, task, lang, input, { signal })).result;
}

/** Planche 3 : modèle demandé à l'assistant (« auto » : le serveur choisit), sinon un modèle du menu. */
export type AiModelChoice = 'auto' | (string & {});

/** AGENT-01 §4.3 : niveau d'effort choisi dans l'assistant (Rapide, Équilibré, Approfondi). */
export type EffortLevel = 'fast' | 'balanced' | 'deep';
export const EFFORT_LEVELS: readonly EffortLevel[] = ['fast', 'balanced', 'deep'];

/** L41 étape 4 : un modèle du menu de l'assistant (proposé par la Console, utilisable). */
export interface AssistantModel {
  id: string;
  label: string;
  tag: 'none' | 'recommended' | 'beta';
  speed: 1 | 2 | 3;
  cost: 1 | 2 | 3;
  /** AGENT-01 §4.3 : niveaux d'effort que le modèle prend ; absent : tous. */
  levels?: EffortLevel[];
}

/** AGENT-01 §4.3 : plafond d'effort de l'espace et ce qui le fixe (plan, espace ; null : aucun plafond). */
export interface EffortCap {
  cap: EffortLevel;
  by: 'plan' | 'workspace' | null;
}

/**
 * Menu de l'assistant, lu sur le serveur (aucun quota) : modèles et plafond d'effort ; null pendant le chargement.
 * Sans réponse lisible : aucun modèle, Équilibré au plus (le serveur garde la main).
 */
export function useAssistantMenu(ws: string | undefined) {
  const [menu, setMenu] = useState<{ models: AssistantModel[]; effort: EffortCap } | null>(null);
  useEffect(() => {
    if (!ws) return;
    let alive = true;
    void supabase.functions
      .invoke('ai', { body: { action: 'assistant_models', ws } })
      .then(({ data, error }) => {
        if (!alive) return;
        const r = (data as { result?: { models?: AssistantModel[]; effort?: EffortCap } })?.result;
        setMenu({
          models: error ? [] : (r?.models ?? []),
          effort: !error && r?.effort ? r.effort : { cap: 'balanced', by: 'plan' },
        });
      });
    return () => {
      alive = false;
    };
  }, [ws]);
  return menu;
}

/**
 * L41 étape 5 : Paramètres › Assistance IA. `all` : modèles proposés par la Console (ordre, étiquette) ;
 * `chosen` : modèles gardés par l'espace (null tant que le propriétaire n'a rien enregistré = tous).
 */
export function useWorkspaceModels(ws: string | undefined) {
  const [st, setSt] = useState<{ all: AssistantModel[]; chosen: string[] | null } | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!ws) return;
    let alive = true;
    void supabase.functions
      .invoke('ai', { body: { action: 'assistant_models', ws } })
      .then(({ data, error }) => {
        if (!alive) return;
        const r = (data as { result?: { all?: AssistantModel[]; chosen?: string[] | null } })?.result;
        setSt(error ? { all: [], chosen: null } : { all: r?.all ?? [], chosen: r?.chosen ?? null });
      });
    return () => {
      alive = false;
    };
  }, [ws, n]);
  return { state: st, set: setSt, reload: () => setN((x) => x + 1) };
}

/** Comme callAi, avec le modèle demandé ; rend aussi le modèle réellement utilisé (« Claude Sonnet »). */
export async function callAiWith<T>(
  ws: string,
  task: AiTask,
  lang: string,
  input: Record<string, unknown>,
  opts: { signal?: AbortSignal; model?: AiModelChoice; effort?: EffortLevel } = {},
): Promise<{ result: T; model: string }> {
  const { signal, model, effort } = opts;
  const { data, error } = await supabase.functions.invoke('ai', {
    body: {
      ws,
      task,
      lang,
      input,
      ...(model && model !== 'auto' ? { model } : {}),
      ...(effort ? { effort } : {}),
    },
    signal,
  });
  if (signal?.aborted) throw new AiRequestError('ABORTED');
  refreshAiStatus();
  if (error) {
    let body: { error?: string; renewsOn?: string } = {};
    const ctx = (error as { context?: Response }).context;
    try {
      if (ctx && typeof ctx.json === 'function') body = await ctx.json();
    } catch {
      /* corps illisible : erreur générique */
    }
    throw new AiRequestError(body.error ?? 'NETWORK', body.renewsOn ?? null);
  }
  const d = data as { result: T; model?: string };
  return { result: d.result, model: d.model ?? '' };
}

/** Variables {{x}} présentes dans `before` et absentes de `after`. */
export function lostVariables(before: string, after: string): string[] {
  const vars = (s: string) => new Set([...s.matchAll(/\{\{\s*([\w.-]+)[^}]*\}\}/g)].map((m) => m[1]!));
  const a = vars(after);
  return [...vars(before)].filter((v) => !a.has(v));
}
