import type { agent } from '@flowdsiml/core';
import { runReadTool, type DemoSnapshot } from './agentTools';

/**
 * AGENT-01 A2b : état affiché d'une conversation avec l'agent (AGENT-01 §5, docs/tech/assistant-agent.md §5.1 bis,
 * §5.4). Fonctions pures : `reduce` applique un événement, `toolResults` prépare les résultats d'un tour. Testé par
 * agentRun.test.ts ; les effets (requêtes, arrêt) sont dans useAgentRun.ts.
 */
type Event = agent.AgentEvent;
type Block = agent.ContentBlock;

export type Item =
  | { kind: 'user'; text: string }
  /** Réponse en cours ou finie : texte cumulé ; `articles` : sources de l'aide citées (§3.1). */
  | { kind: 'reply'; text: string; articles: string[]; searching: boolean; done: boolean }
  /** Carte d'un outil de lecture (« Prépare : … ») ; `state` suit l'exécution. */
  | { kind: 'card'; cardId: string; tool: string; state: 'running' | 'done' | 'failed' }
  | { kind: 'question'; text: string; choices: string[]; answered: boolean }
  | { kind: 'stopped' }
  | { kind: 'error'; code: string; retryable: boolean };

export interface AgentView {
  items: Item[];
  busy: boolean;
  /** Dernière annonce de la région polie (§5.4) : clé i18n et valeurs, jamais un morceau de texte. */
  announce: { key: string; n: number } | null;
}

export const EMPTY_VIEW: AgentView = { items: [], busy: false, announce: null };

const lastReply = (items: Item[]) => {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]!;
    if (it.kind === 'reply' && !it.done) return i;
    if (it.kind === 'user') return -1;
  }
  return -1;
};
/** Annonce : `n` change à chaque fois pour qu'une même phrase soit relue. */
const say = (v: AgentView, key: string): AgentView['announce'] => ({ key, n: (v.announce?.n ?? 0) + 1 });

export function reduce(v: AgentView, e: Event): AgentView {
  const items = [...v.items];
  const r = lastReply(items);
  const reply = () => {
    if (r >= 0) return r;
    items.push({ kind: 'reply', text: '', articles: [], searching: false, done: false });
    return items.length - 1;
  };
  switch (e.type) {
    // « L'assistant répond… » est annoncé à l'envoi (sending), dans un rendu à part : un flux rapide arrive d'un bloc
    case 'start':
      return { ...v, busy: true };
    case 'delta': {
      const i = reply();
      const it = items[i] as Extract<Item, { kind: 'reply' }>;
      items[i] = { ...it, text: it.text + e.text, searching: false };
      return { ...v, items };
    }
    case 'search_start': {
      const i = reply();
      items[i] = { ...(items[i] as Extract<Item, { kind: 'reply' }>), searching: true };
      return { ...v, items };
    }
    case 'search_end': {
      const i = reply();
      const it = items[i] as Extract<Item, { kind: 'reply' }>;
      items[i] = { ...it, searching: false, articles: [...new Set([...it.articles, ...e.articles])] };
      return { ...v, items };
    }
    case 'card':
      items.push({ kind: 'card', cardId: e.cardId, tool: e.tool, state: 'running' });
      return { ...v, items };
    case 'question':
      items.push({ kind: 'question', text: e.text, choices: e.choices ?? [], answered: false });
      return { ...v, items, announce: { key: `q:${e.text}`, n: (v.announce?.n ?? 0) + 1 } };
    case 'done': {
      // Fin du tour ; la demande continue si des outils attendent leur résultat
      if (r >= 0)
        items[r] = { ...(items[r] as Extract<Item, { kind: 'reply' }>), done: e.stopReason !== 'tool_use' };
      const finished = e.stopReason !== 'tool_use';
      return {
        ...v,
        items,
        busy: !finished,
        announce: finished
          ? say(v, e.stopReason === 'max_tokens' ? 'agent.announce.tooLong' : 'agent.announce.done')
          : v.announce,
      };
    }
    case 'stopped':
      if (r >= 0) items[r] = { ...(items[r] as Extract<Item, { kind: 'reply' }>), done: true };
      items.push({ kind: 'stopped' });
      return { ...v, items, busy: false, announce: say(v, 'agent.announce.stopped') };
    case 'error':
      if (r >= 0) items[r] = { ...(items[r] as Extract<Item, { kind: 'reply' }>), done: true };
      items.push({ kind: 'error', code: e.code, retryable: e.retryable });
      return { ...v, items, busy: false, announce: say(v, `agent.error.${e.code}`) };
    default:
      return v;
  }
}

/** Envoi d'un message : il entre dans le journal, et la région polie dit « L'assistant répond… » (§5.4). */
export function sending(v: AgentView, text: string): AgentView {
  return {
    ...v,
    items: [...v.items, { kind: 'user', text }],
    busy: true,
    announce: say(v, 'agent.announce.start'),
  };
}

/** Carte d'un outil : état après exécution. */
export function cardDone(v: AgentView, cardId: string, ok: boolean): AgentView {
  return {
    ...v,
    items: v.items.map((it) =>
      it.kind === 'card' && it.cardId === cardId ? { ...it, state: ok ? 'done' : 'failed' } : it,
    ),
  };
}

/**
 * Résultats des appels d'outils d'un tour, dans l'ordre, en un seul message (§5.3). Un outil dont le serveur n'a pas
 * relayé la carte (non déclaré) rend une erreur ; `ask_user` attend la réponse de la personne (null).
 */
export function toolResults(
  content: Block[],
  relayed: ReadonlySet<string>,
  demo: DemoSnapshot,
): { results: Block[]; ok: Map<string, boolean> } | null {
  const uses = content.filter((b) => b.type === 'tool_use') as Array<
    Block & { id: string; name: string; input: Record<string, unknown> }
  >;
  if (uses.some((u) => u.name === 'ask_user')) return null;
  const ok = new Map<string, boolean>();
  const results = uses.map((u) => {
    const r = relayed.has(u.id)
      ? runReadTool(u.name, u.input ?? {}, demo)
      : { content: JSON.stringify({ error: 'UNKNOWN_TOOL' }), isError: true as const };
    ok.set(u.id, !r.isError);
    return {
      type: 'tool_result',
      tool_use_id: u.id,
      content: r.content,
      ...(r.isError ? { is_error: true } : {}),
    };
  });
  return { results, ok };
}

/** Réponse à une question de précision : résultat de `ask_user`, suivi du texte de la personne. */
export function answerBlocks(content: Block[], answer: string): Block[] {
  const ask = content.find((b) => b.type === 'tool_use' && b.name === 'ask_user') as
    (Block & { id: string }) | undefined;
  const others = content.filter((b) => b.type === 'tool_use' && b.name !== 'ask_user') as Array<
    Block & { id: string }
  >;
  return [
    ...(ask ? [{ type: 'tool_result', tool_use_id: ask.id, content: answer }] : []),
    // Les autres appels du même tour ne sont pas exécutés : la personne a d'abord répondu
    ...others.map((o) => ({
      type: 'tool_result',
      tool_use_id: o.id,
      content: JSON.stringify({ skipped: 'question' }),
      is_error: true,
    })),
  ];
}
