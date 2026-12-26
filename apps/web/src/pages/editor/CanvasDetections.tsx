import { useTranslation } from 'react-i18next';
import { Droplet } from 'lucide-react';
import { MASK_INTENSITY } from '@flowdsiml/manifest';
import { useToast } from '../../components/Toast';
import { DetectMark, LABELS_SHOWN, focusNextMark } from './DetectMark';
import { ignoreDetection, openDetections, zoneOver, type Detection } from './detections';
import type { DemoEditor } from './useDemoEditor';
import { asMasks, type StepRow } from './types';

const TYPES = ['name', 'nir', 'phone', 'email', 'address', 'birthdate', 'iban', 'identifier'];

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
  const keepFocus = () =>
    focusNextMark(() => {
      const zones = document.querySelectorAll<HTMLElement>('.canvas-blur');
      return zones[zones.length - 1];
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
  const pct = (v: number) => `${v * 100}%`;
  return list.map((d) => {
    const { x, y, w, h } = d.rect;
    return (
      <DetectMark
        key={d.index}
        box={{ left: pct(x), top: pct(y), width: pct(w), height: pct(h) }}
        side={{ above: y + h > 0.88, end: x + w / 2 > 0.6 }}
        quiet={list.length > LABELS_SHOWN}
        type={nameOf(d.type)}
        main={{ Icon: Droplet, label: t('editor.detect.blur') }}
        readOnly={readOnly}
        onMain={() => blur(d)}
        onIgnore={() => ignore(d)}
      />
    );
  });
}
