import { CircleDot, Move, SquareDashed, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { RectFields } from './RectFields';
import { unanchored } from '../bubbleAnchor';
import type { DemoEditor } from '../useDemoEditor';
import { asSettings, type HotspotRow, type Selection, freeSpotlightOf } from '../types';
import { useVarCatalog } from '../../../lib/varCatalog';
import { Switch } from '@flowdsiml/ui';
import { Section, SectionTitle } from '../../../components/inspector/Inspector';
import { backToHotspot } from '../focusTitle';
import { BubblePreview, BubbleRows } from './StepBubble';
import { SHOW_SOON } from '../../../lib/bientot';

/**
 * Panneau « Hotspot sélectionné » (INSPECTOR-01 v1.1) : Bulle, Guidage, Position et taille, puis le pied. Recette
 * du 01/12 : la position et le bouton de la bulle sont dans le panneau Étape (Bulle et « Boutons de la bulle »), le
 * bouton d'appel à l'action dans Bouton d'action, la voix dans Voix off, la rédaction dans l'Assistant.
 */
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
  // L46 : catalogue des variables (libellés, exemples, replis)
  const catalog = useVarCatalog(editor.variables);
  const set = (patch: Partial<HotspotRow>) => editor.updateHotspot(hotspot.id, patch);
  const demoSpotlight = asSettings(editor.demo!.settings).mode === 'spotlight';
  const style = demoSpotlight ? 'spotlight' : hotspot.style === 'spotlight' ? 'spotlight' : 'beacon';
  const step = editor.steps.find((st) => st.id === hotspot.step_id);
  const guide = [
    { key: 'beacon', icon: <CircleDot aria-hidden="true" />, label: t('editor.hs.typeHotspot') },
    { key: 'spotlight', icon: <SquareDashed aria-hidden="true" />, label: t('editor.hs.typeZone') },
  ] as const;
  const index = step ? editor.steps.indexOf(step) : 0;

  return (
    <div className="hs-panel" onKeyDown={(e) => backToHotspot(e, hotspot.id)}>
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
          {/* Recette du 01/12 : Position et Bouton de la bulle, pour chaque hotspot (mêmes lignes qu'Étape) */}
          <BubbleRows editor={editor} index={index} hotspot={hotspot} readOnly={readOnly} />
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
          {/* r113 : type « libre » pas encore disponible, non rendu (plus de « Bientôt ») */}
          {SHOW_SOON && (
            <button type="button" role="radio" aria-checked={false} aria-disabled="true" disabled>
              <Move aria-hidden="true" />
              {t('editor.hs.typeFree')}
              <span className="soon-text">{t('shell.soon')}</span>
            </button>
          )}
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

      {/* Bulle au centre : sa position enregistrée ne sert à rien tant qu'elle n'est pas placée */}
      {!unanchored(step) && (
        <RectFields
          id="hs-rect"
          rect={hotspot}
          disabled={readOnly}
          onChange={(r) => set({ x: r.x, y: r.y, w: r.w, h: r.h })}
        />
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
