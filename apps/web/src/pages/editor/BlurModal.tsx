import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Minus, MousePointer2, Plus, SquareDashed, Trash2 } from 'lucide-react';
import { useConfirm } from '../../components/ConfirmDialog';
import { SectionTitle } from '../../components/inspector/Inspector';
import { Canvas, type Tool } from './Canvas';
import { BlurPanel } from './panels/BlurPanel';
import { asMasks, type Selection, type StepRow } from './types';
import type { DemoEditor } from './useDemoEditor';
import { useRestoreFocus } from '../../lib/dialogFocus';

const ZOOMS = [0.5, 0.75, 1, 1.5, 2] as const;

/**
 * L48-E §4 : « Flouter des zones », en modale plein écran. La capture au centre (zoom − / + et
 * « Ajuster »), on dessine les zones au glisser ; à droite la liste des zones (« Retirer ») et les
 * réglages de BlurPanel pour la zone choisie (style, intensité, « Appliquer à »). « Annuler » ou Échap
 * demandent confirmation si des zones ont changé et rétablissent l'état d'ouverture (toutes les étapes :
 * « Appliquer à toutes les étapes » en modifie d'autres) ; « Appliquer le flou » garde les zones.
 */
export function BlurModal({
  editor,
  step,
  readOnly,
  initial,
  onClose,
}: {
  editor: DemoEditor;
  step: StepRow;
  readOnly: boolean;
  /** Zone choisie à l'ouverture (clic sur une zone du canevas). */
  initial?: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const [dialog, ask] = useConfirm();
  // On dessine zone après zone : l'outil reste « flou » (le canevas repasse sinon en sélection)
  const tool: Tool = readOnly ? 'select' : 'blur';
  const [selection, setSelection] = useState<Selection>(
    initial !== undefined ? { kind: 'blur', index: initial } : { kind: 'step' },
  );
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  // État de toutes les étapes à l'ouverture (« Appliquer à toutes les étapes » en modifie d'autres)
  const snapshot = useRef(new Map(editor.steps.map((s) => [s.id, JSON.stringify(s.blurs ?? null)])));
  const live = editor.steps.find((s) => s.id === step.id) ?? step;
  const masks = asMasks(live.blurs);

  // Audit clavier n° 4 : Échap est intercepté (confirmation) et la fenêtre est retirée sans close() natif ; le
  // focus revient donc ici à l'outil qui l'a ouverte. Appelé avant showModal pour retenir le bon élément.
  useRestoreFocus();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const changed = () =>
    editor.steps.filter((s) => snapshot.current.get(s.id) !== JSON.stringify(s.blurs ?? null));
  async function cancel() {
    const diff = changed();
    if (
      diff.length &&
      !(await ask({
        title: t('editor.blurModal.discardTitle'),
        body: t('editor.blurModal.discardBody'),
        confirmLabel: t('editor.blurModal.discard'),
        danger: true,
      }))
    )
      return;
    editor.batch(() => {
      for (const s of diff)
        editor.updateStep(s.id, {
          blurs: JSON.parse(snapshot.current.get(s.id) ?? 'null') as StepRow['blurs'],
        });
    });
    onClose();
  }
  const step2 = (dir: 1 | -1) => {
    const cur = zoom === 'fit' ? 1 : zoom;
    const i = ZOOMS.findIndex((z) => z >= cur);
    setZoom(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, (i < 0 ? ZOOMS.length - 1 : i) + dir))]!);
  };
  const sel = selection.kind === 'blur' ? selection.index : -1;

  return (
    <dialog
      ref={ref}
      className="dialog blurm"
      aria-labelledby="blurm-title"
      onCancel={(e) => {
        e.preventDefault();
        void cancel();
      }}
    >
      {dialog}
      <header className="blurm-head">
        <h2 id="blurm-title">{t('editor.blurModal.title')}</h2>
      </header>
      <div className="blurm-body">
        <div className="blurm-stage">
          <div className="blurm-zoom" role="group" aria-label={t('editor.zoom')}>
            <button
              type="button"
              className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm"
              aria-label={t('editor.blurModal.zoomOut')}
              onClick={() => step2(-1)}
            >
              <Minus aria-hidden="true" />
            </button>
            {/* E2 : le pourcentage entre − et +, « Ajuster » une seule fois (après) */}
            {zoom !== 'fit' && (
              <span className="blurm-zoom__v" aria-live="polite">
                {`${Math.round(zoom * 100)}\u00a0%`}
              </span>
            )}
            <button
              type="button"
              className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm"
              aria-label={t('editor.blurModal.zoomIn')}
              onClick={() => step2(1)}
            >
              <Plus aria-hidden="true" />
            </button>
            <button
              type="button"
              className="fd-btn fd-btn--ghost fd-btn--sm"
              aria-pressed={zoom === 'fit'}
              onClick={() => setZoom('fit')}
            >
              {t('editor.zoomFit')}
            </button>
          </div>
          <div className="blurm-scroll">
            <div
              className="frame fd-player-scope blurm-frame"
              style={zoom === 'fit' ? undefined : { width: `${zoom * 100}%`, maxWidth: 'none' }}
            >
              <div className="shot">
                <Canvas
                  editor={editor}
                  step={live}
                  tool={tool}
                  setTool={() => undefined}
                  selection={selection}
                  setSelection={setSelection}
                  readOnly={readOnly}
                  hideFormChip
                  hideHotspots
                />
              </div>
            </div>
          </div>
        </div>
        <aside className="blurm-side fd-dense" aria-labelledby="blurm-list">
          <div className="blurm-side__scroll">
            {/* INSPECTOR-01 v1.1 : titre de 12 px, compte à droite */}
            <div className="blurm-side__head">
              <h3 id="blurm-list" className="blurm-side__title">
                {masks.length ? t('editor.blurModal.zonesTitle') : t('editor.blurModal.noZone')}
              </h3>
              {masks.length > 0 && <span className="insp-scope">{masks.length}</span>}
            </div>
            {masks.length === 0 && <p className="help">{t('editor.blurModal.none')}</p>}
            {/* Planche v1.1 : « Sur cette capture », lignes de 36 px (icône, nom, taille en pixels, corbeille) */}
            {masks.length > 0 && (
              <section className="sec blurm-list-sec" aria-labelledby="blurm-on">
                <SectionTitle id="blurm-on">{t('editor.blurModal.onCapture')}</SectionTitle>
                <ul className="blurm-zones insp-list">
                  {masks.map((mk, i) => (
                    <li key={i} className={`insp-li${i === sel ? ' is-selected' : ''}`}>
                      <button
                        type="button"
                        className="sp-item blurm-zone"
                        aria-pressed={i === sel}
                        onClick={() => setSelection({ kind: 'blur', index: i })}
                      >
                        <SquareDashed aria-hidden="true" />
                        <span className="insp-li__grow">{t('editor.blurN', { n: i + 1 })}</span>
                        {live.image_width && live.image_height ? (
                          <span className="insp-li__meta">
                            {Math.round(mk.w * live.image_width)}
                            {'\u00a0×\u00a0'}
                            {Math.round(mk.h * live.image_height)}
                          </span>
                        ) : null}
                      </button>
                      {!readOnly && (
                        <button
                          type="button"
                          className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm blurm-del"
                          aria-label={t('editor.blurModal.removeN', { n: i + 1 })}
                          data-tip={t('editor.blurModal.removeN', { n: i + 1 })}
                          onClick={() => {
                            editor.updateStep(live.id, {
                              blurs: masks.filter((_, k) => k !== i) as unknown as StepRow['blurs'],
                            });
                            setSelection({ kind: 'step' });
                          }}
                        >
                          <Trash2 aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                {!readOnly && (
                  <p className="blurm-tip">
                    <MousePointer2 aria-hidden="true" />
                    {t('editor.blurModal.drawHint')}
                  </p>
                )}
              </section>
            )}
            {sel >= 0 && masks[sel] && (
              <BlurPanel editor={editor} step={live} index={sel} readOnly={readOnly} />
            )}
          </div>
          {/* Décision du chef (INSPECTOR-01 v1.1) : Annuler et Appliquer au pied, comme le Recadrage */}
          <div className="blurm-foot">
            <button type="button" className="btn btn-sm line" onClick={() => void cancel()}>
              {t('common.cancel')}
            </button>
            {!readOnly && (
              <button type="button" className="btn btn-sm btn-primary" onClick={onClose}>
                {t('editor.blurModal.apply')}
              </button>
            )}
          </div>
        </aside>
      </div>
    </dialog>
  );
}
