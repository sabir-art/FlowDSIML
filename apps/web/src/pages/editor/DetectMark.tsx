import type { LucideIcon } from 'lucide-react';
import { EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Au-delà, les étiquettes se couvriraient : elles s'ouvrent au survol ou au focus, le contour reste. */
export const LABELS_SHOWN = 3;

/**
 * Contour pointillé et étiquette d'une donnée encore lisible, sur une capture (ED-01) ou une page HTML (ED-07) :
 * « Nom · Flouter · Ignorer ». `box` : en % ou en px du cadre ; `side` : bords où l'étiquette se retourne.
 */
export function DetectMark({
  box,
  side,
  quiet,
  type,
  main,
  onMain,
  onIgnore,
  readOnly,
}: {
  box: { left: string; top: string; width: string; height: string };
  side: { above: boolean; end: boolean };
  quiet: boolean;
  /** Nature de la donnée (« Nom »). */
  type: string;
  main: { Icon: LucideIcon; label: string };
  onMain: () => void;
  onIgnore: () => void;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const cls = ['canvas-detect', side.above && 'is-above', side.end && 'is-end', quiet && 'is-quiet'];
  return (
    <div className={cls.filter(Boolean).join(' ')} style={box}>
      <span
        className="canvas-detect__label"
        role="group"
        aria-label={t('editor.detect.group', { type })}
        // Ni zone tracée ni sélection de l'étape sous l'étiquette
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span>{type}</span>
        {!readOnly && (
          <>
            <button type="button" className="canvas-detect__blur" onClick={onMain}>
              <main.Icon aria-hidden="true" />
              {main.label}
            </button>
            <button type="button" onClick={onIgnore}>
              <EyeOff aria-hidden="true" />
              {t('editor.detect.ignore')}
            </button>
          </>
        )}
      </span>
    </div>
  );
}

/**
 * L'étiquette disparaît avec son bouton : le focus va à la suivante, sinon à `next`, sinon au panneau. Jamais dans une page
 * HTML : Ctrl Z n'y atteint pas l'éditeur.
 */
export function focusNextMark(next?: () => HTMLElement | null | undefined) {
  requestAnimationFrame(() => {
    (
      document.querySelector<HTMLElement>('.canvas-detect__blur') ??
      next?.() ??
      document.getElementById('ed-tool-title')
    )?.focus({ preventScroll: true });
  });
}
