/**
 * Lien d'évitement (WCAG 2.4.1) : premier arrêt de Tab, caché jusqu'au focus, il mène au contenu principal
 * (#main). Celui de la coque est dans Layout ; les écrans hors coque (éditeur, vues d'une démo, Présentateur,
 * Quiz) posent celui-ci en tête (audit clavier n° 3). Style : .skip-link (styles/app/coque.css).
 */
import { useTranslation } from 'react-i18next';

export function SkipLink({ target = 'main' }: { target?: string }) {
  const { t } = useTranslation();
  return (
    <a
      className="skip-link"
      href={`#${target}`}
      onClick={(e) => {
        // Routage par le hash : on déplace le focus sans changer l'adresse
        e.preventDefault();
        document.getElementById(target)?.focus();
      }}
    >
      {t('a11y.skip')}
    </a>
  );
}
