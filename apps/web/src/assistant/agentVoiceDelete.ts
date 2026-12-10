import type { EditResult, EditSnapshot } from './agentEdits';

/**
 * AGENT-01 A3d : supprimer la voix off d'une étape (classe C, spec agent-01-assistant-agent.md §1.2 et §1.3). Fonction
 * pure : l'étape visée doit avoir un audio ; la suppression retire l'audio de l'étape (chemin, durée, repère de voix
 * générée), comme « Supprimer » de l'outil Voix off, et garde le script. Le fichier n'est pas retiré du stockage :
 * « Tout annuler » remet l'audio d'avant (§1.2 : « l'ancien audio reste récupérable par Annuler »).
 * Pas encore proposé au modèle : `delete_voice` entre dans SHIPPED_C avec la spec de sa fenêtre de confirmation.
 * Testé par agentVoiceDelete.test.ts.
 */
export const VOICE_DELETE_TOOLS: ReadonlySet<string> = new Set(['delete_voice']);

export function planDeleteVoice(input: Record<string, unknown>, snap: EditSnapshot): EditResult {
  if (typeof input.step !== 'string' && typeof input.step !== 'number')
    return { ok: false, code: 'BAD_INPUT' };
  const s = String(input.step).trim();
  const i = /^\d{1,4}$/.test(s) ? Number(s) - 1 : snap.steps.findIndex((x) => x.id === s);
  const step = i >= 0 ? snap.steps[i] : undefined;
  if (!step) return { ok: false, code: 'UNKNOWN_TARGET' };
  // Rien à supprimer : l'étape n'a pas d'audio
  if (!step.voice_path) return { ok: false, code: 'NO_CHANGE' };
  const n = i + 1;
  const opts = (step.options ?? {}) as Record<string, unknown>;
  const after: Record<string, unknown> = { ...opts };
  delete after.aiVoice;
  return {
    ok: true,
    edit: {
      tool: 'delete_voice',
      step: n,
      part: 'delete',
      count: 1,
      changes: [
        {
          table: 'steps',
          id: step.id,
          before: {
            voice_path: step.voice_path,
            voice_duration_ms: step.voice_duration_ms ?? null,
            options: opts,
          },
          after: { voice_path: null, voice_duration_ms: null, options: after },
        },
      ],
      preview: [
        {
          field: 'deletedVoice',
          kind: 'text',
          before: (step.voice_transcript ?? '').trim() || '…',
          after: '',
          step: n,
        },
      ],
      confirm: { kind: 'delete_voice', count: 1, items: [{ n, text: (step.title ?? '').trim() }], n },
    },
  };
}
