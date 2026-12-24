import type { ReactNode } from 'react';
import './emptystate.css';

/**
 * EMPTY-01, revu par la recette r109 (A1) : état vide unique de l'app.
 *  - premier usage : `illustration`, 2 ou 3 lignes abstraites (un carré et deux barres grises), sans aucun
 *    texte lisible (décorative : aria-hidden), puis un titre, une phrase et les actions ;
 *  - `action` : l'action principale (bouton primaire, la même que celle de l'en-tête), puis une secondaire au
 *    plus ; centrées, empilées en pleine largeur à 390 px si elles ne tiennent pas sur une ligne ;
 *  - aucun résultat : `icon` (Lucide, 20 px), sans illustration ;
 *  - vide dans un panneau : `size="compact"`, une ligne de texte gris, sans illustration ni bouton.
 */
export function EmptyState({
  illustration,
  icon,
  title,
  body,
  action,
  size = 'page',
  level = 2,
  live = false,
  className = '',
}: {
  /** Nombre de lignes de l'illustration abstraite (premier usage). */
  illustration?: 2 | 3;
  icon?: ReactNode;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  size?: 'page' | 'compact';
  level?: 2 | 3;
  /** Annoncé quand il apparaît (résultat d'une recherche, d'un filtre). */
  live?: boolean;
  className?: string;
}) {
  const H = level === 3 ? 'h3' : 'h2';
  if (size === 'compact')
    return (
      <p className={`fd-es fd-es--compact ${className}`.trim()} role={live ? 'status' : undefined}>
        {title}
      </p>
    );
  return (
    <div className={`fd-es ${className}`.trim()} role={live ? 'status' : undefined}>
      {illustration ? (
        // Aucun texte : des barres grises seulement, pour qu'on ne les prenne pas pour de vraies données
        <div className="fd-es__ill" aria-hidden="true">
          {Array.from({ length: illustration }, (_, i) => (
            <span key={i} className="fd-es__ill-row">
              <span className="fd-es__ill-sq" />
              <span className="fd-es__ill-bars">
                <span className="fd-es__ill-bar" />
                <span className="fd-es__ill-bar fd-es__ill-bar--short" />
              </span>
            </span>
          ))}
        </div>
      ) : (
        icon && (
          <span className="fd-es__icon" aria-hidden="true">
            {icon}
          </span>
        )
      )}
      <H className="fd-es__title">{title}</H>
      {body && <p className="fd-es__body">{body}</p>}
      {action && <div className="fd-es__action">{action}</div>}
    </div>
  );
}
