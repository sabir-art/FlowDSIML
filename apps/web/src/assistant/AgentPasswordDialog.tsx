/**
 * AGENT-01 C3 · Mot de passe tapé par la personne (spec agent-01-confirmations.md §2) : MODAL-01, tuile cadenas, le champ
 * `PasswordInput` commun tel quel (œil après une frappe, `new-password`), 8 caractères au moins. Le focus va dans le
 * champ ; Entrée enregistre quand le bouton est actif. La valeur part directement à Partager › Accès : jamais au modèle,
 * ni dans la carte, le journal ou l'Historique.
 */
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock } from 'lucide-react';
import { Button, Modal } from '@flowdsiml/ui';
import { PasswordInput } from '@flowdsiml/ui/password-react';

const MIN = 8;

export function AgentPasswordDialog({
  change,
  onSave,
  onCancel,
}: {
  /** La démo a déjà un mot de passe : « Changer le mot de passe de la démo ? ». */
  change: boolean;
  /** Clic sur « Enregistrer le mot de passe » : son libellé exact et la valeur tapée (gardée hors de l'assistant). */
  onSave: (label: string, password: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [value, setValue] = useState('');
  const label = t('agent.confirm.set_password.confirm');
  const ready = value.length >= MIN;
  return (
    <Modal
      open
      onClose={onCancel}
      icon={<Lock />}
      tone="default"
      title={t(change ? 'agent.confirm.set_password.titleChange' : 'agent.confirm.set_password.title')}
      closeLabel={t('common.close')}
      className="dialog-confirm"
      footer={
        <>
          <Button onClick={onCancel}>{t('common.cancel')}</Button>
          <Button type="submit" form={`${id}-f`} variant="primary" disabled={!ready}>
            {label}
          </Button>
        </>
      }
    >
      <form
        id={`${id}-f`}
        className="dialog-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) onSave(label, value);
        }}
      >
        <div className="dialog-body">
          <p>{t('agent.confirm.set_password.body')}</p>
          {change && <p>{t('agent.confirm.set_password.changeNote')}</p>}
        </div>
        <div className="fd-modal__field">
          <label htmlFor={`${id}-p`}>{t('agent.confirm.set_password.field')}</label>
          <PasswordInput
            id={`${id}-p`}
            autoComplete="new-password"
            minLength={MIN}
            maxLength={200}
            value={value}
            placeholder={t('agent.confirm.set_password.placeholder')}
            aria-describedby={`${id}-h`}
            onChange={(e) => setValue(e.target.value)}
          />
          <p className="ai-pw-help" id={`${id}-h`}>
            {t('agent.confirm.set_password.help')}
          </p>
        </div>
      </form>
    </Modal>
  );
}
