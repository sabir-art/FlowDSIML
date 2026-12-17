import type { Decline } from './agentNotes';
import { agent as core, type agent } from '@flowdsiml/core';
import { runReadTool, type DemoSnapshot } from './agentTools';
import { EDIT_TOOLS, type Edit } from './agentEdits';

/**
 * AGENT-01 A2b : état affiché d'une conversation avec l'agent (AGENT-01 §5, docs/tech/assistant-agent.md §5.1 bis,
 * §5.4). Fonctions pures : `reduce` applique un événement, `toolResults` prépare les résultats d'un tour. Testé par
 * agentRun.test.ts ; les effets (requêtes, arrêt) sont dans useAgentRun.ts.
 */
type Event = agent.AgentEvent;
type Block = agent.ContentBlock;

export type Item =
  /** note : contexte joint, montré sous le message (« Mode Plan · @Étape 3 · … », AGENT-01 §4.1). */
  /** files : fichiers joints au message (§4.1 c), puces non modifiables et ligne « Fichier lu ». */
  | { kind: 'user'; text: string; note?: string; files?: SentFile[] }
  /** Réponse en cours ou finie : texte cumulé ; `articles` : sources de l'aide citées (§3.1). */
  /** `removed` : adresses d'origine inconnue retirées par le serveur (§1 ter) : une note sous la réponse. */
  | { kind: 'reply'; text: string; articles: string[]; searching: boolean; done: boolean; removed?: number }
  /** Carte d'un outil de lecture (« Prépare : … ») ; `state` suit l'exécution. */
  | { kind: 'card'; cardId: string; tool: string; state: 'running' | 'done' | 'failed'; removed?: number }
  /** Consigne trouvée dans le contenu de la démo, jamais suivie (refus et erreurs §3) : citée, tronquée à 60. */
  /** `file` : consigne trouvée dans un fichier joint (§4.1 c). */
  | { kind: 'flag'; cardId: string; step: number | null; quote: string; file?: string; removed?: number }
  /** Refus poli (refus et erreurs §2) : la note, puis le texte proposé et les étapes à faire soi-même. */
  | { kind: 'decline'; cardId: string; decline: Decline }
  /** `step` et `targets` : question « Lequel ? » sur des éléments d'une capture, construite par l'app (AGENT-01 b). */
  | {
      kind: 'question';
      text: string;
      choices: string[];
      answered: boolean;
      step?: number;
      targets?: string[];
      removed?: number;
    }
  /** Plan d'une tâche en plusieurs actions (A3a) : rien n'est modifié avant « Lancer le plan ». */
  | {
      kind: 'plan';
      cardId: string;
      lines: PlanLine[];
      checked: boolean[];
      state: 'waiting' | 'launched' | 'declined';
    }
  /** Carte d'actions d'une demande (planche HD : `act`) : une ligne par modification, enregistrement en pied. */
  | { kind: 'act'; req: number; rows: ActRow[]; save: SaveMark }
  | { kind: 'stopped' }
  | { kind: 'error'; code: string; retryable: boolean };

/** Fichier joint à un message, tel que le serveur l'a gardé (AGENT-01 §4.1 c). */
export interface SentFile {
  id: string;
  name: string;
  size: number;
  kind: string;
  pages: number | null;
  masked: number;
}

export interface PlanLine {
  tool: string;
  target: string;
  label: string;
  /** Ligne qui demandera une confirmation (classe C) : icône bouclier et « Confirmation ». */
  confirm: boolean;
}
/** État d'une modification : en attente de « Appliquer », en cours, faite, échouée, annulée, ignorée. */
/** `confirm` : action C en attente du clic dans sa fenêtre ; `refused` : « Annulée par vous » dans cette fenêtre. */
export type RowState =
  'pending' | 'running' | 'done' | 'failed' | 'cancelled' | 'declined' | 'confirm' | 'refused';
export interface ActRow {
  cardId: string;
  tool: string;
  state: RowState;
  edit?: Edit;
  /** Raison d'un échec (clé `agent.act.error.*`) et ses valeurs. */
  error?: string;
  errorParams?: Record<string, string | number>;
  /** Éléments touchés, connus dès l'entrée de l'outil (libellé d'une ligne pas encore traitée). */
  count?: number;
  /** Action longue en cours (voix off, C4) : éléments déjà faits. */
  progress?: number;
  /** Champs modifiés depuis par la personne, gardés à l'annulation. */
  kept?: number;
  /** Formulaire rétabli mais pas rebranché (l'étape a reçu un autre formulaire depuis) : son numéro (§1 quinquies). */
  rewire?: number;
}
/** Enregistrement de la carte : en cours, confirmé, ou refusé avec nouvel essai automatique. */
export type SaveMark = 'saving' | 'saved' | 'retry' | null;

export interface AgentView {
  items: Item[];
  busy: boolean;
  /** Numéro de la demande en cours (une carte d'actions par demande). */
  req: number;
  /** Dernière annonce de la région polie (§5.4) : clé i18n et valeurs, jamais un morceau de texte. */
  announce: { key: string; n: number; params?: Record<string, number | string> } | null;
}

export const EMPTY_VIEW: AgentView = { items: [], busy: false, req: 0, announce: null };

const lastReply = (items: Item[]) => {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]!;
    if (it.kind === 'reply' && !it.done) return i;
    if (it.kind === 'user') return -1;
  }
  return -1;
};
/** Annonce : `n` change à chaque fois pour qu'une même phrase soit relue. */
const say = (v: AgentView, key: string, params?: Record<string, number | string>): AgentView['announce'] => ({
  key,
  n: (v.announce?.n ?? 0) + 1,
  ...(params ? { params } : {}),
});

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
      items[i] = {
        ...it,
        text: it.text + e.text,
        searching: false,
        ...(e.removed ? { removed: (it.removed ?? 0) + e.removed } : {}),
      };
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
      // Modification : une ligne de la carte d'actions de la demande ; plan : affiché à l'arrivée de son entrée
      // Une action C n'est jamais « En cours » avant le clic : en attente de son tour, elle est déjà « À confirmer »
      if (EDIT_TOOLS.has(e.tool))
        return withRow(
          { ...v, items },
          {
            cardId: e.cardId,
            tool: e.tool,
            state: core.toolByName(e.tool)?.base === 'C' ? 'confirm' : 'running',
          },
        );
      if (e.tool === 'propose_plan') return { ...v, items };
      items.push({ kind: 'card', cardId: e.cardId, tool: e.tool, state: 'running' });
      return { ...v, items };
    // Entrée complète : le nombre d'éléments, pour le libellé d'une ligne pas encore traitée (« Supprimer 3 étapes ») ;
    // une M passée en C par le seuil des 25 (confirmation jointe) attend elle aussi le clic
    case 'tool_input': {
      const tool = core.toolByName(
        items.flatMap((it) => (it.kind === 'act' ? it.rows : [])).find((x) => x.cardId === e.cardId)?.tool ??
          '',
      );
      if (!tool) {
        // Outil de lecture (consigne signalée) : adresses retirées de son entrée, gardées pour la note (§1 ter)
        if (!e.removed) return v;
        return {
          ...v,
          items: items.map((it) =>
            it.kind === 'card' && it.cardId === e.cardId ? { ...it, removed: e.removed } : it,
          ),
        };
      }
      const count = core.countOf(tool, (e.input ?? {}) as Record<string, unknown>);
      return patchRow(v, e.cardId, { count, ...(e.confirm ? { state: 'confirm' as const } : {}) });
    }
    case 'question':
      items.push({
        kind: 'question',
        text: e.text,
        choices: e.choices ?? [],
        answered: false,
        ...(e.step && e.targets?.length ? { step: e.step, targets: e.targets } : {}),
        ...(e.removed ? { removed: e.removed } : {}),
      });
      return { ...v, items, announce: { key: `q:${e.text}`, n: (v.announce?.n ?? 0) + 1 } };
    case 'done': {
      // Fin du tour ; la demande continue si des outils attendent leur résultat
      if (r >= 0)
        items[r] = { ...(items[r] as Extract<Item, { kind: 'reply' }>), done: e.stopReason !== 'tool_use' };
      const finished = e.stopReason !== 'tool_use';
      // Bilan de la demande (§5) : « 4 actions faites · 1 ignorée », sinon la fin de la réponse
      const act = actOf(items, v.req);
      const done = act ? act.rows.filter((x) => x.state === 'done').length : 0;
      const declined = act ? act.rows.filter((x) => x.state === 'declined').length : 0;
      return {
        ...v,
        items,
        busy: !finished,
        announce: finished
          ? act && (done || declined)
            ? declined
              ? say(v, 'agent.announce.summaryIgnored', { count: declined, done })
              : say(v, 'agent.announce.summary', { count: done })
            : say(v, e.stopReason === 'max_tokens' ? 'agent.announce.tooLong' : 'agent.announce.done')
          : v.announce,
      };
    }
    case 'stopped':
      if (r >= 0) items[r] = { ...(items[r] as Extract<Item, { kind: 'reply' }>), done: true };
      items.push({ kind: 'stopped' });
      // Action C encore à confirmer : « Arrêter » vaut un refus, sa fenêtre se ferme et rien n'est fait
      return {
        ...settle({ ...v, items }, { state: 'refused' }),
        busy: false,
        announce: say(v, 'agent.announce.stopped'),
      };
    case 'error':
      if (r >= 0) items[r] = { ...(items[r] as Extract<Item, { kind: 'reply' }>), done: true };
      items.push({ kind: 'error', code: e.code, retryable: e.retryable });
      return {
        ...settle({ ...v, items }, { state: 'failed', error: 'generic' }),
        busy: false,
        announce: say(v, `agent.error.${e.code}`),
      };
    default:
      return v;
  }
}

/** Fin de demande : les actions C restées « À confirmer » prennent l'état donné (jamais exécutées). */
function settle(v: AgentView, patch: Partial<ActRow>): AgentView {
  return {
    ...v,
    items: v.items.map((it) =>
      it.kind === 'act' && it.rows.some((x) => x.state === 'confirm')
        ? { ...it, rows: it.rows.map((x) => (x.state === 'confirm' ? { ...x, ...patch } : x)) }
        : it,
    ),
  };
}

/** « Réessayer » d'une note d'erreur : la note part, la même demande repart (sans nouveau message au journal). */
export function retrying(v: AgentView): AgentView {
  const items = v.items[v.items.length - 1]?.kind === 'error' ? v.items.slice(0, -1) : v.items;
  return { ...v, items, busy: true, req: v.req + 1, announce: say(v, 'agent.announce.start') };
}

/** Envoi d'un message : il entre dans le journal, et la région polie dit « L'assistant répond… » (§5.4). */
export function sending(v: AgentView, text: string, note?: string, files?: SentFile[]): AgentView {
  return {
    ...v,
    items: [
      ...v.items,
      { kind: 'user', text, ...(note ? { note } : {}), ...(files?.length ? { files } : {}) },
    ],
    busy: true,
    req: v.req + 1,
    announce: say(v, 'agent.announce.start'),
  };
}

// ===== Carte d'actions et plan (A3a, AGENT-01 §2.2 et §5, planche HD `act`) =====
const actOf = (items: Item[], req: number) =>
  items.find((it): it is Extract<Item, { kind: 'act' }> => it.kind === 'act' && it.req === req);

/** Ajoute (ou remplace) une ligne dans la carte d'actions de la demande en cours ; la carte naît à la 1re ligne. */
export function withRow(v: AgentView, row: ActRow): AgentView {
  const items = [...v.items];
  const i = items.findIndex((it) => it.kind === 'act' && it.req === v.req);
  if (i < 0) items.push({ kind: 'act', req: v.req, rows: [row], save: null });
  else {
    const act = items[i] as Extract<Item, { kind: 'act' }>;
    const at = act.rows.findIndex((r) => r.cardId === row.cardId);
    items[i] = { ...act, rows: at < 0 ? [...act.rows, row] : act.rows.map((r, k) => (k === at ? row : r)) };
  }
  return { ...v, items };
}

/** Met à jour une ligne, où qu'elle soit (Annuler d'une demande précédente, Ctrl + Z). */
export function patchRow(v: AgentView, cardId: string, patch: Partial<ActRow>): AgentView {
  return {
    ...v,
    items: v.items.map((it) =>
      it.kind === 'act' && it.rows.some((r) => r.cardId === cardId)
        ? { ...it, rows: it.rows.map((r) => (r.cardId === cardId ? { ...r, ...patch } : r)) }
        : it,
    ),
  };
}

/** Enregistrement de la carte qui contient cette ligne. */
export function markSave(v: AgentView, cardId: string, save: SaveMark): AgentView {
  return {
    ...v,
    items: v.items.map((it) =>
      it.kind === 'act' && it.rows.some((r) => r.cardId === cardId) ? { ...it, save } : it,
    ),
  };
}

/** Cartes en « nouvel essai automatique » : enregistrées dès que la file de l'éditeur est vide. */
export function savedAll(v: AgentView): AgentView {
  return v.items.some((it) => it.kind === 'act' && it.save === 'retry')
    ? {
        ...v,
        items: v.items.map((it) =>
          it.kind === 'act' && it.save === 'retry' ? { ...it, save: 'saved' } : it,
        ),
      }
    : v;
}

/** Lignes d'un plan proposé par le modèle, bornées ; `confirm` d'après la classe de l'outil. */
export function planLines(input: Record<string, unknown>, isConfirm: (tool: string) => boolean): PlanLine[] {
  const steps = Array.isArray(input.steps) ? input.steps.slice(0, 25) : [];
  return steps.map((x) => {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const tool = String(o.tool ?? '').slice(0, 64);
    return {
      tool,
      target: String(o.target ?? '').slice(0, 120),
      label: String(o.label ?? '').slice(0, 300),
      confirm: isConfirm(tool),
    };
  });
}

export function patchPlan(
  v: AgentView,
  cardId: string,
  patch: Partial<Extract<Item, { kind: 'plan' }>>,
): AgentView {
  return {
    ...v,
    items: v.items.map((it) => (it.kind === 'plan' && it.cardId === cardId ? { ...it, ...patch } : it)),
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
/** `target` : choix rapide d'un élément (AGENT-01 b), son identifiant rendu avec la réponse. */
export function answerBlocks(content: Block[], answer: string, target?: string): Block[] {
  const ask = content.find((b) => b.type === 'tool_use' && b.name === 'ask_user') as
    (Block & { id: string }) | undefined;
  const others = content.filter((b) => b.type === 'tool_use' && b.name !== 'ask_user') as Array<
    Block & { id: string }
  >;
  return [
    ...(ask
      ? [
          {
            type: 'tool_result',
            tool_use_id: ask.id,
            content: target ? JSON.stringify({ answer, target }) : answer,
          },
        ]
      : []),
    // Les autres appels du même tour ne sont pas exécutés : la personne a d'abord répondu
    ...others.map((o) => ({
      type: 'tool_result',
      tool_use_id: o.id,
      content: JSON.stringify({ skipped: 'question' }),
      is_error: true,
    })),
  ];
}
