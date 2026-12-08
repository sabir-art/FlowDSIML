import { Check, Eye, Shield, ShieldCheck } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { agent } from '@flowdsiml/core';
import { getPortal } from '../lib/floating';

/**
 * AGENT-01 §2.1 et §4.4 : bouclier du composeur, mode d'autorisation de l'agent. Bouton icône de 32 px (shield-check,
 * shield ou eye), nommé « Mode : … » ; menu de trois `menuitemradio`, chacun avec sa ligne d'explication, au dessin du
 * menu « Modèle et effort ». Un Lecteur n'a que « Lecture seule » ; les deux autres restent visibles, désactivés, avec
 * le motif. Aucun mode sans restriction.
 */
export const MODES: readonly agent.AgentMode[] = ['ask', 'apply', 'read'];
const ICON = { ask: ShieldCheck, apply: Shield, read: Eye } as const;

export function ShieldMenu({
  value,
  onChange,
  viewer,
}: {
  value: agent.AgentMode;
  onChange: (m: agent.AgentMode) => void;
  /** Rôle Lecteur : lecture seule imposée. */
  viewer: boolean;
}) {
  const { t } = useTranslation();
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; bottom: number } | null>(null);
  const Icon = ICON[value];
  const close = (focus = true) => {
    setOpen(false);
    setPos(null);
    if (focus) btn.current?.focus();
  };
  // Au-dessus du bouton, aligné sur le bord gauche du panneau
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const b = btn.current.getBoundingClientRect();
    const panel = (btn.current.closest('[data-tool-panel], .ai-assistant') ?? btn.current.parentElement)!;
    setPos({
      left: Math.max(8, panel.getBoundingClientRect().left + 8),
      bottom: window.innerHeight - b.top + 4,
    });
  }, [open]);
  const placed = !!pos;
  useEffect(() => {
    if (open && placed) menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [open, placed]);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => {
      const n = e.target as Node;
      if (!menu.current?.contains(n) && !btn.current?.contains(n)) close(false);
    };
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, [open]);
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
  const pick = (m: agent.AgentMode, off: boolean) => {
    if (off) return;
    onChange(m);
    close();
  };
  const name = t('agent.mode.pick', { mode: t(`agent.mode.${value}`) });
  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`ai-ag-shield is-${value}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        aria-label={name}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <Icon aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            id={`${id}-menu`}
            role="menu"
            aria-label={t('agent.mode.menu')}
            className="aim-menu"
            style={pos ? { left: pos.left, bottom: pos.bottom } : { visibility: 'hidden' }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                close();
              } else if (e.key === 'Tab') close(false);
              else nav(e);
            }}
          >
            <div role="group" aria-labelledby={`${id}-h`}>
              <p className="aim-head" id={`${id}-h`}>
                {t('agent.mode.head')}
              </p>
              {MODES.map((m) => {
                const off = viewer && m !== 'read';
                const MIcon = ICON[m];
                return (
                  <div
                    key={m}
                    role="menuitemradio"
                    aria-checked={value === m}
                    aria-disabled={off || undefined}
                    tabIndex={-1}
                    className={`aim-item${off ? ' is-off' : ''}`}
                    onClick={() => pick(m, off)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        pick(m, off);
                      }
                    }}
                  >
                    <span className="aim-tile" aria-hidden="true">
                      <MIcon />
                    </span>
                    <span className="aim-tx">
                      <b>{t(`agent.mode.${m}`)}</b>
                      <small>{off ? t('agent.mode.viewerOff') : t(`agent.mode.help.${m}`)}</small>
                    </span>
                    {value === m && <Check className="aim-check" aria-hidden="true" />}
                  </div>
                );
              })}
            </div>
          </div>,
          getPortal(),
        )}
    </>
  );
}
