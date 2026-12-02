import { useId } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { TriangleAlert } from 'lucide-react';
import { Modal } from '@flowdsiml/ui';
import { supportHref } from '../lib/support';
import { useWorkspace } from '../workspace/WorkspaceProvider';

/**
 * L48-B §5 : la fonction existe mais un quota de l'espace est atteint. Conséquence, chiffres lus dans
 * l'état de l'interface (jamais en dur), « Voir l'utilisation » et « Demander plus à la DSI ».
 * Gabarit MODAL-01 (`Modal`) : tuile d'icône, titre, bouton Fermer, pied avec les actions à droite.
 */
export function QuotaDialog({
  title,
  body,
  figures,
  renews,
  onClose,
}: {
  title: string;
  /** Conséquence (« Ajout de fichiers bloqué… »). */
  body: string;
  /** Chiffres (« Stockage : 500 Mo sur 500 Mo »). */
  figures: string;
  /** Quota mensuel : date de remise à zéro. */
  renews?: string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { current } = useWorkspace();
  const id = useId();
  const ask = current
    ? supportHref(current.settings, t('usage.askSubject', { workspace: current.name }))
    : null;
  return (
    <Modal
      open
      onClose={onClose}
      icon={<TriangleAlert />}
      title={title}
      closeLabel={t('common.close')}
      describedBy={`${id}-b`}
      className="quota-dialog"
      footer={
        <>
          <Link className="fd-btn" to="/settings/usage" onClick={onClose}>
            {t('quota.seeUsage')}
          </Link>
          {ask && (
            <a
              className="fd-btn fd-btn--primary"
              href={ask}
              target={ask.startsWith('https') ? '_blank' : undefined}
              rel="noopener noreferrer"
            >
              {t('usage.ask')}
            </a>
          )}
        </>
      }
    >
      <p id={`${id}-b`}>{body}</p>
      <p className="quota-dialog__figures">{figures}</p>
      {renews && <p className="fd-muted">{t('quota.renews', { date: renews })}</p>}
    </Modal>
  );
}
