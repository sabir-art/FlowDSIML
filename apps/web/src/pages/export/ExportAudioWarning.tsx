import { useTranslation } from 'react-i18next';
import { RotateCcw, TriangleAlert } from 'lucide-react';

/**
 * Export MP4 : le son d'une ou plusieurs étapes vidéo est resté illisible après un nouvel essai ; la vidéo est
 * livrée, ces étapes y sont muettes (décision UX du 10/12). Encart d'avertissement dans l'état « Vidéo prête », entre
 * le titre et le téléchargement ; il ne prend pas le focus.
 */
export function ExportAudioWarning({ steps, onRetry }: { steps: number[]; onRetry: () => void }) {
  const { t } = useTranslation();
  const list = new Intl.ListFormat(t('errors.listLocale'), { type: 'conjunction' }).format(steps.map(String));
  return (
    <div className="fd-alert fd-alert--warning exp-audio-warn" role="status">
      <TriangleAlert aria-hidden="true" />
      <div>
        <p>{t('export.warnAudioMp4', { count: steps.length, steps: list })}</p>
        <button type="button" className="fd-btn fd-btn--secondary fd-btn--sm" onClick={onRetry}>
          <RotateCcw aria-hidden="true" />
          {t('export.retryMp4')}
        </button>
      </div>
    </div>
  );
}
