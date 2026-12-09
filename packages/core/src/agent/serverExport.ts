/**
 * Assistant agent : copie du registre pour l'Edge Function `ai` (docs/tech/assistant-agent.md §1.3, §1.4).
 *
 * Les Edge Functions (Deno) n'importent pas packages/core : le serveur lit
 * supabase/functions/_shared/ai/agent-tools.json, fichier GÉNÉRÉ à partir du registre (jamais édité à la main).
 * serverExport.test.ts échoue si le fichier n'est plus à jour ; `UPDATE_AGENT_TOOLS=1 pnpm vitest run serverExport`
 * le régénère.
 */
import { AGENT_TOOLS, SHIPPED_C, SHIPPED_M } from './tools';
import { ZONES } from './zones';
import { LEVELS } from './effort';
import { AGENT_MODES, declaredNames } from './declare';

export const SERVER_COPY = 'supabase/functions/_shared/ai/agent-tools.json';

export function agentToolsJson() {
  return {
    generated: 'packages/core/src/agent (serverExport.ts) : ne pas éditer à la main',
    levels: LEVELS,
    zones: ZONES.map((z) => ({ id: z.id, level: z.level, max: z.max, namedC: [...z.namedC] })),
    tools: AGENT_TOOLS.map((t) => ({
      name: t.name,
      zone: t.zone,
      base: t.base,
      status: t.status,
      ...(t.countField ? { countField: t.countField } : {}),
      description: t.description,
      input_schema: t.schema,
    })),
    /** Modifications livrées dans le navigateur : seules celles-ci sont déclarées parmi les M (lots A3). */
    shippedM: [...SHIPPED_M].sort(),
    /** Actions C livrées (fenêtre de confirmation dans le navigateur, lots C). */
    shippedC: [...SHIPPED_C].sort(),
    /** Parité : outils déclarés pour un Éditeur, matrice par défaut, par mode (le serveur doit rendre la même liste). */
    expectedDeclared: Object.fromEntries(
      AGENT_MODES.map((m) => [m, declaredNames({ role: 'editor', mode: m })]),
    ),
  };
}
