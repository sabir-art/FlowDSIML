import { useLayoutEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';

/**
 * r109 A5 (règle commune des retours visuels) : bouton d'action qui passe en état occupé pendant l'action.
 * Roue `loader-circle` de 16 px à gauche, libellé « …en cours » (`busyLabel`, ex. « Enregistrement… »),
 * `aria-busy`, désactivé ; sa largeur ne bouge pas (celle d'avant l'action est gardée).
 * Même balisage que `Button` de @flowdsiml/ui (classes fd-btn), qui ne transmet pas de référence pour la mesure.
 */
export function BusyButton({
  busy,
  busyLabel,
  variant,
  icon,
  disabled,
  style,
  className = '',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  busy: boolean;
  busyLabel: string;
  variant?: 'primary';
  icon?: ReactNode;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const width = useRef<number | undefined>(undefined);
  // Largeur mesurée tant que le bouton est au repos : gardée pendant l'action
  useLayoutEffect(() => {
    if (!busy && ref.current) width.current = ref.current.offsetWidth;
  });
  const shown = busy ? <LoaderCircle className="spin" size={16} /> : icon;
  return (
    <button
      type="button"
      {...props}
      ref={ref}
      className={['fd-btn', variant && `fd-btn--${variant}`, className].filter(Boolean).join(' ')}
      disabled={busy || disabled}
      aria-busy={busy || undefined}
      style={busy && width.current ? { ...style, width: width.current } : style}
    >
      {shown && (
        <span className="fd-btn__icon" aria-hidden="true">
          {shown}
        </span>
      )}
      {busy ? busyLabel : children}
    </button>
  );
}
