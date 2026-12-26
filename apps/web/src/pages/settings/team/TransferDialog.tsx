import { useState } from 'react';
import { Crown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { transferOwnership } from '../api';

/**
 * AD-09 : « Transférer la propriété à … ? ». Le nom de l'espace est à saisir, comme pour le supprimer. Échec : dit
 * dans la fenêtre, qui reste ouverte.
 */
export function TransferDialog({
  ws,
  person,
  onClose,
  onDone,
}: {
  ws: { id: string; name: string };
  person: { user_id: string; name: string };
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  return (
    <ConfirmDialog
      open
      icon={<Crown />}
      title={t('members.transferTitle', { name: person.name })}
      body={
        <>
          <p>{t('members.transferNew', { name: person.name, ws: ws.name })}</p>
          <p>{t('members.transferYou')}</p>
          <p>{t('members.transferPlan')}</p>
        </>
      }
      confirmLabel={t('members.transfer')}
      busyLabel={t('members.transferBusy')}
      error={error}
      requireText={ws.name}
      requireLabel={
        <>
          {t('workspace.typeName1')} <b>{ws.name}</b> {t('workspace.typeName2')}
        </>
      }
      onConfirm={async () => {
        setError(null);
        const { error: failed } = await transferOwnership(ws.id, person.user_id);
        if (failed) {
          setError(t('members.transferFailed'));
          return false;
        }
        await onDone();
      }}
      onClose={onClose}
    />
  );
}
