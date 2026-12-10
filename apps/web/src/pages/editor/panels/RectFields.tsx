import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SectionTitle } from '../../../components/inspector/Inspector';
import { intlLocale } from '@flowdsiml/core';

type Rect = { x: number; y: number; w: number; h: number };

const KEYS = ['x', 'y', 'w', 'h'] as const;
const MIN = 0.01;

/** Zone ajustée pour rester dans la capture (0 à 100 %), taille minimale 1 %. */
export function clampRect(r: Rect): Rect {
  const w = Math.min(1, Math.max(MIN, r.w));
  const h = Math.min(1, Math.max(MIN, r.h));
  return { x: Math.min(1 - w, Math.max(0, r.x)), y: Math.min(1 - h, Math.max(0, r.y)), w, h };
}

/**
 * L34 (WCAG 2.5.7) : position et taille d'une zone en pourcentage de la capture, alternative au glisser sur le
 * canevas (un clic sur les flèches du champ ou une saisie suffit).
 */
export function RectFields({
  id,
  rect,
  disabled,
  onChange,
}: {
  id: string;
  rect: Rect;
  disabled?: boolean;
  onChange: (r: Rect) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="sec">
      <SectionTitle id={`${id}-t`} help={t('editor.rect.help')}>
        {t('editor.rect.title')}
      </SectionTitle>
      {/* INSPECTOR-01 v1.1 : X / Y / L / H en 2 × 2, lettre en préfixe dans le champ (comme la Zone du Recadrage) */}
      <div className="insp-xywh" role="group" aria-labelledby={`${id}-t`}>
        {KEYS.map((k) => (
          <PctField
            key={k}
            id={`${id}-${k}`}
            short={t(`editor.rect.${k}Short`)}
            long={t(`editor.rect.${k}`)}
            min={k === 'w' || k === 'h' ? 1 : 0}
            value={Math.round(rect[k] * 1000) / 10}
            disabled={disabled}
            onValue={(v) => onChange(clampRect({ ...rect, [k]: v / 100 }))}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Planche v1.1 : « 24,3 % », nombre écrit à la française et unité collée au nombre. Champ texte décimal (la virgule
 * et le point sont acceptés) ; flèches haut et bas : ± 1 (Maj : ± 0,1). Le reflet invisible du nombre place l'unité.
 */
export function PctField({
  id,
  short,
  long,
  min = 0,
  value,
  disabled,
  onValue,
}: {
  id: string;
  /** Lettre affichée dans le champ (X, Y, L, H…) et nom complet lu par le lecteur d'écran. */
  short: string;
  long: string;
  min?: number;
  value: number;
  disabled?: boolean;
  onValue: (v: number) => void;
}) {
  const { i18n } = useTranslation();
  const fmt = (v: number) =>
    new Intl.NumberFormat(intlLocale(i18n.language), { maximumFractionDigits: 1 }).format(v);
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? fmt(value);
  const parse = (s: string) => Number(s.replace(/[\s\u00a0\u00a0%]/g, '').replace(',', '.'));
  return (
    <div className="insp-xywh__f insp-xywh__f--pct">
      <label htmlFor={id}>
        <span aria-hidden="true">{short}</span>
        <span className="sr-only">{long}</span>
      </label>
      <input
        id={id}
        className="input input-sm"
        type="text"
        inputMode="decimal"
        disabled={disabled}
        value={shown}
        onFocus={() => setDraft(fmt(value))}
        onBlur={() => setDraft(null)}
        onChange={(e) => {
          setDraft(e.target.value);
          const v = parse(e.target.value);
          if (e.target.value.trim() && Number.isFinite(v)) onValue(Math.min(100, Math.max(min, v)));
        }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          e.preventDefault();
          // Les flèches changent la valeur, pas d'étape (raccourci de l'éditeur)
          e.stopPropagation();
          const step = (e.shiftKey ? 0.1 : 1) * (e.key === 'ArrowUp' ? 1 : -1);
          const v = Math.min(100, Math.max(min, Math.round((value + step) * 10) / 10));
          setDraft(fmt(v));
          onValue(v);
        }}
      />
      <span className="insp-xywh__val" aria-hidden="true">
        <span className="insp-xywh__mirror">{shown}</span>
        {'\u00a0%'}
      </span>
    </div>
  );
}
