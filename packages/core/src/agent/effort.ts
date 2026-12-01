/**
 * Assistant agent : niveaux d'effort (docs/tech/assistant-agent.md §2.1, §2.2). La personne choisit un niveau, jamais
 * une valeur technique ; le serveur traduit en `effort`, plafonne les tours et la sortie, et pèse le quota.
 */
export const AGENT_LEVELS = ['fast', 'balanced', 'deep'] as const;
export type AgentLevel = (typeof AGENT_LEVELS)[number];

export interface LevelSpec {
  /** Valeur envoyée au modèle (`output_config.effort`) ; xhigh et max ne sont pas exposés. */
  effort: 'low' | 'medium' | 'high';
  /** Tours au plus par demande. */
  turns: number;
  /** Jetons de sortie au plus par tour. */
  maxTokens: number;
  /** Poids dans le quota mensuel. */
  weight: number;
}

export const LEVELS: Record<AgentLevel, LevelSpec> = {
  fast: { effort: 'low', turns: 8, maxTokens: 4000, weight: 1 },
  balanced: { effort: 'medium', turns: 16, maxTokens: 8000, weight: 2 },
  deep: { effort: 'high', turns: 24, maxTokens: 16000, weight: 4 },
};

export const isAgentLevel = (v: unknown): v is AgentLevel =>
  typeof v === 'string' && (AGENT_LEVELS as readonly string[]).includes(v);

/** Plafond effectif : l'espace ne peut que baisser celui de son plan. */
export function levelCap(planMax: AgentLevel, workspaceMax?: AgentLevel | null): AgentLevel {
  if (!workspaceMax) return planMax;
  return AGENT_LEVELS.indexOf(workspaceMax) < AGENT_LEVELS.indexOf(planMax) ? workspaceMax : planMax;
}

/** Un niveau au-dessus du plafond reste visible mais désactivé (« Disponible avec un plan supérieur »). */
export function levelAllowed(level: AgentLevel, cap: AgentLevel): boolean {
  return AGENT_LEVELS.indexOf(level) <= AGENT_LEVELS.indexOf(cap);
}
