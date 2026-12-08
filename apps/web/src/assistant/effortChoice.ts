import {
  EFFORT_LEVELS,
  type AiModelChoice,
  type AssistantModel,
  type EffortCap,
  type EffortLevel,
} from '../lib/ai';

/**
 * AGENT-01 §4.3 : choix « Modèle et effort » de l'assistant. Logique pure (testée par effortChoice.test.ts) :
 * état d'un niveau dans le menu, choix ramené à ce qui est permis, mémoire par personne.
 */

/** Choix de la personne : modèle (« auto » par défaut) et niveau d'effort (Équilibré par défaut). */
export interface AssistantChoice {
  model: AiModelChoice;
  effort: EffortLevel;
}

export const DEFAULT_CHOICE: AssistantChoice = { model: 'auto', effort: 'balanced' };

/**
 * État d'un niveau dans le menu : permis, ou désactivé avec son motif. Au-dessus du plafond : motif du plafond
 * (« plan » ou « workspace ») ; niveau que le modèle choisi ne prend pas : « model ».
 */
export type LevelState = 'ok' | 'plan' | 'workspace' | 'model';

const rank = (l: EffortLevel) => EFFORT_LEVELS.indexOf(l);

export function levelState(
  level: EffortLevel,
  cap: EffortCap,
  model: AiModelChoice,
  models: Pick<AssistantModel, 'id' | 'levels'>[],
): LevelState {
  if (rank(level) > rank(cap.cap)) return cap.by ?? 'plan';
  if (model === 'auto') return 'ok';
  const levels = models.find((m) => m.id === model)?.levels;
  return !levels || levels.includes(level) ? 'ok' : 'model';
}

/**
 * Choix ramené à ce qui est permis : un modèle retiré du menu revient à Auto ; un niveau non permis devient le
 * plus haut niveau permis en dessous (Haiku choisi : Rapide ; plafond baissé : le plafond).
 */
export function fitChoice(
  choice: AssistantChoice,
  cap: EffortCap,
  models: Pick<AssistantModel, 'id' | 'levels'>[],
): AssistantChoice {
  const model = choice.model === 'auto' || models.some((m) => m.id === choice.model) ? choice.model : 'auto';
  if (levelState(choice.effort, cap, model, models) === 'ok') return { model, effort: choice.effort };
  const below = [...EFFORT_LEVELS]
    .slice(0, rank(choice.effort))
    .reverse()
    .find((l) => levelState(l, cap, model, models) === 'ok');
  const any = EFFORT_LEVELS.find((l) => levelState(l, cap, model, models) === 'ok');
  return { model, effort: below ?? any ?? 'fast' };
}

/** Mémoire par personne (ce navigateur), comme la largeur des colonnes. */
const KEY = 'fd.assistant.choice';

export function readChoice(raw: string | null): AssistantChoice {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<AssistantChoice> | null;
    return {
      model: typeof v?.model === 'string' && v.model ? v.model : DEFAULT_CHOICE.model,
      effort: EFFORT_LEVELS.includes(v?.effort as EffortLevel)
        ? (v!.effort as EffortLevel)
        : DEFAULT_CHOICE.effort,
    };
  } catch {
    return DEFAULT_CHOICE;
  }
}

export function loadChoice(): AssistantChoice {
  try {
    return readChoice(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_CHOICE;
  }
}

export function saveChoice(c: AssistantChoice) {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    /* stockage indisponible : le choix vaut pour cette session */
  }
}
