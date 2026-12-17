import { agent } from '@flowdsiml/core';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../lib/env';
import { supabase } from '../lib/supabase';
import { refreshAiStatus, type AiModelChoice, type EffortLevel } from '../lib/ai';

/**
 * AGENT-01 A2b : client de la tâche `agent` de la fonction `ai` (docs/tech/assistant-agent.md §5.1). Un tour = une requête
 * POST qui répond en SSE ; les événements validés (`agent.parseEvent`) sont passés à `onEvent` au fil de l'eau. L'arrêt
 * coupe le `fetch` (AbortController), et le serveur coupe le flux du fournisseur. Avant le flux, une erreur de la
 * fonction (409 RUN_ACTIVE, 429 RUN_LIMIT…) devient un événement `error`.
 */
export type AgentEvent = agent.AgentEvent;
export type AgentMessage = { role: 'user' | 'assistant'; content: agent.ContentBlock[] };

/** Erreurs qu'un nouvel essai peut résoudre (fournisseur, réseau). */
const RETRYABLE = new Set(['PROVIDER', 'NETWORK', 'TIMEOUT']);

export interface AgentTurn {
  ws: string;
  demo: string;
  lang: 'fr' | 'en';
  model: AiModelChoice;
  effort: EffortLevel;
  mode: agent.AgentMode;
  messages: AgentMessage[];
  /** Jeton de la demande (tours suivants). */
  run?: string;
  /** Confirmations des actions C (clic dans la fenêtre), rendues au serveur au tour suivant (§3.2). */
  confirms?: Array<{ id: string; value: string; at: number; label: string }>;
  /** AGENT-01 §4.1 « Mode Plan » : toujours un plan à valider avant d'agir. */
  plan?: boolean;
}

export async function agentTurn(turn: AgentTurn, onEvent: (e: AgentEvent) => void, signal: AbortSignal) {
  const { data } = await supabase.auth.getSession();
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/ai`, {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        authorization: `Bearer ${data.session?.access_token ?? SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({
        task: 'agent',
        ws: turn.ws,
        demo: turn.demo,
        lang: turn.lang,
        effort: turn.effort,
        mode: turn.mode,
        messages: turn.messages,
        ...(turn.model !== 'auto' ? { model: turn.model } : {}),
        ...(turn.run ? { run: turn.run } : {}),
        ...(turn.confirms?.length ? { confirms: turn.confirms } : {}),
        ...(turn.plan ? { plan: true } : {}),
      }),
    });
  } catch {
    if (signal.aborted) return;
    return onEvent({ type: 'error', code: 'NETWORK', retryable: true });
  }
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    const code = body.error ?? 'SERVER';
    refreshAiStatus();
    return onEvent({ type: 'error', code, retryable: RETRYABLE.has(code) });
  }
  const read = agent.sseReader();
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      for (const e of read(value)) onEvent(e);
    }
  } catch {
    if (!signal.aborted) onEvent({ type: 'error', code: 'NETWORK', retryable: true });
  } finally {
    refreshAiStatus();
  }
}
