import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

/**
 * « Publier » de la fenêtre Partager (PUB-02) : la page publie sur place (`onPublish`), ou le bouton est un lien
 * vers l'éditeur avec la fenêtre Publier ouverte. `blocked` : raison qui empêche de publier (infobulle).
 */
export function PublishCta({
  demoId,
  onPublish,
  blocked = null,
  className = '',
}: {
  demoId: string;
  onPublish?: () => void;
  blocked?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const id = useId();
  const cls = `fd-btn fd-btn--primary${className ? ` ${className}` : ''}`;
  if (blocked)
    return (
      <>
        <button type="button" className={cls} aria-disabled="true" aria-describedby={id} data-tip={blocked}>
          {t('publish.publish')}
        </button>
        <span className="sr-only" id={id}>
          {blocked}
        </span>
      </>
    );
  return onPublish ? (
    <button type="button" className={cls} onClick={onPublish}>
      {t('publish.publish')}
    </button>
  ) : (
    <Link className={cls} to={`/demos/${demoId}/edit?publier=1`}>
      {t('publish.publish')}
    </Link>
  );
}
