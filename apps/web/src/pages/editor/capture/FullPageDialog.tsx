import { useTranslation } from 'react-i18next';
import { ScrollText } from 'lucide-react';
import { Button, Modal } from '@flowdsiml/ui';
import { fullPageFrame } from '../../../lib/publishMasks';
import { MaskPreview } from '../MaskPreview';
import { asMasks, asStepOptions, type StepRow } from '../types';

/**
 * Page entière d'une étape avec défilement, telle que le visiteur la verra, flous de l'étape compris (spec
 * bandeau-republier-recadrage §6). Ouverte depuis le panneau Étape et la fenêtre Publier. `step` null : fermée.
 */
export function FullPageDialog({
  step,
  n,
  urls,
  onClose,
}: {
  step: StepRow | null;
  /** Numéro de l'étape. */
  n: number;
  urls: Record<string, string>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const fp = step ? asStepOptions(step.options).fullPage : null;
  const url = fp?.path ? urls[fp.path] : undefined;
  const frame = fullPageFrame(fp);
  const masks =
    step && frame
      ? asMasks(step.blurs).map((b) => ({
          ...b,
          x: frame.x + b.x * frame.w,
          y: frame.y + b.y * frame.h,
          w: b.w * frame.w,
          h: b.h * frame.h,
        }))
      : [];
  return (
    <Modal
      open={!!step}
      size="lg"
      icon={<ScrollText />}
      title={t('editor.capture.fullPageTitle')}
      subtitle={t('editor.capture.fullPageSub', { n })}
      closeLabel={t('common.close')}
      onClose={onClose}
      footer={<Button onClick={onClose}>{t('common.close')}</Button>}
    >
      {url && fp ? (
        // Atteignable au clavier : les flèches font défiler la page
        <div
          className="cap-page"
          role="region"
          aria-label={t('editor.capture.fullPageAlt', { n })}
          tabIndex={0}
        >
          <div className="cap-page__img">
            <img src={url} width={fp.width} height={fp.height} alt={t('editor.capture.fullPageAlt', { n })} />
            {masks.length > 0 && <MaskPreview url={url} masks={masks} />}
          </div>
        </div>
      ) : (
        <p className="help">{t('editor.capture.fullPageMissing')}</p>
      )}
    </Modal>
  );
}
