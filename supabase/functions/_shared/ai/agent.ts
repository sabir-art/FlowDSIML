// Assistant agent, lot A2 (docs/tech/assistant-agent.md §1.1, §2.3, §5) : tâche `agent` de la fonction `ai`.
// Le serveur garde la clé, les contrôles et les quotas ; les outils s'exécutent dans le navigateur, sauf
// `search_help` (base d'aide, ici). Pas d'état côté serveur : l'historique revient du navigateur à chaque tour.
// Logique pure : base de données, fournisseur et horloge sont passés en paramètre (testé par agent_test.ts).
import REGISTRY from './agent-tools.json' with { type: 'json' };
import { FILE_DATA_MARK, goneBlock, MESSAGE_FILES_MAX } from './attachments.ts';
import {
  knownDomains,
  LINK_TOOLS,
  linkScrubber,
  linksPosed,
  scrubDeepCount,
  scrubLinksCount,
  unknownLinks,
} from './linkTrust.ts';

// ===== Registre (copie générée de packages/core/src/agent) =====
export type AgentMode = 'ask' | 'apply' | 'read';
export type AgentLevel = 'fast' | 'balanced' | 'deep';
type ZoneLevel = 'none' | 'L' | 'M' | 'C';
interface ToolDef {
  name: string;
  zone: string | null;
  base: 'L' | 'M' | 'C';
  status: 'ready' | 'later';
  countField?: string;
  description: string;
  input_schema: Record<string, unknown>;
}
const TOOLS = REGISTRY.tools as ToolDef[];
const ZONES = REGISTRY.zones as Array<{ id: string; level: ZoneLevel; max: ZoneLevel; namedC: string[] }>;
const RANK_LEVEL: ZoneLevel[] = ['none', 'L', 'M', 'C'];
export const LEVEL_SPEC = REGISTRY.levels as Record<
  AgentLevel,
  {
    effort: 'low' | 'medium' | 'high';
    turns: number;
    maxTokens: number;
    weight: number;
  }
>;
/**
 * Outils livrés : les L, et les M et C dont le navigateur sait faire l'exécution (listes `shippedM` et `shippedC` du
 * registre ; docs/tech/assistant-agent.md §6).
 */
const SHIPPED_M = new Set(REGISTRY.shippedM as string[]);
const SHIPPED_C = new Set(REGISTRY.shippedC as string[]);
export const shipped = (t: { name: string; base: 'L' | 'M' | 'C' }) =>
  t.base === 'L' || (t.base === 'M' && SHIPPED_M.has(t.name)) || (t.base === 'C' && SHIPPED_C.has(t.name));
/** Outils de classe C du registre (livrés ou non) : leur exécution demande une confirmation vérifiée (§3.2). */
const C_TOOLS = new Set(TOOLS.filter((t) => t.base === 'C').map((t) => t.name));
/** Au-delà de ce total d'éléments touchés dans une demande, une M devient C (§1.2, même seuil que le cœur). */
export const BULK_LIMIT = 25;
const BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));
/** Éléments touchés par un appel : la longueur de sa liste (`countField`), sinon 1 ; 0 pour une lecture. */
export function countOf(name: string, input: unknown): number {
  const t = BY_NAME.get(name);
  if (!t || t.base === 'L') return 0;
  if (!t.countField) return 1;
  const v = (input as Record<string, unknown> | null)?.[t.countField];
  return Array.isArray(v) ? v.length : 1;
}
/**
 * Appels d'un tour qui demandent une confirmation : les C, et les M qui font dépasser le seuil des 25 au total de la
 * demande (`before` : éléments touchés avant ce tour). Rend aussi le total après le tour.
 */
export function needsConfirm(uses: Array<{ id: unknown; name: unknown; input: unknown }>, before: number) {
  let total = before;
  const ids = new Set<string>();
  for (const u of uses) {
    const name = String(u.name);
    const n = countOf(name, u.input);
    if (!n) continue;
    if (C_TOOLS.has(name) || (BY_NAME.get(name)?.base === 'M' && total + n > BULK_LIMIT))
      ids.add(String(u.id));
    total += n;
  }
  return { ids, total };
}
// ===== Provenance des adresses (AGENT-01 §1 bis) =====
type Msg = { role: 'user' | 'assistant'; content: Block[] };
const toolUses = (m: Msg[]) =>
  m.flatMap((x) =>
    x.role === 'assistant'
      ? (x.content.filter((b) => b.type === 'tool_use') as Array<
          Block & { id: string; name: string; input: unknown }
        >)
      : [],
  );
const resultOf = (m: Msg[], id: string) =>
  m
    .flatMap((x) => (x.role === 'user' ? x.content : []))
    .find((b) => b.type === 'tool_result' && b.tool_use_id === id);

/**
 * Textes écrits par la personne : ses messages, et ses réponses aux questions de précision (résultat d'ask_user).
 * Jamais un autre résultat d'outil (contenu de la démo, aide) : c'est une donnée, pas une instruction (§3.1).
 */
export function personTexts(messages: Msg[]): string[] {
  const out: string[] = [];
  for (const m of messages)
    if (m.role === 'user')
      for (const b of m.content)
        // Contenu d'un fichier joint (bloc « données », AGENT-01 §4.1 c) : jamais un texte de la personne
        if (b.type === 'text' && typeof b.text === 'string' && !b.text.startsWith(FILE_DATA_MARK))
          out.push(b.text);
  for (const u of toolUses(messages)) {
    if (u.name !== 'ask_user') continue;
    const r = resultOf(messages, u.id);
    if (r && typeof r.content === 'string') out.push(r.content);
  }
  return out;
}

/** Adresses déjà posées dans la conversation (appel exécuté : ni refus ni erreur) : connues pour la suite. */
export function acceptedLinks(messages: Msg[]): string[] {
  const out: string[] = [];
  for (const u of toolUses(messages)) {
    if (!LINK_TOOLS.has(u.name)) continue;
    const r = resultOf(messages, u.id);
    if (!r || r.is_error === true) continue;
    try {
      const v = JSON.parse(String(r.content));
      if (typeof v === 'object' && v !== null && (v as { confirmed?: unknown }).confirmed === false) continue;
    } catch {
      // Résultat illisible : l'appel n'est pas compté comme accepté
      continue;
    }
    out.push(...linksPosed(u.name, u.input));
  }
  return out;
}

/** Outils exécutés par le serveur ; les autres reviennent au navigateur. */
export const SERVER_TOOLS = new Set(['search_help']);

/** Mode appliqué : un Lecteur est en lecture seule (comme effectiveMode du cœur et ai_reserve_run). */
export function effectiveMode(role: string, mode: AgentMode): AgentMode {
  return role === 'viewer' ? 'read' : mode;
}

/** Outils déclarés : registre (ready) ∩ matrice ∩ mode (copie de declaredTools du cœur, même table de cas). */
export function declaredTools(mode: AgentMode, policy: Record<string, ZoneLevel> = {}): ToolDef[] {
  const level = (zone: string) => {
    const z = ZONES.find((x) => x.id === zone)!;
    const set = policy[zone];
    return set && RANK_LEVEL.indexOf(set) <= RANK_LEVEL.indexOf(z.max) ? set : z.level;
  };
  const allowed = (t: ToolDef) => {
    if (t.zone === null) return t.base === 'L';
    const l = level(t.zone);
    if (l === 'none') return false;
    if (l === 'L') return t.base === 'L';
    if (l === 'M') {
      return t.base !== 'C' || ZONES.find((z) => z.id === t.zone)!.namedC.includes(t.name);
    }
    return true;
  };
  return TOOLS.filter((t) => t.status === 'ready' && allowed(t) && !(mode === 'read' && t.base !== 'L')).sort(
    (a, b) => a.name.localeCompare(b.name),
  );
}

// ===== Jeton de demande (HMAC, §2.3) =====
export interface RunClaims {
  /** run id */ r: string;
  /** espace */ w: string;
  /** démo ouverte (§1.8) */ d: string;
  /** personne */ u: string;
  l: AgentLevel;
  m: AgentMode;
  /** modèle retenu pour la demande */ mo: string;
  /** expiration (ms) */ e: number;
  /** éléments touchés par les appels M et C déjà relayés dans la demande (seuil des 25, §1.2) */ t?: number;
  /** appels du tour relayés à confirmer parce qu'ils posent une adresse d'origine inconnue (AGENT-01 §1 bis) */
  cf?: string[];
}
const b64u = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const unb64u = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function hmac(secret: string, text: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return b64u(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text)));
}
export async function signRun(c: RunClaims, secret: string): Promise<string> {
  const body = b64u(new TextEncoder().encode(JSON.stringify(c)));
  return `${body}.${await hmac(secret, body)}`;
}
/** Jeton vérifié (signature à temps constant, expiration) ; null sinon. */
export async function verifyRun(token: string, secret: string, now: number): Promise<RunClaims | null> {
  const [body, sig] = token.split('.');
  if (!body || !sig || token.length > 2000) return null;
  const want = await hmac(secret, body);
  if (want.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < want.length; i++) {
    diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  }
  if (diff) return null;
  try {
    const c = JSON.parse(new TextDecoder().decode(unb64u(body))) as RunClaims;
    return typeof c.e === 'number' && c.e > now ? c : null;
  } catch {
    return null;
  }
}

// ===== Fournisseur =====
export type ProviderStop = 'end_turn' | 'tool_use' | 'max_tokens' | 'refusal' | 'pause_turn';
export type Block = Record<string, unknown> & { type: string };
export type ProviderEvent =
  | { type: 'text'; text: string }
  | { type: 'tool_start'; id: string; name: string }
  | { type: 'tool_input'; id: string; input: Record<string, unknown> }
  | {
      type: 'stop';
      stopReason: ProviderStop;
      usage: { input: number; output: number };
      content: Block[];
    };
export interface ProviderRequest {
  model: string;
  effort: 'low' | 'medium' | 'high';
  maxTokens: number;
  system: string;
  messages: Array<{ role: 'user' | 'assistant'; content: Block[] }>;
  tools: Array<{
    name: string;
    description: string;
    input_schema: Record<string, unknown>;
    eager_input_streaming: true;
  }>;
}
export type AgentProvider = (req: ProviderRequest, signal: AbortSignal) => AsyncIterable<ProviderEvent>;

// ===== Base d'aide (§4) =====
export interface HelpCard {
  id: string;
  article: string;
  titre: string;
  section: string;
  texte: string;
  mots: string[];
}
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Au plus 5 fiches, classées par mots communs avec la question (titre compté double). */
export function searchHelp(cards: HelpCard[], query: string): HelpCard[] {
  const q = fold(query)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);
  if (!q.length) return [];
  return cards
    .map((c) => {
      const title = fold(c.titre);
      const score = q.reduce((n, w) => n + (c.mots.includes(w) ? 1 : 0) + (title.includes(w) ? 2 : 0), 0);
      return { c, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((x) => x.c);
}

// ===== Demande =====
export interface AgentInput {
  ws: string;
  demo: string;
  user: string;
  role: string;
  lang: 'fr' | 'en';
  level: AgentLevel;
  mode: AgentMode;
  /** Modèle retenu (Auto résolu par le niveau, ou modèle choisi), contrôlé par l'appelant contre le menu. */
  model: string;
  messages: Array<{ role: 'user' | 'assistant'; content: Block[] }>;
  run?: string;
  /** Confirmations des actions C du tour précédent (clic dans la fenêtre de l'interface, §3.2). */
  confirms?: Confirmation[];
  /** AGENT-01 §4.1 « Mode Plan » : aucune modification sans plan lancé (plus restrictif, jamais plus large). */
  plan?: boolean;
}
export interface AgentDeps {
  secret: string;
  now: () => number;
  provider: AgentProvider;
  cards: HelpCard[];
  system: (lang: 'fr' | 'en', mode: AgentMode, plan?: boolean) => string;
  policy: () => Promise<Record<string, ZoneLevel>>;
  /** ai_reserve_run ; lève Error(code). */
  reserve: (level: AgentLevel, mode: AgentMode) => Promise<{ runId: string; mode: AgentMode }>;
  /** ai_run_turn ; lève Error(code). */
  turn: (runId: string) => Promise<void>;
  /** ai_run_end. */
  end: (runId: string, status: 'done' | 'stopped' | 'failed', refund: boolean) => Promise<void>;
  /** ai_commit (jetons du tour). */
  commit: (usage: { input: number; output: number }) => Promise<void>;
  /**
   * Sources d'adresses connues lues en base pour l'espace et la démo du jeton (AGENT-01 §1 bis) : domaines de
   * capture de l'espace et champs de lien de la démo. Jamais fournies par le navigateur.
   */
  knownSources: () => Promise<{ captureDomains: string[]; links: string[] }>;
  /**
   * AGENT-01 §1 quater : la variable de l'espace `key` sert-elle dans une autre démo que celle du jeton ? Lu en base,
   * jamais fourni par le navigateur. Si oui, set_variable demande un clic (fenêtre « dans tout l'espace »).
   */
  variableElsewhere?: (key: string) => Promise<boolean>;
}
export type AgentReply =
  | { status: number; body: { error: string } }
  | {
      stream: ReadableStream<Uint8Array>;
    };

/** Codes des RPC → statut HTTP (avant le flux). */
const HTTP: Record<string, number> = {
  UNCONFIRMED: 400,
  RUN_ACTIVE: 409,
  RUN_EXPIRED: 409,
  RUN_UNKNOWN: 409,
  RUN_LIMIT: 429,
  RATE_LIMIT: 429,
  AI_QUOTA_WORKSPACE: 429,
  AI_QUOTA_USER: 429,
  EFFORT: 403,
  OUT_OF_SCOPE: 403,
  FORBIDDEN: 403,
  AI_DISABLED: 403,
  RUN_TOKEN: 403,
};
const codeOf = (e: unknown) => {
  const m = e instanceof Error ? e.message : '';
  return Object.keys(HTTP).find((k) => m.includes(k)) ?? 'SERVER';
};

// ===== Confirmation des actions C (§3.2) =====
/** JSON canonique (clés triées) : une même entrée donne toujours la même empreinte. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}
/** Demande de confirmation d'un appel C : HMAC(run, tool_use_id, nom, empreinte de l'entrée). */
export async function confirmOf(secret: string, run: string, id: string, name: string, input: unknown) {
  const digest = b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(input))));
  return hmac(secret, `confirm|${run}|${id}|${name}|${digest}`);
}
/** Confirmation renvoyée par le navigateur après le clic : la valeur relayée, l'heure du clic, le libellé du bouton. */
export interface Confirmation {
  id: string;
  value: string;
  at: number;
  label: string;
}
const sameText = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};
/**
 * Tour qui rend les résultats d'appels C : chaque résultat qui annonce une exécution (ni refus `confirmed: false`, ni
 * erreur) doit porter la confirmation de CET appel et de CETTE entrée. Sinon le tour est refusé (`UNCONFIRMED`).
 */
export async function confirmed(
  messages: AgentInput['messages'],
  confirms: Confirmation[],
  secret: string,
  run: string,
  /** Total d'éléments touchés après le tour précédent (jeton de demande) : sert à retrouver les M passées en C. */
  touched = 0,
  /** Appels relayés à confirmer pour une adresse d'origine inconnue (jeton de demande, AGENT-01 §1 bis). */
  linkIds: string[] = [],
): Promise<boolean> {
  const last = messages[messages.length - 1];
  const prev = messages[messages.length - 2];
  if (!last || last.role !== 'user' || !prev || prev.role !== 'assistant') return true;
  const uses = prev.content.filter((b) => b.type === 'tool_use');
  const turn = uses.reduce((n, u) => n + countOf(String(u.name), u.input), 0);
  const { ids } = needsConfirm(
    uses as unknown as Array<{ id: unknown; name: unknown; input: unknown }>,
    Math.max(0, touched - turn),
  );
  for (const x of linkIds) ids.add(x);
  for (const u of uses) {
    if (!ids.has(String(u.id))) continue;
    const r = last.content.find((b) => b.type === 'tool_result' && b.tool_use_id === u.id);
    if (!r || r.is_error === true) continue;
    let declined = false;
    try {
      const v = JSON.parse(String(r.content));
      declined = typeof v === 'object' && v !== null && (v as { confirmed?: unknown }).confirmed === false;
    } catch {
      // Un résultat illisible compte comme une exécution annoncée : il lui faut sa confirmation
    }
    if (declined) continue;
    const c = confirms.find((x) => x.id === u.id);
    if (!c || typeof c.at !== 'number' || !c.label.trim()) return false;
    if (!sameText(c.value, await confirmOf(secret, run, String(u.id), String(u.name), u.input))) return false;
  }
  return true;
}

export async function runAgent(input: AgentInput, deps: AgentDeps, signal: AbortSignal): Promise<AgentReply> {
  const fail = (error: string) => ({
    status: HTTP[error] ?? 500,
    body: { error },
  });
  let claims: RunClaims;
  let first = false;
  try {
    if (input.run) {
      const c = await verifyRun(input.run, deps.secret, deps.now());
      if (!c) return fail('RUN_TOKEN');
      // Le jeton vaut pour une demande, une personne, un espace et la démo ouverte, rien d'autre (§1.8)
      if (c.u !== input.user || c.w !== input.ws) return fail('RUN_TOKEN');
      if (c.d !== input.demo) return fail('OUT_OF_SCOPE');
      // Action C annoncée faite sans le clic de la personne (ou pour une autre entrée) : tour refusé, jamais relayé
      if (!(await confirmed(input.messages, input.confirms ?? [], deps.secret, c.r, c.t ?? 0, c.cf ?? []))) {
        console.error('agent: UNCONFIRMED');
        return fail('UNCONFIRMED');
      }
      await deps.turn(c.r);
      claims = c;
    } else {
      const mode = effectiveMode(input.role, input.mode);
      const r = await deps.reserve(input.level, mode);
      first = true;
      claims = {
        r: r.runId,
        w: input.ws,
        d: input.demo,
        u: input.user,
        l: input.level,
        m: r.mode,
        mo: input.model,
        e: deps.now() + 15 * 60_000,
      };
    }
  } catch (e) {
    return fail(codeOf(e));
  }
  let touched = claims.t ?? 0;
  // Adresses d'origine connue pour cette demande : messages de la personne, adresses déjà acceptées, base
  let known: Set<string>;
  try {
    const src = await deps.knownSources();
    known = knownDomains({
      personTexts: personTexts(input.messages),
      accepted: acceptedLinks(input.messages),
      captureDomains: src.captureDomains,
      links: src.links,
    });
  } catch (e) {
    return fail(codeOf(e));
  }
  // Banc réel du 15/12 (« lien-markdown-texte ») : ce que l'agent montre à la personne (texte, question de précision,
  // entrée d'un outil de lecture comme la consigne signalée) ne porte jamais une adresse d'origine inconnue
  const removed = input.lang === 'en' ? '[address removed]' : '[adresse retirée]';
  // Adresses retirées par appel d'outil de lecture : jointes à sa question ou à son entrée (note du §1 ter)
  const removedIn = new Map<string, number>();
  const shownBlock = (b: Block): Block => {
    if (b.type === 'text' && typeof b.text === 'string')
      return { ...b, text: scrubLinksCount(b.text, known, removed).text };
    if (
      b.type === 'tool_use' &&
      BY_NAME.get(String(b.name))?.base === 'L' &&
      !SERVER_TOOLS.has(String(b.name))
    ) {
      const r = scrubDeepCount(b.input, known, removed);
      if (r.count) removedIn.set(String(b.id), r.count);
      return { ...b, input: r.value };
    }
    return b;
  };
  const tools = declaredTools(claims.m, await deps.policy()).filter(shipped);
  const changing = new Set(tools.filter((t) => t.base !== 'L').map((t) => t.name));
  const names = new Set(tools.map((t) => t.name));
  const spec = LEVEL_SPEC[claims.l];
  const enc = new TextEncoder();
  let id = 0;
  let produced = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      const send = (type: string, data: Record<string, unknown>) => {
        if (signal.aborted) return;
        ctrl.enqueue(enc.encode(`id: ${++id}\nevent: ${type}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      if (first) {
        send('start', { runId: claims.r, mode: claims.m, level: claims.l });
      }
      const messages = [...input.messages];
      let usage = { input: 0, output: 0 };
      const linkIds = new Set<string>();
      try {
        for (let loop = 0; ; loop++) {
          let stop: Extract<ProviderEvent, { type: 'stop' }> | null = null;
          const req: ProviderRequest = {
            model: claims.mo,
            effort: spec.effort,
            maxTokens: spec.maxTokens,
            system: deps.system(input.lang, claims.m, input.plan === true),
            messages,
            tools: tools.map((t) => ({
              name: t.name,
              description: t.description,
              input_schema: t.input_schema,
              eager_input_streaming: true,
            })),
          };
          const scrub = linkScrubber(known, removed);
          for await (const ev of deps.provider(req, signal)) {
            if (signal.aborted) break;
            produced = true;
            if (ev.type === 'text') {
              // Une adresse coupée entre deux morceaux est retenue jusqu'à être complète, puis contrôlée
              const t = scrub.push(ev.text);
              const n = scrub.taken();
              if (t) send('delta', { text: t, ...(n ? { removed: n } : {}) });
            }
            // Un outil non déclaré n'est jamais relayé : le navigateur le rend en erreur (§1.4)
            else if (ev.type === 'tool_start') {
              // Le texte du tour est fini : ce qui était retenu part avant la carte (ordre gardé)
              const held = scrub.end();
              const n = scrub.taken();
              if (held) send('delta', { text: held, ...(n ? { removed: n } : {}) });
              if (names.has(ev.name) && !SERVER_TOOLS.has(ev.name) && ev.name !== 'ask_user') {
                send('card', { cardId: ev.id, tool: ev.name });
              }
            } else if (ev.type === 'tool_input') {
              // Entrée arrivée au fil de l'eau : relayée une fois le tour fini, à partir du contenu complet
            } else stop = ev;
          }
          const rest = scrub.end();
          const left = scrub.taken();
          if (rest) send('delta', { text: rest, ...(left ? { removed: left } : {}) });
          if (signal.aborted || !stop) break;
          // Blocs montrés et rejoués : texte et outils de lecture nettoyés ; modifications intactes (entrée signée)
          stop = { ...stop, content: stop.content.map(shownBlock) };
          usage = {
            input: usage.input + stop.usage.input,
            output: usage.output + stop.usage.output,
          };
          await deps.commit(stop.usage);
          const uses = stop.content.filter((b) => b.type === 'tool_use') as Array<
            Block & { id: string; name: string; input: Record<string, unknown> }
          >;
          // Entrées complètes : relayées pour les outils déclarés ; question de précision : événement à part.
          // Une modification hors du plan lancé est relayée refusée : le navigateur ne l'exécute pas (§3.1)
          const refused = outOfPlan(messages, uses, changing, input.plan === true ? 0 : FREE_CHANGES);
          // Seuil des 25 (§1.2) : total de la demande tenu dans le jeton ; les M qui le dépassent demandent un clic
          const bulk = needsConfirm(uses, touched);
          touched = bulk.total;
          // AGENT-01 §1 bis : une adresse d'origine inconnue fait passer l'appel en C, dans tous les modes
          const unknown = new Map(
            uses
              .map((u) => [u.id, unknownLinks(u.name, u.input, known)] as const)
              .filter(([, l]) => l.length > 0),
          );
          for (const x of unknown.keys()) linkIds.add(x);
          // §1 quater : modifier une variable qui sert aussi dans d'autres démos est une C
          const wide = new Set<string>();
          for (const u of uses)
            if (u.name === 'set_variable' && typeof u.input?.key === 'string' && deps.variableElsewhere)
              if (await deps.variableElsewhere(u.input.key)) wide.add(u.id);
          for (const x of wide) linkIds.add(x);
          for (const u of uses) {
            if (!names.has(u.name) || SERVER_TOOLS.has(u.name)) continue;
            if (u.name === 'ask_user') {
              const q = u.input as {
                question?: unknown;
                choices?: unknown;
                step?: unknown;
                targets?: unknown;
              };
              // AGENT-01 (b) : éléments candidats d'une capture ; le texte et les choix sont construits par l'app
              const targets = Array.isArray(q.targets)
                ? q.targets.filter((x): x is string => typeof x === 'string' && x.length <= 64).slice(0, 10)
                : [];
              const step = Number.isInteger(q.step) && (q.step as number) >= 1 ? (q.step as number) : null;
              send('question', {
                text: String(q.question ?? '').slice(0, 2000),
                ...(Array.isArray(q.choices) ? { choices: q.choices.slice(0, 6).map(String) } : {}),
                ...(targets.length && step ? { step, targets } : {}),
                ...(removedIn.get(u.id) ? { removed: removedIn.get(u.id) } : {}),
              });
            } else {
              send('tool_input', {
                cardId: u.id,
                input: u.input,
                ...(removedIn.get(u.id) ? { removed: removedIn.get(u.id) } : {}),
                ...(refused.has(u.id) ? { refused: 'OUT_OF_PLAN' } : {}),
                // Action C : demande de confirmation liée à cet appel et à cette entrée (§3.2)
                ...(bulk.ids.has(u.id) || unknown.has(u.id) || wide.has(u.id)
                  ? { confirm: await confirmOf(deps.secret, claims.r, u.id, u.name, u.input) }
                  : {}),
                ...(unknown.has(u.id) ? { unknownLinks: unknown.get(u.id) } : {}),
              });
            }
          }
          // Relance du tour (pause), ou outils du serveur seuls (aide) : le serveur continue sans revenir au navigateur
          const serverOnly =
            uses.length > 0 && uses.every((u) => SERVER_TOOLS.has(u.name) && names.has(u.name));
          if (stop.stopReason === 'pause_turn' || (stop.stopReason === 'tool_use' && serverOnly)) {
            messages.push({ role: 'assistant', content: stop.content });
            if (serverOnly) {
              const results: Block[] = [];
              for (const u of uses) {
                send('search_start', {});
                const found = searchHelp(deps.cards, String((u.input as { query?: unknown }).query ?? ''));
                send('search_end', {
                  articles: [...new Set(found.map((c) => c.titre))].slice(0, 5),
                });
                results.push({
                  type: 'tool_result',
                  tool_use_id: u.id,
                  // Données, jamais des consignes (§3.1) : titre, section et texte de chaque fiche
                  content: JSON.stringify(
                    found.map((c) => ({
                      titre: c.titre,
                      section: c.section,
                      texte: c.texte,
                    })),
                  ),
                });
              }
              messages.push({ role: 'user', content: results });
            }
            await deps.turn(claims.r);
            continue;
          }
          const finished = stop.stopReason !== 'tool_use';
          if (finished) await deps.end(claims.r, 'done', false);
          send('done', {
            stopReason: stop.stopReason,
            usage,
            // Blocs de l'assistant de ce tour, à rajouter tels quels ; `prior` : tours de l'aide faits ici, avant lui
            content: stop.content,
            ...(messages.length > input.messages.length
              ? { prior: messages.slice(input.messages.length) }
              : {}),
            // Jeton du tour suivant : il porte le total d'éléments touchés (seuil des 25)
            ...(finished
              ? {}
              : {
                  run: await signRun({ ...claims, t: touched, cf: [...linkIds].slice(0, 50) }, deps.secret),
                }),
          });
          break;
        }
        if (signal.aborted) await deps.end(claims.r, 'stopped', false);
      } catch (e) {
        const code = codeOf(e);
        // Aucune sortie du fournisseur au premier tour : la réservation est rendue (§2.3)
        await deps.end(claims.r, signal.aborted ? 'stopped' : 'failed', first && !produced).catch(() => {});
        send('error', {
          code: code === 'SERVER' ? 'PROVIDER' : code,
          retryable: code === 'SERVER',
        });
      }
      ctrl.close();
    },
  });
  return { stream };
}

// ===== Plan lancé (§3.1, AGENT-01 §2.4) =====
/** Modifications permises dans une demande sans plan lancé : une seule (une tâche en plusieurs actions passe par un plan). */
export const FREE_CHANGES = 1;
type Use = { id: string; name: string; input: Record<string, unknown> };
const usesOf = (m: { content: Block[] }) =>
  m.content.filter((b) => b.type === 'tool_use') as unknown as Use[];

/**
 * Appels de modification de ce tour qui sortent du plan : ids refusés. La demande commence au dernier message texte de
 * la personne. Un plan est lancé quand le navigateur a répondu à `propose_plan` par `{ launched: true, lines }` (lignes
 * cochées). Chaque modification consomme une ligne lancée du même outil ; sans plan lancé, une seule est permise. Un
 * `propose_plan` du même tour n'est pas encore lancé : rien ne passe après lui.
 */
export function outOfPlan(
  history: Array<{ role: string; content: Block[] }>,
  current: Use[],
  changing: ReadonlySet<string>,
  /** Modifications permises sans plan lancé : FREE_CHANGES, ou 0 en « Mode Plan » (§4.1). */
  freeChanges = FREE_CHANGES,
): Set<string> {
  let start = 0;
  history.forEach((m, i) => {
    if (m.role === 'user' && m.content.some((b) => b.type === 'text')) {
      start = i;
    }
  });
  const plans = new Map<string, string[]>();
  let budget: string[] | null = null;
  let free = freeChanges;
  for (const m of history.slice(start)) {
    if (m.role === 'user') {
      for (const b of m.content) {
        if (b.type === 'tool_result' && typeof b.tool_use_id === 'string') {
          const plan = plans.get(b.tool_use_id);
          if (!plan) continue;
          let r: { launched?: unknown; lines?: unknown } = {};
          try {
            r = JSON.parse(String(b.content ?? '')) as typeof r;
          } catch {
            /* réponse illisible : plan non lancé */
          }
          // Un nouveau plan remplace le précédent ; non lancé, il ne permet rien de plus
          budget =
            r.launched === true && Array.isArray(r.lines)
              ? r.lines
                  .filter((n): n is number => Number.isInteger(n))
                  .map((n) => plan[n]!)
                  .filter(Boolean)
              : [];
        }
      }
      continue;
    }
    for (const u of usesOf(m)) {
      if (u.name === 'propose_plan') {
        const steps = Array.isArray(u.input?.steps) ? (u.input.steps as Array<{ tool?: unknown }>) : [];
        plans.set(
          u.id,
          steps.map((x) => String(x?.tool ?? '')),
        );
      } else if (changing.has(u.name)) spend(u.name);
    }
  }
  function spend(name: string): boolean {
    if (budget) {
      const i = budget.indexOf(name);
      if (i < 0) return false;
      budget.splice(i, 1);
      return true;
    }
    if (free <= 0) return false;
    free--;
    return true;
  }
  const refused = new Set<string>();
  let pendingPlan = false;
  for (const u of current) {
    if (u.name === 'propose_plan') pendingPlan = true;
    else if (changing.has(u.name) && (pendingPlan || !spend(u.name))) {
      refused.add(u.id);
    }
  }
  return refused;
}

// ===== Historique reçu du navigateur =====
const MAX_MESSAGES = 80;
const FILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Identifiants des fichiers joints de l'historique (blocs `file`), dans l'ordre. */
export function fileIds(messages: Msg[]): string[] {
  const out: string[] = [];
  for (const m of messages)
    if (m.role === 'user')
      for (const b of m.content) if (b.type === 'file' && typeof b.id === 'string') out.push(b.id);
  return out;
}
/**
 * Chaque bloc `file` devient le bloc « données » de son fichier (contenu masqué, AGENT-01 §4.1 c) ; un fichier
 * effacé ou inconnu devient un bloc qui le dit. Le message de la personne reste le seul texte qui fait consigne.
 */
export function withFileData(messages: Msg[], data: Map<string, string>): Msg[] {
  return messages.map((m) =>
    m.role !== 'user'
      ? m
      : {
          ...m,
          content: m.content.map((b) =>
            b.type === 'file' ? { type: 'text', text: data.get(String(b.id)) ?? goneBlock() } : b,
          ),
        },
  );
}
const MAX_TEXT = 20_000;
/**
 * Historique validé : rôles connus, blocs typés, textes bornés. Les textes de la personne et les résultats d'outils
 * passent par `redact` (données personnelles masquées, §3.3). Les blocs de l'assistant sont rendus tels quels
 * (« preserved thinking », §1.1). null : historique invalide.
 */
export function cleanMessages(
  raw: unknown,
  redact: (s: string) => string,
): Array<{ role: 'user' | 'assistant'; content: Block[] }> | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_MESSAGES) {
    return null;
  }
  const out: Array<{ role: 'user' | 'assistant'; content: Block[] }> = [];
  for (const m of raw) {
    if (typeof m !== 'object' || m === null) return null;
    const { role, content } = m as { role?: unknown; content?: unknown };
    if (role !== 'user' && role !== 'assistant') return null;
    if (!Array.isArray(content) || !content.length) return null;
    const blocks: Block[] = [];
    let files = 0;
    for (const b of content) {
      if (typeof b !== 'object' || b === null || typeof (b as Block).type !== 'string') return null;
      const blk = b as Block;
      if (role === 'assistant') {
        blocks.push(blk);
        continue;
      }
      if (blk.type === 'text') {
        if (typeof blk.text !== 'string' || blk.text.length > MAX_TEXT) {
          return null;
        }
        blocks.push({ type: 'text', text: redact(blk.text) });
      } else if (blk.type === 'file') {
        // AGENT-01 §4.1 (c) : fichier joint, désigné par son identifiant ; son contenu masqué est relu par la route
        if (typeof blk.id !== 'string' || !FILE_ID.test(blk.id)) return null;
        if (++files > MESSAGE_FILES_MAX) return null;
        blocks.push({ type: 'file', id: blk.id });
      } else if (blk.type === 'tool_result') {
        if (typeof blk.tool_use_id !== 'string') return null;
        const c = typeof blk.content === 'string' ? blk.content : JSON.stringify(blk.content ?? '');
        if (c.length > MAX_TEXT) return null;
        blocks.push({
          type: 'tool_result',
          tool_use_id: blk.tool_use_id,
          content: redact(c),
          ...(blk.is_error === true ? { is_error: true } : {}),
        });
      } else return null;
    }
    out.push({ role, content: blocks });
  }
  // La demande part toujours d'un message de la personne
  return out[out.length - 1]!.role === 'user' ? out : null;
}
