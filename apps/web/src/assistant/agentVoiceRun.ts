import { AiRequestError, callAi } from '../lib/ai';
import type { StepRow } from '../pages/editor/types';
import type { Change, Edit } from './agentEdits';
import { voiceTime } from './agentVoice';
import type { ApplyFailure, ApplyHooks } from './useAgentRun';

/**
 * AGENT-01 C4 : génération de la voix off après le clic (spec agent-01-confirmations.md §3.2). Les étapes sont lues une
 * à une, avec la voix retenue pour la démo ; « Arrêter » interrompt la suite et ce qui est déjà généré reste. Les
 * fichiers sont mis en place en une modification (même champs que l'outil Voix off : chemin, durée, transcription,
 * lecture automatique, repère IA) ; « Tout annuler » remet l'audio d'avant, qui n'est jamais retiré.
 */
const isQuota = (e: AiRequestError) => e.code === 'AI_QUOTA_WORKSPACE' || e.code === 'AI_QUOTA_AUDIO';

export async function generateVoices(o: {
  ws: string;
  lang: string;
  edit: Edit;
  voice: { id: string; name?: string } | undefined;
  steps: StepRow[];
  /** Lecture automatique de la démo : une nouvelle voix la suit, comme dans l'outil Voix off. */
  autoplay: boolean;
  /** Secondes de voix restantes ce mois-ci (null : pas de quota), pour dire pourquoi la génération a échoué. */
  left: number | null;
  hooks?: ApplyHooks;
}): Promise<{ changes: Change[]; edit: Edit } | ApplyFailure> {
  const v = o.edit.voice;
  if (!v) return { error: 'generic' };
  if (!o.voice) return { error: 'VOICE_FAILED' };
  const made: Array<{ id: string; n: number; raw: string; path: string; durationMs: number }> = [];
  let fail: ApplyFailure | null = null;
  for (const s of v.steps) {
    if (o.hooks?.signal?.aborted) break;
    try {
      const r = await callAi<{ path: string; durationMs: number }>(
        o.ws,
        'voice',
        o.lang,
        { stepId: s.id, text: s.text, voice: o.voice.id, speed: 'normal' },
        o.hooks?.signal,
      );
      made.push({ ...s, path: r.path, durationMs: r.durationMs });
      o.hooks?.progress?.(made.length);
    } catch (e) {
      if (e instanceof AiRequestError && e.code === 'ABORTED') break;
      fail =
        e instanceof AiRequestError && isQuota(e)
          ? {
              error: 'VOICE_QUOTA',
              params: { left: voiceTime(o.left ?? 0), d: voiceTime(v.seconds) },
            }
          : { error: 'VOICE_FAILED' };
      break;
    }
  }
  // Rien de généré : rien n'a été décompté (le quota ne compte que l'audio rendu)
  if (!made.length) return fail ?? { error: 'VOICE_STOPPED' };
  const changes: Change[] = made.map((m) => {
    const cur = o.steps.find((x) => x.id === m.id);
    const opts = (cur?.options ?? {}) as Record<string, unknown>;
    return {
      table: 'steps',
      id: m.id,
      before: {
        voice_path: cur?.voice_path ?? null,
        voice_duration_ms: cur?.voice_duration_ms ?? null,
        voice_transcript: cur?.voice_transcript ?? null,
        voice_autoplay: cur?.voice_autoplay ?? null,
        options: opts,
      },
      after: {
        voice_path: m.path,
        voice_duration_ms: Math.max(1, Math.round(m.durationMs)),
        voice_transcript: m.raw,
        voice_autoplay: o.autoplay,
        options: { ...opts, aiVoice: true, aiVoiceName: o.voice?.name, voiceSource: undefined },
      },
    };
  });
  const ms = made.reduce((sum, m) => sum + m.durationMs, 0);
  return {
    changes,
    edit: {
      ...o.edit,
      changes,
      voice: {
        ...v,
        result: {
          seconds: Math.max(1, Math.round(ms / 1000)),
          first: { n: made[0]!.n, path: made[0]!.path },
          missed: v.steps.length - made.length,
        },
      },
    },
  };
}

/**
 * « Tout annuler » d'une voix générée (définitif : ni Ctrl + Z ni rétablir) : fichiers à retirer du stockage. Seulement
 * ceux des étapes dont l'ancien audio est vraiment revenu ; une étape changée depuis par la personne garde le sien.
 */
export function voicesToRemove(edit: Edit, patches: Change[]): string[] {
  if (!edit.voice) return [];
  return edit.changes
    .filter((c) => patches.some((p) => p.table === 'steps' && p.id === c.id && 'voice_path' in p.after))
    .map((c) => c.after.voice_path)
    .filter((x): x is string => typeof x === 'string' && x.length > 0);
}
