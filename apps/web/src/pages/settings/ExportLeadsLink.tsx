import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../lib/errors';
import { exportAllLeads } from '../analytics/analyticsExports';

/**
 * AD-01 : « Gardez une copie : Exporter les leads (CSV) », dans la fenêtre « Supprimer l'espace ». Tous les leads de l'espace, sur
 * tout l'historique, ceux des démos en corbeille compris : la suppression les efface aussi. La fenêtre reste ouverte.
 */
export function ExportLeadsLink({ wsId }: { wsId: string }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');
  return (
    <p>
      {t('workspace.deleteCopy')}{' '}
      <button
        type="button"
        className="mk-link-inline"
        aria-disabled={busy || undefined}
        onClick={() => {
          if (busy) return;
          setBusy(true);
          setSaid('');
          exportAllLeads(wsId)
            .then(() => setSaid(t('workspace.deleteCopyDone')))
            .catch((e: unknown) => setSaid(errorMessage(t, e)))
            .finally(() => setBusy(false));
        }}
      >
        {t('workspace.deleteCopyLeads')}
      </button>{' '}
      <span role="status">{said}</span>
    </p>
  );
}
