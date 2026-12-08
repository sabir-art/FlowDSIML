import { useCallback, useRef, useState } from 'react';
import type { agent } from '@flowdsiml/core';
import { agentTurn, type AgentMessage } from './agentClient';
import { EMPTY_VIEW, answerBlocks, cardDone, reduce, sending, toolResults, type AgentView } from './agentRun';
import type { DemoSnapshot } from './agentTools';
import type { AiModelChoice, EffortLevel } from '../lib/ai';

/**
 * AGENT-01 A2b : une conversation avec l'agent, tant que le panneau est ouvert (rien n'est gardé ailleurs). Chaque
 * demande enchaîne les tours : réponse en flux, outils de lecture exécutés ici, résultats renvoyés en un message,
 * jusqu'à la fin du tour du modèle (§5.1, §5.3). Arrêter coupe la requête en cours ; ce qui a été lu reste affiché.
 * L'historique n'est jamais réécrit : on ajoute seulement à la fin (§1.1, « preserved thinking »).
 */
export interface AgentRunConfig {
  ws: string;
  demo: string;
  lang: 'fr' | 'en';
  model: AiModelChoice;
  effort: EffortLevel;
  mode: agent.AgentMode;
  snapshot: () => DemoSnapshot;
}

/** Tours au plus par demande côté navigateur (le serveur plafonne aussi, RUN_LIMIT). */
const MAX_TURNS = 24;

export function useAgentRun(cfg: AgentRunConfig, onEvent?: (e: agent.AgentEvent) => void) {
  const [view, setView] = useState<AgentView>(EMPTY_VIEW);
  const history = useRef<AgentMessage[]>([]);
  /** Question en attente : contenu du tour qui l'a posée et jeton de la demande. */
  const pending = useRef<{ content: agent.ContentBlock[]; run?: string } | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;

  const apply = useCallback(
    (e: agent.AgentEvent) => {
      setView((v) => reduce(v, e));
      onEvent?.(e);
    },
    [onEvent],
  );

  const loop = useCallback(
    async (first: AgentMessage, run?: string) => {
      const c = new AbortController();
      ctrl.current?.abort();
      ctrl.current = c;
      history.current = [...history.current, first];
      let token = run;
      for (let turn = 0; turn < MAX_TURNS && !c.signal.aborted; turn++) {
        const relayed = new Set<string>();
        let done: Extract<agent.AgentEvent, { type: 'done' }> | null = null;
        let failed = false;
        const k = cfgRef.current;
        await agentTurn(
          {
            ws: k.ws,
            demo: k.demo,
            lang: k.lang,
            model: k.model,
            effort: k.effort,
            mode: k.mode,
            messages: history.current,
            run: token,
          },
          (e) => {
            if (e.type === 'card') relayed.add(e.cardId);
            if (e.type === 'done') done = e;
            if (e.type === 'error') failed = true;
            apply(e);
          },
          c.signal,
        );
        const d = done as Extract<agent.AgentEvent, { type: 'done' }> | null;
        if (c.signal.aborted || failed || !d) return;
        history.current = [...history.current, ...(d.prior ?? []), { role: 'assistant', content: d.content }];
        if (d.stopReason !== 'tool_use' || !d.run) return;
        token = d.run;
        const r = toolResults(d.content, relayed, k.snapshot());
        // Question de précision : la suite attend la réponse de la personne
        if (!r) {
          pending.current = { content: d.content, run: token };
          setView((v) => ({ ...v, busy: false }));
          return;
        }
        for (const [cardId, ok] of r.ok) if (relayed.has(cardId)) setView((v) => cardDone(v, cardId, ok));
        // Résultats du tour en un seul message ; le tour suivant renvoie l'historique entier
        history.current = [...history.current, { role: 'user', content: r.results }];
      }
    },
    [apply],
  );

  const send = useCallback(
    (text: string) => {
      const q = text.trim();
      if (!q) return;
      setView((v) => sending(v, q));
      const p = pending.current;
      pending.current = null;
      if (p) {
        // Réponse à une question : résultat de ask_user, puis le texte de la personne, dans le même message
        setView((v) => ({
          ...v,
          items: v.items.map((it) => (it.kind === 'question' ? { ...it, answered: true } : it)),
        }));
        void loop({ role: 'user', content: [...answerBlocks(p.content, q)] }, p.run);
      } else void loop({ role: 'user', content: [{ type: 'text', text: q }] });
    },
    [loop],
  );

  const stop = useCallback(() => {
    if (!ctrl.current || ctrl.current.signal.aborted) return;
    ctrl.current.abort();
    // Appels d'outils restés sans résultat : clos par « arrêté », pour que la demande suivante reste valide (§5.3)
    const last = history.current[history.current.length - 1];
    const open = last?.role === 'assistant' ? last.content.filter((b) => b.type === 'tool_use') : [];
    if (open.length)
      history.current = [
        ...history.current,
        {
          role: 'user',
          content: open.map((b) => ({
            type: 'tool_result',
            tool_use_id: String(b.id),
            content: JSON.stringify({ skipped: 'stopped' }),
            is_error: true,
          })),
        },
      ];
    pending.current = null;
    apply({ type: 'stopped', after: 0, total: 0 });
  }, [apply]);

  return { view, send, stop, asking: () => pending.current !== null };
}
