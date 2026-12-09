/**
 * AGENT-01 · lien de partage créé par l'agent (spec agent-01-outils-reportes.md §4) : il n'apparaît que dans la carte,
 * dans un champ en lecture seule (mono, 13 px) suivi de « Copier ». Le bouton devient « Copié » avec une coche pendant
 * 2 s, et l'annonce polie dit « Lien copié. ». Le modèle ne reçoit jamais l'adresse.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy } from 'lucide-react';

export function AgentShareLink({ url, name }: { url: string; name: string }) {
  const { t } = useTranslation();
  const id = useId();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      return;
    }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 2000);
  };
  return (
    <>
      <div className="ai-link">
        <label className="sr-only" htmlFor={id}>
          {t('agent.link.label')}
        </label>
        <input
          id={id}
          className="ai-link__url"
          value={url}
          readOnly
          spellCheck={false}
          onFocus={(e) => e.currentTarget.select()}
        />
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copy()}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {t(copied ? 'agent.link.copied' : 'agent.link.copy')}
        </button>
        <span className="sr-only" role="status" aria-live="polite">
          {copied ? t('agent.link.announce') : ''}
        </span>
      </div>
      {/* Nom donné au lien (recette UX) : en atténué sous le champ ; rien s'il est vide */}
      {name && <p className="ai-ag-act__detail ai-ag-muted">{t('agent.link.name', { name })}</p>}
    </>
  );
}
