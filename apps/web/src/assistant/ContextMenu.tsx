import { AtSign, Check, ListChecks, Paperclip, Plus, Slash, X } from 'lucide-react';
import { ACCEPT } from './attachFiles';
import { SHOWN_COMMANDS, CommandLine, type Command } from './SlashCommands';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { getPortal } from '../lib/floating';

/**
 * AGENT-01 §4.1, partie (a) (planche agent-01-hd, « + Ajouter du contexte ») : bouton « + » du composeur, son menu
 * (« Mentionner une étape », « Mode Plan ») et le menu des étapes, ouvert aussi par « @ » dans le champ. Les étapes
 * mentionnées et le Mode Plan s'affichent en puces au-dessus du champ (ContextChips), chacune avec sa croix.
 * « Commandes » (b, SlashCommands.tsx) ; « Joindre un fichier » (c, spec agent-01-fichier-joint §4.1) ouvre le
 * sélecteur de fichiers du système, ou reste grisé quand le réglage d'espace est coupé.
 */
export type ContextMenuState = null | 'root' | 'steps' | 'commands';
export interface MentionStep {
  n: number;
  title: string;
}

export function ContextMenu({
  open,
  setOpen,
  steps,
  plan,
  onPlan,
  onMention,
  onCommand,
  files,
  focusField,
  disabled,
}: {
  open: ContextMenuState;
  setOpen: (s: ContextMenuState) => void;
  steps: MentionStep[];
  plan: boolean;
  onPlan: (on: boolean) => void;
  onMention: (n: number) => void;
  /** Partie (b) : commande choisie dans « + » › « Commandes ». */
  onCommand: (c: Command) => void;
  /** Partie (c) : fichiers choisis ; `enabled` faux, l'entrée reste visible, grisée, avec sa raison. */
  files: { enabled: boolean; onFiles: (f: File[]) => void };
  /** Rend le focus au champ du composeur. */
  focusField: () => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [pos, setPos] = useState<{ left: number; bottom: number } | null>(null);
  const close = (focus: 'button' | 'field' | false) => {
    setOpen(null);
    setPos(null);
    if (focus === 'button') btn.current?.focus();
    if (focus === 'field') focusField();
  };
  // Au-dessus du bouton, aligné sur le bord gauche du panneau (comme le bouclier)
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
    if (open && placed) menu.current?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus();
  }, [open, placed]);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => {
      const n = e.target as Node;
      if (!menu.current?.contains(n) && !btn.current?.contains(n)) close(false);
    };
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const nav = (e: KeyboardEvent) => {
    const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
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
  /** Élément de menu activé au clic, à Entrée ou à Espace. */
  const act = (run: () => void) => ({
    tabIndex: -1,
    onClick: run,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        run();
      }
    },
  });
  return (
    <>
      <button
        ref={btn}
        type="button"
        className="ai-ctx-btn"
        aria-haspopup="menu"
        aria-expanded={!!open}
        aria-label={t('agent.ctx.add')}
        data-tip={t('agent.ctx.add')}
        disabled={disabled}
        onClick={() => (open ? close('button') : setOpen('root'))}
      >
        <Plus aria-hidden="true" />
      </button>
      <input
        ref={picker}
        type="file"
        multiple
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        // Ouvert par l'entrée « Joindre un fichier » du menu, absente quand le menu est fermé : il porte son nom
        aria-label={t('agent.file.attach')}
        onChange={(e) => {
          files.onFiles([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
      {open &&
        createPortal(
          <div
            ref={menu}
            role="menu"
            aria-label={
              open === 'steps'
                ? t('agent.ctx.mention')
                : open === 'commands'
                  ? t('agent.cmd.menu')
                  : t('agent.ctx.add')
            }
            className="aim-menu ai-ctx-menu"
            style={pos ? { left: pos.left, bottom: pos.bottom } : { visibility: 'hidden' }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                close(open === 'root' ? 'button' : 'field');
              } else if (e.key === 'Tab') close(false);
              else nav(e);
            }}
          >
            {open === 'root' ? (
              <>
                <div role="menuitem" className="aim-item" {...act(() => setOpen('steps'))}>
                  <span className="aim-tile" aria-hidden="true">
                    <AtSign />
                  </span>
                  <span className="aim-tx">
                    <b>{t('agent.ctx.mention')}</b>
                    <small>{t('agent.ctx.mentionHint')}</small>
                  </span>
                </div>
                <div role="menuitem" className="aim-item" {...act(() => setOpen('commands'))}>
                  <span className="aim-tile" aria-hidden="true">
                    <Slash />
                  </span>
                  <span className="aim-tx">
                    <b>{t('agent.cmd.menu')}</b>
                    <small>{t('agent.cmd.hint')}</small>
                  </span>
                </div>
                <div
                  role="menuitem"
                  className={`aim-item${files.enabled ? '' : ' is-off'}`}
                  aria-disabled={!files.enabled || undefined}
                  title={files.enabled ? undefined : t('agent.file.off')}
                  {...act(() => {
                    if (!files.enabled) return;
                    // Le sélecteur s'ouvre dans le geste de la personne, avant la fermeture du menu
                    picker.current?.click();
                    close('field');
                  })}
                >
                  <span className="aim-tile" aria-hidden="true">
                    <Paperclip />
                  </span>
                  <span className="aim-tx">
                    <b>{t('agent.file.attach')}</b>
                    <small>{files.enabled ? t('agent.file.attachHint') : t('agent.file.off')}</small>
                  </span>
                </div>
                <div
                  role="menuitemcheckbox"
                  aria-checked={plan}
                  className="aim-item"
                  {...act(() => {
                    onPlan(!plan);
                    close('field');
                  })}
                >
                  <span className="aim-tile" aria-hidden="true">
                    <ListChecks />
                  </span>
                  <span className="aim-tx">
                    <b>{t('agent.ctx.plan')}</b>
                    <small>{t('agent.ctx.planHint')}</small>
                  </span>
                  {plan && <Check className="aim-check" aria-hidden="true" />}
                </div>
              </>
            ) : open === 'commands' ? (
              <div role="group" aria-labelledby="ai-ctx-cmd-h">
                <p className="aim-head" id="ai-ctx-cmd-h">
                  {t('agent.cmd.head')}
                </p>
                {SHOWN_COMMANDS.map((c) => (
                  <div
                    key={c.cmd}
                    role="menuitem"
                    className="aim-item"
                    {...act(() => {
                      onCommand(c);
                      close('field');
                    })}
                  >
                    <CommandLine c={c} />
                  </div>
                ))}
              </div>
            ) : (
              <div role="group" aria-labelledby="ai-ctx-steps-h">
                <p className="aim-head" id="ai-ctx-steps-h">
                  {t('agent.ctx.stepsHead')}
                </p>
                <div className="ai-ctx-steps">
                  {steps.map((s) => (
                    <div
                      key={s.n}
                      role="menuitem"
                      className="aim-item"
                      {...act(() => {
                        onMention(s.n);
                        close('field');
                      })}
                    >
                      <span className="aim-tile ai-ctx-thumb" aria-hidden="true">
                        {s.n}
                      </span>
                      <span className="aim-tx">
                        <b>{t('agent.ctx.stepLabel', { n: s.n, title: s.title || t('editor.untitled') })}</b>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>,
          getPortal(),
        )}
    </>
  );
}

/** Puces de contexte au-dessus du champ (§4.5 : avant le champ dans l'ordre de tabulation), chacune avec sa croix. */
export function ContextChips({
  plan,
  mentions,
  steps,
  onPlanOff,
  onRemove,
  focusField,
}: {
  plan: boolean;
  mentions: number[];
  steps: MentionStep[];
  onPlanOff: () => void;
  onRemove: (n: number) => void;
  focusField: () => void;
}) {
  const { t } = useTranslation();
  if (!plan && !mentions.length) return null;
  const chip = (key: string, label: string, onX: () => void) => (
    <span key={key} className="ai-ctx-chip">
      {label}
      <button
        type="button"
        aria-label={t('agent.ctx.remove', { label })}
        onClick={() => {
          onX();
          focusField();
        }}
      >
        <X aria-hidden="true" />
      </button>
    </span>
  );
  return (
    <div className="ai-ctx-chips" role="group" aria-label={t('agent.ctx.chips')}>
      {plan && chip('plan', t('agent.ctx.plan'), onPlanOff)}
      {mentions.map((n) =>
        chip(`s${n}`, mentionLabel(t, n, steps.find((s) => s.n === n)?.title ?? ''), () => onRemove(n)),
      )}
    </div>
  );
}

/** « @Étape 3 · Valider la demande ». */
export function mentionLabel(
  t: (k: string, o?: Record<string, unknown>) => string,
  n: number,
  title: string,
) {
  return `@${t('agent.ctx.stepLabel', { n, title: title || t('editor.untitled') })}`;
}

/**
 * « @ » tapé dans le champ (§4.1, §4.5, précision UX fcde7bc3) : liste des étapes en combobox. Le focus reste dans le
 * champ (aria-activedescendant), la saisie après « @ » filtre (numéro ou titre) et le nombre de résultats est annoncé.
 * Flèches pour choisir, Entrée ou Tab pour insérer, Échap pour fermer sans vider le champ (gérés par le champ).
 */
export function mentionQuery(draft: string): string | null {
  const m = /(^|\s)@([^\s@]{0,40})$/.exec(draft);
  return m ? m[2]! : null;
}
export function mentionMatches(steps: MentionStep[], query: string): MentionStep[] {
  const q = query.toLocaleLowerCase('fr');
  return steps.filter((s) => !q || String(s.n).startsWith(q) || s.title.toLocaleLowerCase('fr').includes(q));
}
export function MentionList({
  id,
  anchor,
  matches,
  active,
  onPick,
}: {
  id: string;
  /** Champ du composeur : la liste s'ouvre au-dessus. */
  anchor: HTMLElement | null;
  matches: MentionStep[];
  active: number;
  onPick: (n: number) => void;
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
        {t('agent.ctx.stepsHead')}
      </p>
      <div className="ai-ctx-steps" role="listbox" id={id} aria-labelledby={`${id}-h`}>
        {matches.map((s, i) => (
          <div
            key={s.n}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === active}
            className={`aim-item ai-ctx-opt${i === active ? ' is-active' : ''}`}
            // La souris choisit sans prendre le focus au champ
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(s.n)}
          >
            <span className="aim-tile ai-ctx-thumb" aria-hidden="true">
              {s.n}
            </span>
            <span className="aim-tx">
              <b>{t('agent.ctx.stepLabel', { n: s.n, title: s.title || t('editor.untitled') })}</b>
            </span>
          </div>
        ))}
        {!matches.length && <p className="ai-ctx-none">{t('agent.ctx.noStep')}</p>}
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {t('agent.ctx.results', { count: matches.length })}
      </p>
    </div>,
    getPortal(),
  );
}
