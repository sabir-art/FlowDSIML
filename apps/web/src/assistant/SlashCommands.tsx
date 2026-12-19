import { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { getPortal } from '../lib/floating';
import { ONE_LANGUAGE } from '../lib/uneLangue';

/**
 * AGENT-01 §4.2, partie (b) du « + » : commandes `/`. Tapées en début de message, elles ouvrent une liste en combobox
 * (le focus reste dans le champ, la saisie filtre, le nombre de résultats est annoncé) ; « + » › « Commandes » ouvre
 * la même liste en menu. La commande choisie s'insère au début du champ (« /quiz ») ; l'agent la reconnaît (consignes
 * du serveur) ; une commande inconnue part comme du texte et l'agent répond en mode aide.
 */
export const COMMANDS = [
  { cmd: '/quiz', key: 'quiz' },
  { cmd: '/voix-off', key: 'voiceOver' },
  { cmd: '/traduire', key: 'translate' },
  { cmd: '/chapitres', key: 'chapters' },
  { cmd: '/verifier', key: 'check' },
  { cmd: '/aide', key: 'help' },
] as const;
export type Command = (typeof COMMANDS)[number];
/** Commandes proposées : D23 (r105), une seule langue, « /traduire » n'est plus listée (le code reste). */
export const SHOWN_COMMANDS: readonly Command[] = COMMANDS.filter(
  (c) => !(ONE_LANGUAGE && c.key === 'translate'),
);

/** Saisie après « / » quand le message commence par une commande en cours de frappe, sinon null. */
export function slashQuery(draft: string): string | null {
  const m = /^\/([a-zà-ÿ-]{0,20})$/i.exec(draft);
  return m ? m[1]! : null;
}
export function slashMatches(query: string): Command[] {
  const q = query.toLocaleLowerCase('fr');
  return SHOWN_COMMANDS.filter((c) => c.cmd.slice(1).startsWith(q));
}

/** Contenu d'une ligne de commande : « /quiz » et son libellé. */
export function CommandLine({ c }: { c: Command }) {
  const { t } = useTranslation();
  return (
    <>
      <span className="aim-tile ai-ctx-slash" aria-hidden="true">
        /
      </span>
      <span className="aim-tx">
        <b>{c.cmd}</b>
        <small>{t(`agent.cmd.${c.key}`)}</small>
      </span>
    </>
  );
}

/** Liste des commandes en combobox, au-dessus du composeur (touches gérées par le champ). */
export function CommandList({
  id,
  anchor,
  matches,
  active,
  onPick,
}: {
  id: string;
  anchor: HTMLElement | null;
  matches: Command[];
  active: number;
  onPick: (c: Command) => void;
}) {
  const { t } = useTranslation();
  const [pos, setPos] = useState<{ left: number; bottom: number } | null>(null);
  useLayoutEffect(() => {
    if (!anchor) return;
    const form = (anchor.closest('form') ?? anchor).getBoundingClientRect();
    const panel = (anchor.closest('[data-tool-panel], .ai-assistant') ?? anchor).getBoundingClientRect();
    setPos({ left: Math.max(8, panel.left + 8), bottom: window.innerHeight - form.top + 4 });
  }, [anchor]);
  useEffect(() => {
    document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [id, active]);
  return createPortal(
    <div
      className="aim-menu ai-ctx-menu"
      style={pos ? { left: pos.left, bottom: pos.bottom } : { visibility: 'hidden' }}
    >
      <p className="aim-head" id={`${id}-h`}>
        {t('agent.cmd.head')}
      </p>
      <div className="ai-ctx-steps" role="listbox" id={id} aria-labelledby={`${id}-h`}>
        {matches.map((c, i) => (
          <div
            key={c.cmd}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === active}
            className={`aim-item ai-ctx-opt${i === active ? ' is-active' : ''}`}
            // La souris choisit sans prendre le focus au champ
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(c)}
          >
            <CommandLine c={c} />
          </div>
        ))}
        {!matches.length && <p className="ai-ctx-none">{t('agent.cmd.none')}</p>}
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {t('agent.cmd.results', { count: matches.length })}
      </p>
    </div>,
    getPortal(),
  );
}
