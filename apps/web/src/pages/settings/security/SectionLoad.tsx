import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadError, Sk } from '../../../components/Skeleton';

/**
 * ERR-01 §1.2 : section de Sécurité dont les valeurs ne sont pas encore lues. Pendant la lecture, un
 * squelette à la place des réglages ; en échec, LoadError (role="alert", focus sur son titre, Réessayer).
 * Aucun champ n'est rendu : la section ne s'inscrit pas auprès d'« Enregistrer ».
 */
export function SectionLoad({
  title,
  help,
  failed,
  onRetry,
}: {
  title: string;
  help: string;
  failed: boolean;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <section className="stg-sec" aria-labelledby={`${id}-t`} aria-busy={!failed || undefined}>
      <div className="stg-sec__head">
        <div>
          <h2 id={`${id}-t`}>{title}</h2>
          <p>{help}</p>
        </div>
      </div>
      {failed ? (
        <LoadError title={t('loading.pageError')} body={t('loading.errorBody')} onRetry={onRetry} />
      ) : (
        <div className="stg-row" data-skeleton="">
          <div className="stg-text" data-gap-exempt="">
            <Sk w="40%" h={14} />
            <Sk w="70%" h={12} />
          </div>
          <div className="stg-ctl">
            <Sk w="100%" h={36} />
          </div>
        </div>
      )}
    </section>
  );
}
