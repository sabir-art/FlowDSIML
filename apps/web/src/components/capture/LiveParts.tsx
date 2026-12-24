/**
 * Capture en direct (r013, docs/ux/specs/capture-en-direct.md) : éléments communs à Mes démos, à l'éditeur et à la vue de
 * la capture. Pastille d'état, bandeau, étape « Non envoyée », aperçu.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Check,
  CircleAlert,
  CloudOff,
  FileCode,
  Image as ImageIcon,
  Info,
  Pause,
  Radio,
  ShieldCheck,
  TriangleAlert,
  Upload,
} from 'lucide-react';
import { useLiveImage, type Live, type LiveBannerKind, type LiveStep } from '../../lib/liveCapture';
import type { useLivePlan } from './useLivePlan';
import './live.css';

const isPage = (live: Live) => live.mode === 'html' || live.mode === 'sandbox';

// ===== Pastille d'état =====

export function LivePill({ live }: { live: Live }) {
  const { t } = useTranslation();
  const { state } = live;
  if (state === 'recording')
    return (
      <span className="lc-pill lc-pill--on">
        <span className="lc-dot" aria-hidden="true" />
        {t('live.pill.recording')}
      </span>
    );
  const icon =
    state === 'paused' ? (
      <Pause />
    ) : state === 'review' ? (
      <ShieldCheck />
    ) : state === 'stopped' ? (
      <CircleAlert />
    ) : (
      <Upload />
    );
  return (
    <span className="lc-pill">
      <span aria-hidden="true">{icon}</span>
      {state === 'sending' || state === 'stopped'
        ? t(`live.pill.${state}`, { done: live.done, total: live.steps.length })
        : t(`live.pill.${state}`)}
    </span>
  );
}

// ===== Bandeau =====

const ICONS: Record<LiveBannerKind | 'info', ReactNode> = {
  recording: <Radio />,
  paused: <Pause />,
  review: <ShieldCheck />,
  sending: <Upload />,
  stopped: <TriangleAlert />,
  cancelled: <Info />,
  old: <Info />,
  limitNear: <TriangleAlert />,
  limitFull: <CircleAlert />,
  info: <Info />,
};

/** Bandeau : icône, titre, une phrase, actions. `role="status"` : annoncé à chaque changement, sans voler le focus. */
export function LiveBand({
  kind,
  title,
  body,
  actions,
  progress,
}: {
  kind: LiveBannerKind | 'info';
  title: string;
  body: string;
  actions?: ReactNode;
  progress?: { done: number; total: number };
}) {
  return (
    <div className={`lc-band lc-band--${kind}`} role="status">
      <span className="lc-band__ic" aria-hidden="true">
        {ICONS[kind]}
      </span>
      <div className="lc-band__t">
        <b>{title}</b>
        <span>{body}</span>
        {progress && (
          <div
            className="lc-bar"
            role="progressbar"
            aria-label={title}
            aria-valuenow={progress.done}
            aria-valuemin={0}
            aria-valuemax={progress.total}
          >
            <i style={{ transform: `scaleX(${progress.total ? progress.done / progress.total : 0})` }} />
          </div>
        )}
      </div>
      {actions && <div className="lc-band__a">{actions}</div>}
    </div>
  );
}

/** Bandeau d'un état de la capture, avec ses textes et son action (tableau du §4). */
export function LiveStateBand({
  kind,
  live,
  existing,
  plan,
  onFocus,
  onCancel,
}: {
  kind: LiveBannerKind;
  live: Live;
  /** Étapes déjà dans la démo. */
  existing: number;
  /** `admin` : peut ouvrir les plans ; sinon, la phrase renvoie vers un administrateur. */
  plan: ReturnType<typeof useLivePlan>;
  onFocus: () => void;
  /** « Annuler l'ajout » : ajout d'étapes lancé depuis l'éditeur seulement. */
  onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const n = live.steps.length;
  const limit = plan.limit ?? 0;
  const values = {
    count: kind === 'limitNear' ? limit - existing - n : n,
    done: live.done,
    total: n,
    limit,
    plan: plan.name,
    next: plan.next,
  };
  const { admin } = plan;
  const isLimit = kind === 'limitNear' || kind === 'limitFull';
  const focus = (label: string) => (
    <button type="button" className="fd-btn fd-btn--sm" onClick={onFocus}>
      {label}
    </button>
  );
  return (
    <LiveBand
      kind={kind}
      title={t(`live.band.${kind}.title`, values)}
      body={`${t(`live.band.${kind}.body`, values)}${isLimit && !admin ? ` ${t('live.band.askAdmin')}` : ''}`}
      progress={kind === 'sending' ? { done: live.done, total: n } : undefined}
      actions={
        kind === 'recording' ? (
          <>
            {focus(t('live.back'))}
            {onCancel && (
              <button type="button" className="fd-btn fd-btn--sm" onClick={onCancel}>
                {t('editor.captureMore.cancel')}
              </button>
            )}
          </>
        ) : kind === 'paused' ? (
          focus(t('live.back'))
        ) : kind === 'review' ? (
          focus(t('live.openReview'))
        ) : kind === 'stopped' ? (
          focus(t('live.retry'))
        ) : isLimit && admin ? (
          <Link className="fd-btn fd-btn--sm" to="/settings/usage">
            {t('live.plans')}
          </Link>
        ) : undefined
      }
    />
  );
}

// ===== Étape « Non envoyée » =====

/** Vignette d'une étape : image floutée, ou icône de page (HTML et Sandbox n'ont pas d'image avant l'envoi). */
export function LiveThumb({ live, src }: { live: Live; src?: string }) {
  if (src) return <img src={src} alt="" />;
  return isPage(live) ? <FileCode aria-hidden="true" /> : <ImageIcon aria-hidden="true" />;
}

export function LiveBadge({ sent }: { sent: boolean }) {
  const { t } = useTranslation();
  return sent ? (
    <span className="lc-badge lc-badge--ok">
      <Check aria-hidden="true" />
      {t('live.sent')}
    </span>
  ) : (
    <span className="lc-badge" data-tip={t('live.notSentTip')}>
      <CloudOff aria-hidden="true" />
      {t('live.notSent')}
    </span>
  );
}

/** Lignes des étapes provisoires, dans la liste de l'éditeur ou de la vue. On les choisit, on ne les modifie pas. */
export function LiveRows({
  live,
  thumbs,
  from,
  selected,
  onSelect,
}: {
  live: Live;
  thumbs: Record<string, string>;
  /** Numéro de la première étape provisoire. */
  from: number;
  selected?: string | null;
  /** Absent : lignes à lire, sans aperçu à ouvrir. */
  onSelect?: (id: string) => void;
}) {
  const { t } = useTranslation();
  return live.steps.map((s, i) => {
    const sent = i < live.done;
    const n = from + i;
    const cls = `lc-step${sent ? ' is-sent' : ''}`;
    const body = (
      <>
        {/* Nom accessible : « Étape 3, Créer un contact, Non envoyée » (le numéro seul ne dit rien) */}
        <span className="lc-step__n" aria-hidden="true">
          {n}
        </span>
        <span className="lc-step__th">
          <LiveThumb live={live} src={thumbs[s.id]} />
        </span>
        <span className="lc-step__m">
          <b aria-hidden="true">{s.title || t('live.step', { n })}</b>
          <span className="sr-only">{`${[t('live.step', { n }), s.title].filter(Boolean).join(', ')}, `}</span>
          <LiveBadge sent={sent} />
        </span>
      </>
    );
    return (
      <li key={s.id} className="lc-li">
        {onSelect ? (
          <button
            type="button"
            className={cls}
            aria-current={selected === s.id ? 'step' : undefined}
            onClick={() => onSelect(s.id)}
          >
            {body}
          </button>
        ) : (
          <div className={cls}>{body}</div>
        )}
      </li>
    );
  });
}

/** « Les prochaines arriveront ici » (éditeur) ou « Prochaine étape… » (vue de la capture). */
export function LiveHere({ children }: { children: ReactNode }) {
  return <li className="lc-here">{children}</li>;
}

// ===== Aperçu =====

/** Étape provisoire en grand : image demandée à l'extension, la vignette en attendant. */
export function LiveStage({
  live,
  step,
  n,
  thumb,
  note,
}: {
  live: Live;
  step: LiveStep;
  n: number;
  thumb?: string;
  note: string;
}) {
  const { t } = useTranslation();
  const image = useLiveImage(isPage(live) ? null : step.id) ?? thumb;
  return (
    <div className="lc-stage">
      <div className={`lc-stage__shot${image ? '' : ' is-empty'}`}>
        {image ? (
          <img src={image} alt={t('live.preview', { n })} />
        ) : (
          <>
            <LiveThumb live={live} />
            <b>{step.title || t('live.step', { n })}</b>
            {isPage(live) && <span>{t('live.pageLater')}</span>}
          </>
        )}
      </div>
      <p>{note}</p>
    </div>
  );
}

// ===== Annonces =====

/** « 2 nouvelles étapes » : une annonce par lecture (2 s au moins entre deux), jamais étape par étape. */
export function LiveAnnounce({ live }: { live: Live | null }) {
  const { t } = useTranslation();
  const before = useRef<number | null>(null);
  const [text, setText] = useState('');
  const n = live ? live.steps.length : null;
  useEffect(() => {
    if (n !== null && before.current !== null && n > before.current)
      setText(t('live.arrived', { count: n - before.current }));
    before.current = n;
  }, [n, t]);
  return (
    <span className="sr-only" aria-live="polite">
      {text}
    </span>
  );
}

// ===== Carte de Mes démos =====

/** Carte « Capture en cours », en tête de la liste : elle n'existe que dans ce navigateur. */
export function LiveCard({ live, thumbs }: { live: Live; thumbs: Record<string, string> }) {
  const { t } = useTranslation();
  const last = live.steps.slice(-3).reverse();
  return (
    <li className="fd-card demo-card lc-card">
      <div className="lc-mos" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={last[i]?.id ?? i}>{last[i] && <LiveThumb live={live} src={thumbs[last[i].id]} />}</span>
        ))}
      </div>
      <div className="demo-body">
        <div className="demo-head">
          <h3>{t('live.title')}</h3>
          <LivePill live={live} />
        </div>
        <div className="demo-meta">
          <span>{t('live.card.meta', { count: live.steps.length })}</span>
        </div>
        <div className="lc-card__f">
          {/* Lien étendu : toute la carte est cliquable */}
          <Link className="fd-btn fd-btn--sm lc-card__go" to="/capture">
            {t('live.card.open')}
          </Link>
        </div>
      </div>
    </li>
  );
}
