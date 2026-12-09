/**
 * AGENT-01 · Refus poli (spec agent-01-refus-erreurs.md §2, maquette refus.html) : la note du refus, puis, dans une
 * réponse à part, le texte proposé en citation (Lecture seule) et les étapes à faire soi-même. Jamais de lien ni de
 * navigation : « Changer de mode » ouvre seulement le menu du bouclier.
 */
import { useTranslation } from 'react-i18next';
import { AgentNote } from './AgentNote';
import { declineNote, type Decline } from './agentNotes';
import { inline, type Inline } from './agentReply';

function Parts({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) =>
        p.strong ? <strong key={i}>{p.text}</strong> : p.em ? <em key={i}>{p.text}</em> : p.text,
      )}
    </>
  );
}

export function AgentDecline({
  decline,
  viewer,
  onMode,
}: {
  decline: Decline;
  viewer: boolean;
  onMode: () => void;
}) {
  const { t } = useTranslation();
  const note = declineNote(decline, viewer);
  // Un Lecteur ne reçoit ni texte à copier ni étapes de modification : son rôle ne le permet pas
  const role = note.key === 'viewer';
  return (
    <>
      <AgentNote note={note} onModel={() => undefined} onMode={onMode} />
      {!role && decline.kind === 'read_only' && decline.proposal && (
        <div className="ai-as-msg is-assistant">
          <div className="ai-as-text ai-ag-reply ai-ag-quote">
            {t('agent.note.quote', { text: decline.proposal })}
          </div>
        </div>
      )}
      {!role && decline.steps.length > 0 && (
        <div className="ai-as-msg is-assistant">
          <div className="ai-as-text ai-ag-reply">
            <p>{t('agent.note.yourself')}</p>
            <ol className="ai-ag-steps">
              {decline.steps.map((s, i) => (
                <li key={i}>
                  <Parts parts={inline(s)} />
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </>
  );
}
