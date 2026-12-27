import { useState } from 'react';
import { Play, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { maxScroll } from '@flowdsiml/player-core';
import type { StepAnimation } from '@flowdsiml/manifest';
import type { DemoEditor } from '../useDemoEditor';
import { asStepOptions, type StepRow } from '../types';
import type { CatalogItem } from '../../../lib/varCatalog';
import { VarTextField } from '../vars/VarTextField';
import { showsFullPage } from '../../../lib/publishMasks';
import { defaultAnimation, typedPii } from './animation';
import { FullPageDialog } from './FullPageDialog';
import { intlLocale } from '@flowdsiml/core';

/** Demande au canevas de rejouer l'animation de l'étape (« Prévisualiser l'animation »). */
export const previewAnimation = (stepId: string) =>
  window.dispatchEvent(new CustomEvent('fd:anim-preview', { detail: stepId }));
/** Demande à l'éditeur l'outil « Choisir un champ » (clic sur le canevas). */
export const pickField = () => window.dispatchEvent(new CustomEvent('fd:pick-field'));

const SPEEDS = ['slow', 'normal', 'fast'] as const;
const DURATIONS = [0.6, 1.2, 2] as const;

/** L25-04/05 : section « Animation de l'étape » (Aucune, Saisie, Défilement). */
export function AnimationFields({
  editor,
  step,
  catalog,
  readOnly,
  row = false,
}: {
  editor: DemoEditor;
  step: StepRow;
  catalog: CatalogItem[];
  readOnly: boolean;
  /** INSPECTOR-01 v1.1 : ligne « Animation » de la section Étape (libellés courts, aides en infobulle). */
  row?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const opts = asStepOptions(step.options);
  const anim = opts.animation;
  const fp = opts.fullPage ?? null;
  const raw = (step.options ?? {}) as Record<string, unknown>;
  const write = (a: StepAnimation | undefined) => {
    const next = { ...raw };
    if (a) next.animation = a;
    else delete next.animation;
    editor.updateStep(step.id, { options: next as unknown as StepRow['options'] });
  };
  const patch = (p: Partial<StepAnimation>) => anim && write({ ...anim, ...p } as StepAnimation);
  const type = anim?.type ?? 'none';
  const pii = anim?.type === 'typing' ? typedPii(anim.text) : [];
  /** Spec bandeau-republier-recadrage §6 : le visiteur verra toute la page (pas sur une capture recadrée). */
  const wholePage = !!fp && showsFullPage(raw);
  const [seeing, setSeeing] = useState(false);
  const nf = (n: number) => n.toLocaleString(intlLocale(i18n.language));

  const seg = (
    <div
      className="segmented"
      role="radiogroup"
      aria-label={row ? t('editor.stepSec.animation') : t('editor.capture.anim')}
    >
      {(['none', 'typing', 'scroll'] as const).map((k) => {
        const off = k === 'scroll' && !fp;
        return (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={type === k}
            disabled={readOnly || off}
            aria-describedby={
              off ? 'cap-anim-recap' : k === 'scroll' && wholePage ? 'cap-anim-page' : undefined
            }
            data-tip={row && off ? t('editor.capture.scrollRecapture') : undefined}
            // Libellé court « Défil. » à l'écran, nom complet pour le lecteur d'écran
            aria-label={row && k === 'scroll' ? t('editor.capture.anim_scroll') : undefined}
            onClick={() => write(k === 'none' ? undefined : defaultAnimation(k, step.element_meta, fp))}
          >
            {row && k === 'scroll' ? t('editor.stepSec.anim_scrollShort') : t(`editor.capture.anim_${k}`)}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className={row ? 'cap-anim cap-anim--row' : 'sec cap-anim'}>
      {row ? (
        <div className="field">
          <span className="label">{t('editor.stepSec.animation')}</span>
          {seg}
          {!fp && (
            <span className="sr-only" id="cap-anim-recap">
              {t('editor.capture.scrollRecapture')}
            </span>
          )}
        </div>
      ) : (
        <>
          <div className="sec-title">{t('editor.capture.anim')}</div>
          {seg}
          <p className="help">{t('editor.capture.animHelp')}</p>
          {!fp && (
            <p className="help" id="cap-anim-recap">
              {t('editor.capture.scrollRecapture')}
            </p>
          )}
        </>
      )}

      {wholePage && (
        <>
          <p className="cap-page-warn" id="cap-anim-page">
            <TriangleAlert aria-hidden="true" />
            <span>
              {t('editor.capture.scrollWarn')}{' '}
              <button type="button" className="mk-link-inline" onClick={() => setSeeing(true)}>
                {t(readOnly ? 'editor.capture.fullPage' : 'editor.capture.fullPageMask')}
              </button>
            </span>
          </p>
          <FullPageDialog
            editor={editor}
            step={seeing ? step : null}
            n={editor.steps.indexOf(step) + 1}
            readOnly={readOnly}
            onClose={() => setSeeing(false)}
          />
        </>
      )}

      {anim?.type === 'typing' && (
        <>
          <div className="st-bubble__fields cap-typed-field">
            {/* Même contrôle que les autres textes (Z2-04) : « + Variable » et pastilles, jamais la clé */}
            <VarTextField
              singleLine
              id="cap-typed"
              label={t('editor.capture.typed')}
              maxLength={200}
              catalog={catalog}
              canManage={!readOnly}
              disabled={readOnly}
              describedBy="cap-typed-h"
              invalid={pii.length > 0}
              value={anim.text}
              onChange={(text) => patch({ text })}
            />
            <span className="help" id="cap-typed-h">
              {t('editor.capture.typedHelp')}
            </span>
            {pii.length > 0 && (
              // Vérification des données (F1 §1) : signalée comme sur une capture
              <div className="alert alert-warning cap-pii" role="alert">
                <TriangleAlert aria-hidden="true" />
                <span>
                  {t('editor.capture.typedPii', {
                    types: pii.map((p) => t(`editor.capture.pii_${p}`)).join(', '),
                  })}
                </span>
              </div>
            )}
          </div>
          <div className="field field--full cap-field">
            <span className="help">
              {anim.field
                ? anim.fieldLabel
                  ? t('editor.capture.fieldFound', { label: anim.fieldLabel })
                  : t('editor.capture.fieldChosen')
                : t('editor.capture.fieldNone')}
            </span>
            {!readOnly && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={pickField}>
                {anim.field ? t('editor.capture.fieldOther') : t('editor.capture.fieldPick')}
              </button>
            )}
          </div>
          <span className="t-label" id="cap-speed">
            {t('editor.capture.speed')}
          </span>
          <div className="segmented" role="radiogroup" aria-labelledby="cap-speed">
            {SPEEDS.map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={anim.speed === v}
                disabled={readOnly}
                onClick={() => patch({ speed: v })}
              >
                {t(`editor.capture.speed_${v}`)}
              </button>
            ))}
          </div>
        </>
      )}

      {anim?.type === 'scroll' && fp && (
        <>
          <span className="t-label" id="cap-dir">
            {t('editor.capture.direction')}
          </span>
          <div className="segmented" role="radiogroup" aria-labelledby="cap-dir">
            {(['down', 'up'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={anim.direction === v}
                disabled={readOnly || maxScroll(fp, v) === 0}
                onClick={() =>
                  patch({
                    direction: v,
                    distance: Math.min(anim.distance, maxScroll(fp, v)) || maxScroll(fp, v),
                  })
                }
              >
                {t(`editor.capture.dir_${v}`)}
              </button>
            ))}
          </div>
          <div className="field">
            <label className="t-label" htmlFor="cap-dist">
              {t('editor.capture.distance')}
            </label>
            <input
              id="cap-dist"
              className="input input-sm num"
              type="number"
              min={0}
              max={maxScroll(fp, anim.direction)}
              value={Math.round(anim.distance)}
              disabled={readOnly}
              aria-describedby="cap-dist-h"
              onChange={(e) =>
                patch({
                  distance: Math.min(maxScroll(fp, anim.direction), Math.max(0, Number(e.target.value) || 0)),
                })
              }
            />
            <span className="help" id="cap-dist-h">
              {t('editor.capture.distanceHelp', { max: nf(maxScroll(fp, anim.direction)) })}
            </span>
          </div>
          <span className="t-label" id="cap-dur">
            {t('editor.capture.duration')}
          </span>
          <div className="segmented" role="radiogroup" aria-labelledby="cap-dur">
            {DURATIONS.map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={anim.duration === v}
                disabled={readOnly}
                onClick={() => patch({ duration: v })}
              >
                {`${nf(v)}\u00a0s`}
              </button>
            ))}
          </div>
        </>
      )}

      {anim && (
        <button
          type="button"
          className="btn btn-secondary btn-sm cap-preview"
          onClick={() => previewAnimation(step.id)}
        >
          <Play aria-hidden="true" />
          {t('editor.capture.preview')}
        </button>
      )}
    </div>
  );
}
