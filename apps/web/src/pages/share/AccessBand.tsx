import { AtSign, Globe, KeyRound, Mail } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * L65 §3 : accès de la démo en résumé (tuile d'icône, nom de l'accès et ligne d'aide), avec « Changer l'accès »
 * qui ouvre la section Accès.
 */
export function AccessBand({
  mode,
  editable,
  onChange,
}: {
  /** Mode d'accès de la démo (link, password, invite, domain). */
  mode: string;
  editable: boolean;
  onChange: () => void;
}) {
  const { t } = useTranslation();
  const AccessIcon =
    mode === 'password' ? KeyRound : mode === 'invite' ? Mail : mode === 'domain' ? AtSign : Globe;
  return (
    <div className="shl-access">
      <span className="shl-access__tile">
        <AccessIcon aria-hidden="true" />
      </span>
      <span className="shl-access__tx">
        <b>{t(`access.mode.${mode}`)}</b>
        {/* Recette L65 : ligne d'aide du bandeau sans point final */}
        <small>{t(`access.bandHelp.${mode}`)}</small>
        {editable && (
          <button type="button" className="link-button shl-access__link" onClick={onChange}>
            {t('share.changeAccess')}
          </button>
        )}
      </span>
      {editable && (
        <button type="button" className="fd-btn fd-btn--sm shl-access__btn" onClick={onChange}>
          {t('share.changeAccess')}
        </button>
      )}
    </div>
  );
}
