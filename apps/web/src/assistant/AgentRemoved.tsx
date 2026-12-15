import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldAlert } from 'lucide-react';

/**
 * AGENT-01 §1 ter (spec agent-01-confirmations.md, décision UX du 15/12) : le serveur retire de ce que montre l'agent
 * toute adresse d'origine inconnue et la remplace par « [adresse retirée] ». Une note dit pourquoi, une seule fois sous
 * le message, la question ou la carte ; la mention s'affiche atténuée, non cliquable.
 */
export function RemovedNote() {
  const { t } = useTranslation();
  return (
    <p className="ai-ag-removed">
      <ShieldAlert aria-hidden="true" />
      {t('agent.removed.note')}
    </p>
  );
}

/** Texte avec la mention « [adresse retirée] » en atténué ; le reste tel quel. */
export function Marked({ text }: { text: string }) {
  const { t } = useTranslation();
  const mark = t('agent.removed.mark');
  if (!text.includes(mark)) return <>{text}</>;
  const parts = text.split(mark);
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {p}
          {i < parts.length - 1 && <span className="ai-ag-removed__mark">{mark}</span>}
        </Fragment>
      ))}
    </>
  );
}
