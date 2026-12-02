import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Award, BellRing, CircleX, Clock } from 'lucide-react';
import { StatusBadge, type StatusTone } from '@flowdsiml/ui';
import { type LearnerStatus } from './progress';

export const ICON = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const;
export const PAGE = 50;
export const NNBSP = String.fromCharCode(0x202f);
export const pct = (r: number) => `${Math.round(r * 100)}${NNBSP}%`;

export const STATUS_ICON: Record<LearnerStatus, ReactNode> = {
  done: <Award {...ICON} />,
  active: <Clock {...ICON} />,
  stale: <BellRing {...ICON} />,
  quiz: <CircleX {...ICON} />,
};
// BADGE-01 : pastille de statut (Terminé vert, En cours bleu, À relancer orange, Quiz non validé framboise)
const STATUS_TONE: Record<LearnerStatus, StatusTone> = {
  done: 'success',
  active: 'info',
  stale: 'attention',
  quiz: 'danger',
};
const STATUS_CLASS: Record<LearnerStatus, string> = {
  done: 'done',
  active: 'prog',
  stale: 'relance',
  quiz: 'quiz',
};

export function LearnerBadge({ status, children }: { status: LearnerStatus; children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <StatusBadge tone={STATUS_TONE[status]} className={`st-badge ${STATUS_CLASS[status]}`}>
      {children ?? t(`learners.status.${status}`)}
    </StatusBadge>
  );
}

/** Barre de progression d'un apprenant (audit L50 X1 : même couleur, validé ou non ; le statut le dit). */
export function ProgressBar({ value }: { value: number }) {
  const { t } = useTranslation();
  return (
    <span className="lp">
      <span
        className="fd-bar fd-bar--h"
        role="img"
        aria-label={t('learners.progressAria', { pct: pct(value) })}
      >
        <span className="fd-bar__fill" style={{ width: `${Math.round(value * 100)}%` }} />
      </span>
      <span>{pct(value)}</span>
    </span>
  );
}
