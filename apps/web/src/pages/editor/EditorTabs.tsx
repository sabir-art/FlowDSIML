import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChartColumn, Mail, Pencil, Play, Users } from 'lucide-react';

/**
 * Lot 3 : onglets segmentés au centre de l'en-tête de l'éditeur. Édition et Aperçu basculent sur place ;
 * Analytics, Leads et Visiteurs ouvrent les pages de la démo. D3 : sous 1 280 px (`compact`), les onglets inactifs
 * passent en icônes de 32 px, libellé en infobulle et en aria-label ; seul l'onglet actif garde son libellé.
 */
export function EditorTabs({
  demoId,
  previewing,
  canPreview,
  canLeads,
  compact,
  onEdit,
  onPreview,
}: {
  demoId: string;
  /** Aperçu ouvert (EDT-12 : le segmenté passe sur « Aperçu »). */
  previewing: boolean;
  canPreview: boolean;
  canLeads: boolean;
  /** Sous 1 280 px. */
  compact: boolean;
  onEdit: () => void;
  onPreview: () => void;
}) {
  const { t } = useTranslation();
  /** Contenu et attributs d'un onglet : icône seule (infobulle, aria-label) s'il est inactif en mode compact. */
  const tab = (icon: ReactNode, label: string, active: boolean) =>
    compact && !active
      ? { className: 'is-icon', 'aria-label': label, 'data-tip': label, children: icon }
      : {
          children: (
            <>
              {icon}
              {label}
            </>
          ),
        };
  return (
    <div className="ed-tabs">
      <div className="ed-tabs__modes" role="radiogroup" aria-label={t('editor.mode')}>
        {/* EDT-12 : le segmenté passe sur « Aperçu » pendant l'aperçu */}
        <button
          type="button"
          aria-checked={!previewing}
          role="radio"
          onClick={onEdit}
          {...tab(<Pencil aria-hidden="true" />, t('editor.modeEdit'), !previewing)}
        />
        <button
          type="button"
          aria-checked={previewing}
          role="radio"
          onClick={onPreview}
          disabled={!canPreview}
          {...tab(<Play aria-hidden="true" />, t('editor.preview'), previewing)}
        />
      </div>
      {/* §9 : mêmes onglets que les autres vues de la démo */}
      <Link
        to={`/demos/${demoId}/analytics`}
        {...tab(<ChartColumn aria-hidden="true" />, t('nav.analytics'), false)}
      />
      {canLeads && (
        <Link to={`/demos/${demoId}/leads`} {...tab(<Mail aria-hidden="true" />, t('kpi.leads'), false)} />
      )}
      <Link
        to={`/demos/${demoId}/visitors`}
        {...tab(<Users aria-hidden="true" />, t('demoViews.visitors'), false)}
      />
    </div>
  );
}
