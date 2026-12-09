/**
 * AGENT-01 · replace_capture : l'avant et l'après dans la carte (spec agent-01-outils-reportes.md §2). Deux vignettes de
 * 120 px côte à côte, flèche entre les deux, le nom et la date de l'image de la médiathèque sous l'après. La note
 * attention, elle, est toujours visible : elle compte ce qui peut ne plus correspondre (bulles, flous, zoom gardés).
 */
import { useTranslation } from 'react-i18next';
import { ArrowRight, TriangleAlert } from 'lucide-react';
import { mediaUrl } from '../components/media/MediaLibrary';
import { formatDate } from '../lib/format';
import type { Edit } from './agentEdits';

type Capture = NonNullable<Edit['capture']>;

export function AgentCaptureSwap({
  capture,
  step,
  imageOf,
}: {
  capture: Capture;
  step: number;
  imageOf: (path: string) => string | undefined;
}) {
  const { t } = useTranslation();
  const before = capture.before ? imageOf(capture.before) : undefined;
  const after = capture.after ? imageOf(capture.after) : mediaUrl(capture.media.path);
  return (
    <div className="ai-cap">
      <figure className="ai-cap__img">
        {before && <img src={before} alt={t('agent.cap.before', { n: step })} />}
      </figure>
      <ArrowRight className="ai-cap__arrow" aria-hidden="true" />
      <figure className="ai-cap__img">
        {after && <img src={after} alt={t('agent.cap.after', { n: step })} />}
        <figcaption>
          {t('agent.cap.file', {
            name: capture.media.name,
            // Date d'un seul tenant (« 3 déc. 2026 »), jamais coupée en fin de ligne
            date: formatDate(capture.media.at).replace(/ /g, '\u00a0'),
          })}
        </figcaption>
      </figure>
    </div>
  );
}

/** « 2 bulles et 1 zone floutée ne correspondent peut-être plus à la nouvelle image. Vérifiez l’étape 3. » */
export function AgentCaptureNote({ capture, step }: { capture: Capture; step: number }) {
  const { t } = useTranslation();
  const m = capture.mismatch;
  if (!m) return null;
  const parts = [
    ...(m.bubbles ? [t('agent.cap.bubbles', { count: m.bubbles })] : []),
    ...(m.blurs ? [t('agent.cap.blurs', { count: m.blurs })] : []),
    ...(m.zoom ? [t('agent.cap.zoom')] : []),
  ];
  if (!parts.length) return null;
  const last = parts.pop() ?? '';
  const what = parts.length ? `${parts.join(', ')} ${t('agent.cap.and')} ${last}` : last;
  // Accord : « 1 bulle ne correspond », « 2 bulles ne correspondent », « le zoom ne correspond »
  const many = parts.length > 0 || m.bubbles > 1 || m.blurs > 1;
  return (
    <p className="ai-ag-act__warn" role="note">
      <TriangleAlert aria-hidden="true" />
      <span>
        {t('agent.cap.mismatch', {
          count: many ? 2 : 1,
          what: what.charAt(0).toUpperCase() + what.slice(1),
          n: step,
        })}
      </span>
    </p>
  );
}
