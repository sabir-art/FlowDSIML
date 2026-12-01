import { useTranslation } from 'react-i18next';
import { FREE_SPOTLIGHT } from '@flowdsiml/manifest';
import { Slider, Switch } from '@flowdsiml/ui';
import type { DemoEditor } from '../useDemoEditor';
import { asSettings, freeSpotlightOf, type StepRow } from '../types';
import { unit } from '../../../lib/format';
import { Help, Preview, SectionTitle } from '../../../components/inspector/Inspector';

/** Largeur de référence d'une capture : la taille du halo est en px à cette échelle (comme le canevas). */
const REF_W = 1280;

/**
 * EXT-02 §6.3 : panneau « Projecteur ». Réglage de toute la démo : un halo suit le pointeur du visiteur
 * sur les étapes capture, le reste est assombri. Taille du halo (px à l'échelle d'une capture de 1 280 px)
 * et assombrissement ; halo fixe si le visiteur préfère moins d'animations.
 * INSPECTOR-01 v1.1 : aide derrière « ? », halo montré sur la vignette de l'étape (Connexité), section « Halo »
 * en lignes « libellé | curseur | valeur ».
 */
export function SpotlightPanel({
  editor,
  step,
  readOnly,
}: {
  editor: DemoEditor;
  step?: StepRow;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const settings = asSettings(editor.demo!.settings);
  const sp = freeSpotlightOf(settings);
  const set = (patch: Partial<typeof sp>) =>
    editor.updateDemo({ settings: { ...settings, spotlight: { ...sp, ...patch } } });
  // Les touches d'un curseur règlent sa valeur, pas l'étape (raccourcis de l'éditeur)
  const keep = (e: { key: string; stopPropagation: () => void }) => {
    if (/^(Arrow|Home$|End$|Page)/.test(e.key)) e.stopPropagation();
  };
  // Comme le canevas : halo au repos sur le premier hotspot de l'étape, sinon au centre
  const hs = step
    ? editor.hotspots.filter((h) => h.step_id === step.id).sort((a, b) => a.position - b.position)[0]
    : undefined;
  const src = step?.kind === 'image' && step.image_path ? editor.imageUrls[step.image_path] : undefined;
  return (
    <div className="sp-panel">
      <div className="sec">
        <Switch
          label={t('editor.spotlight.enable')}
          help={<Help text={t('editor.spotlight.help')} />}
          checked={sp.enabled}
          disabled={readOnly}
          aria-describedby="sp-help"
          onChange={(e) => set({ enabled: e.target.checked })}
        />
        <p className="sr-only" id="sp-help">
          {t('editor.spotlight.help')}
        </p>
        {sp.enabled && src && (
          <Preview
            src={src}
            alt={t('editor.spotlight.preview')}
            dim={sp.dim / 100}
            halo={{
              x: hs ? hs.x + hs.w / 2 : 0.5,
              y: hs ? hs.y + hs.h / 2 : 0.5,
              r: sp.size / 2 / REF_W,
            }}
          />
        )}
      </div>
      <div className="sec">
        <SectionTitle>{t('editor.spotlight.halo')}</SectionTitle>
        <div className="insp-slide" onKeyDown={keep}>
          <span className="insp-slide__k" id="sp-size">
            {t('editor.spotlight.sizeShort')}
          </span>
          <Slider
            aria-label={t('editor.spotlight.size')}
            min={FREE_SPOTLIGHT.size.min}
            max={FREE_SPOTLIGHT.size.max}
            step={10}
            value={sp.size}
            valueText={unit(sp.size, 'px')}
            disabled={readOnly || !sp.enabled}
            onChange={(v) => set({ size: v })}
          />
          <span className="insp-slide__v" aria-hidden="true">
            {unit(sp.size, 'px')}
          </span>
        </div>
        <div className="insp-slide" onKeyDown={keep}>
          <span className="insp-slide__k" id="sp-dim">
            {t('editor.spotlight.dimShort')}
          </span>
          <Slider
            aria-label={t('editor.spotlight.dim')}
            min={FREE_SPOTLIGHT.dim.min}
            max={FREE_SPOTLIGHT.dim.max}
            step={5}
            value={sp.dim}
            valueText={unit(sp.dim, '%')}
            disabled={readOnly || !sp.enabled}
            onChange={(v) => set({ dim: v })}
          />
          <span className="insp-slide__v" aria-hidden="true">
            {unit(sp.dim, '%')}
          </span>
        </div>
      </div>
      {/* Planche v1.1 : le réglage du mouvement réduit dans sa propre section */}
      <div className="sec">
        <Switch
          label={t('editor.spotlight.fixedShort')}
          help={<Help text={t('editor.spotlight.fixed')} />}
          checked={sp.fixedOnReducedMotion}
          disabled={readOnly || !sp.enabled}
          onChange={(e) => set({ fixedOnReducedMotion: e.target.checked })}
        />
      </div>
    </div>
  );
}
