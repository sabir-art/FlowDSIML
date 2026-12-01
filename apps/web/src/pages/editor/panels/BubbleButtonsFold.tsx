import { Layers } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StepOptions } from '@flowdsiml/manifest';
import { ApplyStyleDialog } from '../ApplyStyleDialog';
import type { DemoEditor } from '../useDemoEditor';
import { asStepOptions, type HotspotRow, type StepRow } from '../types';
import { Fold, Help, Row } from '../../../components/inspector/Inspector';

/**
 * Recette INSPECTOR-01 v1.1 du 01/12 : « Boutons de la bulle », section repliée du panneau Étape, entre Bulle et
 * Étape, fermée par défaut (résumé « Précédent · Suivant »). Libellés Précédent et Suivant (L12-05), Afficher
 * « Précédent » (retours du 24/11 §2), appliquer à toutes les étapes, copier ce style (L12-03).
 */
export function BubbleButtonsFold({
  editor,
  step,
  hotspot,
  readOnly,
}: {
  editor: DemoEditor;
  step: StepRow;
  hotspot: HotspotRow;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const [applying, setApplying] = useState(false);
  const [prevAll, setPrevAll] = useState(false);
  const opts = asStepOptions(step.options);
  const isLast = editor.steps[editor.steps.length - 1]?.id === step.id;
  const isFirst = editor.steps[0]?.id === step.id;
  const setOpts = (patch: Partial<StepOptions>) =>
    editor.updateStep(step.id, { options: { ...opts, ...patch } as unknown as StepRow['options'] });
  const prev = opts.prevLabel || t('editor.hs.prev');
  const next = opts.buttonLabel || (isLast ? t('editor.hs.finish') : t('editor.hs.next'));
  return (
    <Fold title={t('editor.bubble.buttonsFold')} summary={`${prev} · ${next}`}>
      {/* L12-05 : libellés de la bulle (vides = ceux du thème) et bouton « Précédent » facultatif */}
      <Row label={t('editor.hs.prev')} htmlFor="hs-prev" help={t('editor.hs.labelsHelp')}>
        <input
          id="hs-prev"
          className="input"
          maxLength={24}
          disabled={readOnly}
          value={opts.prevLabel}
          placeholder={t('editor.hs.prev')}
          aria-describedby="hs-prev-c"
          onChange={(e) => setOpts({ prevLabel: e.target.value })}
        />
        <span className="sr-only" id="hs-prev-c">
          {opts.prevLabel.length} / 24
        </span>
      </Row>
      <Row label={t('editor.hs.next')} htmlFor="hs-next">
        <input
          id="hs-next"
          className="input"
          maxLength={24}
          disabled={readOnly}
          value={opts.buttonLabel}
          placeholder={isLast ? t('editor.hs.finish') : t('editor.hs.next')}
          aria-describedby="hs-next-c"
          onChange={(e) => setOpts({ buttonLabel: e.target.value })}
        />
        <span className="sr-only" id="hs-next-c">
          {opts.buttonLabel.length} / 24
        </span>
      </Row>
      {/* Retours client du 24/11 §2 : l'option vaut pour l'étape, et rien ne précède l'étape 1.
              L'interrupteur y reste visible, désactivé, avec la raison. */}
      <div className="setting hs-showprev">
        <span className="hs-showprev__text">
          <span className="t-label" id="hs-showprev">
            {t('editor.hs.showPrev')}
          </span>
          <Help text={isFirst ? t('editor.hs.showPrevFirst') : t('editor.hs.showPrevHelp')} />
          <span className="sr-only" id="hs-showprev-h">
            {isFirst ? t('editor.hs.showPrevFirst') : t('editor.hs.showPrevHelp')}
          </span>
        </span>
        <span className={`switch${isFirst ? ' is-off' : ''}`}>
          <input
            type="checkbox"
            aria-labelledby="hs-showprev"
            aria-describedby="hs-showprev-h"
            aria-disabled={isFirst || undefined}
            checked={opts.showPrev && !isFirst}
            disabled={readOnly}
            onChange={(e) => !isFirst && setOpts({ showPrev: e.target.checked })}
          />
          <span />
        </span>
      </div>
      {!readOnly && step && editor.steps.length > 1 && (
        <div className="insp-acts">
          <button type="button" className="btn btn-sm line" onClick={() => setPrevAll(true)}>
            {t('editor.hs.showPrevAll')}
          </button>
          <button type="button" className="btn btn-sm line" onClick={() => setApplying(true)}>
            <Layers aria-hidden="true" />
            {t('editor.applyStyle.open')}
          </button>
        </div>
      )}
      {prevAll && step && (
        <ApplyStyleDialog
          editor={editor}
          step={step}
          index={editor.steps.indexOf(step)}
          hotspot={hotspot}
          only="showPrev"
          onClose={() => setPrevAll(false)}
        />
      )}
      {applying && step && (
        <ApplyStyleDialog
          editor={editor}
          step={step}
          index={editor.steps.indexOf(step)}
          hotspot={hotspot}
          onClose={() => setApplying(false)}
        />
      )}
    </Fold>
  );
}
