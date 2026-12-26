import { Droplet, Grid3x3, Info, Square, SquareDashed, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BlurPanel } from './BlurPanel';
import { ignoredEntries, restoreDetection, typeKey } from '../detections';
import { IgnoredDetections } from '../IgnoredDetections';
import { ImportedCheck, ImportedNote } from '../ImportedCheck';
import { asMasks, type Selection, type StepRow } from '../types';
import type { DemoEditor } from '../useDemoEditor';

const STYLE_ICON = { blur: Droplet, pixels: Grid3x3, solid: Square } as const;

/**
 * r087 (retours éditeur du 16/12) : « Flou ou masque », un panneau d'outil comme les autres. L'étape reste au
 * canevas, où l'on trace les zones ; ici la liste des zones de l'étape, les réglages de la zone choisie
 * (BlurPanel) et la note. Chaque zone est enregistrée tout de suite : Ctrl + Z ou l'historique annulent.
 */
export function BlurToolPanel({
  editor,
  step,
  readOnly,
  selection,
  setSelection,
  names,
}: {
  editor: DemoEditor;
  step: StepRow;
  readOnly: boolean;
  selection: Selection;
  setSelection: (s: Selection) => void;
  /** Nom des membres, par identifiant. */
  names: Record<string, string>;
}) {
  const { t } = useTranslation();
  const masks = asMasks(step.blurs);
  const sel = selection.kind === 'blur' && masks[selection.index] ? selection.index : -1;
  const styleName = (i: number) => t(`editor.blur.${masks[i]?.style ?? 'blur'}`);
  return (
    <div className="flo">
      <ImportedNote step={step} />
      <div className="flo-sec">
        <p className="flo-help">
          <SquareDashed aria-hidden="true" />
          <span>{t('editor.blurTool.help')}</span>
        </p>
      </div>
      <section className="flo-sec" aria-labelledby="flo-zones">
        <h3 className="flo-h" id="flo-zones">
          {t('editor.blurTool.zones')} <span className="flo-n">{masks.length}</span>
        </h3>
        {masks.length === 0 && <p className="flo-none">{t('editor.blurTool.none')}</p>}
        <ul className="flo-list">
          {masks.map((m, i) => {
            const Icon = STYLE_ICON[m.style ?? 'blur'];
            return (
              <li key={i} className={`flo-row${i === sel ? ' is-sel' : ''}`}>
                <button
                  type="button"
                  className="flo-pick"
                  aria-pressed={i === sel}
                  onClick={() => setSelection({ kind: 'blur', index: i })}
                >
                  <Icon aria-hidden="true" />
                  <span className="flo-t">
                    {t('editor.blurN', { n: i + 1 })} <span className="flo-m">· {styleName(i)}</span>
                  </span>
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm flo-del"
                    aria-label={t('editor.blurTool.remove', { n: i + 1 })}
                    data-tip={t('editor.blurTool.remove', { n: i + 1 })}
                    onClick={() => {
                      editor.updateStep(step.id, {
                        blurs: masks.filter((_, k) => k !== i) as unknown as StepRow['blurs'],
                      });
                      setSelection({ kind: 'step' });
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <IgnoredDetections
        readOnly={readOnly}
        items={ignoredEntries(step).map((d) => ({
          key: String(d.index),
          label: t(`editor.detect.${typeKey(d.type)}`),
          restore: () =>
            editor.batch(() =>
              editor.updateStep(step.id, {
                element_meta: restoreDetection(step, d.index) as StepRow['element_meta'],
              }),
            ),
        }))}
      />
      {sel >= 0 && (
        <div className="flo-sec flo-zone">
          <BlurPanel editor={editor} step={step} index={sel} readOnly={readOnly} />
        </div>
      )}
      <div className="flo-sec">
        <div className="flo-note">
          <Info aria-hidden="true" />
          <span>
            {t(sel >= 0 && masks[sel]?.style === 'solid' ? 'editor.blur.burnInfo' : 'editor.blur.info')}
          </span>
        </div>
      </div>
      <ImportedCheck editor={editor} step={step} names={names} readOnly={readOnly} />
      {!readOnly && <p className="flo-foot">{t('editor.blurTool.foot')}</p>}
    </div>
  );
}
