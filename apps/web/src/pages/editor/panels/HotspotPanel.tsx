import { VoiceFields } from '../voice/VoiceFields';
import { CircleDot, Layers, Move, SquareDashed, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ApplyStyleDialog } from '../ApplyStyleDialog';
import { useTranslation } from 'react-i18next';
import { RectFields } from './RectFields';
import type { StepOptions } from '@flowdsiml/manifest';
import type { DemoEditor } from '../useDemoEditor';
import {
  asCta,
  asSettings,
  asStepOptions,
  type HotspotRow,
  type Selection,
  type StepRow,
  freeSpotlightOf,
} from '../types';
import { useVarCatalog } from '../../../lib/varCatalog';
import { CtaFields } from './CtaFields';
import { AiWrite } from '../../../components/ai/AiWrite';
import { AiSpellAll } from '../../../components/ai/AiSpellAll';
import { useWorkspace } from '../../../workspace/WorkspaceProvider';
import { Switch } from '@flowdsiml/ui';
import { Fold, Help, Row, Section, SectionTitle } from '../../../components/inspector/Inspector';
import { BubblePreview, BubbleRows, useBubbleSummary } from './StepBubble';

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
  // L46 : catalogue des variables (libellés, exemples, replis)
  const catalog = useVarCatalog(editor.variables);
  const set = (patch: Partial<HotspotRow>) => editor.updateHotspot(hotspot.id, patch);
  const demoSpotlight = asSettings(editor.demo!.settings).mode === 'spotlight';
  const style = demoSpotlight ? 'spotlight' : hotspot.style === 'spotlight' ? 'spotlight' : 'beacon';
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

  const guide = [
    { key: 'beacon', icon: <CircleDot aria-hidden="true" />, label: t('editor.hs.typeHotspot') },
    { key: 'spotlight', icon: <SquareDashed aria-hidden="true" />, label: t('editor.hs.typeZone') },
  ] as const;
  const index = step ? editor.steps.indexOf(step) : 0;
  const buttonsSummary = useBubbleSummary(hotspot);
  const cta = asCta(hotspot.cta);

  return (
    <div className="hs-panel">
      {/* INSPECTOR-01 v1.1 (Position sérielle) : l'aperçu de la bulle en tête, modifiable sur place */}
      {step && (
        <Section title={t('editor.bubble.title')} className="st-bubble-sec">
          <BubblePreview
            idPrefix="hs"
            editor={editor}
            step={step}
            index={index}
            hotspot={hotspot}
            catalog={catalog}
            readOnly={readOnly}
          />
        </Section>
      )}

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
            <Move aria-hidden="true" />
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

      {/* Pareto : les réglages plus rares, repliés sous ce que montre la planche (aucune fonction retirée) */}
      <Fold title={t('editor.hsFold.buttons')} summary={buttonsSummary}>
        <BubbleRows editor={editor} index={index} hotspot={hotspot} readOnly={readOnly} />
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

      <Fold
        title={t('editor.hs.cta')}
        summary={cta ? cta.label || t('editor.hsFold.shown') : t('editor.hsFold.none')}
      >
        <CtaFields
          idPrefix="hs"
          catalog={catalog}
          value={cta}
          disabled={readOnly}
          onChange={(v) => set({ cta: v })}
        />
      </Fold>

      {ws && !readOnly && (
        <Fold title={t('editor.hsFold.ai')}>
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
          {spellAll && (
            <AiSpellAll
              editor={editor}
              ws={ws.id}
              lang={asSettings(editor.demo!.settings).locale ?? 'fr'}
              onClose={() => setSpellAll(false)}
            />
          )}
        </Fold>
      )}

      {/* L38-10 : voix off de l'étape, au plus près de la consigne qu'elle lit (même piste que Voix off) */}
      {step && step.kind === 'image' && (
        <Fold
          title={t('editor.rail.voice')}
          summary={step.voice_path ? t('editor.hsFold.voiceOn') : t('editor.hsFold.none')}
        >
          <VoiceFields editor={editor} step={step} readOnly={readOnly} chain />
        </Fold>
      )}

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
