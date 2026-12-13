import type { Json } from '@flowdsiml/supabase-types';
import { EFFORT_LEVELS, type AiModelChoice, type EffortLevel } from './ai';

/**
 * AGENT-01 §6.4 et §4.3 : préférences d'affichage gardées par personne dans le profil (`profiles.prefs`), pour
 * toutes les démos. Bornes tenues aussi par la base (`profile_prefs_ok`). Testé par profilePrefs.test.ts.
 */

/** Choix « Modèle et effort » de l'assistant. */
export interface AssistantChoice {
  model: AiModelChoice;
  effort: EffortLevel;
}

export interface ProfilePrefs {
  /** Largeur du panneau de l'assistant, de 320 à 560 px. */
  assistantWidth?: number;
  assistantChoice?: AssistantChoice;
  /** EXT-CARD-01 §5 : carte « Installez l'extension » fermée (date ISO) ; elle ne revient pas. */
  extensionCardDismissedAt?: string;
}

/** Date ISO acceptée par la base (profile_prefs_ok) : celle de `Date.toISOString()`, ou avec un décalage. */
const ISO_RE =
  /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;

export const ASSISTANT_WIDTH = { min: 320, max: 560, default: 360 } as const;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Préférences lues dans le profil ; une valeur hors bornes ou d'un autre type est ignorée. */
export function readPrefs(raw: Json | null | undefined): ProfilePrefs {
  if (!isObject(raw)) return {};
  const out: ProfilePrefs = {};
  const w = raw.assistantWidth;
  if (typeof w === 'number' && Number.isInteger(w) && w >= ASSISTANT_WIDTH.min && w <= ASSISTANT_WIDTH.max)
    out.assistantWidth = w;
  const c = raw.assistantChoice;
  if (
    isObject(c) &&
    typeof c.model === 'string' &&
    /^(auto|[a-z]+(-[a-z0-9.]+)+)$/.test(c.model) &&
    EFFORT_LEVELS.includes(c.effort as EffortLevel)
  )
    out.assistantChoice = { model: c.model, effort: c.effort as EffortLevel };
  const d = raw.extensionCardDismissedAt;
  if (typeof d === 'string' && ISO_RE.test(d)) out.extensionCardDismissedAt = d;
  return out;
}

/** Préférences à enregistrer dans le profil (objet JSON, clés absentes omises). */
export function prefsJson(p: ProfilePrefs): { [key: string]: Json | undefined } {
  return {
    ...(p.assistantWidth !== undefined ? { assistantWidth: p.assistantWidth } : {}),
    ...(p.assistantChoice
      ? { assistantChoice: { model: p.assistantChoice.model, effort: p.assistantChoice.effort } }
      : {}),
    ...(p.extensionCardDismissedAt ? { extensionCardDismissedAt: p.extensionCardDismissedAt } : {}),
  };
}
