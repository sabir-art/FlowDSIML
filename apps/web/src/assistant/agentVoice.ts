import { estimateSeconds, withDefaults } from './AiAudio';
import type { EditResult, EditSnapshot } from './agentEdits';

/**
 * AGENT-01 C4 : générer la voix off de plusieurs étapes (classe C, spec agent-01-confirmations.md §1 et §3.2). Fonction
 * pure : chaque étape doit avoir un script ; la fenêtre annonce la durée estimée (environ 15 caractères par seconde)
 * et le temps restant ce mois-ci. Le panneau génère ensuite les voix une à une, avec la voix retenue pour la démo,
 * puis met les fichiers en place en une seule modification, défaite par « Tout annuler » (l'ancien audio est gardé).
 * Testé par agentVoice.test.ts.
 */
export const VOICE_TOOLS: ReadonlySet<string> = new Set(['generate_voice']);

/** Étapes au plus par demande : au-delà, la personne passe par l'outil Voix off. */
export const MAX_VOICE_STEPS = 25;

export function planVoice(input: Record<string, unknown>, snap: EditSnapshot): EditResult {
  const refs = input.steps;
  if (!Array.isArray(refs) || !refs.length || refs.length > MAX_VOICE_STEPS)
    return { ok: false, code: 'BAD_INPUT' };
  const vars = snap.variables ?? [];
  const picked: Array<{ id: string; n: number; text: string; raw: string; had: boolean }> = [];
  for (const ref of refs) {
    const s = String(ref ?? '').trim();
    const i = /^\d{1,4}$/.test(s) ? Number(s) - 1 : snap.steps.findIndex((x) => x.id === s);
    const step = i >= 0 ? snap.steps[i] : undefined;
    if (!step) return { ok: false, code: 'UNKNOWN_TARGET' };
    if (picked.some((p) => p.id === step.id)) continue;
    const raw = step.voice_transcript ?? '';
    const text = withDefaults(raw, vars).trim();
    // Pas de script : rien à lire (le modèle l'écrit d'abord avec set_voice_script)
    if (!text) return { ok: false, code: 'NO_SCRIPT' };
    picked.push({ id: step.id, n: i + 1, text, raw, had: !!step.voice_path });
  }
  picked.sort((a, b) => a.n - b.n);
  const seconds = picked.reduce((sum, p) => sum + estimateSeconds(p.text), 0);
  const replaced = picked.filter((p) => p.had).length;
  return {
    ok: true,
    edit: {
      tool: 'generate_voice',
      step: picked[0]!.n,
      part: 'voiceGen',
      count: picked.length,
      changes: [],
      preview: [],
      voice: { steps: picked.map(({ id, n, text, raw }) => ({ id, n, text, raw })), seconds },
      confirm: {
        kind: 'generate_voice',
        count: picked.length,
        items: [],
        seconds,
        replaced,
        ...(picked.length === 1 ? { n: picked[0]!.n } : {}),
      },
    },
  };
}

/** Durée lisible (spec C4) : « 40 s » sous une minute, « 1 min », « 12 min 30 s » ; espaces insécables (NUM-01). */
export function voiceTime(n: number): string {
  const s = Math.max(0, Math.round(n));
  if (s < 60) return `${s}\u00a0s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m}\u00a0min ${r}\u00a0s` : `${m}\u00a0min`;
}
