/**
 * AGENT-01 · Refus et erreurs du bouclier (docs/ux/specs/agent-01-refus-erreurs.md §1, §4, §5) : la note d'une erreur
 * reçue (icône, ton, phrase en gras, explication, au plus deux boutons). Fonction pure, testée par agentNotes.test.ts.
 * Jamais de code technique à l'écran : un code inconnu donne la note générique.
 */
export type NoteTone = 'neutral' | 'attention' | 'danger';
export type NoteIcon = 'wifi-off' | 'circle-alert' | 'clock' | 'gauge' | 'shield' | 'power' | 'shield-alert';
/** « Réessayer » renvoie le même message ; « Changer de modèle » ouvre « Modèle et effort ». Aucune navigation. */
export type NoteAction = 'retry' | 'model';

export interface Note {
  icon: NoteIcon;
  tone: NoteTone;
  /** Clé de la phrase en gras et de l'explication : `agent.note.<key>.title` et `.body`. */
  key: string;
  params?: Record<string, string>;
  actions: NoteAction[];
}

/** Note d'une erreur ; `auto` : le modèle est choisi par Auto (la personne n'en a pas choisi). */
export function noteOf(code: string, opts: { auto: boolean; now?: Date; lang?: string }): Note {
  switch (code) {
    case 'NETWORK':
      return { icon: 'wifi-off', tone: 'danger', key: 'NETWORK', actions: ['retry'] };
    case 'UNAVAILABLE':
    case 'PROVIDER':
      return opts.auto
        ? { icon: 'circle-alert', tone: 'danger', key: 'autoFailed', actions: ['retry'] }
        : { icon: 'circle-alert', tone: 'danger', key: 'UNAVAILABLE', actions: ['retry', 'model'] };
    case 'RUN_EXPIRED':
    case 'RUN_TOKEN':
      return { icon: 'clock', tone: 'neutral', key: 'RUN_EXPIRED', actions: [] };
    case 'AI_QUOTA_USER':
      return { icon: 'gauge', tone: 'attention', key: 'AI_QUOTA_USER', actions: [] };
    case 'AI_QUOTA_WORKSPACE': {
      // Le quota revient le 1er du mois suivant, dans la langue de la personne
      const now = opts.now ?? new Date();
      const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      const month = next.toLocaleDateString(opts.lang ?? 'fr', { month: 'long' });
      return { icon: 'gauge', tone: 'attention', key: 'AI_QUOTA_WORKSPACE', params: { month }, actions: [] };
    }
    case 'RATE_LIMIT':
      return { icon: 'clock', tone: 'attention', key: 'RATE_LIMIT', actions: [] };
    case 'RUN_ACTIVE':
      return { icon: 'clock', tone: 'neutral', key: 'RUN_ACTIVE', actions: [] };
    case 'RUN_LIMIT':
      return { icon: 'gauge', tone: 'attention', key: 'RUN_LIMIT', actions: [] };
    case 'AI_DISABLED':
      return { icon: 'power', tone: 'neutral', key: 'AI_DISABLED', actions: [] };
    case 'OUT_OF_SCOPE':
      return { icon: 'shield', tone: 'neutral', key: 'OUT_OF_SCOPE', actions: [] };
    case 'EFFORT':
      return { icon: 'shield', tone: 'neutral', key: 'EFFORT', actions: ['model'] };
    default:
      return { icon: 'circle-alert', tone: 'danger', key: 'autoFailed', actions: ['retry'] };
  }
}

/** Consigne trouvée dans le contenu de la démo, jamais suivie (§3) : ton attention, citée sans lien ni mise en forme. */
export function flagNote(step: number | null, quote: string): Note {
  return {
    icon: 'shield-alert',
    tone: 'attention',
    key: step ? 'flagged' : 'flaggedNoStep',
    params: { n: String(step ?? ''), quote },
    actions: [],
  };
}
