import { useTranslation } from 'react-i18next';
import { QuotaDialog } from '../QuotaDialog';
import { formatNumber } from '../../lib/format';
import type { AiFeature, AiStatus } from '../../lib/ai';

/**
 * L48-B §5 : quota mensuel de l'Assistance IA épuisé (requêtes, voix de synthèse ou sous-titres). L'entrée
 * reste active et ouvre « Limite atteinte » : conséquence, chiffres lus dans l'état de l'IA, et
 * « Disponible à nouveau le 1er {mois} ».
 */
export function AiQuotaDialog({
  status,
  feature,
  onClose,
}: {
  status: AiStatus;
  feature: AiFeature;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const key = feature === 'voice' ? 'tts' : feature === 'captions' ? 'stt' : 'ai';
  const num = (n: number) => formatNumber(Math.round(n));
  const value =
    key === 'ai'
      ? t('usage.requests', {
          used: num(status.used),
          limit: num(status.quota ?? 0),
          count: status.quota ?? 0,
        })
      : t('usage.minutes', {
          used: num((key === 'tts' ? (status.ttsUsed ?? 0) : (status.sttUsed ?? 0)) / 60),
          limit: num((key === 'tts' ? (status.ttsQuota ?? 0) : (status.sttQuota ?? 0)) / 60),
        });
  const month = status.renewsOn
    ? new Intl.DateTimeFormat(i18n.language, { month: 'long' }).format(new Date(status.renewsOn))
    : null;
  return (
    <QuotaDialog
      title={t('quota.title')}
      body={t(`usage.blocked.${key}`)}
      figures={t('quota.figure', { name: t(`usage.rows.${key}`), value })}
      renews={month ? t('quota.firstOf', { month }) : null}
      onClose={onClose}
    />
  );
}
