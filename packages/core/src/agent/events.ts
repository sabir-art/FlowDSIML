/**
 * Assistant agent : événements de l'interface (docs/tech/assistant-agent.md §5.1 bis, AGENT-01 §5).
 *
 * Un seul type, partagé par l'Edge Function (copie générée dans supabase/functions/_shared/ai/agent-tools.json pour les
 * noms) et le web. Les événements du serveur arrivent en SSE (`event: <type>`, `data: <JSON>`, `id` croissant par
 * demande) ; ceux du client sont émis par l'exécuteur sur le même bus. Jamais le modèle choisi par Auto, jamais un
 * texte brut du fournisseur dans une erreur.
 */
import type { AgentMode } from './declare';
import type { AgentLevel } from './effort';

export type CardState =
  'preview' | 'applied' | 'saving' | 'saved' | 'not_saved' | 'ignored' | 'undone' | 'failed';
export const CARD_STATES: readonly CardState[] = [
  'preview',
  'applied',
  'saving',
  'saved',
  'not_saved',
  'ignored',
  'undone',
  'failed',
];

/** Fin de tour (API Messages) ; `pause_turn` est relancé par le serveur et n'arrive pas au client. */
export type StopReason = 'end_turn' | 'tool_use' | 'max_tokens' | 'refusal';

/** Bloc de contenu d'un tour de l'assistant, renvoyé tel quel au tour suivant (§1.1, « preserved thinking »). */
export type ContentBlock = Record<string, unknown> & { type: string };

export type AgentEvent =
  | { type: 'start'; runId: string; mode: AgentMode; level: AgentLevel }
  /** `removed` : adresses d'origine inconnue retirées de ce morceau par le serveur (note du §1 ter). */
  | { type: 'delta'; text: string; removed?: number }
  | { type: 'search_start' }
  | { type: 'search_end'; articles: string[] }
  | { type: 'card'; cardId: string; tool: string; where?: string }
  /** Entrée complète d'un appel d'outil, contrôlée par le serveur (nom déclaré) ; le client valide son schéma. */
  | {
      type: 'tool_input';
      cardId: string;
      input: Record<string, unknown>;
      /** Refus du serveur (action hors du plan lancé, §3.1) : le client ne l'exécute pas et rend l'erreur. */
      refused?: 'OUT_OF_PLAN';
      /** Action C : demande de confirmation du serveur, rendue après le clic dans la fenêtre (§3.2). */
      confirm?: string;
      /** Adresses d'origine inconnue (AGENT-01 §1 bis) : la confirmation jointe ouvre la fenêtre du lien. */
      unknownLinks?: string[];
      /** Outil de lecture (consigne signalée) : adresses retirées de son entrée par le serveur (§1 ter). */
      removed?: number;
    }
  | { type: 'card_state'; cardId: string; state: CardState }
  | { type: 'progress'; done: number; total: number; label: string }
  | { type: 'confirm'; cardId: string; summary: string; count?: number; credits?: number }
  /**
   * Question de précision. AGENT-01 (b) : avec `targets` (éléments de l'étape `step`), le texte et les choix sont
   * construits par l'app (nombre, rôle, libellé, position), jamais par le modèle.
   */
  | {
      type: 'question';
      text: string;
      choices?: string[];
      step?: number;
      targets?: string[];
      removed?: number;
    }
  /**
   * Fin du tour. `content` : blocs de l'assistant à rajouter tels quels à l'historique ; `run` : jeton de la demande à
   * présenter au tour suivant (absent quand la demande est finie).
   */
  | {
      type: 'done';
      stopReason: StopReason;
      usage: { input: number; output: number };
      content: ContentBlock[];
      /** Tours faits par le serveur avant celui-ci (recherche dans l'aide), à rajouter avant `content`. */
      prior?: Array<{ role: 'user' | 'assistant'; content: ContentBlock[] }>;
      run?: string;
      summary?: string;
    }
  | { type: 'stopped'; after: number; total: number }
  | { type: 'error'; code: string; retryable: boolean };

export type AgentEventType = AgentEvent['type'];

/** Événements annoncés par la région polie (§5.4) ; jamais chaque mot, jamais chaque carte. */
export const ANNOUNCED: ReadonlySet<AgentEventType> = new Set([
  'start',
  'done',
  'stopped',
  'error',
  'confirm',
  'question',
]);

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 20_000) => typeof v === 'string' && v.length <= max;
const int = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const strs = (v: unknown, max = 50) => Array.isArray(v) && v.length <= max && v.every((x) => str(x, 300));

/** Compteur d'adresses retirées (§1 ter) : absent, ou entier de 1 à 1 000. */
const removedOk = (v: unknown) => v === undefined || (int(v) && (v as number) >= 1 && (v as number) <= 1000);

/** Valide un événement reçu ; null : type inconnu ou données invalides (ignoré par le client, §5.1 bis). */
export function parseEvent(type: string, data: unknown): AgentEvent | null {
  if (!isObj(data)) return null;
  const d = data;
  const ok = ((): boolean => {
    switch (type) {
      case 'start':
        return (
          str(d.runId, 64) &&
          ['ask', 'apply', 'read'].includes(d.mode as string) &&
          ['fast', 'balanced', 'deep'].includes(d.level as string)
        );
      case 'delta':
        return str(d.text) && removedOk(d.removed);
      case 'search_start':
        return true;
      case 'search_end':
        return strs(d.articles, 5);
      case 'card':
        return str(d.cardId, 64) && str(d.tool, 64) && (d.where === undefined || str(d.where, 200));
      case 'tool_input':
        return (
          str(d.cardId, 64) &&
          isObj(d.input) &&
          (d.refused === undefined || d.refused === 'OUT_OF_PLAN') &&
          (d.confirm === undefined || str(d.confirm, 200)) &&
          (d.unknownLinks === undefined ||
            (Array.isArray(d.unknownLinks) &&
              d.unknownLinks.length <= 10 &&
              d.unknownLinks.every((x) => str(x, 2000)))) &&
          removedOk(d.removed)
        );
      case 'card_state':
        return str(d.cardId, 64) && CARD_STATES.includes(d.state as CardState);
      case 'progress':
        return int(d.done) && int(d.total) && str(d.label, 300);
      case 'confirm':
        return (
          str(d.cardId, 64) &&
          str(d.summary, 500) &&
          (d.count === undefined || int(d.count)) &&
          (d.credits === undefined || int(d.credits))
        );
      case 'question':
        return (
          str(d.text, 2000) &&
          (d.choices === undefined || strs(d.choices, 6)) &&
          (d.step === undefined || (int(d.step) && (d.step as number) >= 1)) &&
          (d.targets === undefined ||
            (strs(d.targets, 10) && (d.targets as string[]).every((x) => x.length <= 64))) &&
          removedOk(d.removed)
        );
      case 'done':
        return (
          ['end_turn', 'tool_use', 'max_tokens', 'refusal'].includes(d.stopReason as string) &&
          isObj(d.usage) &&
          int(d.usage.input) &&
          int(d.usage.output) &&
          Array.isArray(d.content) &&
          d.content.every((b) => isObj(b) && typeof b.type === 'string') &&
          (d.prior === undefined ||
            (Array.isArray(d.prior) &&
              d.prior.every(
                (m) =>
                  isObj(m) &&
                  (m.role === 'user' || m.role === 'assistant') &&
                  Array.isArray(m.content) &&
                  m.content.every((b) => isObj(b) && typeof b.type === 'string'),
              ))) &&
          (d.run === undefined || str(d.run, 4000)) &&
          (d.summary === undefined || str(d.summary, 500))
        );
      case 'stopped':
        return int(d.after) && int(d.total);
      case 'error':
        return str(d.code, 64) && typeof d.retryable === 'boolean';
      default:
        return false;
    }
  })();
  return ok ? ({ type, ...d } as AgentEvent) : null;
}

/** Une trame SSE : `id`, `event`, `data` (une ligne JSON). */
export function sseFrame(id: number, e: AgentEvent): string {
  const { type, ...data } = e;
  return `id: ${id}\nevent: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
}

/**
 * Découpe un flux SSE en événements validés. `feed` reçoit les morceaux bruts (dans l'ordre) et rend les événements
 * complets ; le reste attend le morceau suivant.
 */
export function sseReader() {
  let buf = '';
  return (chunk: string): AgentEvent[] => {
    buf += chunk;
    const out: AgentEvent[] = [];
    let i: number;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const frame = buf.slice(0, i);
      buf = buf.slice(i + 2);
      let type = '';
      let data = '';
      for (const line of frame.split('\n')) {
        if (line.startsWith('event: ')) type = line.slice(7);
        else if (line.startsWith('data: ')) data += line.slice(6);
      }
      try {
        const e = parseEvent(type, JSON.parse(data));
        if (e) out.push(e);
      } catch {
        /* trame illisible : ignorée */
      }
    }
    return out;
  };
}
