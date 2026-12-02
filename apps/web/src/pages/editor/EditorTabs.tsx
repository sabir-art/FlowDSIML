import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChartColumn, Mail, Pencil, Play, Users } from 'lucide-react';

/**
 * Lot 3 : onglets segmentés au centre de l'en-tête de l'éditeur. Édition et Aperçu basculent sur place ;
 * Analytics, Leads et Visiteurs ouvrent les pages de la démo.
 */
export function EditorTabs({
  demoId,
  previewing,
  canPreview,
  canLeads,
  onEdit,
  onPreview,
}: {
  demoId: string;
  /** Aperçu ouvert (EDT-12 : le segmenté passe sur « Aperçu »). */
  previewing: boolean;
  canPreview: boolean;
  canLeads: boolean;
  onEdit: () => void;
  onPreview: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="ed-tabs">
      <div className="ed-tabs__modes" role="radiogroup" aria-label={t('editor.mode')}>
        {/* EDT-12 : le segmenté passe sur « Aperçu » pendant l'aperçu */}
        <button type="button" aria-checked={!previewing} role="radio" onClick={onEdit}>
          <Pencil aria-hidden="true" />
          {t('editor.modeEdit')}
        </button>
        <button
          type="button"
          aria-checked={previewing}
          role="radio"
          onClick={onPreview}
          disabled={!canPreview}
        >
          <Play aria-hidden="true" />
          {t('editor.preview')}
        </button>
      </div>
      {/* §9 : mêmes onglets que les autres vues de la démo */}
      <Link to={`/demos/${demoId}/analytics`}>
        <ChartColumn aria-hidden="true" />
        {t('nav.analytics')}
      </Link>
      {canLeads && (
        <Link to={`/demos/${demoId}/leads`}>
          <Mail aria-hidden="true" />
          {t('kpi.leads')}
        </Link>
      )}
      <Link to={`/demos/${demoId}/visitors`}>
        <Users aria-hidden="true" />
        {t('demoViews.visitors')}
      </Link>
    </div>
  );
}
