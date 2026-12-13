import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { QuotaDialog } from '../components/QuotaDialog';
import { formatDate, formatNumber } from '../lib/format';
import { aiBlock, audioLeft, quotaRenewal, type AiFeature, type AiStatus } from '../lib/ai';
import { intlLocale } from '@flowdsiml/core';

/**
 * L48-B §5 : quota mensuel de l'Assistance IA épuisé (requêtes, voix de synthèse ou sous-titres). L'entrée
 * reste active et ouvre « Limite atteinte » : conséquence, chiffres lus dans l'état de l'IA, et
 * « Disponible à nouveau le 1er {mois} » (le mois suivant).
 */
export function AiQuotaDialog({
  status,
  feature,
  audio,
  onClose,
}: {
  status: AiStatus;
  feature: AiFeature;
  /** Voix, sous-titres : c'est le quota audio (minutes) qui est épuisé, et non celui des requêtes. */
  audio?: boolean;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const isAudio =
    (feature === 'voice' || feature === 'captions') && (audio ?? audioLeft(status, feature) === 0);
  const key = !isAudio ? 'ai' : feature === 'voice' ? 'tts' : 'stt';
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
  const renewal = quotaRenewal(status.renewsOn);
  const month = new Intl.DateTimeFormat(intlLocale(i18n.language), { month: 'long' }).format(renewal);
  // Recette PLAN-01 : la voix prend la phrase d'effet datée (« bloquée jusqu'au 1er décembre 2026 ») ;
  // l'Assistance IA et les sous-titres gardent usage.blocked.*
  const body =
    key === 'tts'
      ? t('usage.effect.tts', {
          date: formatDate(renewal.toISOString(), { day: 'numeric', month: 'long', year: 'numeric' }),
        })
      : t(`usage.blocked.${key}`);
  return (
    <QuotaDialog
      title={t('quota.title')}
      body={body}
      figures={t('quota.figure', { name: t(`usage.rows.${key}`), value })}
      renews={t('quota.firstOf', { month })}
      onClose={onClose}
    />
  );
}

/**
 * Décision UX du 02/12 : toutes les entrées de l'IA ouvrent « Limite atteinte » quand le quota du mois est
 * épuisé. `gate` l'ouvre et répond true si la demande ne doit pas partir ; `show` l'ouvre après un refus du
 * serveur (429), avec la date qu'il renvoie (`audio` : refus du quota de minutes). `dialog` se place une fois dans le rendu de l'entrée.
 */
export function useAiQuotaGate(status: AiStatus | null) {
  const [open, setOpen] = useState<{ status: AiStatus; feature: AiFeature; audio?: boolean } | null>(null);
  // `current` : statut attendu par l'action (useAiStatus().ready), plus frais que celui du dernier rendu
  const show = (feature: AiFeature, renewsOn?: string | null, audio?: boolean, current?: AiStatus | null) => {
    const s = current ?? status;
    if (s) setOpen({ status: { ...s, renewsOn: renewsOn ?? s.renewsOn }, feature, audio });
  };
  const gate = (feature: AiFeature, current?: AiStatus | null) => {
    if (aiBlock(current ?? status, feature) !== 'quota') return false;
    show(feature, undefined, undefined, current);
    return true;
  };
  const dialog: ReactNode = open ? (
    <AiQuotaDialog
      status={open.status}
      feature={open.feature}
      audio={open.audio}
      onClose={() => setOpen(null)}
    />
  ) : null;
  return { gate, show, dialog };
}
