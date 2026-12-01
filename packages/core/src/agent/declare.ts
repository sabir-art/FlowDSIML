/**
 * Assistant agent : outils déclarés au modèle pour une demande (docs/tech/assistant-agent.md §1.4, §1.5, §1.8).
 *
 *   déclarés = registre (ready) ∩ matrice(zone, niveau) ∩ rôle ∩ mode ∩ plan
 *
 * Le rôle et le mode ne font que restreindre. Un appel à un outil hors de cette liste est traité comme un nom inconnu.
 * Fonction pure, appliquée par le serveur (qui fait foi) et reprise par le client pour l'affichage.
 */
import type { Role } from '../roles';
import { AGENT_TOOLS, type AgentTool } from './tools';
import { effectiveLevels, zoneById, type ZoneId, type ZoneLevel, type ZonePolicy } from './zones';

export type AgentMode = 'ask' | 'apply' | 'read';
export const AGENT_MODES: readonly AgentMode[] = ['ask', 'apply', 'read'];

export interface DeclareInput {
  role: Role;
  mode: AgentMode;
  /** Réglage de la Console (agent_zone_policy) ; vide : défauts du code. */
  policy?: ZonePolicy;
  /** Outils réservés à certains plans et non permis à cet espace. */
  deniedByPlan?: readonly string[];
  /** Démo verrouillée par un autre membre : lecture seule le temps du verrou (§1.5). */
  locked?: boolean;
}

/** Mode réellement appliqué : un Lecteur ou une démo verrouillée sont en lecture seule (§1.5). */
export function effectiveMode(role: Role, mode: AgentMode, locked = false): AgentMode {
  return role === 'viewer' || locked ? 'read' : mode;
}

/** L'outil est-il permis par le niveau de sa zone ? */
export function allowedByLevel(t: AgentTool, level: ZoneLevel, zone: ZoneId | null): boolean {
  if (zone === null) return t.base === 'L';
  if (level === 'none') return false;
  if (level === 'L') return t.base === 'L';
  if (level === 'M') return t.base !== 'C' || zoneById(zone).namedC.includes(t.name);
  return true;
}

export function declaredTools(input: DeclareInput): AgentTool[] {
  const levels = effectiveLevels(input.policy);
  const mode = effectiveMode(input.role, input.mode, input.locked);
  return AGENT_TOOLS.filter((t) => {
    if (t.status !== 'ready') return false;
    if (!allowedByLevel(t, t.zone ? levels[t.zone] : 'L', t.zone)) return false;
    // Lecture seule (mode, Lecteur, verrou) : seuls les L sont déclarés ; une M qui deviendrait C non plus
    if (mode === 'read' && t.base !== 'L') return false;
    if (input.deniedByPlan?.includes(t.name)) return false;
    return true;
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/** Noms déclarés, triés (stables pour le cache du préfixe `tools`). */
export const declaredNames = (input: DeclareInput) => declaredTools(input).map((t) => t.name);
