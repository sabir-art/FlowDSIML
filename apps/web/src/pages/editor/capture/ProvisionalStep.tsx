/**
 * r013 (spec capture-en-direct §2) : étape encore dans le navigateur, affichée dans l'éditeur. Le canevas montre l'image de
 * l'extension, déjà floutée ; une phrase remplace le panneau. Aucun outil.
 */
import { useTranslation } from 'react-i18next';
import { LiveBadge, LiveStage } from '../../../components/capture/LiveParts';
import type { Live, LiveStep } from '../../../lib/liveCapture';
import type { CaptureMore } from './CaptureMore';

export function ProvisionalStep({
  capture,
  live,
  step,
}: {
  capture: CaptureMore;
  live: Live;
  step: LiveStep;
}) {
  const { t } = useTranslation();
  const i = live.steps.indexOf(step);
  const n = capture.at + 2 + i;
  const page = live.mode === 'html' || live.mode === 'sandbox';
  return (
    <>
      <section className="cap-live" aria-label={t('editor.canvas')}>
        <LiveStage
          live={live}
          step={step}
          n={n}
          thumb={capture.thumbs[step.id]}
          note={t(page ? 'live.stagePage' : 'live.stageNote', { n })}
        />
      </section>
      <aside className="cap-live-note" aria-label={t('live.step', { n })}>
        <b>{t('live.step', { n })}</b>
        <LiveBadge sent={i < live.done} />
        <p>{t('live.inspector')}</p>
      </aside>
    </>
  );
}
