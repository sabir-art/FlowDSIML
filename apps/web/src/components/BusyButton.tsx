import { useLayoutEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';

/** Marge intérieure gardée de chaque côté du libellé occupé (un bouton de 40 px en a 20 au repos). */
const SIDE = 12;

/** Largeur du bouton avec sa roue de 16 px et ce libellé, sans toucher au document (0 si on ne peut pas mesurer). */
function widthFor(el: HTMLElement, label: string): number {
  const css = getComputedStyle(el);
  const pen = document.createElement('canvas').getContext?.('2d');
  if (!pen) return 0;
  const px = (v: string) => Number.parseFloat(v) || 0;
  pen.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
  const sides = [css.paddingLeft, css.paddingRight].reduce((sum, v) => sum + Math.min(SIDE, px(v)), 0);
  const edges = px(css.borderLeftWidth) + px(css.borderRightWidth) + px(css.columnGap);
  return Math.ceil(pen.measureText(label).width + 16 + sides + edges);
}

/**
 * r109 A5 (règle commune des retours visuels) : bouton d'action qui passe en état occupé pendant l'action.
 * - Roue `loader-circle` de 16 px à gauche, libellé « …en cours » (`busyLabel`, ex. « Enregistrement… »),
 *   `aria-busy="true"`.
 * - Il garde sa couleur pleine et ne réagit pas aux clics (décision UX du 24/12) : jamais `disabled` pendant l'action,
 *   l'aspect pâli est réservé aux boutons vraiment indisponibles. Le focus clavier reste donc sur le bouton.
 * - Sa largeur ne bouge pas : la place du libellé occupé est réservée dès le repos, pour qu'il ne déborde jamais.
 *   `reserve={false}` : libellé qui change pendant l'action (« Publication… 3/12 »), le bouton s'élargit alors.
 * Même balisage que `Button` de @flowdsiml/ui (classes fd-btn), qui ne transmet pas de référence pour la mesure.
 * `bare` : bouton d'une maquette, `className` donne toutes ses classes (ex. « btn btn-primary »).
 */
export function BusyButton({
  busy,
  busyLabel,
  variant,
  bare = false,
  reserve = true,
  icon,
  disabled,
  className = '',
  onClick,
  children,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'style'> & {
  busy: boolean;
  busyLabel: string;
  variant?: 'primary' | 'danger';
  bare?: boolean;
  reserve?: boolean;
  icon?: ReactNode;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const rest = useRef(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!busy) el.style.width = '';
    const fit = () => {
      const needed = busy || reserve ? widthFor(el, busyLabel) : 0;
      el.style.minWidth = needed ? `${needed}px` : '';
      if (!busy) rest.current = el.offsetWidth;
    };
    fit();
    // Largeur du repos gardée si elle est plus grande que celle du libellé occupé
    if (busy && rest.current) el.style.width = `${rest.current}px`;
    // Police chargée après coup : nouvelle mesure
    let live = true;
    if (document.fonts?.status === 'loading') void document.fonts.ready.then(() => live && fit());
    return () => {
      live = false;
    };
  }, [busy, busyLabel, reserve, children]);
  const shown = busy ? <LoaderCircle className="spin" size={16} aria-hidden="true" /> : icon;
  const classes = bare ? [className] : ['fd-btn', variant && `fd-btn--${variant}`, className];
  return (
    <button
      type="button"
      {...props}
      ref={ref}
      className={classes.filter(Boolean).join(' ')}
      disabled={disabled && !busy}
      aria-busy={busy || undefined}
      onClick={(e) => {
        // Occupé : le clic ne fait rien, et n'envoie pas non plus le formulaire (Entrée dans un champ comprise)
        if (busy) e.preventDefault();
        else onClick?.(e);
      }}
    >
      {bare
        ? shown
        : shown && (
            <span className="fd-btn__icon" aria-hidden="true">
              {shown}
            </span>
          )}
      {busy ? busyLabel : children}
    </button>
  );
}
