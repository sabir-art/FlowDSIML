import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, Trash2, X } from 'lucide-react';
import type { SelectionActions } from './useSelectionActions';
import type { StepSelection } from './useStepSelection';
import './selection.css';

/** SEL-M : case d'une étape, posée au-dessus de son numéro. Maj + clic : la plage. */
export function StepCheck({
  id,
  label,
  sel,
  onKey,
}: {
  id: string;
  label: string;
  sel: StepSelection;
  onKey: (e: KeyboardEvent) => void;
}) {
  const box = useRef<HTMLInputElement>(null);
  const act = (range: boolean) => (range ? sel.range(id) : sel.toggle(id));
  return (
    <span className="stepsel-at">
      <label
        className="stepsel-box"
        onClick={(e) => {
          if (e.target === box.current) return;
          // Autour de la case : la cible fait 24 px. Le clic relayé par le navigateur perdrait la touche Maj
          e.preventDefault();
          box.current?.focus();
          act(e.shiftKey);
        }}
      >
        <input
          ref={box}
          type="checkbox"
          aria-label={label}
          checked={sel.has(id)}
          onClick={(e) => act(e.shiftKey)}
          onChange={() => undefined}
          onKeyDown={onKey}
        />
      </label>
    </span>
  );
}

/**
 * SEL-M §4 : barre des étapes cochées, à la place de l'en-tête et de « Ajouter une étape » (`children`), sans décaler la
 * liste. Le compteur est la seule zone annoncée ; il existe avant la première étape cochée, pour être lu dès celle-ci.
 */
export function SelectionBar({
  sel,
  act,
  children,
}: {
  sel: StepSelection;
  act: SelectionActions;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const bar = useRef<HTMLDivElement>(null);
  const n = sel.count;
  const buttons = [
    act.canHide &&
      act.toHide.length > 0 && {
        key: 'hide',
        icon: <EyeOff aria-hidden="true" />,
        off: act.lastShown,
        run: () => act.setHidden(true),
      },
    act.toShow.length > 0 && {
      key: 'show',
      icon: <Eye aria-hidden="true" />,
      off: false,
      run: () => act.setHidden(false),
    },
    { key: 'delete', icon: <Trash2 aria-hidden="true" />, off: false, run: act.remove },
  ].filter((b) => !!b);

  // Le bouton utilisé a laissé la place à l'autre (tout masqué, tout affiché) : le focus y passe
  const used = useRef(false);
  const shown = buttons.map((b) => b.key).join();
  useEffect(() => {
    if (used.current && n && !bar.current?.contains(document.activeElement))
      bar.current?.querySelector<HTMLButtonElement>('button')?.focus();
    used.current = false;
  }, [shown, n]);

  return (
    <div
      ref={bar}
      className={n ? 'stepsel-bar' : 'stepsel-idle'}
      {...(n ? { role: 'toolbar', 'aria-label': t('editor.selection.toolbar') } : {})}
      onKeyDown={(e) => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!n || !step) return act.listKey(e);
        const all = [...e.currentTarget.querySelectorAll('button')];
        const at = all.indexOf(e.target as HTMLButtonElement);
        all[(at + step + all.length) % all.length]?.focus();
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {sel.enabled && (
        <p className={n ? 'stepsel-count' : 'sr-only'} aria-live={sel.quiet ? 'off' : 'polite'}>
          {n > 0 && <span>{t('editor.selection.count', { count: n })}</span>}
          {sel.said && <span className="sr-only">{sel.said}</span>}
        </p>
      )}
      {n > 0 ? (
        <>
          <div className={`stepsel-acts${buttons.length > 2 ? ' is-full' : ''}`}>
            {buttons.map((b) => (
              <button
                key={b.key}
                type="button"
                className={`stepsel-btn${b.key === 'delete' ? ' stepsel-btn--danger' : ''}`}
                aria-label={t(`editor.selection.${b.key}Label`, { count: n })}
                {...(b.off
                  ? {
                      'aria-disabled': true,
                      'aria-describedby': 'stepsel-why',
                      'data-tip': t('editor.hiddenStep.last'),
                    }
                  : {})}
                onClick={() => {
                  if (b.off) return;
                  used.current = true;
                  b.run();
                }}
              >
                {b.icon}
                {t(`editor.selection.${b.key}`)}
              </button>
            ))}
            {act.lastShown && (
              <span className="sr-only" id="stepsel-why">
                {t('editor.hiddenStep.last')}
              </span>
            )}
          </div>
          <button
            type="button"
            className="stepsel-close"
            aria-label={t('editor.selection.clear')}
            data-tip={t('editor.selection.clear')}
            onClick={act.clear}
          >
            <X aria-hidden="true" />
          </button>
        </>
      ) : (
        children
      )}
    </div>
  );
}

/** Fantôme du glisser : le nom de l'étape saisie et le nombre d'étapes emportées. */
export function dragGhost(e: React.DragEvent, title: string, count: number) {
  const ghost = document.createElement('div');
  ghost.className = 'stepsel-ghost';
  ghost.textContent = title;
  const badge = document.createElement('b');
  badge.textContent = String(count);
  ghost.append(badge);
  document.body.append(ghost);
  e.dataTransfer.setDragImage(ghost, 16, 16);
  // L'image est prise tout de suite ; l'élément ne sert plus ensuite
  setTimeout(() => ghost.remove());
}
