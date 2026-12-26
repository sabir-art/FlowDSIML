import { Eye } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * ED-07 : « Détections ignorées » du panneau « Flou ou masque », sur une page HTML (le nom) ou une capture (la nature de la
 * donnée : son texte n'est jamais gardé). « Ne plus ignorer » la signale de nouveau ; Ctrl Z annule.
 */
export function IgnoredDetections({
  items,
  readOnly,
}: {
  items: ReadonlyArray<{ key: string; label: string; restore: () => void }>;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  if (!items.length) return null;
  return (
    <section className="flo-sec" aria-labelledby="flo-left">
      <h3 className="flo-h" id="flo-left">
        {t('editor.detect.ignoredTitle')} <span className="flo-n">{items.length}</span>
      </h3>
      <ul className="flo-list">
        {items.map((it) => (
          <li key={it.key} className="flo-row">
            <span className="flo-pick">
              <Eye aria-hidden="true" />
              <span className="flo-t">{it.label}</span>
            </span>
            {!readOnly && (
              <button
                type="button"
                className="mk-link-inline"
                data-ignored-restore=""
                aria-label={t('editor.detect.restoreOf', { text: it.label })}
                onClick={it.restore}
              >
                {t('editor.detect.restore')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
