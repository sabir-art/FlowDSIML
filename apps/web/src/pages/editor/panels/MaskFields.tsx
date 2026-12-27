import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import { MASK_INTENSITY, MASK_SHAPES, MASK_TINTS, maskIntensity, type MaskTint } from '@flowdsiml/manifest';
import { Slider } from '@flowdsiml/ui';
import { Ban, Info } from 'lucide-react';
import { Fold, Help, Section } from '../../../components/inspector/Inspector';
import { useTranslation } from 'react-i18next';
import { RectFields } from './RectFields';
import type { MaskRect } from '../types';
import { unit } from '../../../lib/format';

type Style = NonNullable<MaskRect['style']>;
const SWATCHES = [
  { key: 'slate', color: '#2A2F3A' },
  { key: 'light', color: '#E3E6EC' },
  { key: 'white', color: '#FFFFFF' },
] as const;
const HEX = /^#[0-9a-fA-F]{6}$/;
const TINTS = Object.keys(MASK_TINTS) as MaskTint[];

/** Groupe de boutons radio : les flèches changent le choix et déplacent le focus (COMP-01). */
function radioKey<T>(e: KeyboardEvent<HTMLElement>, list: readonly T[], i: number, pick: (v: T) => void) {
  const d =
    e.key === 'ArrowRight' || e.key === 'ArrowDown'
      ? 1
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
        ? -1
        : 0;
  if (!d) return;
  e.preventDefault();
  // Les flèches règlent le masque, pas l'étape (raccourci de l'éditeur)
  e.stopPropagation();
  const n = (i + d + list.length) % list.length;
  pick(list[n]!);
  const group = e.currentTarget.parentElement;
  requestAnimationFrame(() => (group?.children[n] as HTMLElement | undefined)?.focus());
}

/** Couleur moyenne d'une bande de quelques pixels autour de la zone (masque discret). */
async function detectColor(url: string, m: MaskRect): Promise<string | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0);
    const pad = 6;
    const x0 = Math.max(0, Math.floor(m.x * c.width) - pad);
    const y0 = Math.max(0, Math.floor(m.y * c.height) - pad);
    const x1 = Math.min(c.width, Math.ceil((m.x + m.w) * c.width) + pad);
    const y1 = Math.min(c.height, Math.ceil((m.y + m.h) * c.height) + pad);
    const d = ctx.getImageData(x0, y0, x1 - x0, y1 - y0).data;
    const w = x1 - x0;
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      const px = (i / 4) % w;
      const py = Math.floor(i / 4 / w);
      // Seulement la bande extérieure
      if (px >= pad && px < w - pad && py >= pad && py < y1 - y0 - pad) continue;
      r += d[i]!;
      g += d[i + 1]!;
      b += d[i + 2]!;
      n++;
    }
    if (!n) return null;
    const hex = (v: number) =>
      Math.round(v / n)
        .toString(16)
        .padStart(2, '0');
    return `#${hex(r)}${hex(g)}${hex(b)}`.toUpperCase();
  } catch {
    return null;
  }
}

/**
 * Réglages d'une zone masquée : Flou, Pixels ou Aplat (couleur pleine, texte facultatif), forme, teinte et place. Sert au
 * panneau de l'étape (BlurPanel) et à la fenêtre « Page entière ». `mask` : la zone ; `url` : l'image où elle est posée.
 */
export function MaskFields({
  id = 'mk',
  mask: m,
  n,
  url,
  readOnly,
  patch,
  scope,
  scopeNote,
}: {
  /** Début des identifiants : deux panneaux peuvent être ouverts ensemble. */
  id?: string;
  mask: MaskRect;
  /** Numéro de la zone. */
  n: number;
  url: string | undefined;
  readOnly: boolean;
  patch: (p: Partial<MaskRect>) => void;
  /** Portée de la zone (« Appliquer à toutes les étapes ») et son résumé, si elle en a une. */
  scope?: ReactNode;
  scopeNote?: string;
}) {
  const { t } = useTranslation();
  const [detected, setDetected] = useState<string | null>(null);
  const [hex, setHex] = useState(m.color ?? '#2A2F3A');

  useEffect(() => setHex(m.color ?? '#2A2F3A'), [m.color]);
  useEffect(() => {
    if (m.style !== 'solid' || !url) return;
    let alive = true;
    void detectColor(url, m).then((c) => alive && setDetected(c));
    return () => {
      alive = false;
    };
    // Recalcul quand la zone bouge
  }, [url, m.style, m.x, m.y, m.w, m.h]); // eslint-disable-line react-hooks/exhaustive-deps
  const style: Style = m.style ?? 'blur';
  const shape = m.shape ?? 'rect';
  const tint: MaskTint = m.tint && m.tint in MASK_TINTS ? m.tint : 'none';
  // Valeur réellement rendue : une zone d'avant ce réglage montre son rendu d'origine, pas 12
  const intensity = maskIntensity(m);

  /** Propriété de la forme, pas une erreur : aide grise, sous le choix de la forme et sous la rubrique repliée. */
  const cornersNote = (id?: string) =>
    shape === 'rect' ? null : (
      <p className="flo-corners" id={id}>
        <Info size={14} aria-hidden="true" />
        <span>{t('editor.blur.cornersHelp')}</span>
      </p>
    );

  const styles: Style[] = ['blur', 'pixels', 'solid'];
  return (
    <div className="hs-panel blur-panel">
      {/* INSPECTOR-01 v1.1 (planche « Écran ») : la zone choisie, Effet et Intensité en lignes ; l'information sur
          l'incrustation derrière « ? » */}
      <Section
        title={t('editor.blurN', { n })}
        help={`${t(`editor.blur.help_${style}`)} ${t('editor.blur.burnInfo')}`}
      >
        <div className="field blur-field">
          <span className="label">
            <span id={`${id}-style`}>{t('editor.blur.effect')}</span>
          </span>
          <div
            className="fd-segmented blur-seg blur-styles"
            role="radiogroup"
            aria-labelledby={`${id}-style`}
          >
            {styles.map((st, i) => (
              <button
                key={st}
                type="button"
                role="radio"
                aria-checked={style === st}
                tabIndex={style === st ? 0 : -1}
                disabled={readOnly}
                onClick={() => patch({ style: st })}
                onKeyDown={(e) => radioKey(e, styles, i, (v) => patch({ style: v }))}
              >
                {t(`editor.blur.${st}`)}
              </button>
            ))}
          </div>
        </div>
        {style !== 'solid' && (
          <>
            <div
              className="insp-slide"
              // Les touches du curseur règlent l'intensité, pas l'étape (raccourcis de l'éditeur)
              onKeyDown={(e) => {
                if (/^(Arrow|Home$|End$|Page)/.test(e.key)) e.stopPropagation();
              }}
            >
              <span className="insp-slide__k" id={`${id}-int`}>
                {t('editor.blur.intensity')}
              </span>
              <Slider
                aria-labelledby={`${id}-int`}
                aria-describedby={`${id}-int-h`}
                min={MASK_INTENSITY.min}
                max={MASK_INTENSITY.max}
                value={intensity}
                valueText={unit(intensity, 'px')}
                disabled={readOnly}
                onChange={(v) => patch({ intensity: v })}
              />
              <span className="insp-slide__v" aria-hidden="true">
                {unit(intensity, 'px')}
              </span>
            </div>
            <p className="insp-slide-help" id={`${id}-int-h`}>
              {t('editor.blur.intensityHelp')}
            </p>
          </>
        )}
        {style === 'solid' && (
          <>
            <div className="field blur-field">
              <span className="label" id={`${id}-l`}>
                {t('editor.blur.color')}
              </span>
              <div className="swatches" role="group" aria-labelledby={`${id}-l`}>
                {SWATCHES.map((sw) => (
                  <button
                    key={sw.key}
                    type="button"
                    aria-label={t(`editor.blur.sw.${sw.key}`)}
                    aria-pressed={(m.color ?? '#2A2F3A').toUpperCase() === sw.color}
                    disabled={readOnly}
                    style={{ background: sw.color }}
                    onClick={() => patch({ color: sw.color })}
                  />
                ))}
                <button
                  type="button"
                  aria-label={t('editor.blur.sw.detected')}
                  aria-pressed={!!detected && (m.color ?? '').toUpperCase() === detected}
                  disabled={readOnly || !detected}
                  className="sw-detected"
                  style={detected ? { background: detected } : undefined}
                  onClick={() => detected && patch({ color: detected })}
                />
              </div>
              <div className="color-row">
                <span
                  className="swatch"
                  style={{ background: HEX.test(hex) ? hex : m.color }}
                  aria-hidden="true"
                />
                <input
                  className="input input-sm t-mono"
                  value={hex}
                  maxLength={7}
                  disabled={readOnly}
                  aria-label={t('editor.blur.hex')}
                  onChange={(e) => {
                    setHex(e.target.value);
                    if (HEX.test(e.target.value)) patch({ color: e.target.value.toUpperCase() });
                  }}
                />
              </div>
              <span className="help">{t('editor.blur.detectedHelp')}</span>
            </div>
            <div className="field blur-field">
              <label htmlFor={`${id}-t`}>
                {t('editor.blur.text')} <span className="opt">{t('editor.hs.optional')}</span>
              </label>
              <input
                id={`${id}-t`}
                className="input input-sm"
                maxLength={60}
                disabled={readOnly}
                value={m.text ?? ''}
                placeholder={t('editor.blur.textPlaceholder')}
                onChange={(e) => patch({ text: e.target.value })}
              />
            </div>
          </>
        )}
      </Section>

      {/* Pareto : Forme, Teinte, Position et taille et la portée, repliés (aucune fonction retirée) */}
      <Fold
        title={t('editor.blur.moreFold')}
        closedNote={cornersNote()}
        // Recette r087 (a), P3 : le résumé annonce aussi la copie sur toutes les étapes
        summary={`${t(`editor.blur.shape_${shape}`)}${style !== 'solid' ? ` · ${t(`editor.blur.tint_${tint}`)}` : ''}${scopeNote ? ` · ${scopeNote}` : ''}`}
      >
        <div className="field blur-field">
          <span className="label" id={`${id}-shape`}>
            {t('editor.blur.shape')}
          </span>
          <div
            className="fd-segmented blur-seg"
            role="radiogroup"
            aria-labelledby={`${id}-shape`}
            aria-describedby={shape === 'rect' ? undefined : `${id}-corners`}
          >
            {MASK_SHAPES.map((sh, i) => (
              <button
                key={sh}
                type="button"
                role="radio"
                aria-checked={shape === sh}
                tabIndex={shape === sh ? 0 : -1}
                disabled={readOnly}
                onClick={() => patch({ shape: sh })}
                onKeyDown={(e) => radioKey(e, MASK_SHAPES, i, (v) => patch({ shape: v }))}
              >
                {t(`editor.blur.shape_${sh}`)}
              </button>
            ))}
          </div>
          {cornersNote(`${id}-corners`)}
        </div>
        {style !== 'solid' && (
          <div className="blur-field">
            <span className="label">
              <span id={`${id}-tint`}>{t('editor.blur.tint')}</span>
              <Help text={t('editor.blur.tintHelp')} />
            </span>
            <div
              className="blur-tints"
              role="radiogroup"
              aria-labelledby={`${id}-tint`}
              aria-describedby={`${id}-tint-h`}
            >
              {TINTS.map((k, i) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={tint === k}
                  aria-label={t(`editor.blur.tint_${k}`)}
                  title={t(`editor.blur.tint_${k}`)}
                  tabIndex={tint === k ? 0 : -1}
                  disabled={readOnly}
                  style={MASK_TINTS[k] ? { background: MASK_TINTS[k]! } : undefined}
                  onClick={() => patch({ tint: k })}
                  onKeyDown={(e) => radioKey(e, TINTS, i, (v) => patch({ tint: v }))}
                >
                  {k === 'none' && <Ban aria-hidden="true" />}
                </button>
              ))}
            </div>
            <p className="sr-only" id={`${id}-tint-h`}>
              {t('editor.blur.tintHelp')}
            </p>
          </div>
        )}
        {
          <RectFields
            id={id === 'mk' ? 'blur-rect' : `${id}-rect`}
            rect={m}
            disabled={readOnly}
            onChange={(r) => patch({ x: r.x, y: r.y, w: r.w, h: r.h })}
          />
        }
        {scope}
      </Fold>
    </div>
  );
}
