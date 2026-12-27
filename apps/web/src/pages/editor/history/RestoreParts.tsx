/** « Rétablir » d'une ligne de l'Historique (AGENT-03, AG3-6) : mentions sous la ligne et bouton, communs à toutes les lignes. */
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../auth/AuthProvider';
import { formatDate } from '../../../lib/format';
import { restoredContext, restoreRefOf, targetOf, type LogRow, type RestoreState } from './historyModel';

/** Droits, état calculé, action et ligne en cours. */
export interface RestoreProps {
  can: boolean;
  stateOf: (row: LogRow) => RestoreState;
  /** L'étape supprimée est encore dans la version en ligne. */
  onlineOf: (row: LogRow) => boolean;
  onRestore: (row: LogRow) => void;
  busy: number | null;
}

const longDate = (d: Date | string) =>
  formatDate(typeof d === 'string' ? d : d.toISOString(), { day: 'numeric', month: 'long', year: 'numeric' });
const reasonId = (row: LogRow) => `hi-why-${row.id}`;
const reasonKey = (reason: 'step' | 'file') =>
  reason === 'file' ? 'history.voiceFileMissing' : 'history.restoreBlockedStep';

export function RestoreNotes({ row, rs }: { row: LogRow; rs: RestoreProps }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const rst = rs.stateOf(row);
  const online = rs.onlineOf(row);
  const steps = restoreRefOf(row)?.kind === 'steps';
  return (
    <>
      {(rst.kind === 'available' || (rst.kind === 'blocked' && !rs.can)) && (
        <small>
          {t('history.restoreUntil', { date: longDate(rst.until) })}
          {online && ` · ${t('history.online')}`}
        </small>
      )}
      {rst.kind === 'blocked' && rs.can && <small id={reasonId(row)}>{t(reasonKey(rst.reason))}</small>}
      {rst.kind === 'restored' && (
        <small>
          {t(rst.by && rst.by === user?.id ? 'history.restoredOn' : 'history.restoredOnBy', {
            date: longDate(rst.at),
            context: restoredContext(row),
          })}
        </small>
      )}
      {rst.kind === 'purged' && (
        <small>
          {steps
            ? t('history.purgedSteps', { count: targetOf(row.summary_params).count ?? 1 })
            : t('history.purged')}
          {online && ` · ${t('history.onlineStill')}`}
        </small>
      )}
      {rst.kind === 'back' && <small>{t('history.alreadyBack')}</small>}
    </>
  );
}

export function RestoreButton({
  row,
  rs,
  what,
  text,
}: {
  row: LogRow;
  rs: RestoreProps;
  what: string;
  /** Texte du bouton, « Rétablir » par défaut. */
  text?: string;
}) {
  const { t } = useTranslation();
  const rst = rs.stateOf(row);
  if (!rs.can || (rst.kind !== 'available' && rst.kind !== 'blocked')) return null;
  return (
    <button
      type="button"
      className="btn btn-secondary btn-sm"
      aria-label={text ? t('history.restoreAllLabel', { text, what }) : t('history.restoreLabel', { what })}
      {...(rst.kind === 'blocked'
        ? { 'aria-disabled': true, 'aria-describedby': reasonId(row), title: t(reasonKey(rst.reason)) }
        : {})}
      disabled={rs.busy === row.id}
      onClick={() => {
        if (rst.kind === 'available') rs.onRestore(row);
      }}
    >
      {text ?? t('history.restore')}
    </button>
  );
}
