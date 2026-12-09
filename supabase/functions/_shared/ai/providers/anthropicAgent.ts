// AGENT-01 (docs/tech/assistant-agent.md §5.1) : fournisseur réel de la tâche `agent`, sur la clé Anthropic déjà utilisée par
// l'assistant (keys.ts : coffre, puis ANTHROPIC_API_KEY). Flux `messages.stream` du SDK, traduit en ProviderEvent :
//  - texte au fil de l'eau, début de chaque appel d'outil (nom), puis fin du tour (raison, usage, contenu complet) ;
//  - outils en `eager_input_streaming` ; réflexion adaptative (blocs `thinking` gardés tels quels dans le contenu) ;
//  - repli côté serveur sur refus, comme `text()`, sauf Haiku (effort faible, sans réflexion ni repli) ;
//  - « Arrêter » coupe le flux (`stream.abort()`).
// Un appel d'outil tronqué (max_tokens) ou suivi d'un refus n'est jamais rendu : on n'exécute pas une entrée incomplète.
// Aucun prompt, aucune réponse ni clé n'est journalisé ; une erreur ne porte que sa cause courte.
import type { AgentProvider, Block, ProviderEvent, ProviderStop } from '../agent.ts';
import { client, failure, HAIKU } from './anthropic.ts';

type Fetch = typeof fetch;
const STOPS: ReadonlySet<string> = new Set(['end_turn', 'tool_use', 'max_tokens', 'refusal', 'pause_turn']);

/** Événement brut du flux, limité aux champs lus ici. */
interface RawEvent {
  type: string;
  content_block?: { type: string; id?: string; name?: string };
  delta?: { type: string; text?: string };
}
interface FinalMessage {
  stop_reason: string | null;
  usage?: { input_tokens?: number; output_tokens?: number };
  content: Block[];
}
interface Stream extends AsyncIterable<RawEvent> {
  finalMessage(): Promise<FinalMessage>;
  abort(): void;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Corps de la demande (exporté pour les tests). */
export function agentBody(req: Parameters<AgentProvider>[0]) {
  const haiku = req.model === HAIKU;
  const body = {
    model: req.model,
    max_tokens: req.maxTokens,
    system: req.system,
    messages: req.messages,
    tools: req.tools,
    output_config: { effort: haiku ? ('low' as const) : req.effort },
    ...(haiku ? {} : { thinking: { type: 'adaptive' as const } }),
  };
  return haiku
    ? body
    : { ...body, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const };
}

export function anthropicAgentProvider(key: string, opts: { fetch?: Fetch } = {}): AgentProvider {
  return async function* (req, signal): AsyncGenerator<ProviderEvent> {
    if (signal.aborted) return;
    const anthropic = client(key, opts.fetch);
    const body = agentBody(req);
    const stream = ('betas' in body
      ? // deno-lint-ignore no-explicit-any
        anthropic.beta.messages.stream(body as any)
      : // deno-lint-ignore no-explicit-any
        anthropic.messages.stream(body as any)) as unknown as Stream;
    const stop = () => stream.abort();
    signal.addEventListener('abort', stop, { once: true });
    try {
      for await (const ev of stream) {
        if (signal.aborted) return;
        const b = ev.content_block;
        if (ev.type === 'content_block_start' && b?.type === 'tool_use' && b.id && b.name) {
          yield { type: 'tool_start', id: b.id, name: b.name };
        } else if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta' && ev.delta.text) {
          yield { type: 'text', text: ev.delta.text };
        }
      }
      const msg = await stream.finalMessage();
      if (signal.aborted) return;
      const reason = msg.stop_reason ?? 'end_turn';
      const stopReason = (STOPS.has(reason) ? reason : 'end_turn') as ProviderStop;
      // Entrée tronquée ou refus : les appels d'outil de ce tour ne sont pas rendus
      const unsafe = stopReason === 'max_tokens' || stopReason === 'refusal';
      const content = unsafe ? msg.content.filter((c) => c.type !== 'tool_use') : msg.content;
      for (const c of content) {
        if (c.type !== 'tool_use') continue;
        // Entrée reçue au fil de l'eau : un objet complet, sinon le tour échoue (jamais une entrée devinée)
        if (!isObj(c.input) || typeof c.id !== 'string') throw new Error('BAD_OUTPUT');
        yield { type: 'tool_input', id: c.id, input: c.input };
      }
      yield {
        type: 'stop',
        stopReason,
        usage: { input: Number(msg.usage?.input_tokens ?? 0), output: Number(msg.usage?.output_tokens ?? 0) },
        content,
      };
    } catch (e) {
      if (signal.aborted) return;
      console.error(`agent: fournisseur ${failure(e).log}`);
      throw new Error('PROVIDER');
    } finally {
      signal.removeEventListener('abort', stop);
    }
  };
}
