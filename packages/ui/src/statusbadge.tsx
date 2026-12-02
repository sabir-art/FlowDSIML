import type { HTMLAttributes, ReactNode } from 'react';
import './statusbadge.css';

/** BADGE-01 : familles sémantiques. Le prune est réservé à la marque et aux types de démo. */
export type StatusTone = 'success' | 'info' | 'attention' | 'danger' | 'neutral';

/**
 * BADGE-01 (INVITE-01 §8) : pastille de statut, fond teinté et texte de la même teinte, 22 px, rayon des
 * étiquettes. Le texte porte le sens, la couleur le renforce : un statut n'est jamais une couleur seule.
 */
export function StatusBadge({
  tone = 'neutral',
  className = '',
  children,
  ...rest
}: {
  tone?: StatusTone;
  className?: string;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'children'>) {
  return (
    <span
      className={`fd-status-badge fd-status-badge--${tone}${className ? ` ${className}` : ''}`}
      data-tone={tone}
      {...rest}
    >
      {children}
    </span>
  );
}
