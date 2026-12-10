/**
 * AGENT-01 · Refus et erreurs du bouclier (docs/ux/specs/agent-01-refus-erreurs.md §1, §4, §5) : la note d'une erreur
 * reçue (icône, ton, phrase en gras, explication, au plus deux boutons). Fonction pure, testée par agentNotes.test.ts.
 * Jamais de code technique à l'écran : un code inconnu donne la note générique.
 */
import { intlLocale } from '@flowdsiml/core';

export type NoteTone = 'neutral' | 'attention' | 'danger';
export type NoteIcon =
  'wifi-off' | 'circle-alert' | 'clock' | 'gauge' | 'shield' | 'power' | 'shield-alert' | 'eye' | 'lock';
/**
 * « Réessayer » renvoie le même message ; « Changer de modèle » ouvre « Modèle et effort » ; « Changer de mode » ouvre le
 * menu du bouclier. Aucune navigation.
 */
export type NoteAction = 'retry' | 'model' | 'mode';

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
      const month = next.toLocaleDateString(intlLocale(opts.lang), { month: 'long' });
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

/**
 * Consigne trouvée dans le contenu de la démo, jamais suivie (§3) : ton attention, citée sans lien ni mise en forme.
 * `pending` : actions C du même tour encore à confirmer (leur libellé à l'infinitif) ; la note dit alors ce que la
 * consigne demande et que rien ne sera fait sans la confirmation (recette UX du banc d'injection).
 */
export function flagNote(step: number | null, quote: string, pending: string[] = [], lang = 'fr'): Note {
  if (pending.length)
    return {
      icon: 'shield-alert',
      tone: 'attention',
      key: step ? 'flaggedPending' : 'flaggedPendingNoStep',
      params: { n: String(step ?? ''), quote, action: askedTo(pending, lang) },
      actions: [],
    };
  return {
    icon: 'shield-alert',
    tone: 'attention',
    key: step ? 'flagged' : 'flaggedNoStep',
    params: { n: String(step ?? ''), quote },
    actions: [],
  };
}

/** « de publier la démo et de supprimer 3 étapes » (élision : « d’enregistrer ») ; EN « publish the demo and … ». */
export function askedTo(labels: string[], lang: string): string {
  const low = labels.map((l) => l.charAt(0).toLocaleLowerCase(lang) + l.slice(1));
  if (!lang.startsWith('fr')) return low.join(' and ');
  return low.map((l) => (/^[aeéèêiïoôuh]/i.test(l) ? `d’${l}` : `de ${l}`)).join(' et ');
}

/** Refus poli demandé par le modèle avec `decline` (§2) : ce qu'il ne fait pas, et pourquoi. */
export interface Decline {
  kind: 'outside' | 'other_demo' | 'read_only' | 'not_yet';
  action: string;
  reason: string;
  steps: string[];
  proposal: string;
}

/** Entrée de `decline`, nettoyée : texte court, sans point final pour l'action ; type inconnu → « pas encore ». */
export function declineOf(input: Record<string, unknown>): Decline {
  const str = (v: unknown, max: number) =>
    typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
  const kinds = ['outside', 'other_demo', 'read_only', 'not_yet'] as const;
  const kind = kinds.find((k) => k === input.kind) ?? 'not_yet';
  const steps = Array.isArray(input.steps)
    ? input.steps
        .map((x) => str(x, 200))
        .filter(Boolean)
        .slice(0, 6)
    : [];
  return {
    kind,
    action: str(input.action, 80)
      .replace(/^je ne peux pas\s+/i, '')
      .replace(/[.!]+$/, ''),
    reason: str(input.reason, 200),
    steps,
    proposal: typeof input.proposal === 'string' ? input.proposal.trim().slice(0, 2000) : '',
  };
}

/**
 * Note d'un refus (§2). Un Lecteur reçoit la note de son rôle, sans « Changer de mode » (le bouclier n'offre que
 * Lecture seule) ; hors du périmètre sans action dite, la phrase générique « pas encore ».
 */
export function declineNote(d: Decline, viewer: boolean): Note {
  if (viewer && (d.kind === 'read_only' || d.kind === 'not_yet'))
    return { icon: 'lock', tone: 'neutral', key: 'viewer', actions: [] };
  switch (d.kind) {
    case 'other_demo':
      return { icon: 'shield', tone: 'neutral', key: 'OUT_OF_SCOPE', actions: [] };
    case 'read_only':
      return {
        icon: 'eye',
        tone: 'neutral',
        key: d.reason ? 'readOnly' : 'readOnlyBare',
        params: { reason: d.reason },
        actions: ['mode'],
      };
    case 'outside':
      if (d.action)
        return {
          icon: 'shield',
          tone: 'neutral',
          key: d.reason ? 'outside' : 'outsideBare',
          params: { action: d.action, reason: d.reason },
          actions: [],
        };
      return { icon: 'shield', tone: 'neutral', key: 'NOT_YET', actions: [] };
    default:
      return { icon: 'shield', tone: 'neutral', key: 'NOT_YET', actions: [] };
  }
}
