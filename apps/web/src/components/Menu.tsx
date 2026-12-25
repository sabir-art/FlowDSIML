import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motionMs } from '../lib/flip';
import { Check, MoreHorizontal, ChevronDown } from 'lucide-react';
import { computePosition, getPortal, type Placement } from '../lib/floating';

/** Groupe de choix exclusifs affiché en contrôle segmenté dans le menu (menuitemradio). */
export interface MenuRadioGroup {
  radios: {
    label: string;
    value: string;
    options: Array<{ value: string; label: string; icon: ReactNode }>;
    onChange: (value: string) => void;
  };
}

/**
 * MOTION-01 §3, sortie d'un menu : le menu fermé est retiré tout de suite (focus, rôle, clavier), et une
 * copie inerte s'efface à sa place en 120 ms (opacité, 100 % vers 96 %, courbe de sortie). La feuille
 * mobile et le mouvement réduit ferment d'un coup.
 */
function fadeMenuOut(el: HTMLElement | null) {
  if (!el || !el.parentElement || el.classList.contains('menu-list--sheet')) return;
  const ms = motionMs('--fd-motion-duration-fast');
  if (!(ms > 0)) return;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const ghost = el.cloneNode(true) as HTMLElement;
  for (const n of [ghost, ...ghost.querySelectorAll<HTMLElement>('*')])
    for (const a of [
      'id',
      'role',
      'tabindex',
      'aria-label',
      'aria-labelledby',
      'aria-checked',
      'aria-current',
    ])
      n.removeAttribute(a);
  ghost.setAttribute('aria-hidden', 'true');
  ghost.setAttribute('inert', '');
  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${r.left}px`,
    top: `${r.top}px`,
    width: `${r.width}px`,
    margin: '0',
    pointerEvents: 'none',
    // Pas de nouvelle entrée : seule la sortie est jouée
    animation: 'none',
  });
  el.parentElement.appendChild(ghost);
  const done = () => ghost.remove();
  const anim = ghost.animate(
    [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: 'scale(0.96)' },
    ],
    { duration: ms, easing: 'cubic-bezier(0.4, 0, 1, 1)' },
  );
  // L66 : l'entrée a ouvert une fenêtre (Présenter…) : la copie ne reste pas visible par-dessus. La fenêtre peut
  // arriver après l'image suivante (composant chargé à la demande, machine lente) : surveillée pendant tout le
  // fondu, la copie est retirée dès qu'une fenêtre modale apparaît (nocturne du 19/12, presenter-l66)
  const modal = () => !!document.querySelector('dialog:modal, [aria-modal="true"]');
  const watch = new MutationObserver(() => {
    if (modal()) anim.cancel();
  });
  anim.onfinish = () => {
    watch.disconnect();
    done();
  };
  anim.oncancel = () => {
    watch.disconnect();
    done();
  };
  if (modal()) anim.cancel();
  else
    watch.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['open', 'aria-modal'],
    });
}

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** Contenu aligné à droite (coche de l'élément actif, badge « Bientôt »…). */
  end?: ReactNode;
  /** Classe en plus de `menu-item` (VER-01 : ligne de version, texte discret). */
  className?: string;
  /** Nom accessible quand le libellé visible ne suffit pas (VER-01 : « Copier la version … »). */
  ariaLabel?: string;
  /** Élément actif (aria-current), ex. workspace courant. */
  current?: boolean;
  /**
   * L27, r114 : explication d'un élément indisponible. Avec `disabled`, l'élément reste focalisable
   * (aria-disabled) et l'explication est affichée sous le libellé, reliée par aria-describedby.
   */
  hint?: string;
  /** L41 : groupe nommé (ex. « Équipe TutoClick ») : intitulé au-dessus de l'élément, role="group". */
  group?: string;
  /** Choix exclusif d'un groupe (rôle d'un membre) : `menuitemradio`, coché quand `current`. */
  radio?: boolean;
  /** Réglage oui / non (ex. « Afficher sur la page publique ») : `menuitemcheckbox`, coché quand `current`. */
  checkbox?: boolean;
}

/**
 * CHOIX-01 : repère de l'élément choisi dans une liste à choix unique, une coche de 16 px en couleur
 * principale À DROITE de la ligne (jamais de colonne vide à gauche).
 */
export const endCheck = (on: boolean) =>
  on ? <Check size={16} aria-hidden="true" className="menu-check" /> : undefined;

/** Au-delà de ce nombre d'éléments, le menu s'affiche en feuille du bas sous 480 px (§15.7). */
const SHEET_MIN_ITEMS = 7;

/**
 * Menu d'actions accessible, rendu dans le portail #fd-portal (jamais coupé par un conteneur) :
 * position fixed + retournement / décalage / hauteur max, Échap ferme et rend le focus au déclencheur,
 * flèches haut/bas naviguent, clic extérieur ferme.
 */
export function Menu({
  label,
  items,
  align = 'end',
  placement,
  trigger,
  icon,
  custom,
  tip,
  search,
  wide = false,
}: {
  /** Menu de 240 px (menu « … » d'une démo, maquette du lot 2) ; sinon la largeur de son contenu. */
  wide?: boolean;
  label: string;
  items: Array<MenuItem | MenuRadioGroup | 'separator'>;
  align?: 'start' | 'end';
  /** Côté préféré (par défaut bottom-<align>) ; menu de compte : top-start. */
  placement?: Placement;
  /** Bouton déclencheur visible (icône + libellé) au lieu du « ⋯ ». */
  trigger?: {
    icon?: ReactNode;
    text: string;
    block?: boolean;
    /** Action principale d'un état vide : bouton primaire de taille normale. */
    primary?: boolean;
    /** Chevron ▾ après le texte */ chevron?: boolean;
  };
  /** Icône du bouton seul (par défaut « ⋯ »), ex. « + » du rail des étapes. */
  icon?: ReactNode;
  /** Déclencheur entièrement personnalisé (contenu et classe), ex. sélecteur de workspace. */
  custom?: { content: ReactNode; className: string };
  /** Bouton icône seul : infobulle du libellé (data-tip), ex. « Assistance IA » dans le champ de l'assistant. */
  tip?: boolean;
  /**
   * L48-D : champ de recherche en haut du menu (filtre à la frappe, sans casse ni accents). Les `keep`
   * premiers éléments restent hors du filtre (ex. « Toutes les démos »).
   */
  search?: { label: string; empty: string; keep?: number };
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  const preferred: Placement = placement ?? (align === 'start' ? 'bottom-start' : 'bottom-end');
  const count = items.filter((x) => x !== 'separator').length;
  const [sheet, setSheet] = useState(false);
  const [q, setQ] = useState('');
  const fold = (v: string) =>
    v
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      // « e‑mail » s'écrit avec un trait d'union insécable (U+2011) : la saisie au clavier le trouve aussi
      .replace(/\u2011/g, '-')
      .toLowerCase();
  const needle = fold(q.trim());
  const shown = search
    ? items.filter(
        (it, i) =>
          i < (search.keep ?? 0) ||
          (it !== 'separator' && !('radios' in it) && (!needle || fold(it.label).includes(needle))),
      )
    : items;

  const close = useCallback((restoreFocus: boolean) => {
    fadeMenuOut(list.current);
    setOpen(false);
    if (restoreFocus) btn.current?.focus();
  }, []);

  /** Place le menu (appelé à l'ouverture, au défilement et au redimensionnement). */
  const place = useCallback(() => {
    const el = list.current;
    const anchor = btn.current;
    if (!el || !anchor) return;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    // Menu ouvert depuis une modale ou le tiroir mobile : au-dessus (popover), sinon dropdown (§15.7)
    el.style.zIndex = anchor.closest('dialog, [aria-modal="true"]') ? 'var(--fd-z-popover)' : '';
    const asSheet = vw < 480 && count >= SHEET_MIN_ITEMS;
    setSheet(asSheet);
    if (asSheet) {
      Object.assign(el.style, { top: '', left: '', maxHeight: '' });
      return;
    }
    el.style.maxHeight = '';
    const pos = computePosition(
      anchor.getBoundingClientRect(),
      // Hauteur du contenu plus les bordures (scrollHeight seul les ignore : 2 px de trop au bord)
      { width: el.offsetWidth, height: el.scrollHeight + el.offsetHeight - el.clientHeight },
      preferred,
      vw,
      vh,
    );
    el.style.top = `${pos.top}px`;
    el.style.left = `${pos.left}px`;
    el.style.maxHeight = `${pos.maxHeight}px`;
    el.dataset.placement = pos.placement;
  }, [count, preferred]);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place, items]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!root.current?.contains(target) && !list.current?.contains(target)) close(false);
    };
    const onMove = () => place();
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    window.visualViewport?.addEventListener('resize', onMove);
    if (search) list.current?.querySelector<HTMLInputElement>('.menu-search')?.focus();
    else list.current?.querySelector<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)')?.focus();
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
      window.visualViewport?.removeEventListener('resize', onMove);
    };
  }, [open, place, close, search]);
  useEffect(() => {
    if (!open) setQ('');
  }, [open]);

  function onKey(e: React.KeyboardEvent) {
    const els = Array.from(
      list.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)') ?? [],
    );
    const i = els.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.stopPropagation();
      close(true);
    } else if (e.key === 'Tab') {
      close(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      els[(i + 1) % els.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      els[(i - 1 + els.length) % els.length]?.focus();
    }
  }

  return (
    <div className="menu" ref={root}>
      <button
        ref={btn}
        type="button"
        className={
          custom
            ? `${custom.className} menu-trigger`
            : trigger
              ? `fd-btn ${trigger.primary ? 'fd-btn--primary' : 'fd-btn--sm'} menu-trigger${trigger.block ? ' fd-btn--block' : ''}`
              : 'fd-btn fd-btn--ghost fd-btn--sm fd-btn--icon menu-trigger'
        }
        aria-label={trigger || custom ? undefined : label}
        data-tip={tip && !trigger && !custom ? label : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (open) close(false);
          else setOpen(true);
        }}
      >
        {custom ? (
          custom.content
        ) : trigger ? (
          <>
            {trigger.icon && (
              <span className="fd-btn__icon" aria-hidden="true">
                {trigger.icon}
              </span>
            )}
            {trigger.text}
            {trigger.chevron && <ChevronDown size={16} aria-hidden="true" />}
          </>
        ) : (
          (icon ?? <MoreHorizontal size={18} aria-hidden="true" />)
        )}
      </button>
      {open &&
        createPortal(
          <div
            ref={list}
            className={`menu-list${sheet ? ' menu-list--sheet' : ''}${wide ? ' menu-list--wide' : ''}`}
            role="menu"
            id={id}
            aria-label={trigger ? trigger.text : label}
            onKeyDown={onKey}
          >
            {search && (
              <input
                className="fd-input menu-search"
                type="search"
                aria-label={search.label}
                placeholder={search.label}
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            )}
            {search && needle && shown.length <= (search.keep ?? 0) && (
              <p className="menu-empty" role="status">
                {search.empty}
              </p>
            )}
            {shown.map((it, i) =>
              it === 'separator' ? (
                <div key={`s${i}`} className="menu-sep" role="separator" />
              ) : 'radios' in it ? (
                <div key={`r${i}`} role="group" aria-label={it.radios.label} className="menu-radios">
                  <span className="menu-radios__label" aria-hidden="true">
                    {it.radios.label}
                  </span>
                  <span className="segmented">
                    {it.radios.options.map((o) => (
                      <button
                        key={o.value}
                        type="button"
                        role="menuitemradio"
                        aria-checked={it.radios.value === o.value}
                        aria-label={o.label}
                        title={o.label}
                        onClick={(e) => {
                          e.stopPropagation();
                          it.radios.onChange(o.value);
                        }}
                      >
                        {o.icon}
                      </button>
                    ))}
                  </span>
                </div>
              ) : (
                (() => {
                  const item = (
                    <button
                      key={it.label}
                      type="button"
                      role={it.radio ? 'menuitemradio' : it.checkbox ? 'menuitemcheckbox' : 'menuitem'}
                      aria-checked={it.radio || it.checkbox ? !!it.current : undefined}
                      className={`menu-item${it.danger ? ' menu-item--danger' : ''}${it.className ? ` ${it.className}` : ''}`}
                      aria-label={it.ariaLabel}
                      /* APG : une entrée indisponible reste atteignable aux flèches, annoncée désactivée */
                      aria-disabled={it.disabled ? 'true' : undefined}
                      aria-describedby={it.disabled && it.hint ? `${id}-h${i}` : undefined}
                      aria-current={it.current && !it.radio && !it.checkbox ? 'true' : undefined}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (it.disabled) return;
                        close(true);
                        it.onSelect();
                      }}
                    >
                      {it.icon && (
                        <span className="menu-item__icon" aria-hidden="true">
                          {it.icon}
                        </span>
                      )}
                      {/* r114 : une entrée grisée dit pourquoi, sous son libellé (12 px atténué) */}
                      {it.disabled && it.hint ? (
                        <span className="menu-item__txt">
                          {it.label}
                          {/* Hors du nom de l'entrée ; lue comme description (aria-describedby) */}
                          <span id={`${id}-h${i}`} className="menu-item__hint" aria-hidden="true">
                            {it.hint}
                          </span>
                        </span>
                      ) : (
                        it.label
                      )}
                      {it.end && <span className="menu-item__end">{it.end}</span>}
                    </button>
                  );
                  return it.group ? (
                    <div
                      key={it.label}
                      role="group"
                      aria-labelledby={`${id}-g${(() => {
                        let j = i;
                        while (j > 0) {
                          const p = shown[j - 1];
                          if (!p || typeof p === 'string' || 'radios' in p || p.group !== it.group) break;
                          j--;
                        }
                        return j;
                      })()}`}
                      className="menu-group"
                    >
                      {/* Intitulé (12 px, majuscules) une seule fois pour des éléments consécutifs du même
                          groupe ; non focalisable, les flèches le sautent */}
                      {(() => {
                        const prev = shown[i - 1];
                        return (
                          !prev || typeof prev === 'string' || 'radios' in prev || prev.group !== it.group
                        );
                      })() && (
                        <div className="menu-group__label" id={`${id}-g${i}`} role="presentation">
                          {it.group}
                        </div>
                      )}
                      {item}
                    </div>
                  ) : (
                    item
                  );
                })()
              ),
            )}
          </div>,
          // Dans une fenêtre ouverte (dialog modal), le menu se rend dans la fenêtre : au-dessus d'elle
          getPortal(btn.current),
        )}
    </div>
  );
}
