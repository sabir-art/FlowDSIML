/**
 * L22-05/06 : cloche de la barre du haut et panneau de notifications (commentaires et mentions).
 * Panneau non modal (role=dialog) : Échap ou clic à l'extérieur le ferme, le focus revient à la cloche.
 */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { getPortal } from '../../lib/floating';
import { AvatarPhoto } from '../AvatarPhoto';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { HelpButton } from '../../help/HelpButton';
import { useMediaQuery } from '../../lib/useMediaQuery';
import {
  Mail,
  MailQuestion,
  AtSign,
  Bell,
  BellRing,
  Webhook,
  CheckCheck,
  CheckCircle2,
  CornerDownRight,
  BellOff,
  MessageSquare,
  Settings,
  UserPlus,
  X,
} from 'lucide-react';
import { answerInvitation } from './api';
import { errorMessage } from '../../lib/errors';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { initials } from '../../lib/initials';
import { Menu } from '../Menu';
import { useToast } from '../Toast';
import { formatRelativeShort } from '../../lib/format';
import { avatarTone } from '../../lib/avatarTone';
import { useNotifications, type NotificationItem } from './useNotifications';
import { InviteRequestRow } from './InviteRequestRow';
import { bellStore, useBellOpen } from './bellState';
import { badge, bodyParts, grouped, notificationHref } from './notifications';
import './notifications.css';
import { Empty } from '@flowdsiml/ui';

type Filter = 'all' | 'mention' | 'unread';
const FILTERS: Filter[] = ['all', 'mention', 'unread'];
const MARK = '\u0001';
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const KIND_ICON = {
  mention: AtSign,
  reply: CornerDownRight,
  comment: MessageSquare,
  resolved: CheckCircle2,
  alert: BellRing,
  webhook_paused: Webhook,
  invite: UserPlus,
  lead: Mail,
  invite_request: MailQuestion,
};

function BellPanel() {
  const { t } = useTranslation();
  const id = useId();
  const n = useNotifications();
  // Ouverture dans un store partagé (bellState) : un clic pendant le chargement n'est pas perdu
  const open = useBellOpen();
  // E-mails P2 : « Ouvrir les notifications » du résumé mène à #/?notifications=1, panneau ouvert. Le
  // paramètre est retiré de l'adresse sans navigation (une navigation remonterait la page et le panneau).
  const location = useLocation();
  useEffect(() => {
    if (new URLSearchParams(location.search).get('notifications') !== '1') return;
    bellStore.set(true);
    window.history.replaceState(
      window.history.state,
      '',
      window.location.href.replace(/[?&]notifications=1/, ''),
    );
  }, [location.search]);
  const [filter, setFilter] = useState<Filter>('all');
  // Cloche placée à gauche (barre d'Analytics) : le panneau s'ouvre vers la droite, jamais sous la barre latérale.
  // r094 : le panneau est rendu dans le portail, en position fixe sous la cloche. Laissé dans la barre du haut,
  // il restait enfermé dans son contexte d'empilement (en-tête collant, z-index 5) et les « ⋯ » des cartes
  // (z-index 10) passaient par-dessus.
  const [place, setPlace] = useState<{ top: number; left: number; right: number; toRight: boolean } | null>(
    null,
  );
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      if (!btn.current) return;
      const r = btn.current.getBoundingClientRect();
      const w = window.innerWidth;
      setPlace({
        top: r.bottom + 8,
        left: r.left,
        right: w - r.right,
        toRight: r.right - Math.min(440, w - 32) < w * 0.25,
      });
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open]);
  const toRight = place?.toRight ?? false;
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);

  const close = useCallback((refocus = true) => {
    bellStore.set(false);
    if (refocus) btn.current?.focus();
  }, []);

  // Rendu dans le portail, le panneau garde l'ordre de tabulation d'avant : Maj+Tab depuis son premier élément
  // revient à la cloche, Tab depuis le dernier passe à l'élément qui suit la cloche dans la page.
  const tabOut = (e: KeyboardEvent) => {
    const root = pop.current;
    if (!root || !btn.current) return;
    const inside = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (el) => el.offsetParent !== null,
    );
    const first = inside[0];
    const last = inside[inside.length - 1];
    const at = document.activeElement;
    if (e.shiftKey && (at === first || at === root)) {
      e.preventDefault();
      btn.current.focus();
    } else if (!e.shiftKey && (at === last || inside.length === 0)) {
      const page = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => el.offsetParent !== null && !root.contains(el),
      );
      const next = page[page.indexOf(btn.current) + 1];
      if (!next) return;
      e.preventDefault();
      next.focus();
    }
  };

  useEffect(() => {
    if (!open) return;
    pop.current?.focus();
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      // Le menu ⋯ d'une notification est rendu dans le portail : il fait partie du panneau
      const inPortal = (target as Element).closest?.('#fd-portal');
      if (!pop.current?.contains(target) && !btn.current?.contains(target) && !inPortal) close(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open, close]);

  // L28-06 : nouvelle notification annoncée (aria-live polite) au plus une fois par minute, regroupée
  const toast = useToast();
  const [announce, setAnnounce] = useState('');
  const prevUnread = useRef<number | null>(null);
  const pending = useRef(0);
  const lastAnnounce = useRef(0);
  useEffect(() => {
    if (n.loading) return;
    if (prevUnread.current !== null && n.unread > prevUnread.current)
      pending.current += n.unread - prevUnread.current;
    prevUnread.current = n.unread;
    if (!pending.current) return;
    const say = () => {
      setAnnounce(t('notifications.announce', { count: pending.current }));
      pending.current = 0;
      lastAnnounce.current = Date.now();
    };
    const wait = 60_000 - (Date.now() - lastAnnounce.current);
    if (wait <= 0) return say();
    const id = window.setTimeout(say, wait);
    return () => window.clearTimeout(id);
  }, [n.unread, n.loading, t]);
  const mutedIds = new Set(n.muted.map((m) => m.demoId));

  const mentions = n.items.filter((x) => x.kind === 'mention').length;
  const shown = n.items.filter((x) =>
    filter === 'mention' ? x.kind === 'mention' : filter === 'unread' ? !x.read_at : true,
  );
  const label = n.unread === 0 ? t('notifications.bellNone') : t('notifications.bell', { count: n.unread });

  const onTabKey = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = (i + d + FILTERS.length) % FILTERS.length;
    setFilter(FILTERS[next] ?? 'all');
    tabs.current[next]?.focus();
  };

  return (
    <>
      {/* L26-02 : bouton « Aide » à côté de la cloche, dans toutes les barres du haut */}
      <HelpButton />
      <span className="nb" data-tip-side="bottom">
        <button
          ref={btn}
          type="button"
          className="fd-btn fd-btn--ghost fd-btn--icon nb-bell"
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? `${id}-pop` : undefined}
          onClick={() => (open ? close() : bellStore.set(true))}
        >
          <Bell aria-hidden="true" />
          {n.unread > 0 && (
            <span className="nb-cnt" aria-hidden="true">
              {badge(n.unread)}
            </span>
          )}
        </button>
        {open &&
          createPortal(
            <div
              ref={pop}
              id={`${id}-pop`}
              className={`nb-pop${toRight ? ' nb-pop--right' : ''}`}
              role="dialog"
              aria-labelledby={`${id}-t`}
              tabIndex={-1}
              style={
                place
                  ? ({
                      '--nb-top': `${place.top}px`,
                      '--nb-left': `${place.left}px`,
                      '--nb-right': `${place.right}px`,
                    } as CSSProperties)
                  : { visibility: 'hidden' }
              }
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  close();
                } else if (e.key === 'Tab') tabOut(e);
              }}
            >
              <>
                <header>
                  <h2 id={`${id}-t`}>{t('notifications.title')}</h2>
                  {n.unread > 0 && (
                    <button
                      type="button"
                      className="fd-btn fd-btn--ghost fd-btn--sm"
                      onClick={() => void n.markRead()}
                    >
                      <CheckCheck aria-hidden="true" />
                      {t('notifications.markAll')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm"
                    aria-label={t('common.close')}
                    onClick={() => close()}
                  >
                    <X aria-hidden="true" />
                  </button>
                </header>
                <div className="fd-segmented" role="tablist" aria-label={t('notifications.filter')}>
                  {FILTERS.map((f, i) => (
                    <button
                      key={f}
                      ref={(el) => {
                        tabs.current[i] = el;
                      }}
                      type="button"
                      role="tab"
                      id={`${id}-tab-${f}`}
                      aria-selected={filter === f}
                      aria-controls={`${id}-panel`}
                      tabIndex={filter === f ? 0 : -1}
                      onClick={() => setFilter(f)}
                      onKeyDown={(e) => onTabKey(e, i)}
                    >
                      {t(`notifications.f_${f}`)}
                      {f === 'mention' && mentions > 0 && ` · ${mentions}`}
                      {f === 'unread' && n.unread > 0 && ` · ${n.unread}`}
                    </button>
                  ))}
                </div>
                <div
                  className="nb-body"
                  id={`${id}-panel`}
                  role="tabpanel"
                  aria-labelledby={`${id}-tab-${filter}`}
                >
                  {n.loading ? null : shown.length === 0 ? (
                    <Empty
                      variant="compact"
                      level={3}
                      live
                      className="nb-empty"
                      icon={<Bell />}
                      title={t('notifications.emptyTitle')}
                      body={t(filter === 'all' ? 'notifications.emptyBody' : 'notifications.emptyFilter')}
                    />
                  ) : (
                    grouped(shown).map((g) => (
                      <section key={g.group} aria-labelledby={`${id}-g-${g.group}`}>
                        <h3 className="nb-group" id={`${id}-g-${g.group}`}>
                          {t(`notifications.g_${g.group}`)}
                        </h3>
                        <ul className="nb-list">
                          {g.rows.map((x) => (
                            <Row
                              key={x.id}
                              onAnswered={() => {
                                void n.reload();
                              }}
                              onJoined={() => close(false)}
                              item={x}
                              muted={!!x.demo_id && mutedIds.has(x.demo_id)}
                              onMute={async () => {
                                if (x.demo_id && (await n.mute(x.demo_id)))
                                  toast(
                                    t('notifications.mutedToast', {
                                      demo: x.demoTitle || t('demos.untitled'),
                                    }),
                                  );
                              }}
                              onOpen={() => {
                                if (!x.read_at) void n.markRead([x.id]);
                                close(false);
                              }}
                            />
                          ))}
                        </ul>
                      </section>
                    ))
                  )}
                </div>
                <footer className="nb-foot">
                  <span className="fd-help">{t('notifications.window')}</span>
                  {/* §4 : une seule source de réglages, Paramètres › Notifications */}
                  <Link
                    className="fd-btn fd-btn--ghost fd-btn--sm"
                    to="/settings/notifications"
                    onClick={() => close(false)}
                  >
                    <Settings aria-hidden="true" />
                    {t('notifications.prefs')}
                  </Link>
                </footer>
              </>
            </div>,
            getPortal(btn.current),
          )}
      </span>
      <span className="sr-only" aria-live="polite">
        {announce}
      </span>
    </>
  );
}

function Row({
  item: x,
  onOpen,
  muted,
  onMute,
  onAnswered,
  onJoined,
}: {
  item: NotificationItem;
  onOpen: () => void;
  muted: boolean;
  onMute: () => void;
  onAnswered: () => void;
  onJoined: () => void;
}) {
  const { t } = useTranslation();
  const Icon = KIND_ICON[x.kind];
  if (x.kind === 'invite') return <InviteRow item={x} onAnswered={onAnswered} onJoined={onJoined} />;
  if (x.kind === 'invite_request') return <InviteRequestRow item={x} onDone={onAnswered} />;
  if (x.kind === 'alert' || x.kind === 'webhook_paused' || x.kind === 'lead')
    return <AlertRow item={x} icon={Icon} onOpen={onOpen} />;
  const actor = x.actorName || t('notifications.someone');
  const step = x.stepNumber ?? '?';
  const quote = (x.kind === 'mention' || x.kind === 'reply') && x.body;
  // L28-06 : commentaire supprimé : la notification reste lisible
  // Nom en gras sans analyser de balises : le titre de la démo reste du texte brut
  const [before, after = ''] = t(`notifications.k_${x.kind}`, {
    actor: MARK,
    demo: x.demoTitle || t('demos.untitled'),
    step,
  }).split(MARK);
  return (
    <li className={x.read_at ? undefined : 'unread'}>
      <span className={`nb-avatar nb-avatar--${avatarTone(x.actor_id ?? x.id)}`} aria-hidden="true">
        {initials(actor)}
        <AvatarPhoto userId={x.actor_id} />
      </span>
      <span className="nb-text">
        {before}
        <b>{actor}</b>
        {after}
        {quote && (
          <span className="nb-q">
            {bodyParts(x.body!).map((p, i) =>
              'text' in p ? (
                <span key={i}>{p.text}</span>
              ) : (
                <span key={i} className="nb-mtag">
                  @{p.mention}
                </span>
              ),
            )}
          </span>
        )}
        {x.deleted && <span className="nb-q nb-deleted">{t('notifications.deleted')}</span>}
        <small>
          <Icon aria-hidden="true" />
          {formatRelativeShort(x.created_at)}
        </small>
      </span>
      <span className={x.read_at ? undefined : 'nb-dot'}>
        {!x.read_at && <span className="sr-only">{t('notifications.unread')}</span>}
      </span>
      <Link
        className="nb-cover"
        to={notificationHref(x)}
        aria-label={t(`notifications.open_${x.kind}`, { actor, step })}
        onClick={onOpen}
      />
      {!muted && x.demo_id && (
        <span className="nb-more">
          <Menu
            label={t('notifications.more', { demo: x.demoTitle || t('demos.untitled') })}
            items={[{ label: t('notifications.mute'), icon: <BellOff />, onSelect: onMute }]}
          />
        </span>
      )}
    </li>
  );
}

/** L19 : alerte (« 3 nouveaux leads », « Vues au-dessus de 500 »…), vers l'onglet Alertes. */
function AlertRow({
  item: x,
  icon: Icon,
  onOpen,
}: {
  item: NotificationItem;
  icon: typeof Bell;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const d = x.data ?? {};
  // L29 : webhook en pause automatique après 6 échecs (propriétaires et admins)
  const text =
    x.kind === 'webhook_paused'
      ? t('notifications.webhookPaused', { name: d.name || d.host || '?', host: d.host || '?' })
      : x.kind === 'lead'
        ? // Jamais l'adresse du visiteur : la démo seule, le lien mène à ses leads
          t('notifications.k_lead', { demo: x.demoTitle || t('demos.untitled') })
        : t(`notifications.alert_${d.trigger ?? 'lead'}`, {
            count: d.count ?? 0,
            value: d.value ?? '?',
            threshold: d.threshold ?? '?',
            demo: x.demoTitle || t('notifications.allDemos'),
          });
  const digest = d.digest ? t(`notifications.digest_${d.digest}`) : null;
  return (
    <li className={x.read_at ? undefined : 'unread'}>
      <span className="nb-avatar nb-avatar--alert" aria-hidden="true">
        <Icon />
      </span>
      <span className="nb-text">
        {text}
        <small>
          <Icon aria-hidden="true" />
          {digest ? `${digest} · ` : ''}
          {formatRelativeShort(x.created_at)}
        </small>
      </span>
      <span className={x.read_at ? undefined : 'nb-dot'}>
        {!x.read_at && <span className="sr-only">{t('notifications.unread')}</span>}
      </span>
      <Link
        className="nb-cover"
        to={notificationHref(x)}
        aria-label={
          x.kind === 'webhook_paused'
            ? t('notifications.open_webhook', { text })
            : x.kind === 'lead'
              ? t('notifications.open_lead', { text })
              : t('notifications.open_alert', { text })
        }
        onClick={onOpen}
      />
    </li>
  );
}

/**
 * E-mails P1 (spec §4.2) : invitation reçue par un compte existant, à la place de l'e-mail. Accepter
 * rejoint l'espace (comme le lien), Refuser supprime l'invitation ; la réponse reste affichée.
 */
function InviteRow({
  item: x,
  onAnswered,
  onJoined,
}: {
  item: NotificationItem;
  onAnswered: () => void;
  onJoined: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const { reload, select } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const d = x.data ?? {};
  const actor = d.actor || x.actorName || t('notifications.someone');
  const [before, after = ''] = t('notifications.k_invite', {
    actor: MARK,
    workspace: d.workspace ?? '',
  }).split(MARK);
  async function answer(accept: boolean) {
    if (!d.invitation) return;
    setBusy(true);
    const { data, error } = await answerInvitation({
      p_invitation: d.invitation,
      p_accept: accept,
    });
    setBusy(false);
    if (error) {
      toast(errorMessage(t, error));
      return;
    }
    onAnswered();
    if (accept && data) {
      await reload();
      select(data);
      onJoined();
      navigate('/', { replace: true });
    }
  }
  return (
    <li className={x.read_at ? undefined : 'unread'}>
      <span className={`nb-avatar nb-avatar--${avatarTone(x.actor_id ?? x.id)}`} aria-hidden="true">
        {initials(actor)}
        <AvatarPhoto userId={x.actor_id} />
      </span>
      <span className="nb-text">
        {before}
        <b>{actor}</b>
        {after}
        {d.answer ? (
          <span className="nb-q">
            {t(d.answer === 'accepted' ? 'notifications.inviteAccepted' : 'notifications.inviteDeclined')}
          </span>
        ) : (
          <span className="nb-actions">
            <button
              type="button"
              className="fd-btn fd-btn--primary fd-btn--sm"
              disabled={busy}
              onClick={() => void answer(true)}
            >
              {t('notifications.accept')}
            </button>
            <button
              type="button"
              className="link-button nb-decline"
              disabled={busy}
              onClick={() => void answer(false)}
            >
              {t('notifications.decline')}
            </button>
          </span>
        )}
        <small>
          <UserPlus aria-hidden="true" />
          {formatRelativeShort(x.created_at)}
        </small>
      </span>
      <span className={x.read_at ? undefined : 'nb-dot'}>
        {!x.read_at && <span className="sr-only">{t('notifications.unread')}</span>}
      </span>
    </li>
  );
}

/**
 * Aide et cloche, montées une seule fois (deux cloches ouvriraient deux fois le même canal temps réel) :
 * dans la barre mobile sous 1 024 px (`topbar`), dans l'en-tête de la page au-delà.
 */
export function NotificationBell({ topbar = false }: { topbar?: boolean }) {
  const mobile = useMediaQuery('(max-width: 1023px)');
  return mobile === topbar ? <BellPanel /> : null;
}
