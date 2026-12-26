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

// ───────────────────────── Publier : « Revoir l'étape » et « Voir » ─────────────────────────

const reveals = new Set<() => void>();
/** Page HTML : amène à l'écran le premier nom repéré, quand Publier y renvoie. */
export function onReveal(f: () => void) {
  reveals.add(f);
  return () => void reveals.delete(f);
}

/** Ce que Publier demande à revoir : une donnée encore lisible, une donnée ignorée, ou une image importée. */
export type ReviewFocus = 'open' | 'ignored' | 'imported' | 'cuts';
const TARGET = {
  open: '.canvas-detect__blur',
  ignored: '[data-ignored-restore]',
  imported: '[data-imported-note]',
  cuts: '[data-cuts]',
} as const;

/**
 * Focus sur l'étiquette de la donnée (ou sur « Ne plus ignorer ») une fois l'étape affichée : une page HTML se charge. 3 s au
 * plus, et jamais si la personne est déjà passée à autre chose.
 */
export function focusReview(what: ReviewFocus) {
  const start = document.activeElement;
  const end = Date.now() + 3000;
  let asked = 0;
  const look = () => {
    const now = document.activeElement;
    if (now && now !== document.body && now !== start && now.isConnected && now.id !== 'ed-tool-title')
      return;
    const el = document.querySelector<HTMLElement>(TARGET[what]);
    if (el) return el.focus();
    // Rien à l'écran : le nom est peut-être plus bas dans la page
    if (what === 'open' && Date.now() - asked > 500) {
      asked = Date.now();
      for (const f of reveals) f();
    }
    if (Date.now() < end) window.setTimeout(look, 100);
  };
  requestAnimationFrame(() => requestAnimationFrame(look));
}
