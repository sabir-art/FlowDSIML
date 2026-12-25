/**
 * Paramètres › Mon compte › Notifications (retours client du 24/11 §6.3, maquette lot1-parametres/notifs).
 * Un tableau par événement, « Dans l'app » et « Par e-mail », puis les démos coupées. Chaque choix est
 * enregistré tout de suite et ne vaut que pour la personne (RLS : chacun sa ligne).
 *  - une mention est toujours notifiée dans l'app (L28) : pas d'interrupteur, « Toujours » ;
 *  - un événement coupé dans l'app ne part pas par e-mail : son interrupteur e-mail est désactivé ;
 *  - l'e-mail est un accord de la personne : rien ne part tant qu'elle n'a rien activé ;
 *  - sans service d'envoi configuré, la colonne e-mail reste visible, désactivée, avec « Bientôt ».
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Switch } from '@flowdsiml/ui';
import {
  deleteNotificationMute,
  insertNotificationSettings,
  notificationMutes,
  notificationSettings,
  updateNotificationSettings,
} from './api';
import { useAuth } from '../../auth/AuthProvider';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { useToast } from '../../components/Toast';
import { emailDigestAvailable } from '../../components/notifications/useNotifications';
import { SettingsShell } from './SettingsShell';
import { LoadError } from '../../components/Skeleton';
import { SHOW_SOON } from '../../lib/bientot';
import { ChoiceList } from '../../components/ChoiceList';

/** Événements réglables, dans l'ordre du tableau. */
const EVENTS = ['mention', 'reply', 'comment', 'resolved', 'alert', 'lead', 'invite_request'] as const;
/**
 * Événements du tableau. La mention n'y figure plus (retours du 24/11, 2e série §4) : elle est toujours
 * notifiée dans l'app (règle tenue en base) ; son e-mail se règle par l'interrupteur sous le tableau.
 */
const SHOWN = EVENTS.filter((k) => k !== 'mention');
/** INVITE-01 §3 : « Demandes d'invitation » ne concerne que les propriétaires et admins. */
const ADMIN_ONLY: readonly EventKey[] = ['invite_request'];
type EventKey = (typeof EVENTS)[number];
type Flags = Partial<Record<EventKey, boolean>>;
const FREQUENCIES = ['hourly', 'daily'] as const;
type Frequency = (typeof FREQUENCIES)[number];

/** Fuseau du navigateur (nom IANA), enregistré avec les réglages ; absent : la base prend Europe/Paris. */
function browserTimezone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && /^[A-Za-z0-9_+/-]{1,64}$/.test(tz) ? tz : null;
  } catch {
    return null;
  }
}

const asFlags = (raw: unknown): Flags =>
  raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Flags) : {};

export function NotificationSettings() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { current, can } = useWorkspace();
  const toast = useToast();
  const me = user?.id;
  const shown = SHOWN.filter((k) => !ADMIN_ONLY.includes(k) || can('members.manage'));
  const ws = current?.id;
  const hasRow = useRef(false);
  const [ready, setReady] = useState(false);
  const [prefs, setPrefs] = useState<Flags>({});
  const [email, setEmail] = useState(false);
  const [emailPrefs, setEmailPrefs] = useState<Flags>({});
  const [frequency, setFrequency] = useState<Frequency>('hourly');
  const [emailAvailable, setEmailAvailable] = useState(false);
  // r113 : sans e-mail disponible, la colonne « Par e-mail » et ses réglages ne sont pas rendus (plus de « Bientôt »)
  const showEmail = emailAvailable || SHOW_SOON;
  // null tant que la liste n'est pas lue : « Aucune démo coupée » seulement sur une réponse vide
  const [muted, setMuted] = useState<Array<{ demoId: string; title: string }> | null>(null);
  // ERR-01 §1.3 : une lecture en échec n'affiche jamais les interrupteurs par défaut
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    void emailDigestAvailable().then((ok) => live && setEmailAvailable(ok));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!me) return;
    let live = true;
    void notificationSettings(me).then(({ data, error }) => {
      if (!live) return;
      if (error) return setFailed(true);
      setFailed(false);
      hasRow.current = !!data;
      setPrefs(asFlags(data?.prefs));
      setEmail(!!data?.email);
      setEmailPrefs(asFlags(data?.email_prefs));
      setFrequency(data?.email_frequency === 'daily' ? 'daily' : 'hourly');
      setReady(true);
    });
    return () => {
      live = false;
    };
  }, [me, attempt]);
  const loadMuted = useCallback(async () => {
    if (!ws || !me) return;
    const { data, error } = await notificationMutes(ws);
    if (error) return setFailed(true);
    setMuted(
      ((data ?? []) as unknown as Array<{ demo_id: string; demos: { title: string } | null }>).map((m) => ({
        demoId: m.demo_id,
        title: m.demos?.title ?? '',
      })),
    );
  }, [ws, me]);
  useEffect(() => void loadMuted(), [loadMuted, attempt]);
  // LoadError reste affiché jusqu'à la réponse : le contenu le remplace à son arrivée (focus, ERR-01)
  const retry = () => setAttempt((n) => n + 1);

  /** Dans l'app : activé sauf réglage contraire ; la mention l'est toujours. */
  const inApp = (k: EventKey) => k === 'mention' || prefs[k] !== false;
  /** Par e-mail : sous l'accord global ; un événement non réglé suit cet accord. */
  const byEmail = (k: EventKey) => email && emailPrefs[k] !== false && inApp(k);

  const save = async (patch: {
    prefs?: Flags;
    email?: boolean;
    email_prefs?: Flags;
    email_frequency?: Frequency;
    timezone?: string | null;
  }) => {
    if (!me) return false;
    const { error } = hasRow.current
      ? await updateNotificationSettings(me, patch)
      : await insertNotificationSettings({ user_id: me, ...patch });
    if (!error) hasRow.current = true;
    else toast(t('notifSettings.saveError'), undefined, { tone: 'warning' });
    return !error;
  };
  const toggleApp = async (k: EventKey, on: boolean) => {
    const before = prefs;
    const next = { ...prefs, [k]: on };
    setPrefs(next);
    if (!(await save({ prefs: next }))) setPrefs(before);
  };
  const toggleEmail = async (k: EventKey, on: boolean) => {
    const before = { email, emailPrefs };
    // Chaque événement est écrit : l'état affiché devient l'état enregistré, sans valeur implicite
    const next = Object.fromEntries(EVENTS.map((e) => [e, e === k ? on : byEmail(e)])) as Flags;
    const any = EVENTS.some((e) => next[e]);
    setEmailPrefs(next);
    setEmail(any);
    // Le fuseau du navigateur suit l'accord : le résumé quotidien part à 9 h, heure de la personne
    if (!(await save({ email: any, email_prefs: next, timezone: browserTimezone() }))) {
      setEmail(before.email);
      setEmailPrefs(before.emailPrefs);
    }
  };
  const chooseFrequency = async (f: Frequency) => {
    if (f === frequency) return;
    const before = frequency;
    setFrequency(f);
    if (!(await save({ email_frequency: f, timezone: browserTimezone() }))) setFrequency(before);
  };
  const unmute = async (demoId: string, title: string) => {
    const { error } = await deleteNotificationMute(demoId);
    await loadMuted();
    if (!error) toast(t('notifSettings.unmuted', { title }));
  };

  if (failed)
    return (
      <SettingsShell legacy={false}>
        <LoadError title={t('loading.pageError')} body={t('loading.errorBody')} onRetry={retry} />
      </SettingsShell>
    );
  return (
    <SettingsShell legacy={false}>
      <section className="stg-sec" aria-labelledby="nt-title" aria-busy={!ready || undefined}>
        <div className="stg-sec__head">
          <div>
            <h2 id="nt-title">{t('notifSettings.title')}</h2>
            <p>{t('notifSettings.sub')}</p>
          </div>
        </div>
        <p className="stg-help nt-mentions">{t('notifSettings.mentionsAlways')}</p>
        <table className="stg-table nt-table">
          <thead>
            <tr>
              <th scope="col">{t('notifSettings.event')}</th>
              <th scope="col" className="nt-c">
                {t('notifSettings.inApp')}
              </th>
              {showEmail && (
                <th scope="col" className="nt-c">
                  <span className="nt-mailh">
                    {t('notifSettings.byEmail')}
                    {!emailAvailable && <span className="fd-badge nt-soon">{t('shell.soon')}</span>}
                  </span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {shown.map((k) => {
              const name = t(`notifSettings.events.${k}.name`);
              return (
                <tr key={k}>
                  <th scope="row" className="nt-ev">
                    <b>{name}</b>
                    <span className="nt-sub">{t(`notifSettings.events.${k}.help`)}</span>
                  </th>
                  <td className="nt-c">
                    <label className="fd-switch">
                      <input
                        type="checkbox"
                        role="switch"
                        aria-label={t('notifSettings.inAppFor', { name })}
                        checked={inApp(k)}
                        disabled={!ready}
                        onChange={(e) => void toggleApp(k, e.target.checked)}
                      />
                      <span className="fd-switch__track" aria-hidden="true" />
                    </label>
                  </td>
                  {showEmail && (
                    <td className="nt-c">
                      <label className="fd-switch">
                        <input
                          type="checkbox"
                          role="switch"
                          aria-label={t('notifSettings.byEmailFor', { name })}
                          checked={emailAvailable && byEmail(k)}
                          disabled={!emailAvailable || !inApp(k) || !ready}
                          onChange={(e) => void toggleEmail(k, e.target.checked)}
                        />
                        <span className="fd-switch__track" aria-hidden="true" />
                      </label>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {showEmail && (
          <>
            <Switch
              className="nt-mention-mail"
              label={t('notifSettings.mentionsEmail')}
              checked={emailAvailable && byEmail('mention')}
              disabled={!emailAvailable || !ready}
              onChange={(e) => void toggleEmail('mention', e.target.checked)}
            />
            {/* §4 : fréquence des e-mails. Au fil de l'eau (au plus un par heure) ou un résumé par jour à 9 h,
            heure de la personne ; rien à envoyer : pas d'e-mail. */}
            <div className="nt-freq">
              <span className="t-label" id="nt-freq-l">
                {t('notifSettings.frequency')}
              </span>
              <ChoiceList
                labelledBy="nt-freq-l"
                describedBy="nt-freq-h"
                value={frequency}
                disabled={!emailAvailable || !ready}
                onChange={(f) => void chooseFrequency(f)}
                options={FREQUENCIES.map((x) => ({ value: x, label: t(`notifSettings.frequency_${x}`) }))}
              >
                <div
                  className="segmented"
                  role="radiogroup"
                  aria-labelledby="nt-freq-l"
                  aria-describedby="nt-freq-h"
                >
                  {FREQUENCIES.map((f) => (
                    <button
                      key={f}
                      type="button"
                      role="radio"
                      aria-checked={frequency === f}
                      aria-disabled={!emailAvailable || !ready || undefined}
                      onClick={() => emailAvailable && ready && void chooseFrequency(f)}
                    >
                      {t(`notifSettings.frequency_${f}`)}
                    </button>
                  ))}
                </div>
              </ChoiceList>
            </div>
            <p className="stg-help nt-help" id="nt-freq-h">
              {t(`notifSettings.frequencyHelp_${frequency}`)} {t('notifSettings.emailHelp')}
            </p>
          </>
        )}
      </section>

      <section className="stg-sec" aria-labelledby="nt-muted">
        <div className="stg-sec__head">
          <div>
            <h2 id="nt-muted">{t('notifSettings.mutedTitle')}</h2>
            <p>{t('notifSettings.mutedSub')}</p>
          </div>
        </div>
        {muted === null ? null : muted.length ? (
          <ul className="nt-muted">
            {muted.map((m) => (
              <li key={m.demoId}>
                <b>{m.title}</b>
                <Button
                  size="sm"
                  aria-label={t('notifSettings.unmuteFor', { title: m.title })}
                  onClick={() => void unmute(m.demoId, m.title)}
                >
                  {t('notifSettings.unmute')}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="stg-help nt-none">{t('notifSettings.mutedNone')}</p>
        )}
      </section>
    </SettingsShell>
  );
}
