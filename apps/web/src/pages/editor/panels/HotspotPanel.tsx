import { VoiceFields } from '../voice/VoiceFields';
import { Crop, Layers, MessageSquare, Sparkles, Target, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ApplyStyleDialog } from '../ApplyStyleDialog';
import { useTranslation } from 'react-i18next';
import { RectFields } from './RectFields';
import type { HotspotAction, StepOptions } from '@flowdsiml/manifest';
import type { DemoEditor } from '../useDemoEditor';
import {
  asAction,
  asCta,
  asSettings,
  asStepOptions,
  type HotspotRow,
  type Selection,
  type StepRow,
  freeSpotlightOf,
} from '../types';
import { VarTextField } from '../vars/VarTextField';
import { useVarCatalog } from '../../../lib/varCatalog';
import { CtaFields } from './CtaFields';
import { AiBadge, AiWrite, isAiApplied } from '../../../components/ai/AiWrite';
import { AiSpellAll } from '../../../components/ai/AiSpellAll';
import { useWorkspace } from '../../../workspace/WorkspaceProvider';
import { Select, Switch } from '@flowdsiml/ui';
import { Help, SectionTitle } from '../../../components/inspector/Inspector';

type Side = 'top' | 'bottom' | 'left' | 'right';
/** Grille 3 × 3 de la maquette : les côtés correspondent aux placements gérés par le player ;
 * les coins n'ont pas d'équivalent et restent inactifs (Bientôt). */
// prettier-ignore
const GRID: Array<Side | 'corner' | 'center'> = [
  'corner', 'top', 'corner',
  'left', 'center', 'right',
  'corner', 'bottom', 'corner',
];

/** Panneau « Hotspot et bulle » (maquette editeur.html, contexte hotspot). */
export function HotspotPanel({
  editor,
  hotspot,
  readOnly,
  setSelection,
}: {
  editor: DemoEditor;
  hotspot: HotspotRow;
  readOnly: boolean;
  setSelection: (s: Selection) => void;
}) {
  const { t } = useTranslation();
  const [applying, setApplying] = useState(false);
  const [prevAll, setPrevAll] = useState(false);
  const [spellAll, setSpellAll] = useState(false);
  const { current: ws } = useWorkspace();
  const action = asAction(hotspot.action);
  // L46 : catalogue des variables (libellés, exemples, replis)
  const catalog = useVarCatalog(editor.variables);
  const set = (patch: Partial<HotspotRow>) => editor.updateHotspot(hotspot.id, patch);
  const demoSpotlight = asSettings(editor.demo!.settings).mode === 'spotlight';
  const style = demoSpotlight ? 'spotlight' : hotspot.style === 'spotlight' ? 'spotlight' : 'beacon';
  const auto = hotspot.placement === 'auto';
  const advances = action.type !== 'none';
  const step = editor.steps.find((st) => st.id === hotspot.step_id);
  const opts = asStepOptions(step?.options);
  const isLast = !!step && editor.steps[editor.steps.length - 1]?.id === step.id;
  const isFirst = !!step && editor.steps[0]?.id === step.id;
  /** L30 : repère « IA » de l'étape (bilan RGPD), posé par une proposition appliquée, retiré à la saisie. */
  const aiMarked = !!(step?.options as { aiText?: boolean } | null)?.aiText;
  // force : appel depuis un toast (closure d'un rendu antérieur), écriture sans comparer l'état
  const setAiMark = (on: boolean, force = false) =>
    step &&
    (force || aiMarked !== on) &&
    editor.updateStep(step.id, {
      options: {
        ...(step.options as Record<string, unknown>),
        aiText: on || undefined,
      } as unknown as StepRow['options'],
    });
  const setOpts = (patch: Partial<StepOptions>) =>
    step && editor.updateStep(step.id, { options: { ...opts, ...patch } as unknown as StepRow['options'] });

  function setActionType(type: HotspotAction['type']) {
    const next: HotspotAction =
      type === 'goto'
        ? { type, stepId: editor.steps[0]?.id ?? '' }
        : type === 'url'
          ? { type, url: 'https://', newTab: true }
          : { type };
    set({ action: next });
  }

  const guide = [
    { key: 'beacon', icon: <Target aria-hidden="true" />, label: t('editor.hs.typeHotspot') },
    { key: 'spotlight', icon: <Crop aria-hidden="true" />, label: t('editor.hs.typeZone') },
  ] as const;

  return (
    <div className="hs-panel">
      <div className="sec">
        {/* INSPECTOR-01 v1.1 (Prägnanz) : l'aide du guidage passe derrière « ? » */}
        <SectionTitle
          id="hs-guide-t"
          help={
            demoSpotlight
              ? t('editor.hs.forcedByDemo')
              : style === 'spotlight'
                ? t('editor.hs.zoneHelp')
                : t('editor.hs.hotspotHelp')
          }
        >
          {t('editor.hs.guideShort')}
        </SectionTitle>
        <div className="segmented" role="radiogroup" aria-labelledby="hs-guide-t">
          {guide.map((g) => (
            <button
              key={g.key}
              type="button"
              role="radio"
              aria-checked={style === g.key}
              disabled={readOnly || demoSpotlight}
              onClick={() => set({ style: g.key })}
            >
              {g.icon}
              {g.label}
            </button>
          ))}
          <button type="button" role="radio" aria-checked={false} aria-disabled="true" disabled>
            <MessageSquare aria-hidden="true" />
            {t('editor.hs.typeFree')}
            <span className="soon-text">{t('shell.soon')}</span>
          </button>
        </div>
        {freeSpotlightOf(asSettings(editor.demo!.settings)).enabled && (
          <p className="help hs-free-note">{t('editor.spotlight.ignored')}</p>
        )}
        {/* Similarité : un réglage oui / non est un interrupteur sur sa ligne */}
        {style === 'beacon' && (
          <Switch
            label={t('editor.pulseShort')}
            checked={hotspot.pulse}
            disabled={readOnly}
            onChange={(e) => set({ pulse: e.target.checked })}
          />
        )}
      </div>

      <RectFields
        id="hs-rect"
        rect={hotspot}
        disabled={readOnly}
        onChange={(r) => set({ x: r.x, y: r.y, w: r.w, h: r.h })}
      />

      <div className="sec">
        <div className="sec-title">{t('editor.tooltipBody')}</div>
        <VarTextField
          singleLine
          id="hs-title"
          placeholder={t('editor.newHotspot')}
          label={`${t('editor.hs.title')} ${t('editor.hs.optional')}`}
          maxLength={200}
          catalog={catalog}
          canManage={!readOnly}
          disabled={readOnly}
          value={hotspot.title}
          onChange={(v) => {
            // Rechargement du contenu de l'extérieur : rien n'a été saisi, le repère « IA » reste
            if (v === hotspot.title) return;
            set({ title: v });
            // L38-9 : l'étape reprend le titre de sa première bulle tant qu'il n'a pas été saisi
            const first = editor.hotspots
              .filter((h) => h.step_id === hotspot.step_id)
              .sort((a, b) => a.position - b.position)[0];
            if (step && first?.id === hotspot.id && (!step.title.trim() || step.title === hotspot.title))
              editor.updateStep(step.id, { title: v });
            setAiMark(false);
          }}
        />
        <VarTextField
          id="hs-body"
          label={t('editor.hs.text')}
          value={hotspot.body}
          catalog={catalog}
          canManage={!readOnly}
          disabled={readOnly}
          onChange={(v) => {
            if (v === hotspot.body) return;
            set({ body: v });
            setAiMark(false);
          }}
          extra={
            // L30-02 : repère « IA » jusqu'à la prochaine modification manuelle
            isAiApplied(`hs:${hotspot.id}:body`, hotspot.body) || aiMarked ? (
              <>
                {' · '}
                <AiBadge fieldKey={`hs:${hotspot.id}:body`} text={hotspot.body} marked={aiMarked} />
              </>
            ) : undefined
          }
        />
        {/* L64 §3 : texte rédigé par l'IA (extension ou génération), jusqu'à la première saisie */}
        {aiMarked && (
          <p className="ai-mention hs-ai-mention">
            <Sparkles aria-hidden="true" />
            {t('ai.mention')}
          </p>
        )}
        {ws && !readOnly && (
          <AiWrite
            ws={ws.id}
            lang={asSettings(editor.demo!.settings).locale ?? 'fr'}
            fieldKey={`hs:${hotspot.id}:body`}
            text={hotspot.body}
            title={hotspot.title || step?.title || ''}
            onApply={(next, _before, undo) =>
              editor.batch(() => {
                set({ body: next });
                setAiMark(!undo, !!undo);
              })
            }
            onAll={() => setSpellAll(true)}
          />
        )}
        {spellAll && ws && (
          <AiSpellAll
            editor={editor}
            ws={ws.id}
            lang={asSettings(editor.demo!.settings).locale ?? 'fr'}
            onClose={() => setSpellAll(false)}
          />
        )}
      </div>

      {/* L38-10 : voix off juste sous la consigne qu'elle lit (même piste que l'onglet Étape) */}
      {step && step.kind === 'image' && <VoiceFields editor={editor} step={step} readOnly={readOnly} chain />}

      <div className="sec">
        <div className="sec-title">{t('editor.placement')}</div>
        <div className="row-3">
          <div className="pos-grid" role="group" aria-label={t('editor.placement')}>
            {GRID.map((cell, i) =>
              cell === 'center' ? (
                <span key={i} className="c" aria-hidden="true" />
              ) : cell === 'corner' ? (
                <button
                  key={i}
                  type="button"
                  className="is-soon"
                  disabled
                  aria-label={`${t(`editor.hs.corner${i}`)} (${t('shell.soon')})`}
                  title={t('shell.soon')}
                />
              ) : (
                <button
                  key={i}
                  type="button"
                  aria-label={t(`editor.placement_${cell}`)}
                  aria-pressed={!auto && hotspot.placement === cell}
                  disabled={readOnly}
                  onClick={() => set({ placement: cell })}
                />
              ),
            )}
          </div>
          <div className="col hs-auto">
            <Switch
              label={t('editor.hs.autoPlacement')}
              help={<Help text={t('editor.hs.autoHelp')} />}
              checked={auto}
              disabled={readOnly}
              onChange={(e) => set({ placement: e.target.checked ? 'auto' : 'bottom' })}
            />
          </div>
        </div>
      </div>

      <div className="sec">
        {/* L12-05 : libellés de la bulle (vides = ceux du thème) et bouton « Précédent » facultatif */}
        <SectionTitle help={t('editor.hs.labelsHelp')}>{t('editor.hs.buttons')}</SectionTitle>
        <div className="hs-btns">
          <div className="field">
            <label htmlFor="hs-prev">{t('editor.hs.prev')}</label>
            <input
              id="hs-prev"
              className="input input-sm"
              maxLength={24}
              disabled={readOnly}
              value={opts.prevLabel}
              placeholder={t('editor.hs.prev')}
              aria-describedby="hs-prev-c"
              onChange={(e) => setOpts({ prevLabel: e.target.value })}
            />
            <span className="help" id="hs-prev-c">
              {opts.prevLabel.length} / 24
            </span>
          </div>
          <div className="field">
            <label htmlFor="hs-next">{t('editor.hs.next')}</label>
            <input
              id="hs-next"
              className="input input-sm"
              maxLength={24}
              disabled={readOnly}
              value={opts.buttonLabel}
              placeholder={isLast ? t('editor.hs.finish') : t('editor.hs.next')}
              aria-describedby="hs-next-c"
              onChange={(e) => setOpts({ buttonLabel: e.target.value })}
            />
            <span className="help" id="hs-next-c">
              {opts.buttonLabel.length} / 24
            </span>
          </div>
        </div>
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
          <button type="button" className="link-button hs-showprev__all" onClick={() => setPrevAll(true)}>
            {t('editor.hs.showPrevAll')}
          </button>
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
        <div className="setting">
          <span className="t-label" id="hs-adv">
            {t('editor.hs.advanceOnClick')}
          </span>
          <span className="switch">
            <input
              type="checkbox"
              aria-labelledby="hs-adv"
              checked={advances}
              disabled={readOnly}
              onChange={(e) => setActionType(e.target.checked ? 'next' : 'none')}
            />
            <span />
          </span>
        </div>
      </div>

      {/* L12-03 : copier le style de cette étape sur toutes les étapes à bulle */}
      {!readOnly && step && (
        <div className="sec">
          <SectionTitle help={t('editor.applyStyle.sectionHelp')}>
            {t('editor.applyStyle.section')}
          </SectionTitle>
          <button
            type="button"
            className="btn btn-secondary btn-sm btn-block"
            onClick={() => setApplying(true)}
          >
            <Layers aria-hidden="true" />
            {t('editor.applyStyle.open')}
          </button>
          {applying && (
            <ApplyStyleDialog
              editor={editor}
              step={step}
              index={editor.steps.indexOf(step)}
              hotspot={hotspot}
              onClose={() => setApplying(false)}
            />
          )}
        </div>
      )}

      <div className="sec">
        <div className="sec-title">{t('editor.action')}</div>
        <Select
          id="hs-action"
          size="sm"
          aria-label={t('editor.action')}
          disabled={readOnly || !advances}
          value={advances ? action.type : 'next'}
          onChange={(e) => setActionType(e.target.value as HotspotAction['type'])}
        >
          {(['next', 'goto', 'url'] as const).map((a) => (
            <option key={a} value={a}>
              {t(`editor.action_${a}`)}
            </option>
          ))}
          <option value="demo" disabled>
            {t('editor.hs.openDemo')} ({t('shell.soon')})
          </option>
        </Select>
        {!advances && <p className="help">{t('editor.hs.noAdvanceHelp')}</p>}
        {action.type === 'goto' && (
          <div className="field">
            <label htmlFor="hs-goto">{t('editor.targetStep')}</label>
            <Select
              id="hs-goto"
              size="sm"
              disabled={readOnly}
              value={action.stepId}
              onChange={(e) => set({ action: { type: 'goto', stepId: e.target.value } })}
            >
              {editor.steps.map((s, i) => (
                <option key={s.id} value={s.id}>
                  {i + 1}. {s.title || t('editor.untitled')}
                </option>
              ))}
            </Select>
          </div>
        )}
        {action.type === 'url' && (
          <div className="field">
            <label htmlFor="hs-url">{t('editor.ctaUrl')}</label>
            <input
              id="hs-url"
              className="input input-sm"
              type="url"
              disabled={readOnly}
              value={action.url}
              onChange={(e) => set({ action: { ...action, url: e.target.value } })}
            />
          </div>
        )}
      </div>

      <div className="sec hs-cta">
        <div className="sec-title">{t('editor.hs.cta')}</div>
        <CtaFields
          idPrefix="hs"
          catalog={catalog}
          value={asCta(hotspot.cta)}
          disabled={readOnly}
          onChange={(v) => set({ cta: v })}
        />
      </div>
      {/* Jakob : l'action destructive au pied du panneau */}
      {!readOnly && (
        <div className="sp-foot">
          <button
            type="button"
            className="fd-btn fd-btn--ghost sp-delete"
            onClick={() => {
              void editor.deleteHotspot(hotspot.id);
              setSelection({ kind: 'step' });
            }}
          >
            <Trash2 aria-hidden="true" />
            {t('editor.deleteHotspot')}
          </button>
        </div>
      )}
    </div>
  );
}
