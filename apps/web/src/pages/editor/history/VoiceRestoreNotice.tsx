import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import type { DemoEditor } from '../useDemoEditor';
import type { StepRow } from '../types';
import { useRestoreNotice } from './useRestoreNotice';
import './history.css';

/**
 * AGENT-03 §2 : en haut de l'outil Voix off d'une étape sans voix, si l'assistant en a supprimé une il y a moins de
 * 30 jours : « La voix off de cette étape a été supprimée le 12 décembre. », puis « Rétablir » (même geste que
 * l'Historique).
 */
export function VoiceRestoreNotice({ editor, step }: { editor: DemoEditor; step: StepRow }) {
  const { t } = useTranslation();
  const n = useRestoreNotice(editor, { kind: 'voice', stepId: step.id }, !step.voice_path);
  if (!n.row) return n.dialog;
  return (
    <div className="hi-notice">
      <Info aria-hidden="true" />
      <p>
        {t('history.notice.voice', { date: n.date })}{' '}
        <button type="button" className="link-button" disabled={n.busy} onClick={n.restore}>
          {t('history.restore')}
        </button>
      </p>
      {n.dialog}
    </div>
  );
}
