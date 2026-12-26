import {
  Children,
  createContext,
  Fragment,
  isValidElement,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Ellipsis } from 'lucide-react';
import { getPortal } from './floating';
import { StatusBadge } from './statusbadge';
import { usePopover } from './usePopover';

/** Lien fourni par l'app (ex. `Link` de react-router) : le paquet ui ne dépend d'aucun routeur. */
export type NavLinkComponent = ComponentType<{
  to: string;
  className?: string;
  title?: string;
  'aria-label'?: string;
  children?: ReactNode;
}>;

export interface Crumb {
  label: string;
  to: string;
}

/**
 * NAV-03 §12.3 : bouton retour ghost de 32 px, chevron puis la destination (« Démos », « Paramètres »).
 * Nom accessible « Retour à {destination} ». `iconOnly` : le libellé n'est plus visible (barre mobile).
 */
export function BackButton({
  to,
  label,
  ariaLabel,
  iconOnly,
  className = '',
  as: L,
}: {
  to: string;
  label: string;
  /** Nom accessible complet, ex. « Retour à Paramètres ». */
  ariaLabel: string;
  iconOnly?: boolean;
  className?: string;
  as: NavLinkComponent;
}) {
  return (
    <L
      to={to}
      className={`fd-back${iconOnly ? ' fd-back--icon' : ''} ${className}`.trim()}
      aria-label={ariaLabel}
    >
      <ChevronLeft size={16} aria-hidden="true" />
      {!iconOnly && <span>{label}</span>}
    </L>
  );
}

/**
 * NAV-03 §12.2 : fil d'Ariane. Parents en liens gris sans soulignement, chevrons de 14 px,
 * page courante en `<h1 aria-current="page">` (le seul titre de la page).
 */
export function Breadcrumb({
  label,
  crumbs,
  current,
  as: L,
  heading = true,
}: {
  /** Nom du repère, « Fil d'Ariane ». */
  label: string;
  crumbs: Crumb[];
  current: string;
  as: NavLinkComponent;
  /** `false` : la page porte son h1 dans son contenu (Paramètres) ; la page courante est un texte. */
  heading?: boolean;
}) {
  const Current = heading ? 'h1' : 'span';
  return (
    <nav className="fd-crumb" aria-label={label}>
      <ol>
        {crumbs.map((c) => (
          <li key={`${c.to} ${c.label}`}>
            <L to={c.to} className="fd-crumb__link" title={c.label}>
              {c.label}
            </L>
            <ChevronRight size={14} aria-hidden="true" className="fd-crumb__sep" />
          </li>
        ))}
        <li>
          <Current className="fd-crumb__current" aria-current="page" title={current}>
            {current}
          </Current>
        </li>
      </ol>
    </nav>
  );
}

/** COMP-01 §12.1 (07/12) : largeur du PageHeader sous laquelle il passe sur deux lignes. */
export const PAGE_HEADER_NARROW = 600;
/**
 * r109 B5 (décision UX du 24/12) : emplacement de « ⋯ » dans la barre mobile de l'app, juste avant l'aide, et son
 * nom accessible (« Actions de la page »). Fourni par la mise en page de l'app ; sans lui, « ⋯ » reste dans la barre.
 */
export const PageActionsSlot = createContext<{ target: HTMLElement | null; label: string } | null>(null);
/** r109 B5 : écran sous lequel le PageHeader est compact (une ligne de 56 px, actions secondaires dans « ⋯ »). */
export const PAGE_HEADER_COMPACT = '(max-width: 767px)';

/** Éléments d'un nœud React, fragments dépliés (pour séparer le statut des informations secondaires). */
function flatten(node: ReactNode): ReactNode[] {
  return Children.toArray(node).flatMap((c) =>
    isValidElement(c) && c.type === Fragment
      ? flatten((c as ReactElement<{ children?: ReactNode }>).props.children)
      : [c],
  );
}
/** Entrées affichées du menu « Plus d'actions » (le primaire, masqué, n'en fait pas partie). */
const menuItems = (m: HTMLElement) =>
  [...m.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')].filter(
    (e) => e.getClientRects().length,
  );
/** Élément gardé dans la barre compacte (recherche) : `data-ph-keep`, jamais repris dans « Plus d'actions ». */
function isKept(c: ReactNode): boolean {
  return isValidElement(c) && (c.props as Record<string, unknown>)['data-ph-keep'] !== undefined;
}
/** Pastille de statut : StatusBadge, ou pastille « fd-pill » / « fd-status-badge » écrite par l'app. */
function isBadge(c: ReactNode): boolean {
  if (!isValidElement(c)) return false;
  if (c.type === StatusBadge) return true;
  const cls = (c.props as { className?: unknown }).className;
  return typeof cls === 'string' && /(^|\s)(fd-pill|fd-status-badge)(\s|$)/.test(cls);
}

/**
 * NAV-03 §12.1 : barre fixe de 56 px en haut du contenu. À gauche, le BackButton éventuel puis le fil
 * d'Ariane (ou le titre seul) ; à droite, les actions de la page, puis les outils (Aide, Notifications).
 * Sous 768 px, `mobileBack` (bouton icône) remplace les parents du fil, et la page courante reste le titre.
 *
 * COMP-01 §12.1 (règle du 07/12) : quand la barre elle-même fait moins de 600 px de large, elle passe sur deux
 * lignes. Ligne 1 : retour, titre (deux lignes au plus, puis « … » avec le titre entier en infobulle) et statut
 * collé au titre, puis les informations secondaires sur une ligne de 13 px coupée par « … ». Ligne 2 : les
 * actions, alignées à droite, le primaire en dernier ; ce qui ne tient pas passe dans « Plus d'actions », juste
 * avant le primaire. La largeur est celle de la barre (mesurée), pas celle de l'écran : une requête de conteneur
 * demanderait un élément enveloppant, qui casserait les sélecteurs des pages (« .page > .fd-page-header > … »).
 */
export function PageHeader({
  title,
  crumbs = [],
  back,
  mobileBack,
  after,
  actions,
  tools,
  labels,
  as,
  headingInPage = false,
}: {
  /**
   * Exception à PAGE-01 pour les Paramètres : le h1 est dans l'en-tête de page, sous la barre ; la
   * barre garde le fil d'Ariane (ou le titre) en simple texte.
   */
  headingInPage?: boolean;
  title: string;
  /** PAGE-01 §16.1 : à côté du titre, le statut de l'objet (badge) ou un compte (13 px, atténué). */
  after?: ReactNode;
  crumbs?: Crumb[];
  back?: { to: string; label: string; ariaLabel: string };
  mobileBack?: { to: string; ariaLabel: string };
  actions?: ReactNode;
  /** Outils communs (Aide, Notifications), après un filet ; masqués sous 1 024 px (barre mobile). */
  tools?: ReactNode;
  /** `moreActions` : nom du bouton « Plus d'actions » (sans lui, les actions ne sont jamais regroupées). */
  labels: { breadcrumb: string; moreActions?: string };
  as: NavLinkComponent;
}) {
  const parts = flatten(after);
  const badges = parts.filter(isBadge);
  const info = parts.filter((c) => !isBadge(c));
  const head = useRef<HTMLElement>(null);
  const acts = useRef<HTMLDivElement>(null);
  const moreBtn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const slot = useContext(PageActionsSlot);
  const [narrow, setNarrow] = useState(false);
  // r109 B5 : sous 768 px, une ligne de 56 px (titre, recherche, principale) ; le reste dans « Plus d'actions »
  const [compact, setCompact] = useState(
    () => typeof matchMedia === 'function' && matchMedia(PAGE_HEADER_COMPACT).matches,
  );
  const [fold, setFold] = useState(false);
  const [open, setOpen] = useState(false);
  // Change à chaque mesure : les informations secondaires sont remesurées même si narrow et fold ne changent pas
  const [tick, setTick] = useState(0);
  // Deux lignes seulement s'il y a des actions ou des informations : une page sans rien garde sa ligne de 56 px
  const two = !compact && narrow && (!!actions || info.length > 0);
  // Barre compacte : « ⋯ » va dans la barre mobile (s'il y a un emplacement) sous le nom « Actions de la page »
  const inSlot = compact && !!slot?.target;
  const moreName = inSlot ? slot?.label : labels.moreActions;
  useLayoutEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const q = matchMedia(PAGE_HEADER_COMPACT);
    const on = () => {
      setCompact(q.matches);
      setFold(false);
      setOpen(false);
    };
    on();
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  // Largeur de la barre, mesurée avant la première peinture (pas de saut au chargement) : deux lignes sous 600 px ;
  // à chaque changement, les actions sont remesurées dépliées
  useLayoutEffect(() => {
    const h = head.current;
    if (!h) return;
    const measure = () => {
      setNarrow(h.clientWidth < PAGE_HEADER_NARROW);
      setFold(false);
      setTick((n) => n + 1);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(h);
    return () => ro.disconnect();
  }, []);
  // Ligne 2 : le primaire (sinon la dernière action) reste ; si tout ne tient pas, les autres se regroupent
  useLayoutEffect(() => {
    const a = acts.current;
    if (!a) return;
    const items = [...a.children].filter(
      (c) =>
        !c.matches('.fd-page-header__sep, .fd-page-header__tools, .fd-page-header__more, [data-ph-keep]'),
    );
    const firstPrimary = items.find(
      (c) => c.matches('.fd-btn--primary') || !!c.querySelector('.fd-btn--primary'),
    );
    // B5 (recette UX du 24/12) : la barre compacte ne garde que le premier bouton primaire ; sans primaire, tout va
    // dans « ⋯ ». Sur deux lignes, le dernier bouton tient lieu de primaire (règle du 07/12)
    const primary = compact ? firstPrimary : (firstPrimary ?? items.at(-1));
    for (const c of items) c.toggleAttribute('data-ph-primary', c === primary);
    if (compact && !fold && moreName && items.some((c) => c !== primary)) setFold(true);
    // Largeur naturelle : somme des actions et des écarts (alignées à droite, le dépassement part vers la gauche,
    // que scrollWidth ne compte pas)
    const shown = items.filter((c) => c.getBoundingClientRect().width > 0);
    const gap = parseFloat(getComputedStyle(a).columnGap) || 0;
    const need =
      shown.reduce((w, c) => w + c.getBoundingClientRect().width, 0) + gap * Math.max(0, shown.length - 1);
    if (two && !fold && labels.moreActions && items.length > 1 && need > a.clientWidth + 1) setFold(true);
    // Ordre de rétrécissement (toutes largeurs, COMP-01 §12.1) : le lien public d'abord, coupé par « … » puis
    // masqué (l'adresse reste dans son infobulle) ; puis les autres informations ; le titre en dernier (CSS)
    const h = head.current;
    for (const l of h?.querySelectorAll<HTMLElement>('.fd-page-header__info a') ?? []) {
      if (!l.title) l.title = l.textContent ?? '';
      l.removeAttribute('data-ph-off');
      if (!two && l.clientWidth < 48 && l.scrollWidth > l.clientWidth + 1) l.setAttribute('data-ph-off', '');
    }
    // Remesure à chaque mesure de la barre (tick) et quand les actions ou les informations changent ; setFold(true)
    // n'agit qu'une fois (fold faux), sans boucle
  }, [two, compact, fold, tick, labels.moreActions, moreName, actions, after]);
  const close = useCallback((focus: boolean) => {
    setOpen(false);
    if (focus) moreBtn.current?.focus();
  }, []);
  const { style, ready } = usePopover(open, moreBtn, pop, close, 'bottom-end');
  // Le menu peut être refait pendant qu'il est ouvert : la barre est remesurée (`fold` retombe puis revient), ou une action
  // arrive avec sa donnée. Ses entrées sont donc remises en état à chaque changement, pas seulement à l'ouverture
  useLayoutEffect(() => {
    const m = pop.current;
    const a = acts.current;
    if (!open || !fold || !m || !a) return;
    const arrange = () => {
      // Même ordre que la ligne 2 (le bouton « Plus d'actions » en moins) : le primaire n'est pas répété
      // La recherche (data-ph-keep) n'est pas reprise dans le menu (voir `menuActions`)
      const orig = [...a.children].filter((c) => !c.matches('.fd-page-header__more, [data-ph-keep]'));
      [...m.children].forEach((c, i) => {
        const off = orig[i]?.matches('[data-ph-primary], .fd-page-header__sep, .fd-page-header__tools');
        // `hidden` ne suffit pas : l'affichage des boutons (.fd-btn) l'emporterait
        (c as HTMLElement).style.display = off ? 'none' : '';
      });
      // Copies des actions : leurs id resteraient en double avec les originaux (masqués) de la barre
      for (const e of m.querySelectorAll('[id]')) e.removeAttribute('id');
      // Menu commun (COMP-01) : des entrées de menu, atteintes aux flèches
      for (const e of menuItems(m)) {
        e.setAttribute('role', 'menuitem');
        e.tabIndex = -1;
      }
      // Focus sur la première entrée, à l'ouverture ou si l'entrée qui l'avait a été refaite
      const now = document.activeElement;
      if (ready && (!now || now === document.body || now === moreBtn.current)) menuItems(m)[0]?.focus();
    };
    arrange();
    const watch = new MutationObserver(arrange);
    watch.observe(m, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, [open, fold, tick, ready]);

  // « Plus d'actions » : dans la ligne 2 (deux lignes), ou dans la barre mobile de l'app (barre compacte, B5)
  const moreButton = (
    <button
      ref={moreBtn}
      type="button"
      className={`fd-btn ${inSlot ? 'fd-btn--ghost' : 'fd-btn--secondary'} fd-btn--icon fd-page-header__more`}
      aria-label={moreName}
      title={moreName}
      aria-haspopup="true"
      aria-expanded={open}
      onClick={() => setOpen((o) => !o)}
    >
      <Ellipsis aria-hidden="true" />
    </button>
  );
  // Sous-titre (informations secondaires) de la barre compacte : sous l'en-tête, hors de la ligne de 56 px
  const sub = compact && info.length > 0;
  const header = (
    <header
      ref={head}
      className={`fd-page-header${mobileBack ? ' fd-page-header--mback' : ''}${two ? ' fd-page-header--narrow' : ''}${compact ? ' fd-page-header--compact' : ''}${fold ? ' is-folded' : ''}`}
    >
      {back && <BackButton {...back} as={as} />}
      {mobileBack && (
        <BackButton {...mobileBack} label="" iconOnly className="fd-page-header__mback" as={as} />
      )}
      {crumbs.length ? (
        <Breadcrumb
          label={labels.breadcrumb}
          crumbs={crumbs}
          current={title}
          as={as}
          heading={!headingInPage}
        />
      ) : headingInPage ? (
        <span className="fd-page-header__title" title={title}>
          {title}
        </span>
      ) : (
        <h1 className="fd-page-header__title" title={title}>
          {title}
        </h1>
      )}
      {after && (badges.length > 0 || !sub) && (
        <div className="fd-page-header__after">
          {badges}
          {info.length > 0 && !sub && <span className="fd-page-header__info">{info}</span>}
        </div>
      )}
      <div className="fd-page-header__actions" ref={acts}>
        {fold && !inSlot && moreButton}
        {actions}
        {tools && (
          <>
            <span className="fd-page-header__sep" aria-hidden="true" />
            <div className="fd-page-header__tools">{tools}</div>
          </>
        )}
      </div>
      {/* « Plus d'actions » : les actions regroupées, sauf le primaire resté dans la ligne 2 ; un choix ferme */}
      {fold &&
        open &&
        createPortal(
          <div
            ref={pop}
            className="fd-pop fd-page-header__menu"
            style={style}
            data-ready={ready || undefined}
            role="menu"
            aria-label={moreName}
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('a[href], button')) close(false);
            }}
            onKeyDown={(e) => {
              const list = menuItems(e.currentTarget);
              const i = list.indexOf(document.activeElement as HTMLElement);
              const to =
                e.key === 'ArrowDown'
                  ? (i + 1) % list.length
                  : e.key === 'ArrowUp'
                    ? (i - 1 + list.length) % list.length
                    : e.key === 'Home'
                      ? 0
                      : e.key === 'End'
                        ? list.length - 1
                        : -1;
              if (to < 0 || !list.length) return;
              e.preventDefault();
              list[to]!.focus();
            }}
          >
            {flatten(actions).filter((c) => !isKept(c))}
          </div>,
          getPortal(moreBtn.current),
        )}
    </header>
  );
  const slotted = fold && inSlot && slot?.target ? createPortal(moreButton, slot.target) : null;
  if (!sub && !slotted) return header;
  return (
    <>
      {header}
      {slotted}
      {sub && (
        <div className="fd-page-header__sub">
          <span className="fd-page-header__info">{info}</span>
        </div>
      )}
    </>
  );
}
