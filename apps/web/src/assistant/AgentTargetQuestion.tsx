/**
 * AGENT-01 (b) · Question « Lequel ? » sur des éléments homonymes d'une capture (spec agent-01-elements.md §2) : la
 * phrase et les choix rapides sont construits par l'app, jamais par le modèle. Au plus 3 choix, avec la position en
 * mots ; au-delà, « Précisez où il se trouve sur l'écran. » sans choix. Focus sur le premier choix.
 */
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { Pick } from './agentTargetReply';

/** « en haut à droite » (choix rapide) ; milieu et centre : « au centre ». */
export function placeText(t: TFunction, v: string, h: string): string {
  const s =
    v === 'middle' && h === 'center'
      ? t('agent.target.placeCenter')
      : t('agent.target.place', { v: t(`agent.target.v.${v}`), h: t(`agent.target.h.${h}`) });
  return s.charAt(0).toLowerCase() + s.slice(1);
}

/** Texte de la question ; sans homonymes reconnus (cibles inconnues de l'étape) : « Précisez où… ». */
export function targetQuestionText(t: TFunction, pick: Pick | null): string {
  if (!pick) return t('agent.target.tooMany');
  const q = t(`agent.target.ambiguous.${pick.role}`, { count: pick.count, label: pick.label });
  return pick.options.length ? q : `${q} ${t('agent.target.tooMany')}`;
}

export function AgentTargetQuestion({
  pick,
  answered,
  busy,
  onChoice,
}: {
  pick: Pick | null;
  answered: boolean;
  busy: boolean;
  /** Texte du choix (dit dans le journal) et identifiant de l'élément, rendu au modèle. */
  onChoice: (text: string, target: string) => void;
}) {
  const { t } = useTranslation();
  const first = useRef<HTMLButtonElement>(null);
  const text = targetQuestionText(t, pick);
  const options = answered ? [] : (pick?.options ?? []);
  useEffect(() => {
    if (options.length) first.current?.focus();
    // Une seule fois, à l'arrivée de la question
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="ai-as-msg is-assistant">
      <p className="ai-as-text">{text}</p>
      {options.length > 0 && (
        <div className="ai-ag-choices" role="group" aria-label={text}>
          {options.map((o, i) => {
            const label = t('agent.target.choice', { label: o.label, place: placeText(t, o.v, o.h) });
            return (
              <button
                key={o.id}
                ref={i === 0 ? first : undefined}
                type="button"
                className="btn btn-secondary btn-sm"
                aria-disabled={busy || undefined}
                onClick={() => !busy && onChoice(label, o.id)}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
