// L41 étape 4 (docs/tech/ia-fournisseurs.md §6, spec UX §4) : modèles proposés dans l'assistant et
// règles d'« Auto ». Fonctions pures : menu de l'éditeur, choix d'Auto, repli, contrôle d'un modèle
// demandé. Un modèle d'un fournisseur sans clé, retiré ou sans la capacité « text » n'est jamais proposé.
import { isRetired, modelById, type Provider } from './catalogue.ts';

export type Tag = 'none' | 'recommended' | 'beta';
export interface AssistantRow {
  model: string;
  position: number;
  proposed: boolean;
  tag: Tag;
  /** L41 étape 5 : date du passage à « proposé » (tenue par la base). */
  proposed_at?: string | null;
}
/** Niveaux d'effort de l'agent (docs/tech/assistant-agent.md §2.1), copie de packages/core/src/agent/effort.ts. */
export const AGENT_LEVELS = ['fast', 'balanced', 'deep'] as const;
export type AgentLevel = (typeof AGENT_LEVELS)[number];
export type AutoRule = 'short' | 'whole_demo' | 'fallback' | AgentLevel;
export type AutoRules = Record<AutoRule, string>;

/** Agent A0 (arbitrage du chef) : Auto par niveau, Rapide → Haiku, Équilibré → Sonnet, Approfondi → Opus. */
export const DEFAULT_RULES: AutoRules = {
  short: 'claude-sonnet-5-5',
  whole_demo: 'claude-sonnet-5-5',
  fallback: 'next',
  fast: 'claude-haiku-5-5',
  balanced: 'claude-sonnet-5-5',
  deep: 'claude-opus-5-5',
};

/** AGENT-01 §4.3 : niveaux d'effort pris par un modèle (tous par défaut). */
export function levelsOf(id: string): AgentLevel[] {
  return modelById(id)?.levels ?? [...AGENT_LEVELS];
}

/** Valeur `effort` envoyée au modèle pour un niveau (copie de LEVELS dans packages/core/src/agent/effort.ts). */
export const EFFORT_OF: Record<AgentLevel, 'low' | 'medium' | 'high'> = {
  fast: 'low',
  balanced: 'medium',
  deep: 'high',
};

export const isAgentLevel = (v: unknown): v is AgentLevel =>
  typeof v === 'string' && (AGENT_LEVELS as readonly string[]).includes(v);

/**
 * Plafond d'effort d'un espace (comme ai_reserve_run) : celui du plan, que l'espace ne peut que baisser. `by` dit
 * qui limite, pour le motif du niveau désactivé : « plan » (« Disponible avec un plan supérieur ») ou « workspace »
 * (« Limité par votre espace ») ; null quand rien ne limite (Approfondi permis).
 */
export function effortCap(
  planMax: unknown,
  wsMax: unknown,
): { cap: AgentLevel; by: 'plan' | 'workspace' | null } {
  const plan: AgentLevel = isAgentLevel(planMax) ? planMax : 'fast';
  const ws = isAgentLevel(wsMax) && AGENT_LEVELS.indexOf(wsMax) < AGENT_LEVELS.indexOf(plan) ? wsMax : null;
  const cap = ws ?? plan;
  return { cap, by: cap === 'deep' ? null : ws ? 'workspace' : 'plan' };
}

export type EffortCapResult = ReturnType<typeof effortCap>;

/**
 * Contrôle du niveau demandé à l'assistant : au-dessus du plafond, refusé (403 EFFORT) ; un modèle choisi qui ne
 * prend pas ce niveau, refusé (400 EFFORT_MODEL). Avec Auto, le modèle retenu suit le niveau (autoPickLevel).
 */
export function effortError(
  level: AgentLevel,
  cap: AgentLevel,
  model: string | null,
): 'EFFORT' | 'EFFORT_MODEL' | null {
  if (AGENT_LEVELS.indexOf(level) > AGENT_LEVELS.indexOf(cap)) return 'EFFORT';
  if (model && !levelsOf(model).includes(level)) return 'EFFORT_MODEL';
  return null;
}

/** Modèle de texte du catalogue, non retiré, dont le fournisseur a une clé. */
export function usable(id: string, keys: ReadonlySet<Provider>, today?: string): boolean {
  const m = modelById(id);
  return !!m && m.capabilities.includes('text') && !isRetired(m, today) && keys.has(m.provider);
}

/** Menu de l'assistant : modèles proposés et utilisables, dans l'ordre, avec leur étiquette. */
export function menuOf(rows: AssistantRow[], keys: ReadonlySet<Provider>, today?: string) {
  return [...rows]
    .sort((a, b) => a.position - b.position)
    .filter((r) => r.proposed && usable(r.model, keys, today))
    .map((r) => {
      const m = modelById(r.model)!;
      return {
        id: r.model,
        label: m.label,
        tag: r.tag,
        speed: m.speed,
        cost: m.cost,
        levels: levelsOf(r.model),
      };
    });
}

/**
 * Remplaçant d'un modèle de règle qui n'est plus proposé (décision du chef, recette UX L41 étape 4) : le
 * premier modèle Recommandé du menu, sinon le premier du menu ; jamais un Bêta si un Recommandé existe.
 */
export function replacementOf(menu: Array<{ id: string; tag?: Tag }>, except?: string): string | null {
  const xs = menu.filter((m) => m.id !== except);
  return (xs.find((m) => m.tag === 'recommended') ?? xs[0])?.id ?? null;
}

/**
 * Modèle choisi par Auto pour un niveau d'effort. La règle du niveau si son modèle est dans le menu de l'espace ;
 * sinon le repli prévu, le remplaçant (comme L41). Un échec du fournisseur passe ensuite par fallbackOf. Sans effort
 * choisi (assistant actuel, avant l'agent), le niveau est Équilibré (L41 §4, 07/12).
 */
export function autoPickLevel(
  rules: AutoRules,
  menu: Array<{ id: string; tag?: Tag }>,
  level: AgentLevel,
): string | null {
  const want = rules[level];
  if (menu.some((m) => m.id === want)) return want;
  return replacementOf(menu);
}

/** Repli après un échec (indisponible, surcharge) : la règle, ou « le suivant de la liste ». */
export function fallbackOf(
  rules: AutoRules,
  menu: Array<{ id: string; tag?: Tag }>,
  current: string,
): string | null {
  if (rules.fallback !== 'next') {
    if (rules.fallback === current) return null;
    // Modèle de repli qui n'est plus proposé : le remplaçant, comme pour les autres règles
    return menu.some((m) => m.id === rules.fallback) ? rules.fallback : replacementOf(menu, current);
  }
  const i = menu.findIndex((m) => m.id === current);
  return menu[i + 1]?.id ?? (i > 0 ? menu[0]!.id : null);
}

/**
 * L41 étape 5 (spec UX §5) : modèles gardés par l'espace (workspaces.settings.ai.models). Absent : tous
 * les modèles proposés. L'espace ne peut que retirer : un modèle hors du menu de la Console est ignoré.
 */
export function workspaceMenu<T extends { id: string }>(menu: T[], chosen: unknown): T[] {
  if (!Array.isArray(chosen)) return menu;
  const keep = new Set(chosen.filter((x): x is string => typeof x === 'string'));
  return menu.filter((m) => keep.has(m.id));
}

/**
 * Liste d'un espace qui n'a jamais réglé la sienne (recette UX, décision du chef) : les modèles proposés
 * par la Console avant la création de l'espace. Un modèle proposé ensuite arrive décoché.
 */
export function defaultChosen(rows: AssistantRow[], createdAt: string | null | undefined): string[] {
  const at = createdAt ? Date.parse(createdAt) : NaN;
  return [...rows]
    .sort((a, b) => a.position - b.position)
    .filter((r) => r.proposed && r.proposed_at && (Number.isNaN(at) || Date.parse(r.proposed_at) < at))
    .map((r) => r.model);
}

/** Menu dans lequel Auto choisit : celui de l'espace ; s'il est vide, Auto prend le relais sur la Console. */
export const autoMenuOf = <T>(ws: T[], all: T[]): T[] => (ws.length ? ws : all);

/** Anciens choix de l'éditeur (« sonnet », « opus ») : le modèle du catalogue correspondant. */
export const LEGACY: Record<string, string> = { sonnet: 'claude-sonnet-5-5', opus: 'claude-opus-5-5' };

/** Modèle demandé par le navigateur : « auto », ou un modèle du menu ; sinon refusé (403 MODEL). */
export function requested(
  asked: string,
  menu: Array<{ id: string }>,
): { auto: true } | { auto: false; model: string } | null {
  if (!asked || asked === 'auto') return { auto: true };
  const id = LEGACY[asked] ?? asked;
  return menu.some((m) => m.id === id) ? { auto: false, model: id } : null;
}
