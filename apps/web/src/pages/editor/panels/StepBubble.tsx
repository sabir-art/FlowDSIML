import { useEffect } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Scan, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { HotspotAction } from '@flowdsiml/manifest';
import { Select } from '@flowdsiml/ui';
import { unanchored } from '../bubbleAnchor';
import { titledByFile } from '../fileTitle';
import { takeAddedBubble } from '../focusTitle';
import type { DemoEditor } from '../useDemoEditor';
import { asAction, asStepOptions, type HotspotRow, type StepRow } from '../types';
import { VarTextField } from '../vars/VarTextField';
import type { CatalogItem } from '../../../lib/varCatalog';
import { Row, Section, SegmentedIcons } from '../../../components/inspector/Inspector';
import { AiBadge } from '../../../assistant/AiWrite';
import { escapeHtml } from '@flowdsiml/core';
import { usePreviewMode, varPreview } from '../vars/varPreview';

type Place = 'auto' | 'top' | 'bottom' | 'left' | 'right';
type Btn = 'next' | 'goto' | 'url' | 'none';

type Props = {
  /** Identifiants des champs titre et texte : « hs » dans le Hotspot (hs-title, hs-body), sinon propres à la bulle. */
  idPrefix?: string;
  editor: DemoEditor;
  step: StepRow;
  index: number;
  hotspot: HotspotRow;
  catalog: CatalogItem[];
  readOnly: boolean;
  /**
   * Aperçu en lecture seule au-dessus des champs. r109 B2 (Z2-03) : retiré du panneau Étape, où la bulle du canevas
   * (outil Sélection) le doublait ; gardé dans le Hotspot, où le canevas ne montre pas la bulle.
   */
  preview?: boolean;
};

const placeOf = (h: HotspotRow): Place =>
  (['top', 'bottom', 'left', 'right'] as const).includes(h.placement as never)
    ? (h.placement as Place)
    : 'auto';
const btnOf = (h: HotspotRow): Btn => asAction(h.action).type as Btn;

/**
 * r090 (retours éditeur du 16/12, planche r090-bulle) : la bulle telle que le visiteur la verra, en lecture seule
 * (valeurs d'exemple ou de repli, comme le canevas ; aria-hidden, le contenu étant dans les champs), puis les champs
 * Titre et Texte cadrés, variables en puces. En tête d'Étape et du Hotspot.
 */
export function BubblePreview({
  idPrefix,
  editor,
  step,
  index,
  hotspot,
  catalog,
  readOnly,
  preview = true,
}: Props) {
  const { t } = useTranslation();
  const mode = usePreviewMode();
  const vp = varPreview(catalog, editor.variables, mode);
  const opts = asStepOptions(step.options);
  const aiMarked = !!(step.options as { aiText?: boolean } | null)?.aiText;
  const last = index === editor.steps.length - 1;
  const set = (patch: Partial<HotspotRow>) => editor.updateHotspot(hotspot.id, patch);
  const first =
    editor.hotspots.filter((h) => h.step_id === step.id).sort((a, b) => a.position - b.position)[0]?.id ===
    hotspot.id;
  /** La première saisie retire « Généré par IA, à vérifier » (L64 §3). */
  const clearAi = () =>
    aiMarked &&
    editor.updateStep(step.id, {
      options: {
        ...(step.options as Record<string, unknown>),
        aiText: undefined,
      } as unknown as StepRow['options'],
    });
  const ids = `bubble-${hotspot.id.slice(0, 8)}`;
  const titleId = idPrefix ? `${idPrefix}-title` : `${ids}-title`;
  const textId = idPrefix ? `${idPrefix}-body` : `${ids}-text`;

  return (
    <>
      {preview && (
        <>
          <p className="st-bubble__lbl">
            {t(mode === 'fallbacks' ? 'editor.bubble.previewFallbacks' : 'editor.bubble.previewExamples')}
          </p>
          <div className="st-bubble" aria-hidden="true">
            {/* data-gap-exempt : titre et texte d'une même bulle, serrés comme dans le lecteur */}
            <div className="st-bubble__card" data-gap-exempt>
              <b
                className="st-bubble__title"
                dangerouslySetInnerHTML={{
                  __html: vp.plainHtml(hotspot.title) || escapeHtml(t('editor.newHotspot')),
                }}
              />
              {hotspot.body.trim() && (
                <div
                  className="st-bubble__text p-rich"
                  dangerouslySetInnerHTML={{ __html: vp.html(hotspot.body) }}
                />
              )}
              <div className="st-bubble__foot">
                <span>{t('editor.bubble.count', { n: index + 1, total: editor.steps.length })}</span>
                {btnOf(hotspot) !== 'none' && (
                  <span className="st-bubble__btn">
                    {vp.text(opts.buttonLabel) || (last ? t('editor.hs.finish') : t('editor.hs.next'))}
                  </span>
                )}
              </div>
            </div>
          </div>
        </>
      )}
      <div className="st-bubble__fields">
        <VarTextField
          singleLine
          id={titleId}
          label={t('editor.bubble.titleLabel')}
          labelContent={t('editor.bubble.titleShort')}
          maxLength={200}
          catalog={catalog}
          canManage={!readOnly}
          disabled={readOnly}
          placeholder={t('editor.newHotspot')}
          value={hotspot.title}
          onChange={(v) => {
            if (v === hotspot.title) return;
            set({ title: v });
            // L38-9 : l'étape reprend le titre de sa première bulle tant qu'il n'a pas été saisi
            if (first && (!step.title.trim() || step.title === hotspot.title || titledByFile(step)))
              editor.updateStep(step.id, { title: v });
            clearAi();
          }}
        />
        <VarTextField
          id={textId}
          label={t('editor.bubble.textLabel')}
          labelContent={t('editor.bubble.textShort')}
          catalog={catalog}
          canManage={!readOnly}
          disabled={readOnly}
          hideCount
          rows={2}
          value={hotspot.body}
          onChange={(v) => {
            if (v === hotspot.body) return;
            set({ body: v });
            clearAi();
          }}
        />
      </div>
      {/* L30-02 : repère « IA » jusqu'à la prochaine modification manuelle */}
      <div className="st-bubble__meta">
        {!aiMarked && <AiBadge fieldKey={`hs:${hotspot.id}:body`} text={hotspot.body} />}
        {aiMarked && (
          <span className="ai-mention st-ai-mention">
            <Sparkles aria-hidden="true" />
            {t('ai.mention')}
          </span>
        )}
      </div>
    </>
  );
}

/** Lignes Position (5 icônes) et Bouton de la bulle, avec la ligne Vers ou Lien de l'action choisie. */
export function BubbleRows({ editor, index, hotspot, readOnly }: Omit<Props, 'catalog' | 'step'>) {
  const { t } = useTranslation();
  const action = asAction(hotspot.action);
  const set = (patch: Partial<HotspotRow>) => editor.updateHotspot(hotspot.id, patch);
  const setBtn = (type: Btn) => {
    const next: HotspotAction =
      type === 'goto'
        ? { type, stepId: editor.steps[Math.min(index + 1, editor.steps.length - 1)]?.id ?? '' }
        : type === 'url'
          ? { type, url: 'https://', newTab: true }
          : { type };
    set({ action: next });
  };
  const ids = `bubble-${hotspot.id.slice(0, 8)}`;
  const centered = unanchored(editor.steps.find((s) => s.id === hotspot.step_id));
  return (
    <>
      <Row label={t('editor.bubble.position')}>
        <SegmentedIcons<Place>
          label={t('editor.bubble.position')}
          value={placeOf(hotspot)}
          disabled={readOnly}
          offReason={centered ? `${ids}-pos-off` : undefined}
          onChange={(v) => set({ placement: v })}
          options={[
            { value: 'auto', label: t('editor.hs.autoPlacement'), icon: <Scan aria-hidden="true" /> },
            { value: 'top', label: t('editor.placement_top'), icon: <ArrowUp aria-hidden="true" /> },
            { value: 'bottom', label: t('editor.placement_bottom'), icon: <ArrowDown aria-hidden="true" /> },
            { value: 'left', label: t('editor.placement_left'), icon: <ArrowLeft aria-hidden="true" /> },
            { value: 'right', label: t('editor.placement_right'), icon: <ArrowRight aria-hidden="true" /> },
          ]}
        />
      </Row>
      {centered && (
        <p className="help st-bubble__off" id={`${ids}-pos-off`}>
          {t('editor.toPlace.positionOff')}
        </p>
      )}
      <Row label={t('editor.bubble.button')} htmlFor={`${ids}-btn`}>
        <Select
          id={`${ids}-btn`}
          disabled={readOnly}
          value={btnOf(hotspot)}
          onChange={(e) => setBtn(e.target.value as Btn)}
        >
          {(['next', 'goto', 'url', 'none'] as const).map((k) => (
            <option key={k} value={k}>
              {t(`editor.bubble.btn_${k}`)}
            </option>
          ))}
        </Select>
      </Row>
      {action.type === 'goto' && (
        <Row label={t('editor.bubble.target')} htmlFor={`${ids}-goto`}>
          <Select
            id={`${ids}-goto`}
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
        </Row>
      )}
      {action.type === 'url' && (
        <Row label={t('editor.bubble.link')} htmlFor={`${ids}-url`}>
          <input
            id={`${ids}-url`}
            className="input"
            type="url"
            disabled={readOnly}
            value={action.url}
            onChange={(e) => set({ action: { ...action, url: e.target.value } })}
          />
        </Row>
      )}
    </>
  );
}

/** Section « Bulle » en tête du panneau Étape : aperçu, puis Position et Bouton. */
export function StepBubble(props: Props) {
  const { t } = useTranslation();
  const hotspotId = props.hotspot.id;
  useEffect(() => takeAddedBubble(hotspotId), [hotspotId]);
  return (
    <Section title={t('editor.bubble.title')} className="st-bubble-sec">
      <BubblePreview {...props} preview={false} />
      <BubbleRows
        editor={props.editor}
        index={props.index}
        hotspot={props.hotspot}
        readOnly={props.readOnly}
      />
    </Section>
  );
}
