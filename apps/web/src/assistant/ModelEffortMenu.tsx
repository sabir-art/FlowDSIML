import { Check, ChevronDown, Sparkles } from 'lucide-react';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  EFFORT_LEVELS,
  type AiModelChoice,
  type AssistantModel,
  type EffortCap,
  type EffortLevel,
} from '../lib/ai';
import { getPortal } from '../lib/floating';
import { levelState, type AssistantChoice } from './effortChoice';

/**
 * AGENT-01 §4.3 : menu « Modèle et effort » du composeur de l'assistant. Un seul bouton avant l'envoi
 * (« Auto · Équilibré ») ; un menu en deux groupes séparés par un trait, au dessin de l'aperçu de la Console
 * (maquette l41-auto-par-niveau) :
 *  - Modèle : Auto en premier, puis les modèles proposés sous leur vrai nom (réponse du client du 08/12) ;
 *  - Effort : Rapide, Équilibré, Approfondi. Un niveau au-dessus du plafond, ou que le modèle choisi ne prend
 *    pas, reste visible mais désactivé, avec son motif.
 * Le menu s'ouvre au-dessus du bouton, aligné sur le bord droit du panneau (planche 3).
 */
export function ModelEffortMenu({
  value,
  onChange,
  models,
  cap,
}: {
  value: AssistantChoice;
  onChange: (v: AssistantChoice) => void;
  models: AssistantModel[];
  cap: EffortCap;
}) {
  const { t } = useTranslation();
  const id = useId();
  const pill = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ right: number; bottom: number } | null>(null);
  const modelName = (m: AiModelChoice) =>
    m === 'auto' ? t('ai.model.auto') : (models.find((x) => x.id === m)?.label ?? t('ai.model.auto'));
  const effortName = (l: EffortLevel) => t(`ai.effort.${l}`);

  const close = (focus = true) => {
    setOpen(false);
    setPos(null);
    if (focus) pill.current?.focus();
  };
  useLayoutEffect(() => {
    if (!open || !pill.current) return;
    const p = pill.current.getBoundingClientRect();
    const panel = (pill.current.closest('[data-tool-panel], .ai-as') ?? pill.current.parentElement)!;
    setPos({
      right: Math.max(8, window.innerWidth - panel.getBoundingClientRect().right + 8),
      bottom: window.innerHeight - p.top + 4,
    });
  }, [open]);
  // Focus sur le modèle coché une fois le menu placé (invisible avant, il ne prendrait pas le focus)
  const placed = !!pos;
  useEffect(() => {
    if (open && placed && !menu.current?.contains(document.activeElement))
      menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [open, placed]);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => {
      const n = e.target as Node;
      if (!menu.current?.contains(n) && !pill.current?.contains(n)) close(false);
    };
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, [open]);

  // Flèches, Début et Fin parcourent les deux groupes ; un niveau désactivé reste atteignable (son motif est lu)
  const nav = (e: KeyboardEvent) => {
    const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const to =
      e.key === 'ArrowDown'
        ? items[(i + 1) % items.length]
        : e.key === 'ArrowUp'
          ? items[(i - 1 + items.length) % items.length]
          : e.key === 'Home'
            ? items[0]
            : e.key === 'End'
              ? items[items.length - 1]
              : null;
    if (to) {
      e.preventDefault();
      to.focus();
    }
  };
  const row = (key: string, on: boolean, off: string | null, go: () => void, body: ReactNode) => (
    <div
      key={key}
      role="menuitemradio"
      aria-checked={on}
      aria-disabled={off ? true : undefined}
      tabIndex={-1}
      className={`aim-item${off ? ' is-off' : ''}`}
      onClick={() => !off && go()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (!off) go();
        }
      }}
    >
      {body}
      {on && <Check className="aim-check" aria-hidden="true" />}
    </div>
  );
  const pickModel = (m: AiModelChoice) => {
    onChange({ ...value, model: m });
    close();
  };
  const pickEffort = (l: EffortLevel) => {
    onChange({ ...value, effort: l });
    close();
  };
  const offText = (s: ReturnType<typeof levelState>) =>
    s === 'ok' ? null : t(`ai.effort.off.${s === 'model' ? 'model' : s}`);

  return (
    <>
      <button
        ref={pill}
        type="button"
        className="aim-pill"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        aria-label={t('ai.model.pick', { model: modelName(value.model), effort: effortName(value.effort) })}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {t('ai.model.summary', { model: modelName(value.model), effort: effortName(value.effort) })}
        <ChevronDown aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            id={`${id}-menu`}
            role="menu"
            aria-label={t('ai.model.menu')}
            className="aim-menu"
            style={pos ? { right: pos.right, bottom: pos.bottom } : { visibility: 'hidden' }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                // Échap ferme le menu seulement (pas le panneau de l'assistant)
                e.preventDefault();
                e.stopPropagation();
                close();
              } else if (e.key === 'Tab') close(false);
              else nav(e);
            }}
          >
            <div role="group" aria-labelledby={`${id}-m`}>
              <p className="aim-head" id={`${id}-m`}>
                {t('ai.model.groupModel')}
              </p>
              {row(
                'auto',
                value.model === 'auto',
                null,
                () => pickModel('auto'),
                <>
                  <span className="aim-tile" aria-hidden="true">
                    <Sparkles />
                  </span>
                  <span className="aim-tx">
                    <b>{t('ai.model.auto')}</b>
                    <small>{t('ai.model.autoLevel')}</small>
                  </span>
                </>,
              )}
              {models.map((m) =>
                row(
                  m.id,
                  value.model === m.id,
                  null,
                  () => pickModel(m.id),
                  <span className="aim-tx">
                    <b>
                      {m.label}
                      {m.tag === 'beta' && <span className="aim-beta">{t('ai.model.beta')}</span>}
                    </b>
                    {t(`ai.model.help.${m.id}`, { defaultValue: '' }) && (
                      <small>{t(`ai.model.help.${m.id}`)}</small>
                    )}
                  </span>,
                ),
              )}
            </div>
            <div role="separator" className="aim-sep" />
            <div role="group" aria-labelledby={`${id}-e`}>
              <p className="aim-head" id={`${id}-e`}>
                {t('ai.model.groupEffort')}
              </p>
              {EFFORT_LEVELS.map((l) => {
                const off = offText(levelState(l, cap, value.model, models));
                return row(
                  l,
                  value.effort === l,
                  off,
                  () => pickEffort(l),
                  <span className="aim-tx">
                    <b>{effortName(l)}</b>
                    <small>{off ?? t(`ai.effort.help.${l}`)}</small>
                  </span>,
                );
              })}
            </div>
          </div>,
          getPortal(),
        )}
    </>
  );
}
