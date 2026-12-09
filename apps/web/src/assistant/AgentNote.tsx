/**
 * AGENT-01 · Note d'erreur du journal de l'assistant (maquette docs/ux/maquettes/refonte/agent-01-refus/refus.html) :
 * tuile d'icône de 24 px, phrase en gras, explication atténuée, au plus deux boutons secondaires. Jamais de code
 * technique, jamais de navigation (spec agent-01-refus-erreurs.md §1).
 */
import { useTranslation } from 'react-i18next';
import { CircleAlert, Clock, Gauge, Power, Shield, ShieldAlert, WifiOff } from 'lucide-react';
import type { Note, NoteIcon } from './agentNotes';

const ICONS: Record<NoteIcon, typeof Clock> = {
  'wifi-off': WifiOff,
  'circle-alert': CircleAlert,
  clock: Clock,
  gauge: Gauge,
  shield: Shield,
  power: Power,
  'shield-alert': ShieldAlert,
};
const TONE = { neutral: 'neu', attention: 'att', danger: 'dng' } as const;

export function AgentNote({
  note,
  onRetry,
  onModel,
}: {
  note: Note;
  /** Absent : la demande ne peut pas être renvoyée telle quelle, pas de « Réessayer ». */
  onRetry?: () => void;
  onModel: () => void;
}) {
  const { t } = useTranslation();
  const Icon = ICONS[note.icon];
  const actions = note.actions.filter((a) => a !== 'retry' || onRetry);
  return (
    <div className={`ai-ag-nt ${TONE[note.tone]}`}>
      <span className="ai-ag-ni">
        <Icon aria-hidden="true" />
      </span>
      <div className="ai-ag-nx">
        <b>{t(`agent.note.${note.key}.title`, note.params)}</b>
        <p>{t(`agent.note.${note.key}.body`, note.params)}</p>
        {actions.length > 0 && (
          <div className="ai-ag-na">
            {actions.map((a) => (
              <button
                key={a}
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={a === 'retry' ? onRetry : onModel}
              >
                {t(`agent.note.${a}`)}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
