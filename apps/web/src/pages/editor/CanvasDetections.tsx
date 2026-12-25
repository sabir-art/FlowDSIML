import { useTranslation } from 'react-i18next';
import { Droplet, EyeOff } from 'lucide-react';
import { MASK_INTENSITY } from '@flowdsiml/manifest';
import { useToast } from '../../components/Toast';
import { ignoreDetection, openDetections, zoneOver, type Detection } from './detections';
import type { DemoEditor } from './useDemoEditor';
import { asMasks, type StepRow } from './types';

const TYPES = ['name', 'nir', 'phone', 'email', 'address', 'birthdate', 'iban', 'identifier'];
/** Au-delà, les étiquettes se couvriraient : elles s'ouvrent au survol ou au focus, le contour reste. */
const LABELS_SHOWN = 3;

/**
 * ED-01 : données personnelles repérées à la capture et encore lisibles, sur le canevas. Contour pointillé et étiquette
 * « Adresse e-mail · Flouter », avec « Ignorer ». Les deux s'annulent avec Ctrl Z.
 */
export function CanvasDetections({
  editor,
  step,
  readOnly,
  onDone,
}: {
  editor: DemoEditor;
  step: StepRow;
  readOnly: boolean;
  /** Dit aux lecteurs d'écran ce qui vient de se passer. */
  onDone: (text: string) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const list = openDetections(step).filter((d): d is Detection & { rect: NonNullable<Detection['rect']> } =>
    Boolean(d.rect),
  );
  if (!list.length) return null;
  const nameOf = (type: string) => t(`editor.detect.type_${TYPES.includes(type) ? type : 'zone'}`);
  /** L'étiquette disparaît avec son bouton : le focus va à la suivante, sinon à la zone posée ou au panneau. */
  const keepFocus = () =>
    requestAnimationFrame(() => {
      const zones = document.querySelectorAll<HTMLElement>('.canvas-blur');
      (
        document.querySelector<HTMLElement>('.canvas-detect__blur') ??
        zones[zones.length - 1] ??
        document.getElementById('ed-tool-title')
      )?.focus({ preventScroll: true });
    });
  const blur = (d: (typeof list)[number]) => {
    const zone = { ...zoneOver(d.rect), intensity: MASK_INTENSITY.initial };
    editor.batch(() => editor.updateStep(step.id, { blurs: [...asMasks(step.blurs), zone] }));
    onDone(t('editor.detect.blurred', { type: nameOf(d.type) }));
    keepFocus();
  };
  const ignore = (d: (typeof list)[number]) => {
    editor.batch(() =>
      editor.updateStep(step.id, { element_meta: ignoreDetection(step, d.index) as StepRow['element_meta'] }),
    );
    toast(t('editor.detect.ignored', { type: nameOf(d.type) }));
    keepFocus();
  };
  return (
    <>
      {list.map((d) => {
        const { x, y, w, h } = d.rect;
        const side = [y + h > 0.88 ? 'is-above' : '', x + w / 2 > 0.6 ? 'is-end' : '']
          .filter(Boolean)
          .join(' ');
        return (
          <div
            key={d.index}
            className={`canvas-detect ${side}${list.length > LABELS_SHOWN ? ' is-quiet' : ''}`}
            style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }}
          >
            <span
              className="canvas-detect__label"
              role="group"
              aria-label={t('editor.detect.group', { type: nameOf(d.type) })}
              // Ni zone tracée ni sélection de l'étape sous l'étiquette
              onPointerDown={(e) => e.stopPropagation()}
            >
              <span>{nameOf(d.type)}</span>
              {!readOnly && (
                <>
                  <button type="button" className="canvas-detect__blur" onClick={() => blur(d)}>
                    <Droplet aria-hidden="true" />
                    {t('editor.detect.blur')}
                  </button>
                  <button type="button" onClick={() => ignore(d)}>
                    <EyeOff aria-hidden="true" />
                    {t('editor.detect.ignore')}
                  </button>
                </>
              )}
            </span>
          </div>
        );
      })}
    </>
  );
}
