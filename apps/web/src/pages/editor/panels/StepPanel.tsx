import { displayAddress } from '@flowdsiml/core';
import { autoAlt, isAutoAlt } from '../fileTitle';
import { VoiceFields } from '../voice/VoiceFields';
import { useRemoveStep } from '../useRemoveStep';
import {
  ArrowUpRight,
  LocateFixed,
  Lock,
  MessageCircle,
  MousePointerClick,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { DemoEditor } from '../useDemoEditor';
import { asCta, asStepOptions, asZoom, type HotspotRow, type StepRow } from '../types';
import { VarTextField } from '../vars/VarTextField';
import { useVarCatalog } from '../../../lib/varCatalog';
import { CtaFields } from './CtaFields';
import { GuidedStepFields } from './GuidedStepFields';
import { NextRulesFields } from './NextRulesFields';
import { BeforeAfterFields } from '../BeforeAfterEditor';
import { AbSection, type AbState } from '../ab/AbTest';
import { VideoFields } from '../video/VideoFields';
import { HtmlFields } from '../html/HtmlFields';
import { CaptureTabFields } from '../capture/CaptureFields';
import { AnimationFields } from '../capture/AnimationFields';
import { PanelEmpty, Select, Switch } from '@flowdsiml/ui';
import { Preview, Row, Section, SectionTitle } from '../../../components/inspector/Inspector';
import { NoBubble } from './NoBubble';
import { StepBubble } from './StepBubble';
import { ImportedCheck, ImportedNote } from '../ImportedCheck';
import { VideoCheck } from '../video/VideoCheck';
import { BubbleButtonsFold } from './BubbleButtonsFold';
import { PctField } from './RectFields';

export function StepPanel({
  editor,
  step,
  index,
  readOnly,
  ab,
  section,
  ctaHotspot,
  onSelectStep,
  names = {},
  videosToCheck = [],
}: {
  /** Étapes vidéo de la démo à vérifier (VideoCheck). */
  videosToCheck?: string[];
  /** Nom des membres, par identifiant (« Vérifiée par … »). */
  names?: Record<string, string>;
  /** P1-4 : « Ajouter une pop-up de fin » ouvre l'étape ajoutée. */
  onSelectStep?: (index: number) => void;
  /** Recette du 01/12 : hotspot sélectionné dont le panneau Bouton d'action règle le bouton (« Sur : Hotspot N »). */
  ctaHotspot?: HotspotRow;
  editor: DemoEditor;
  step: StepRow;
  index: number;
  readOnly: boolean;
  /** L18 : test A/B de la démo (section « Test A/B » des étapes à bulle). */
  ab?: AbState;
  /**
   * L48-E : partie affichée, selon l'outil du rail : Étape (titre, textes, type d'étape, texte
   * alternatif, animation, organisation, parcours guidé, A/B, notes), Bouton d'action, Voix off,
   * Suite du parcours, Zoom, Image (onglet de la capture).
   */
  section: 'step' | 'cta' | 'voice' | 'next' | 'zoom' | 'image';
}) {
  const { t } = useTranslation();
  const removeStep = useRemoveStep(editor, (i) => onSelectStep?.(i));
  const zoom = asZoom(step.zoom);
  const zoomExtra = (step.zoom ?? {}) as { transition?: 'smooth' | 'instant'; keep?: boolean };
  const setZoom = (p: Record<string, unknown>) =>
    editor.updateStep(step.id, {
      zoom: { ...(step.zoom as Record<string, unknown>), ...p } as StepRow['zoom'],
    });
  /** Centre borné : le cadre de zoom reste dans l'image. */
  const center = (x: number, y: number, scale: number) => {
    const half = 0.5 / scale;
    const c = (v: number) => Math.round(Math.min(1 - half, Math.max(half, v)) * 10000) / 10000;
    return { x: c(x), y: c(y) };
  };
  const firstHotspot = editor.hotspots
    .filter((h) => h.step_id === step.id)
    .sort((a, b) => a.position - b.position)[0];
  const catalog = useVarCatalog(editor.variables);
  /** INSPECTOR-01 v1.1 : la bulle de l'étape (son premier hotspot) en tête du panneau Étape. */
  const bubbleHs = firstHotspot;

  const last = index === editor.steps.length - 1;
  const textTitle = last ? t('editor.end.title') : t('editor.end.textTitle');
  const opts = asStepOptions(step.options);
  /** Bouton d'action réglé : celui du hotspot sélectionné (« Sur : Hotspot N »), sinon celui de l'étape. */
  const ctaValue = asCta(ctaHotspot ? ctaHotspot.cta : step.cta);
  const setCta = (v: ReturnType<typeof asCta>) =>
    ctaHotspot ? editor.updateHotspot(ctaHotspot.id, { cta: v }) : editor.updateStep(step.id, { cta: v });
  const ctaPrefix = ctaHotspot ? 'hs' : 'st';
  /** P1-4 : premier bouton ajouté depuis l'état vide ; le focus va à l'interrupteur qui le retire. */
  const addCta = () => {
    setCta({ label: t('editor.ctaDefault'), url: '' });
    requestAnimationFrame(() => document.getElementById(`${ctaPrefix}-cta-on`)?.focus());
  };
  /**
   * P1-4 : sans bouton, le panneau affiche son état vide au lieu de l'interrupteur seul. L'écran de texte
   * garde ses deux sections (bouton principal, bouton secondaire), sans état vide.
   */
  const ctaEmpty = !ctaValue && step.kind !== 'text';
  const lastEmpty = ctaEmpty && last && !ctaHotspot;
  /** Recette du 01/12 : objet réglé (« Sur : Hotspot N »), aussi au-dessus de l'état vide. */
  const ctaTarget = ctaHotspot
    ? t('editor.ctaOnHotspot', {
        n:
          editor.hotspots
            .filter((h) => h.step_id === step.id)
            .sort((a, b) => a.position - b.position)
            .findIndex((h) => h.id === ctaHotspot.id) + 1,
      })
    : undefined;
  const setOpts = (patch: Partial<typeof opts>) =>
    editor.updateStep(step.id, { options: { ...opts, ...patch } as unknown as StepRow['options'] });

  return (
    <div className="sp-panel">
      {section === 'step' && (
        <>
          {/* CR-02 : ces étapes n'ont pas « Flou ou masque », la vérification se fait ici */}
          {(step.kind === 'video' || step.kind === 'before_after') && (
            <>
              <ImportedNote step={step} />
              <ImportedCheck editor={editor} step={step} names={names} readOnly={readOnly} />
              <VideoCheck
                editor={editor}
                step={step}
                toCheck={videosToCheck}
                names={names}
                readOnly={readOnly}
              />
            </>
          )}
          {/* INSPECTOR-01 v1.1 (Position sérielle, Pareto) : la bulle en tête, modifiable sur place */}
          {bubbleHs && step.kind === 'image' && (
            <StepBubble
              editor={editor}
              step={step}
              index={index}
              hotspot={bubbleHs}
              catalog={catalog}
              readOnly={readOnly}
            />
          )}
          {!bubbleHs && step.kind === 'image' && !readOnly && !step.to_capture && (
            <NoBubble editor={editor} step={step} />
          )}
          {bubbleHs && step.kind === 'image' && (
            <BubbleButtonsFold editor={editor} step={step} hotspot={bubbleHs} readOnly={readOnly} />
          )}
          <Section title={step.kind === 'text' ? textTitle : t('editor.stepSec.title')}>
            <VarTextField
              singleLine
              id="st-title"
              label={step.kind === 'text' ? t('editor.hs.title') : t('editor.stepSec.name')}
              maxLength={200}
              catalog={catalog}
              canManage={!readOnly}
              disabled={readOnly}
              value={step.title}
              onChange={(v) =>
                editor.updateStep(step.id, {
                  title: v,
                  // L64 §3 : la première saisie retire « Généré par IA, à vérifier »
                  ...(opts.aiText &&
                    v !== step.title && {
                      options: { ...opts, aiText: undefined } as unknown as StepRow['options'],
                    }),
                })
              }
            />
            {opts.aiText && step.kind !== 'text' && !(bubbleHs && step.kind === 'image') && (
              <p className="ai-mention st-ai-mention">
                <Sparkles aria-hidden="true" />
                {t('ai.mention')}
              </p>
            )}
            {step.kind === 'text' && (
              <VarTextField
                id="st-body"
                label={t('editor.hs.text')}
                value={step.body}
                catalog={catalog}
                canManage={!readOnly}
                disabled={readOnly}
                onChange={(v) => editor.updateStep(step.id, { body: v })}
              />
            )}
            {step.kind === 'image' && (
              <AnimationFields editor={editor} step={step} catalog={catalog} readOnly={readOnly} row />
            )}
            <Row label={t('editor.chapter')} htmlFor="st-chapter">
              <Select
                id="st-chapter"
                className={step.chapter_id ? undefined : 'is-empty'}
                disabled={readOnly}
                value={step.chapter_id ?? ''}
                onChange={(e) => editor.updateStep(step.id, { chapter_id: e.target.value || null })}
              >
                <option value="">{t('common.none')}</option>
                {editor.chapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title || t('editor.untitled')}
                  </option>
                ))}
              </Select>
            </Row>
            <Row
              label={t('editor.gateShort')}
              htmlFor="st-gate"
              help={
                editor.forms.length ? t('editor.gateForm') : `${t('editor.gateForm')}. ${t('editor.noForm')}`
              }
            >
              <Select
                id="st-gate"
                className={step.gate_form_id ? undefined : 'is-empty'}
                disabled={readOnly || !editor.forms.length}
                value={step.gate_form_id ?? ''}
                onChange={(e) => editor.updateStep(step.id, { gate_form_id: e.target.value || null })}
              >
                <option value="">{t('common.none')}</option>
                {editor.forms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.title}
                  </option>
                ))}
              </Select>
            </Row>
            {step.page_url && (
              <div className="field st-page">
                <span className="label">{t('editor.stepSec.page')}</span>
                <span className="st-page__url" title={step.page_url}>
                  {displayAddress(step.page_url) || step.page_url}
                </span>
                {/^https?:\/\//.test(step.page_url) && (
                  <a
                    className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm"
                    href={step.page_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t('editor.stepSec.openPage')}
                    data-tip={t('editor.stepSec.openPage')}
                  >
                    <ArrowUpRight aria-hidden="true" />
                  </a>
                )}
              </div>
            )}
            {/* Lot B (recette UX §3.4) : adresse du cadre du navigateur, préremplie à la capture, à
                modifier pour masquer une adresse interne */}
            {step.kind === 'html' && (
              <div className="field">
                <label className="t-label" htmlFor="st-address">
                  {t('editor.html.address')}
                </label>
                <input
                  id="st-address"
                  className="input"
                  value={opts.address ?? ''}
                  maxLength={120}
                  placeholder={displayAddress(step.page_url ?? '') || 'app.example.com'}
                  disabled={readOnly}
                  aria-describedby="st-address-h"
                  onChange={(e) => setOpts({ address: e.target.value })}
                />
                <span className="help" id="st-address-h">
                  {t('editor.html.addressHelp')}
                </span>
              </div>
            )}
          </Section>

          {step.kind === 'before_after' && (
            <BeforeAfterFields editor={editor} step={step} readOnly={readOnly} />
          )}
          {step.kind === 'video' && <VideoFields editor={editor} step={step} readOnly={readOnly} />}
          {step.kind === 'html' && <HtmlFields editor={editor} step={step} readOnly={readOnly} />}
        </>
      )}

      {section === 'cta' &&
        step.kind !== 'before_after' &&
        step.kind !== 'video' &&
        ctaEmpty &&
        ctaTarget && (
          <p className="insp-cta-target">
            <span className="label">{t('editor.ctaOn')}</span>
            <span>{ctaTarget}</span>
          </p>
        )}
      {section === 'cta' && step.kind !== 'before_after' && step.kind !== 'video' && ctaEmpty && (
        <PanelEmpty
          icon={lastEmpty ? <MessageCircle /> : <MousePointerClick />}
          title={lastEmpty ? t('editor.panelEmpty.lastTitle') : t('editor.panelEmpty.ctaTitle')}
          body={lastEmpty ? t('editor.panelEmpty.lastBody') : t('editor.panelEmpty.ctaBody')}
          actions={
            readOnly ? undefined : lastEmpty ? (
              <>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    void editor.addTextStep(
                      index,
                      t('editor.advanced.stepTypes.popup'),
                      { display: 'popup' },
                      onSelectStep,
                    )
                  }
                >
                  <Plus aria-hidden="true" />
                  {t('editor.panelEmpty.lastAdd')}
                </button>
                {/* Décision autonome : la dernière étape peut aussi garder un bouton, en action secondaire */}
                <button type="button" className="btn btn-secondary btn-sm" onClick={addCta}>
                  <Plus aria-hidden="true" />
                  {t('editor.panelEmpty.ctaAdd')}
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-primary btn-sm" onClick={addCta}>
                <Plus aria-hidden="true" />
                {t('editor.panelEmpty.ctaAdd')}
              </button>
            )
          }
        />
      )}

      {section === 'cta' && step.kind !== 'before_after' && step.kind !== 'video' && !ctaEmpty && (
        <div className="sec">
          {/* INSPECTOR-01 v1.1 : le nom du panneau suffit ; l'écran de fin garde « Bouton principal » */}
          {step.kind === 'text' && <SectionTitle>{t('editor.end.primary')}</SectionTitle>}
          <CtaFields
            idPrefix={ctaPrefix}
            preview
            catalog={catalog}
            label={t('editor.end.showButton')}
            value={ctaValue}
            disabled={readOnly}
            onChange={setCta}
            target={ctaTarget}
          />
        </div>
      )}

      {section === 'cta' && step.kind === 'text' && last && (
        <div className="sec">
          <div className="sec-title">{t('editor.end.secondary')}</div>
          {/* Écran de fin : bouton « Recommencer », affiché ou non, libellé au choix */}
          <div className="cta-fields">
            <div className="setting">
              <label className="t-label" htmlFor="st-sec-on">
                {t('editor.end.showButton')}
              </label>
              <span className="switch">
                <input
                  id="st-sec-on"
                  type="checkbox"
                  checked={opts.restartShow}
                  disabled={readOnly}
                  onChange={(e) => setOpts({ restartShow: e.target.checked })}
                />
                <span />
              </span>
            </div>
            {/* Ni bouton principal ni bouton secondaire : prévenu, sans bloquer */}
            {!opts.restartShow && !asCta(step.cta) && (
              <p className="help help-warning" role="status">
                {t('editor.end.noButton')}
              </p>
            )}
            {opts.restartShow && (
              <VarTextField
                singleLine
                id="st-sec"
                label={t('editor.ctaLabel')}
                maxLength={30}
                catalog={catalog}
                canManage={!readOnly}
                disabled={readOnly}
                value={opts.restartLabel}
                placeholder={t('editor.end.restart')}
                onChange={(v) => setOpts({ restartLabel: v })}
              />
            )}
          </div>
        </div>
      )}

      {section === 'step' && (step.kind === 'image' || step.kind === 'html') && (
        // L29 §3.5 : texte alternatif de la capture (lecteur, version accessible), facultatif
        <Section
          title={t('editor.alt.section')}
          help={t('editor.alt.help', { title: step.title || t('editor.untitled') })}
        >
          <Row label={t('editor.alt.short')} htmlFor="st-alt">
            <input
              id="st-alt"
              className="input"
              maxLength={250}
              disabled={readOnly}
              placeholder={
                autoAlt(step, index) ?? t('editor.alt.default', { title: step.title || t('editor.untitled') })
              }
              // Texte posé d'office : montré comme un exemple, pas comme une saisie
              value={isAutoAlt(step.alt_text) ? '' : (step.alt_text ?? '')}
              onChange={(e) => editor.updateStep(step.id, { alt_text: e.target.value || null })}
            />
          </Row>
        </Section>
      )}

      {section === 'zoom' && step.kind === 'image' && (
        <>
          {/* INSPECTOR-01 v1.1 : interrupteur pleine ligne, puis la vignette avec le cadre du zoom (Connexité) */}
          <div className="sec">
            <Switch
              id="zoom-on"
              label={t('editor.end.zoomOn')}
              checked={!!zoom}
              disabled={readOnly}
              onChange={(e) =>
                editor.updateStep(step.id, {
                  zoom: e.target.checked
                    ? { x: 0.5, y: 0.5, scale: 2, transition: 'smooth', keep: false }
                    : null,
                })
              }
            />
            {zoom && step.image_path && (
              <Preview
                src={editor.imageUrls[step.image_path]}
                alt={t('editor.zoomPreview', { n: Math.round(zoom.scale * 100) })}
                frame={{
                  x: zoom.x - 0.5 / zoom.scale,
                  y: zoom.y - 0.5 / zoom.scale,
                  w: 1 / zoom.scale,
                  h: 1 / zoom.scale,
                }}
              />
            )}
          </div>
          {zoom && (
            <>
              {/* L12-02 : niveau, position en %, centrage sur le hotspot, mouvement */}
              <div className="sec">
                <SectionTitle id="zl">{t('editor.zoomLevel')}</SectionTitle>
                <div className="segmented zoom-levels" role="radiogroup" aria-labelledby="zl">
                  {[1.5, 2, 3].map((v) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={Math.abs(zoom.scale - v) < 0.05}
                      disabled={readOnly}
                      onClick={() => setZoom({ scale: v, ...center(zoom.x, zoom.y, v) })}
                    >
                      {Math.round(v * 100)}&nbsp;%
                    </button>
                  ))}
                </div>
              </div>
              <div className="sec">
                <SectionTitle id="zc" help={t('editor.zoomHelp')}>
                  {t('editor.zoomCenterTitle')}
                </SectionTitle>
                <div className="insp-xywh" role="group" aria-labelledby="zc">
                  {(['x', 'y'] as const).map((k) => (
                    <PctField
                      key={k}
                      id={`zoom-${k}`}
                      short={t(`editor.zoom_${k}Short`)}
                      long={t(`editor.zoom_${k}`)}
                      disabled={readOnly}
                      value={Math.round(zoom[k] * 1000) / 10}
                      onValue={(v) => {
                        const p = { x: zoom.x, y: zoom.y, [k]: v / 100 };
                        setZoom(center(p.x, p.y, zoom.scale));
                      }}
                    />
                  ))}
                </div>
                {firstHotspot && (
                  <button
                    type="button"
                    className="btn btn-sm line btn-block insp-act zoom-center"
                    disabled={readOnly}
                    onClick={() =>
                      setZoom(
                        center(
                          firstHotspot.x + firstHotspot.w / 2,
                          firstHotspot.y + firstHotspot.h / 2,
                          zoom.scale,
                        ),
                      )
                    }
                  >
                    <LocateFixed aria-hidden="true" />
                    {t('editor.zoomCenter')}
                  </button>
                )}
              </div>
              <div className="sec">
                <SectionTitle help={t('editor.zoomMotionHelp')}>{t('editor.zoomMotion')}</SectionTitle>
                <div className="field">
                  <span className="label" id="zt">
                    {t('editor.zoomTransition')}
                  </span>
                  <div className="segmented zoom-levels" role="radiogroup" aria-labelledby="zt">
                    {(['smooth', 'instant'] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        role="radio"
                        aria-checked={(zoomExtra.transition ?? 'smooth') === v}
                        disabled={readOnly}
                        onClick={() => setZoom({ transition: v })}
                      >
                        {t(`editor.zoomTr.${v}`)}
                      </button>
                    ))}
                  </div>
                </div>
                <Switch
                  label={t('editor.zoomKeepShort')}
                  checked={!!zoomExtra.keep}
                  disabled={readOnly}
                  onChange={(e) => setZoom({ keep: e.target.checked })}
                />
              </div>
            </>
          )}
        </>
      )}

      {section === 'image' && step.kind === 'image' && (
        <CaptureTabFields editor={editor} step={step} readOnly={readOnly} />
      )}
      {/* L28-02 : voix off ajoutée après coup (toutes les étapes ; vidéo : remplace la piste son) */}
      {section === 'voice' && <VoiceFields chain editor={editor} step={step} readOnly={readOnly} />}

      {section === 'step' && step.kind === 'text' && (
        <GuidedStepFields editor={editor} step={step} index={index} readOnly={readOnly} />
      )}

      {/* L25-10 : « Suite de l'étape » (un menu de choix a ses propres règles, L22-09) */}
      {section === 'next' && !asStepOptions(step.options).choices.length && (
        <div className="sec">
          <NextRulesFields editor={editor} step={step} index={index} readOnly={readOnly} />
        </div>
      )}

      {section === 'step' && ab && (
        <AbSection editor={editor} step={step} index={index} readOnly={readOnly} ab={ab} />
      )}

      {/* L22-01 : notes du présentateur, jamais publiées ni exportées */}
      {section === 'step' && (
        <>
          {/* L22-01 : notes du présentateur, jamais publiées ni exportées (planche v1.1 : « Notes de l'étape ») */}
          <Section
            className="notes-sec"
            title={t('editor.notesStep.title')}
            scope={
              <>
                <Lock aria-hidden="true" />
                {t('editor.notes.private')}
              </>
            }
          >
            <div className="field field--full">
              <label className="sr-only" htmlFor="st-notes">
                {t('editor.notes.label')}
              </label>
              <textarea
                id="st-notes"
                className="textarea"
                maxLength={1000}
                readOnly={readOnly}
                placeholder={t('editor.notesStep.placeholder')}
                aria-describedby="st-notes-h"
                value={step.presenter_notes ?? ''}
                onChange={(e) =>
                  editor.updateStep(step.id, { presenter_notes: e.target.value.slice(0, 1000) })
                }
              />
              <span className="sr-only" id="st-notes-h">
                {t('editor.notes.help')}
              </span>
            </div>
          </Section>
          {/* « Supprimer l'étape » en pied du panneau Étape : comme le menu de la liste, sans fenêtre, avec « Annuler » */}
          {!readOnly && (
            <div className="sp-foot">
              <button
                type="button"
                className="fd-btn fd-btn--ghost sp-delete"
                onClick={() => void removeStep(step.id, index)}
              >
                <Trash2 aria-hidden="true" />
                {t('editor.deleteStep')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
