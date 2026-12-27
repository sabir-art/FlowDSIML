import { isHidden } from './hiddenSteps';
import { firstMissingRule } from './rules';
import { firstInvalid } from './quizValidation';
import { asAnswers, asSettings, asStepOptions, beforeAfterComplete, type StepRow } from './types';
import type { DemoEditor } from './useDemoEditor';

/**
 * Contrôles bloquants de la publication, dans l'ordre du bouton « Publier » : le premier trouvé arrête la publication.
 * Fonction pure, partagée par le bouton et par l'agent (`check_demo`) : clé i18n, valeurs, index de l'étape à revoir.
 * Testé par publishBlocker.test.ts.
 */
export interface Blocker {
  key: string;
  params: Record<string, number>;
  /** Index (base 0) de l'étape à revoir, s'il y en a une. */
  step?: number;
}

export function publishBlocker(
  ed: Pick<DemoEditor, 'steps' | 'questions'> & { demo: { settings: unknown } | null },
): Blocker | null {
  const steps: StepRow[] = ed.steps;
  // P2-3 : une étape masquée n'est pas publiée, même incomplète elle ne bloque pas
  const find = (bad: (s: StepRow) => boolean) => steps.findIndex((s) => !isHidden(s) && bad(s));
  if (steps.length && steps.every(isHidden)) return { key: 'editor.hiddenStep.allHidden', params: {} };
  // F2 : une question du quiz incomplète
  const mode = asSettings(ed.demo?.settings).quiz?.mode === 'survey' ? 'survey' : 'quiz';
  const bad = firstInvalid(
    ed.questions.map((q) => ({ prompt: q.prompt, answers: asAnswers(q.answers), type: q.type })),
    mode,
  );
  if (bad) return { key: 'errors.quizInvalid', params: { n: bad } };
  // L17 : une étape Avant / Après doit avoir ses deux captures
  const incomplete = find((s) => !beforeAfterComplete(s));
  if (incomplete >= 0)
    return { key: 'editor.ba.incomplete', params: { n: incomplete + 1 }, step: incomplete };
  // L26-04 : étapes « À capturer » d'un modèle
  const toCapture = steps.filter((s) => !isHidden(s) && s.to_capture && !s.image_path).length;
  if (toCapture > 0)
    return {
      key: 'templates.toCaptureLeft',
      params: { count: toCapture },
      step: find((s) => !!s.to_capture && !s.image_path),
    };
  // L28 035 : une voix off doit avoir sa transcription (sous-titres)
  const noTranscript = find((s) => !!s.voice_path && !s.voice_transcript?.trim());
  if (noTranscript >= 0)
    return { key: 'editor.voice.publishMissing', params: { n: noTranscript + 1 }, step: noTranscript };
  // F7 : une étape vidéo doit avoir son fichier
  const noVideo = find((s) => s.kind === 'video' && (!s.video_path || !s.video_duration_ms));
  if (noVideo >= 0) return { key: 'errors.videoMissing', params: { n: noVideo + 1 }, step: noVideo };
  // A8 : une étape HTML doit avoir sa page
  const noHtml = find((s) => s.kind === 'html' && !s.html_path);
  if (noHtml >= 0) return { key: 'errors.htmlMissing', params: { n: noHtml + 1 }, step: noHtml };
  // L25-10 : une règle de suite sans destination
  const noDest = firstMissingRule(steps.map((s) => asStepOptions(isHidden(s) ? {} : s.options)));
  if (noDest >= 0) return { key: 'editor.rules.publishMissing', params: { n: noDest + 1 }, step: noDest };
  return null;
}
