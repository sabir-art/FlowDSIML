import { Switch } from '@flowdsiml/ui';
import { Layers } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MaskFields } from './MaskFields';
import type { DemoEditor } from '../useDemoEditor';
import { asMasks, type MaskRect, type StepRow } from '../types';

/**
 * EDT-07 + L12-01 : panneau de la zone sélectionnée. Flou, Pixels ou Aplat (couleur pleine, texte
 * facultatif) ; « Appliquer à » copie la zone sur toutes les étapes à la même position (une seule
 * annulation). Le masque est incrusté dans l'image à la publication.
 */
export function BlurPanel({
  editor,
  step,
  index,
  readOnly,
}: {
  editor: DemoEditor;
  step: StepRow;
  index: number;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const masks = asMasks(step.blurs);
  const m = masks[index];
  const url = step.image_path ? editor.imageUrls[step.image_path] : undefined;

  if (!m) return null;
  const grouped =
    !!m.group &&
    editor.steps.some((s) => s.id !== step.id && asMasks(s.blurs).some((x) => x.group === m.group));

  /** Modifie la zone ; si elle est copiée sur toutes les étapes, ses copies suivent (une annulation). */
  const patch = (p: Partial<MaskRect>) =>
    editor.batch(() => {
      for (const s of editor.steps) {
        const list = asMasks(s.blurs);
        const isThis = s.id === step.id;
        if (!isThis && !(m.group && list.some((x) => x.group === m.group))) continue;
        const next = list.map((x, i) =>
          (isThis && i === index) || (!isThis && m.group && x.group === m.group) ? { ...x, ...p } : x,
        );
        editor.updateStep(s.id, { blurs: next });
      }
    });

  const setScope = (all: boolean) =>
    editor.batch(() => {
      if (all) {
        const group = m.group ?? `g${Date.now().toString(36)}`;
        const copy: MaskRect = { ...m, group };
        editor.updateStep(step.id, { blurs: masks.map((x, i) => (i === index ? copy : x)) });
        for (const s of editor.steps) {
          if (s.id === step.id || s.kind !== 'image') continue;
          const list = asMasks(s.blurs);
          if (!list.some((x) => x.group === group)) editor.updateStep(s.id, { blurs: [...list, copy] });
        }
      } else if (m.group) {
        for (const s of editor.steps) {
          if (s.id === step.id) continue;
          const list = asMasks(s.blurs);
          if (list.some((x) => x.group === m.group))
            editor.updateStep(s.id, { blurs: list.filter((x) => x.group !== m.group) });
        }
        editor.updateStep(step.id, {
          blurs: masks.map((x, i) => (i === index ? { ...x, group: undefined } : x)),
        });
      }
    });

  return (
    <MaskFields
      mask={m}
      n={index + 1}
      url={url}
      readOnly={readOnly}
      patch={patch}
      scopeNote={grouped ? t('editor.blur.allStepsShort') : undefined}
      scope={
        <div className="blur-all">
          <Switch
            label={
              <>
                <Layers aria-hidden="true" />
                {t('editor.blur.allSteps')}
              </>
            }
            checked={grouped}
            disabled={readOnly}
            onChange={(e) => setScope(e.target.checked)}
          />
        </div>
      }
    />
  );
}
