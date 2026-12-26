import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { StatusBadge } from '@flowdsiml/ui';
import { emailBudgetToday, workspaceUsage } from './api';
import { formatDate, formatNumber } from '../../lib/format';
import { quotaRenewal, useAiStatus } from '../../lib/ai';
import { supportHref } from '../../lib/support';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { Loading } from '../../components/guards';
import { LoadError } from '../../components/Skeleton';
import { SettingsShell } from './SettingsShell';
import { intlLocale } from '@flowdsiml/core';

interface Usage {
  limits: {
    published_demos: number | null;
    members: number | null;
    analytics_retention_days: number;
  } | null;
  published_demos: number;
  members: number;
  /** PLAN-01 : invitations en attente (elles occupent une place). */
  invitations?: number;
  storage: { media: number; videos: number; voices: number; limit: number };
}

/** Une ligne : nom et explication, jauge (sauf sans limite), valeur et état à partir de 80 %. */
interface Row {
  key: string;
  note?: string;
  used: number;
  limit: number | null;
  /** Texte de la valeur (« 412 / 500 requêtes », « 24 · sans limite », « 24 mois »). */
  value: string;
  /** Ce qui est bloqué à 100 %. */
  blocked?: string;
  /** Pas de jauge (durée). */
  noMeter?: boolean;
}

const MB = 1024 * 1024;
/** ERR-01 n° 4 : « Chargement… » ne dure jamais plus de 10 s ; au-delà, LoadError. */
const USAGE_MAX_MS = 10_000;

/**
 * L48-A §6 : Paramètres > Espace > Utilisation (remplace « Plans et facturation », décision du client du
 * 20 novembre). Outil interne, sans paiement : ni prix, ni offre, seulement la consommation et les
 * quotas techniques. Les limites restent dans plans.limits côté serveur ; « Demander plus à la DSI »
 * ouvre le lien du support de l'espace (masqué sans lien configuré).
 */
export function UsagePage() {
  const { t, i18n } = useTranslation();
  const { current, can } = useWorkspace();
  const [usage, setUsage] = useState<Usage | null>(null);
  const { status: ai, error: aiError, reload: reloadAi } = useAiStatus(current?.id);
  // E-mails P1 (spec §2) : budget d'envoi commun de l'app, lu par les admins
  const [emails, setEmails] = useState<{ sent: number; cap: number } | null>(null);
  const admin = can('members.invite');
  // ERR-01 n° 4 : lecture en échec ou trop lente (10 s). Les quotas du mois viennent du statut IA : sans lui,
  // les lignes afficheraient 0, donc la page attend les deux lectures
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const loaded = !!usage && !!ai;

  useEffect(() => {
    if (!current) return;
    let live = true;
    void workspaceUsage(current.id).then(({ data, error }) => {
      if (!live) return;
      if (error || !data) return setFailed(true);
      setUsage(data as unknown as Usage);
    });
    // Sans réponse, la ligne des e-mails est absente : jamais « 0 » par défaut
    if (admin)
      void emailBudgetToday(current.id).then(
        ({ data, error }) => live && !error && setEmails(data as { sent: number; cap: number } | null),
      );
    return () => {
      live = false;
    };
  }, [current, admin, attempt]);
  useEffect(() => {
    if (loaded) return;
    const timer = window.setTimeout(() => setFailed(true), USAGE_MAX_MS);
    return () => window.clearTimeout(timer);
  }, [loaded, attempt]);
  // LoadError reste affiché jusqu'à la réponse : le contenu le remplace à son arrivée (focus, ERR-01)
  const retry = () => {
    setAttempt((n) => n + 1);
    if (!ai) void reloadAi();
  };

  if (current && !loaded && (failed || aiError))
    return (
      <SettingsShell legacy={false}>
        <LoadError title={t('loading.pageError')} body={t('loading.errorBody')} onRetry={retry} />
      </SettingsShell>
    );
  if (!current || !usage || !ai) return <Loading />;
  const ask = supportHref(current.settings, t('usage.askSubject', { workspace: current.name }));
  const num = (n: number) => formatNumber(Math.round(n));
  // AD-08 : jour calendaire, lu sans décalage de fuseau (à l'ouest de Greenwich, le 1er janvier devenait décembre)
  const renewal = ai.renewsOn ? quotaRenewal(ai.renewsOn) : null;
  const month = renewal
    ? new Intl.DateTimeFormat(intlLocale(i18n.language), { month: 'long' }).format(renewal)
    : null;
  const reset = month ? t('usage.resetOn', { month }) : '';
  const renewDate = renewal
    ? formatDate(renewal.toISOString(), { day: 'numeric', month: 'long', year: 'numeric' })
    : '';
  // PLAN-01 §3 : la jauge Membres compte les places (membres et invitations en attente)
  const seats = usage.members + (usage.invitations ?? 0);
  const l = usage.limits;
  const s = usage.storage;
  // L48-03 : voix de synthèse et sous-titres, deux quotas distincts (secondes, affichées en minutes)
  const audio = (key: 'tts' | 'stt', used = 0, quota: number | null = null): Row => ({
    key,
    used,
    limit: quota,
    value:
      quota != null
        ? t('usage.minutes', { used: num(used / 60), limit: num(quota / 60) })
        : t('usage.unlimitedValue', { used: num(used / 60) }),
    // PLAN-01 §3 : voix bloquée jusqu'à la remise à zéro, date longue
    blocked: key === 'tts' ? t('usage.effect.tts', { date: renewDate }) : t(`usage.blocked.${key}`),
  });
  const retentionMonths = l ? Math.round(l.analytics_retention_days / 30.4) : null;

  const rows: Row[] = [
    {
      key: 'ai',
      used: ai.used,
      limit: ai.quota,
      value:
        ai.quota != null
          ? t('usage.requests', { used: num(ai.used), limit: num(ai.quota), count: ai.quota })
          : t('usage.unlimitedValue', { used: num(ai.used) }),
      blocked: t('usage.blocked.ai'),
    },
    audio('tts', ai.ttsUsed, ai.ttsQuota ?? null),
    audio('stt', ai.sttUsed, ai.sttQuota ?? null),
    {
      key: 'storage',
      note: t('usage.storageDetail', {
        media: num(s.media / MB),
        videos: num(s.videos / MB),
        voices: num(s.voices / MB),
      }),
      used: s.media + s.videos + s.voices,
      limit: s.limit,
      value: t('usage.megabytes', {
        used: num((s.media + s.videos + s.voices) / MB),
        limit: num(s.limit / MB),
      }),
      // PLAN-01 §3 : l'effet de la jauge pleine, là où l'on libère de la place
      blocked: t('usage.effect.storage'),
    },
    {
      key: 'members',
      note: t('usage.membersNote'),
      used: seats,
      limit: l?.members ?? null,
      value:
        l?.members != null
          ? t('usage.ratio', { used: num(seats), limit: num(l.members) })
          : t('usage.unlimitedValue', { used: num(seats) }),
      blocked: t('usage.blocked.members'),
    },
    {
      key: 'published',
      note: t('usage.publishedNote'),
      used: usage.published_demos,
      limit: l?.published_demos ?? null,
      value:
        l?.published_demos != null
          ? t('usage.ratio', { used: num(usage.published_demos), limit: num(l.published_demos) })
          : t('usage.unlimitedValue', { used: num(usage.published_demos) }),
      blocked: t('usage.blocked.published'),
    },
    {
      key: 'retention',
      note: t('usage.retentionNote'),
      used: 0,
      limit: null,
      noMeter: true,
      value: retentionMonths !== null ? t('usage.months', { count: retentionMonths }) : '–',
    },
    // E-mails du jour (administrateurs) : même rangée que les autres quotas
    ...(emails
      ? [
          {
            key: 'emails',
            note: t('usage.resetDaily'),
            used: emails.sent,
            limit: emails.cap,
            value: t('usage.ratio', { used: num(emails.sent), limit: num(emails.cap) }),
          } as Row,
        ]
      : []),
  ];

  const askLink = (className: string, label: ReactNode): ReactNode =>
    ask ? (
      <a
        className={className}
        href={ask}
        target={ask.startsWith('https') ? '_blank' : undefined}
        rel="noopener noreferrer"
      >
        {label}
      </a>
    ) : null;

  const byKey = (keys: string[]) =>
    keys.map((k) => rows.find((r) => r.key === k)).filter((r): r is Row => !!r);
  const list = (items: Row[]) => (
    /* §18.6 : rangées à filets, l'écart est porté par leur padding de 20 px */
    <div data-gap-exempt="">
      {items.map((r) => {
        const pct = r.limit ? Math.min(100, Math.round((r.used / r.limit) * 100)) : null;
        const state = pct === null || r.key === 'emails' ? '' : pct >= 100 ? 'full' : pct >= 80 ? 'warn' : '';
        const name = t(`usage.rows.${r.key}`);
        return (
          <div
            key={r.key}
            className={`stg-row us-row${state ? ` us-row--${state}` : ''}${r.key === 'emails' ? ' us-emails' : ''}`}
          >
            <div className="stg-text" data-gap-exempt="">
              <div className="stg-lab">{name}</div>
              {r.note && <div className="stg-help">{r.note}</div>}
            </div>
            <div className="stg-ctl">
              {pct !== null && !r.noMeter && (
                <div
                  className="stg-meter"
                  role="meter"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={pct}
                  aria-label={t('usage.meter', { name, pct })}
                >
                  <span style={{ width: `${pct}%` }} />
                </div>
              )}
              {r.noMeter ? (
                // Valeur sans jauge (durée) : texte de 14 px en 600
                <b className="pv-value us-val">{r.value}</b>
              ) : (
                <span className="stg-help us-val">
                  {r.value}
                  {/* BADGE-01 : quota bientôt atteint en orange, atteint en framboise */}
                  {state && (
                    <StatusBadge tone={state === 'full' ? 'danger' : 'attention'}>
                      {t(state === 'full' ? 'usage.full' : 'usage.near')}
                    </StatusBadge>
                  )}
                </span>
              )}
              {state === 'full' && (
                <p className="stg-help us-blocked">
                  {r.blocked} {askLink('us-ask', t('usage.askMore'))}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <SettingsShell legacy={false}>
      {/* Décision UX du 22/11 : toutes les lignes réelles, en deux sections */}
      <section className="stg-sec us-page" aria-labelledby="us-title">
        <div className="stg-sec__head">
          <div>
            <h2 id="us-title">{t('usage.contentTitle')}</h2>
            <p>{t('usage.sub', { workspace: current.name })}</p>
          </div>
          <div className="stg-sec__acts">
            {askLink(
              'fd-btn',
              <>
                <Mail size={16} aria-hidden="true" />
                {t('usage.ask')}
              </>,
            )}
            {/* Sans lien du support, les administrateurs sont invités à le renseigner */}
            {!ask && can('workspace.settings') && (
              <Link className="fd-btn" to="/settings/workspace">
                {t('usage.setSupport')}
              </Link>
            )}
          </div>
        </div>
        {list(byKey(['published', 'members', 'storage', 'retention']))}
      </section>
      <section className="stg-sec us-page" aria-labelledby="us-month">
        <div className="stg-sec__head">
          <div>
            <h2 id="us-month">{t('usage.monthTitle')}</h2>
            {reset && <p>{reset}.</p>}
          </div>
        </div>
        {list(byKey(['ai', 'tts', 'stt', 'emails']))}
      </section>
    </SettingsShell>
  );
}
