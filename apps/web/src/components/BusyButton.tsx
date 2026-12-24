import { useLayoutEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';

/**
 * r109 A5 (règle commune des retours visuels, précisée par l'UX le 24/12) : bouton d'action occupé pendant l'action.
 * - Ni le libellé ni la largeur ne changent : la roue `loader-circle` de 16 px prend la place de l'icône, ou se met
 *   devant le libellé, sur la marge intérieure.
 * - Le texte en cours (`busyLabel`, ex. « Enregistrement… ») est annoncé par une région `role="status"` masquée.
 * - `aria-busy="true"`, couleur pleine, clics et Entrée ignorés : jamais `disabled` pendant l'action, l'aspect pâli est
 *   réservé aux boutons vraiment indisponibles. Le focus clavier reste donc sur le bouton.
 * Même balisage que `Button` de @flowdsiml/ui (classes fd-btn), qui ne transmet pas de référence pour la mesure.
 * `bare` : bouton d'une maquette, `className` donne toutes ses classes (ex. « btn btn-primary »).
 */
export function BusyButton({
  busy,
  busyLabel,
  variant,
  bare = false,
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
  icon?: ReactNode;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const rest = useRef(0);
  // Largeur au repos, gardée pendant l'action ; la roue ajoutée devant le libellé prend sur la marge intérieure
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!busy) {
      rest.current = el.offsetWidth;
      return;
    }
    if (rest.current) Object.assign(el.style, { width: `${rest.current}px`, paddingInline: '0' });
    return () => {
      Object.assign(el.style, { width: '', paddingInline: '' });
    };
  }, [busy, children]);
  const shown = busy ? <LoaderCircle className="spin" size={16} aria-hidden="true" /> : icon;
  const classes = bare ? [className] : ['fd-btn', variant && `fd-btn--${variant}`, className];
  return (
    <>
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
        {children}
      </button>
      <span className="sr-only" role="status">
        {busy ? busyLabel : ''}
      </span>
    </>
  );
}
