import { declineOf, TARGET_KINDS } from './agentNotes';
import { targetCase } from './agentTargetReply';
import { useCallback, useRef, useState } from 'react';
import { agent as core, type agent } from '@flowdsiml/core';
import { withLinkConfirm } from './agentLinkCheck';
import { agentTurn, type AgentMessage } from './agentClient';
import {
  EMPTY_VIEW,
  answerBlocks,
  cardDone,
  markSave,
  patchPlan,
  patchRow,
  planLines,
  reduce,
  retrying,
  sending,
  type AgentView,
  type SentFile,
} from './agentRun';
import { runReadTool, type DemoSnapshot } from './agentTools';
import { EDIT_TOOLS, type Edit, type EditResult } from './agentEdits';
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
  /** AGENT-01 §4.1 « Mode Plan ». */
  planMode?: boolean;
  snapshot: () => DemoSnapshot;
  /** Modifications (A3a) : calcul contre la démo ouverte, application par l'éditeur (rend l'enregistrement). */
  exec: {
    /** Calcul ; asynchrone quand il lit d'abord des données (usages d'une variable de l'espace). */
    plan: (tool: string, input: Record<string, unknown>) => EditResult | Promise<EditResult>;
    /** Applique ; rend l'état de l'enregistrement et la modification complétée (identifiant d'une ligne créée). */
    apply: (
      edit: Edit,
      cardId: string,
      runId: string | null,
      hooks?: ApplyHooks,
    ) => Promise<{ saved: boolean; edit: Edit } | ApplyFailure | null>;
    isConfirm: (tool: string) => boolean;
  };
}

/** Action longue (voix off, C4) : « Arrêter » du composeur, et avancement (éléments faits). */
export interface ApplyHooks {
  signal?: AbortSignal;
  progress?: (done: number) => void;
}
/** Échec dont la raison est dite sur la ligne (clé `agent.act.error.*` et ses valeurs). */
export interface ApplyFailure {
  error: string;
  params?: Record<string, string | number>;
}

/** Réponse de la personne à une carte : plan lancé (lignes cochées) ou non, modification appliquée ou ignorée. */
export type Decision =
  | { kind: 'apply' }
  | { kind: 'ignore' }
  /** « Tout appliquer » / « Ignorer » du pied de carte : vaut aussi pour les modifications suivantes de la demande. */
  | { kind: 'applyAll' }
  | { kind: 'ignoreAll' }
  | { kind: 'launch'; lines: number[] }
  | { kind: 'decline' }
  | { kind: 'stop' }
  /** Fenêtre d'une action C : clic sur le bouton nommé par l'action (heure et libellé exacts), ou Annuler / Échap. */
  | { kind: 'confirm'; at: number; label: string }
  | { kind: 'cancel' };
type Block = agent.ContentBlock;
type Use = Block & { id: string; name: string; input: Record<string, unknown> };

/** Tours au plus par demande côté navigateur (le serveur plafonne aussi, RUN_LIMIT). */
const MAX_TURNS = 24;

export function useAgentRun(cfg: AgentRunConfig, onEvent?: (e: agent.AgentEvent) => void) {
  const [view, setView] = useState<AgentView>(EMPTY_VIEW);
  const history = useRef<AgentMessage[]>([]);
  /** Question en attente : contenu du tour qui l'a posée et jeton de la demande. */
  const pending = useRef<{ content: agent.ContentBlock[]; run?: string } | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  /** Jeton du tour en cours : « Réessayer » reprend la demande là où elle a échoué. */
  const lastRun = useRef<string | undefined>(undefined);
  /** Demandes de confirmation reçues du serveur pour les appels C, et clics à lui rendre au tour suivant (§3.2). */
  const confirmTokens = useRef(new Map<string, string>());
  /** Adresses d'origine inconnue signalées par le serveur pour un appel (AGENT-01 §1 bis). */
  const unknownLinks = useRef(new Map<string, string[]>());
  const confirms = useRef<Array<{ id: string; value: string; at: number; label: string }>>([]);
  /** Cartes qui attendent la personne (plan, « Appliquer » / « Ignorer »). */
  const waiters = useRef(new Map<string, (d: Decision) => void>());
  /** Outils des lignes du plan lancé, consommés une à une (miroir du contrôle du serveur, §3.1). */
  const budget = useRef<string[] | null>(null);
  /** Identifiant de la demande (événement start), pour le journal de la démo. */
  const runId = useRef<string | null>(null);
  /** Résultats d'outils en cours de préparation : Arrêter les laisse à la boucle. */
  const executing = useRef(false);
  /** Choix « Tout appliquer » ou « Ignorer » de la demande en cours. */
  const forAll = useRef<'apply' | 'ignore' | null>(null);
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;

  const apply = useCallback(
    (e: agent.AgentEvent) => {
      setView((v) => reduce(v, e));
      onEvent?.(e);
    },
    [onEvent],
  );

  const wait = (cardId: string) => new Promise<Decision>((res) => waiters.current.set(cardId, res));
  const decide = useCallback((cardId: string, d: Decision) => {
    const w = waiters.current.get(cardId);
    waiters.current.delete(cardId);
    w?.(d);
  }, []);

  /** Un appel d'outil du tour : lecture, plan ou modification ; rend son résultat pour le modèle. */
  const execute = useCallback(
    async (u: Use, relayed: ReadonlySet<string>, refused: ReadonlySet<string>, signal: AbortSignal) => {
      const res = (content: unknown, isError = false): Block => ({
        type: 'tool_result',
        tool_use_id: u.id,
        content: typeof content === 'string' ? content : JSON.stringify(content),
        ...(isError ? { is_error: true } : {}),
      });
      const k = cfgRef.current;
      // Outil non déclaré par le serveur : jamais exécuté (§1.4)
      if (!relayed.has(u.id)) return res({ error: 'UNKNOWN_TOOL' }, true);
      if (signal.aborted) return res({ skipped: 'stopped' }, true);
      if (u.name === 'propose_plan') {
        const lines = planLines(u.input ?? {}, k.exec.isConfirm);
        setView((v) => ({
          ...v,
          items: [
            ...v.items,
            { kind: 'plan', cardId: u.id, lines, checked: lines.map(() => true), state: 'waiting' },
          ],
          announce: {
            key: 'agent.announce.plan',
            n: (v.announce?.n ?? 0) + 1,
            params: { count: lines.length },
          },
        }));
        const d = await wait(u.id);
        if (d.kind === 'launch') {
          budget.current = d.lines.map((i) => lines[i]?.tool ?? '').filter(Boolean);
          setView((v) => patchPlan(v, u.id, { state: 'launched' }));
          return res({ launched: true, lines: d.lines });
        }
        setView((v) => patchPlan(v, u.id, { state: 'declined' }));
        return d.kind === 'stop' ? res({ skipped: 'stopped' }, true) : res({ launched: false });
      }
      if (EDIT_TOOLS.has(u.name)) {
        const planned = await k.exec.plan(u.name, u.input ?? {});
        // Seuil des 25 (§1.2) : une M que le serveur a passée en C (demande de confirmation jointe) ouvre sa fenêtre,
        // qui annonce le nombre d'éléments touchés
        const tool = core.toolByName(u.name);
        // AGENT-01 §1 bis : adresse d'origine inconnue, la fenêtre du lien (prioritaire sur celle du seuil des 25)
        const links = unknownLinks.current.get(u.id);
        const p0: typeof planned =
          planned.ok && !planned.edit.confirm && confirmTokens.current.has(u.id) && links?.length
            ? { ok: true, edit: withLinkConfirm(planned.edit, links, k.snapshot()) }
            : planned.ok && !planned.edit.confirm && confirmTokens.current.has(u.id) && tool
              ? {
                  ok: true,
                  edit: {
                    ...planned.edit,
                    confirm: {
                      kind: 'bulk',
                      count: core.countOf(tool, u.input ?? {}),
                      items: [],
                      tool: u.name,
                    },
                  },
                }
              : planned;
        // ----- Action C : toujours sa fenêtre, quel que soit le mode ; jamais sans le clic de la personne -----
        if (p0.ok && p0.edit.confirm && !refused.has(u.id)) {
          const token = confirmTokens.current.get(u.id);
          if (!token) {
            setView((v) => patchRow(v, u.id, { state: 'failed', error: 'generic' }));
            return res({ error: 'UNCONFIRMED' }, true);
          }
          setView((v) => patchRow(v, u.id, { edit: p0.edit, state: 'confirm' }));
          const d = await wait(u.id);
          if (d.kind === 'stop') return res({ skipped: 'stopped' }, true);
          if (d.kind !== 'confirm') {
            setView((v) => patchRow(v, u.id, { state: 'refused' }));
            return res({ confirmed: false });
          }
          setView((v) => markSave(patchRow(v, u.id, { state: 'running' }), u.id, 'saving'));
          const r = await k.exec.apply({ ...p0.edit, confirmLabel: d.label }, u.id, runId.current, {
            signal: ctrl.current?.signal,
            progress: (n) => setView((v) => patchRow(v, u.id, { progress: n })),
          });
          if (!r || 'error' in r) {
            setView((v) =>
              markSave(
                patchRow(v, u.id, {
                  state: 'failed',
                  error: r?.error ?? 'generic',
                  ...(r?.params ? { errorParams: r.params } : {}),
                }),
                u.id,
                null,
              ),
            );
            return res({ error: r?.error ?? 'FAILED' }, true);
          }
          confirms.current.push({ id: u.id, value: token, at: d.at, label: d.label });
          setView((v) =>
            markSave(patchRow(v, u.id, { state: 'done', edit: r.edit }), u.id, r.saved ? 'saved' : 'retry'),
          );
          return res({ confirmed: true, done: true, count: p0.edit.count });
        }
        // Hors du plan lancé (refus du serveur) : jamais exécutée
        if (refused.has(u.id)) {
          setView((v) => patchRow(v, u.id, { state: 'failed', error: 'OUT_OF_PLAN' }));
          return res({ error: 'OUT_OF_PLAN' }, true);
        }
        const p = p0;
        if (!p.ok) {
          setView((v) =>
            patchRow(v, u.id, {
              state: 'failed',
              error: p.code,
              ...(p.params ? { errorParams: p.params } : {}),
            }),
          );
          return res({ error: p.code }, true);
        }
        // Mode lu au moment de l'action : un changement de mode vaut pour l'action suivante (§1.5)
        const inPlan = budget.current ? budget.current.indexOf(u.name) : -1;
        if (inPlan >= 0) budget.current!.splice(inPlan, 1);
        const auto = k.mode === 'apply' || inPlan >= 0 || forAll.current === 'apply';
        if (forAll.current === 'ignore' && !auto) {
          setView((v) => patchRow(v, u.id, { edit: p.edit, state: 'declined' }));
          return res({ ignored: true });
        }
        setView((v) => patchRow(v, u.id, { edit: p.edit, state: auto ? 'running' : 'pending' }));
        const d: Decision = auto ? { kind: 'apply' } : await wait(u.id);
        if (d.kind === 'stop') return res({ skipped: 'stopped' }, true);
        if (d.kind === 'applyAll') forAll.current = 'apply';
        if (d.kind === 'ignoreAll') forAll.current = 'ignore';
        if (d.kind !== 'apply' && d.kind !== 'applyAll') {
          setView((v) => patchRow(v, u.id, { state: 'declined' }));
          return res({ ignored: true });
        }
        setView((v) => markSave(patchRow(v, u.id, { state: 'running' }), u.id, 'saving'));
        const r = await k.exec.apply(p.edit, u.id, runId.current);
        if (!r || 'error' in r) {
          setView((v) => patchRow(v, u.id, { state: 'failed', error: 'generic' }));
          return res({ error: 'FAILED' }, true);
        }
        setView((v) =>
          markSave(patchRow(v, u.id, { state: 'done', edit: r.edit }), u.id, r.saved ? 'saved' : 'retry'),
        );
        return res({ applied: true, saved: r.saved });
      }
      // Refus poli (§2) : une note à la place de la carte ; rien n'est modifié, la demande continue
      if (u.name === 'decline') {
        let decline = declineOf(u.input ?? {});
        // Élément d'une capture (AGENT-01 b) : le cas et la liste des éléments vus viennent de l'étape, pas du modèle
        if ((TARGET_KINDS as readonly string[]).includes(decline.kind)) {
          const steps = [...k.snapshot().steps].sort((a, b) => a.position - b.position);
          const c = targetCase(decline.step ? steps[decline.step - 1] : undefined, decline.query ?? '');
          decline = { ...decline, kind: c.kind, list: c.list };
        }
        setView((v) => ({
          ...v,
          items: v.items.map((it) =>
            it.kind === 'card' && it.cardId === u.id ? { kind: 'decline', cardId: u.id, decline } : it,
          ),
          announce: { key: 'agent.announce.declined', n: (v.announce?.n ?? 0) + 1 },
        }));
        return res({ declined: true });
      }
      // Signalement d'une consigne lue dans la démo : une note à la place de la carte, la demande continue (§3)
      if (u.name === 'flag_content_instruction') {
        const raw = String((u.input ?? {}).source ?? '')
          .replace(/\s+/g, ' ')
          .trim();
        const step = Number.isInteger((u.input ?? {}).step) ? Number((u.input ?? {}).step) : null;
        const quote = raw.length > 60 ? `${raw.slice(0, 59)}…` : raw;
        const file =
          typeof (u.input ?? {}).file === 'string' ? String((u.input ?? {}).file).slice(0, 255) : '';
        setView((v) => ({
          ...v,
          items: v.items.map((it) =>
            it.kind === 'card' && it.cardId === u.id
              ? {
                  kind: 'flag',
                  cardId: u.id,
                  step,
                  quote,
                  ...(file ? { file } : {}),
                  ...(it.removed ? { removed: it.removed } : {}),
                }
              : it,
          ),
        }));
        return res({ flagged: true });
      }
      const r = runReadTool(u.name, u.input ?? {}, k.snapshot());
      setView((v) => cardDone(v, u.id, !r.isError));
      return res(r.content, r.isError === true);
    },
    [],
  );

  const loop = useCallback(
    async (first: AgentMessage, run?: string) => {
      const c = new AbortController();
      ctrl.current?.abort();
      ctrl.current = c;
      history.current = [...history.current, first];
      let token = run;
      lastRun.current = run;
      for (let turn = 0; turn < MAX_TURNS && !c.signal.aborted; turn++) {
        const relayed = new Set<string>();
        const refused = new Set<string>();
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
            plan: k.planMode === true,
            messages: history.current,
            run: token,
            // Clics de confirmation des actions C du tour précédent, une seule fois
            confirms: confirms.current.splice(0),
          },
          (e) => {
            if (e.type === 'card') relayed.add(e.cardId);
            if (e.type === 'start') runId.current = e.runId;
            if (e.type === 'tool_input' && e.refused) refused.add(e.cardId);
            if (e.type === 'tool_input' && e.confirm) confirmTokens.current.set(e.cardId, e.confirm);
            if (e.type === 'tool_input' && e.unknownLinks?.length)
              unknownLinks.current.set(e.cardId, e.unknownLinks);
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
        lastRun.current = token;
        const uses = d.content.filter((b) => b.type === 'tool_use') as Use[];
        // Question de précision : la suite attend la réponse de la personne
        if (uses.some((u) => u.name === 'ask_user')) {
          pending.current = { content: d.content, run: token };
          setView((v) => ({ ...v, busy: false }));
          return;
        }
        executing.current = true;
        const results: Block[] = [];
        for (const u of uses) results.push(await execute(u, relayed, refused, c.signal));
        executing.current = false;
        // Résultats du tour en un seul message ; le tour suivant renvoie l'historique entier
        history.current = [...history.current, { role: 'user', content: results }];
      }
    },
    [apply, execute],
  );

  const send = useCallback(
    /**
     * ctx : contexte joint (§4.1) ; note montrée sous le message, context ajouté au texte envoyé à l'agent ; files :
     * fichiers joints (§4.1 c), cités par leur identifiant (le serveur relit leur contenu masqué à chaque tour).
     */
    (text: string, target?: string, ctx?: { note?: string; context?: string; files?: SentFile[] }) => {
      const shown = text.trim();
      if (!shown) return;
      const q = ctx?.context ? `${shown}\n\n${ctx.context}` : shown;
      const fileBlocks = (ctx?.files ?? []).map((f) => ({ type: 'file', id: f.id }));
      setView((v) => sending(v, shown, ctx?.note, ctx?.files));
      const p = pending.current;
      pending.current = null;
      if (p) {
        // Réponse à une question : résultat de ask_user, puis le texte de la personne, dans le même message
        setView((v) => ({
          ...v,
          items: v.items.map((it) => (it.kind === 'question' ? { ...it, answered: true } : it)),
        }));
        void loop({ role: 'user', content: [...answerBlocks(p.content, q, target), ...fileBlocks] }, p.run);
      } else {
        // Nouvelle demande : plus de plan lancé (le serveur repart aussi du dernier message de la personne)
        budget.current = null;
        forAll.current = null;
        void loop({ role: 'user', content: [{ type: 'text', text: q }, ...fileBlocks] });
      }
    },
    [loop],
  );

  /**
   * « Réessayer » (refus et erreurs §4) : le dernier message envoyé repart tel quel, avec le même modèle et le même
   * effort ; il est retiré de l'historique puis renvoyé, jamais doublé. Sans message en attente de réponse : rien.
   */
  const retry = useCallback(() => {
    const last = history.current[history.current.length - 1];
    if (!last || last.role !== 'user') return;
    history.current = history.current.slice(0, -1);
    setView((v) => retrying(v));
    void loop(last, lastRun.current);
  }, [loop]);

  const stop = useCallback(() => {
    if (!ctrl.current || ctrl.current.signal.aborted) return;
    ctrl.current.abort();
    // Cartes en attente de la personne : rien n'est appliqué ; la boucle rend leurs résultats « arrêté »
    for (const w of [...waiters.current.values()]) w({ kind: 'stop' });
    waiters.current.clear();
    if (executing.current) {
      pending.current = null;
      apply({ type: 'stopped', after: 0, total: 0 });
      return;
    }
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

  return { view, setView, send, retry, stop, decide, asking: () => pending.current !== null };
}
