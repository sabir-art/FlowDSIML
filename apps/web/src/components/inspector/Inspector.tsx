/**
 * INSPECTOR-01 v1.1 : composants communs des panneaux de droite de l'éditeur. La mise en forme de base (sections,
 * lignes « libellé | contrôle », champs remplis, actions à contour) est portée par inspector.css sur tout `.ed-tool` ;
 * ces composants donnent les structures nommées par la spec, à réutiliser tels quels d'un panneau à l'autre.
 */
import { useId, useState, type ReactNode } from 'react';
import { ChevronRight, CircleQuestionMark, TriangleAlert } from 'lucide-react';
import './inspector.css';

/** Aide « ? » de 13 px : infobulle au survol et au focus (moteur commun des infobulles, Échap la ferme). */
export function Help({ text, label }: { text: string; label?: string }) {
  return (
    // data-gap-exempt (§18.6) : le « ? » suit son libellé à 4 px (planche v1.1, recette du 01/12)
    <button type="button" className="insp-help" aria-label={label ?? text} data-tip={text} data-gap-exempt="">
      <CircleQuestionMark size={13} aria-hidden="true" />
    </button>
  );
}

/** Titre de section (24 px, 12 px demi-gras, sans capitales), avec aide, portée et action à droite. */
export function SectionTitle({
  children,
  help,
  scope,
  action,
  id,
  icon,
}: {
  children: ReactNode;
  help?: string;
  scope?: ReactNode;
  action?: ReactNode;
  id?: string;
  /** r089 : icône Lucide avant le titre (Réglages de la démo), décorative. */
  icon?: ReactNode;
}) {
  return (
    <div className="sec-title">
      {icon}
      {/* L'identifiant est sur le texte seul : un groupe nommé par ce titre ne lit pas l'aide « ? » */}
      <span id={id}>{children}</span>
      {help && <Help text={help} />}
      {scope && <span className="insp-scope">{scope}</span>}
      {action && <span className={scope ? undefined : 'insp-scope'}>{action}</span>}
    </div>
  );
}

/** Section du panneau : 12 px en haut et en bas, filet avec la suivante. */
export function Section({
  title,
  help,
  scope,
  action,
  children,
  className = '',
}: {
  title?: ReactNode;
  help?: string;
  scope?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <section className={`sec ${className}`.trim()} aria-labelledby={title ? id : undefined}>
      {title && (
        <SectionTitle id={id} help={help} scope={scope} action={action}>
          {title}
        </SectionTitle>
      )}
      {children}
    </section>
  );
}

/** Ligne « libellé | contrôle » : libellé de 92 px relié au contrôle (`for`), contrôle de 32 px. */
export function Row({
  label,
  htmlFor,
  help,
  full,
  children,
}: {
  label: ReactNode;
  htmlFor?: string;
  help?: string;
  full?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`field${full ? ' field--full' : ''}`}>
      <label htmlFor={htmlFor}>
        {label}
        {help && <Help text={help} />}
      </label>
      {children}
    </div>
  );
}

/** Avertissement d'une ligne (12 px, triangle de 14 px), sous le contrôle concerné. */
export function Warning({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <p className="insp-warn" id={id}>
      <TriangleAlert size={14} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/** Région commune : ce qui forme un tout sur une même surface encadrée (ex. « Synthèse » de la voix off). */
export function Region({ title, children }: { title?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="insp-region" role={title ? 'group' : undefined} aria-labelledby={title ? id : undefined}>
      {title && (
        <div className="insp-region__title" id={id}>
          {title}
        </div>
      )}
      {children}
    </div>
  );
}

/** Portée de ce qui vaut au-delà de l'étape (« Toute la démo », « Privées »…). */
export function Scope({ children }: { children: ReactNode }) {
  return <span className="insp-scope">{children}</span>;
}

/** Section repliée (Hick, Miller) : bouton pleine ligne avec son résumé ; aria-expanded ; le focus reste sur le titre. */
export function Fold({
  title,
  summary,
  icon,
  closedNote,
  defaultOpen = false,
  children,
}: {
  title: string;
  summary?: ReactNode;
  /** Ce qui doit se lire même replié, sous le titre. */
  closedNote?: ReactNode;
  /** Icône de 14 px avant le titre (comme le rail). */
  icon?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <section className="sec insp-fold-sec">
      <button
        type="button"
        className="insp-fold"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        {icon && (
          <span className="insp-fold__icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <b>{title}</b>
        {!open && summary ? (
          <span className="insp-fold__sum">{summary}</span>
        ) : (
          <span className="insp-fold__sum" />
        )}
        <ChevronRight size={14} aria-hidden="true" />
      </button>
      {!open && closedNote}
      <div id={id} hidden={!open} className="insp-fold__body">
        {children}
      </div>
    </section>
  );
}

/**
 * Ligne de liste de 36 px (hotspots, zones) avec la pastille numérotée du canevas. Avec `onClick`, toute la ligne est
 * un bouton (Fitts) terminé par un chevron ; sinon, un conteneur qui peut porter ses propres actions.
 */
export function ListRow({
  num,
  selected,
  children,
  meta,
  actions,
  onClick,
}: {
  num?: number;
  selected?: boolean;
  children: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  onClick?: () => void;
}) {
  const inner = (
    <>
      {num !== undefined && (
        <span className="insp-li__num" aria-hidden="true">
          {num}
        </span>
      )}
      <span className="insp-li__grow">{children}</span>
      {meta && <span className="insp-li__meta">{meta}</span>}
    </>
  );
  const cls = `insp-li${selected ? ' is-selected' : ''}`;
  if (onClick)
    return (
      <button
        type="button"
        className={`${cls} insp-li--btn`}
        aria-current={selected || undefined}
        onClick={onClick}
      >
        {inner}
        <ChevronRight size={14} aria-hidden="true" className="insp-li__chev" />
      </button>
    );
  return (
    <div className={cls}>
      {inner}
      {actions}
    </div>
  );
}

/** Aperçu en tête : vignette de la capture, avec le cadre (zoom, recadrage) ou le halo (projecteur) dessus. */
export function Preview({
  src,
  alt,
  frame,
  halo,
  dim,
  handles,
  children,
}: {
  src?: string;
  alt: string;
  /** Cadre en fractions de l'image (0 à 1). */
  frame?: { x: number; y: number; w: number; h: number } | null;
  /** Halo : centre en fractions de l'image, rayon en fraction de sa largeur. */
  halo?: { x: number; y: number; r: number } | null;
  /** Assombrissement autour du cadre ou du halo (0 à 1). */
  dim?: number;
  /** Poignées aux quatre coins du cadre (Recadrage). */
  handles?: boolean;
  children?: ReactNode;
}) {
  const pct = (v: number) => `${(v * 100).toFixed(2)}%`;
  const shade = dim === undefined ? undefined : `0 0 0 999px rgba(8, 8, 8, ${dim})`;
  return (
    <figure className="insp-preview" aria-label={alt}>
      {/* Planche v1.1 : la vignette posée sur la surface du canevas ; cadre et halo en fractions de l'image */}
      <div className="insp-preview__img">
        {src && <img src={src} alt="" />}
        {frame && (
          <span
            className="insp-preview__frame"
            style={{
              left: pct(frame.x),
              top: pct(frame.y),
              width: pct(frame.w),
              height: pct(frame.h),
              boxShadow: shade,
            }}
          >
            {handles && (
              <>
                <i className="insp-preview__h insp-preview__h--tl" />
                <i className="insp-preview__h insp-preview__h--tr" />
                <i className="insp-preview__h insp-preview__h--bl" />
                <i className="insp-preview__h insp-preview__h--br" />
              </>
            )}
          </span>
        )}
        {halo && (
          <span
            className="insp-preview__halo"
            style={{
              left: pct(halo.x - halo.r),
              top: pct(halo.y),
              width: pct(halo.r * 2),
              boxShadow: shade,
            }}
          />
        )}
      </div>
      {children}
    </figure>
  );
}

/**
 * Segmenté à icônes (32 px, options de 28 px) : groupe de boutons radio ; une option à icône seule a son nom en
 * `aria-label` et en infobulle. Flèches gauche et droite pour changer d'option.
 */
export function SegmentedIcons<T extends string>({
  value,
  onChange,
  options,
  label,
  labelledBy,
  disabled,
  offReason,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; icon: ReactNode; text?: boolean }[];
  label?: string;
  labelledBy?: string;
  disabled?: boolean;
  /** Sans effet pour l'instant : identifiant du texte qui dit pourquoi. Le groupe reste atteignable au clavier. */
  offReason?: string;
}) {
  const off = !!offReason;
  const move = (dir: 1 | -1, from: HTMLElement) => {
    if (off) return;
    const i = options.findIndex((o) => o.value === value);
    const n = options[(i + dir + options.length) % options.length]!;
    onChange(n.value);
    requestAnimationFrame(() =>
      from.parentElement?.querySelector<HTMLButtonElement>(`[data-value="${n.value}"]`)?.focus(),
    );
  };
  return (
    <div
      className="fd-segmented insp-seg"
      role="radiogroup"
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-disabled={off || undefined}
      aria-describedby={offReason}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          data-value={o.value}
          aria-checked={o.value === value}
          aria-label={o.text ? undefined : o.label}
          data-tip={o.text ? undefined : o.label}
          tabIndex={o.value === value ? 0 : -1}
          disabled={disabled}
          aria-disabled={off || undefined}
          onClick={() => !off && onChange(o.value)}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
            e.preventDefault();
            // Les flèches changent d'option, pas d'étape (raccourci de l'éditeur)
            e.stopPropagation();
            move(e.key === 'ArrowRight' ? 1 : -1, e.currentTarget);
          }}
        >
          {o.icon}
          {o.text && <span>{o.label}</span>}
        </button>
      ))}
    </div>
  );
}
