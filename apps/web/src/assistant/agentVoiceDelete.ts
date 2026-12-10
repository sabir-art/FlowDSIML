import type { Change, EditResult, EditSnapshot, PreviewLine } from './agentEdits';

/**
 * AGENT-01 A3d : supprimer la voix off d'une ou plusieurs étapes (classe C, spec agent-01-confirmations.md §1, mise à
 * jour du 10/12). Fonction pure : chaque étape visée qui a un audio le perd (chemin, durée, repère de voix générée),
 * comme « Supprimer » de l'outil Voix off ; le script est toujours gardé. La suppression est douce : le fichier reste
 * dans le stockage, et « Annuler » (carte, Ctrl + Z, « Tout annuler ») remet l'audio sans rien décompter (décision du
 * chef du 10/12 ; purge des audios qui ne servent plus : dette « Audios de voix off orphelins »).
 * Testé par agentVoiceDelete.test.ts.
 */
export const VOICE_DELETE_TOOLS: ReadonlySet<string> = new Set(['delete_voice']);

/** Étapes au plus par demande, comme la génération (au-delà, la personne passe par l'outil Voix off). */
export const MAX_VOICE_DELETE = 25;

export function planDeleteVoice(input: Record<string, unknown>, snap: EditSnapshot): EditResult {
  const refs = input.steps;
  if (!Array.isArray(refs) || !refs.length || refs.length > MAX_VOICE_DELETE)
    return { ok: false, code: 'BAD_INPUT' };
  const picked: Array<{ i: number; step: EditSnapshot['steps'][number] }> = [];
  for (const ref of refs) {
    const s = String(ref ?? '').trim();
    const i = /^\d{1,4}$/.test(s) ? Number(s) - 1 : snap.steps.findIndex((x) => x.id === s);
    const step = i >= 0 ? snap.steps[i] : undefined;
    if (!step) return { ok: false, code: 'UNKNOWN_TARGET' };
    // Une étape sans audio n'a rien à supprimer : elle n'entre pas dans la fenêtre
    if (!step.voice_path || picked.some((p) => p.step.id === step.id)) continue;
    picked.push({ i, step });
  }
  if (!picked.length) return { ok: false, code: 'NO_CHANGE' };
  picked.sort((a, b) => a.i - b.i);
  const changes: Change[] = picked.map(({ step }) => {
    const opts = (step.options ?? {}) as Record<string, unknown>;
    const after: Record<string, unknown> = { ...opts };
    delete after.aiVoice;
    return {
      table: 'steps',
      id: step.id,
      before: {
        voice_path: step.voice_path,
        voice_duration_ms: step.voice_duration_ms ?? null,
        options: opts,
      },
      after: { voice_path: null, voice_duration_ms: null, options: after },
    };
  });
  const preview: PreviewLine[] = picked.map(({ i, step }) => ({
    field: 'deletedVoice',
    kind: 'text',
    before: (step.voice_transcript ?? '').trim() || '…',
    after: '',
    step: i + 1,
  }));
  const items = picked.map(({ i, step }) => ({ n: i + 1, text: (step.title ?? '').trim() }));
  return {
    ok: true,
    edit: {
      tool: 'delete_voice',
      step: picked[0]!.i + 1,
      part: 'delete',
      count: picked.length,
      changes,
      preview,
      confirm: {
        kind: 'delete_voice',
        count: picked.length,
        items,
        ...(picked.length === 1 ? { n: picked[0]!.i + 1 } : {}),
      },
    },
  };
}
