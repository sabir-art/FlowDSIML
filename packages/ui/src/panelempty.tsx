import type { ReactNode } from 'react';
import './panelempty.css';

/**
 * P1-4 (spec editeur-densite-p1 §4, maquette lot3-editeur cta-vide) : état vide d'un panneau de
 * l'éditeur. Centré, une icône Lucide de 24 px dans une pastille de 48 px, un titre, une phrase grise
 * (2 lignes au plus), puis l'action qui crée l'élément : un bouton primaire `sm`, et au besoin des
 * boutons secondaires à côté. Pas d'illustration.
 */
export function PanelEmpty({
  icon,
  title,
  body,
  actions,
  className = '',
}: {
  icon: ReactNode;
  title: string;
  body?: ReactNode;
  /** Bouton primaire `sm` avec icône, suivi des éventuels boutons secondaires. */
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`fd-pe ${className}`.trim()}>
      <span className="fd-pe__icon" aria-hidden="true">
        {icon}
      </span>
      <h4 className="fd-pe__title">{title}</h4>
      {body && <p className="fd-pe__body">{body}</p>}
      {actions && <div className="fd-pe__actions">{actions}</div>}
    </div>
  );
}
