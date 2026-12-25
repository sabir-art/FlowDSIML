/**
 * L48-F §1 : Paramètres > Intégrations. Une carte, une liste groupée par catégorie, un filtre segmenté
 * (gardé dans ?categorie=) ; les webhooks et Slack (alertes, ALERT-01) sont disponibles, les autres
 * lignes disent « Bientôt » (visibles, désactivées, jamais masquées). Réservé aux propriétaires et admins.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Building2,
  ChevronRight,
  Gamepad2,
  KeyRound,
  Mail,
  Unlink,
  Users,
  Webhook as WebhookIcon,
} from 'lucide-react';
import { Button, EmptyState, StatusBadge } from '@flowdsiml/ui';
import { SettingsShell } from '../SettingsShell';
import slackLogo from '../../../assets/brands/slack.svg';
import zapierLogo from '../../../assets/brands/zapier.svg';
import gaLogo from '../../../assets/brands/google-analytics.svg';
import matomoLogo from '../../../assets/brands/matomo.svg';
import teamsLogo from '../../../assets/brands/microsoft-teams.svg';
import { useWorkspace } from '../../../workspace/WorkspaceProvider';
import { supportHref } from '../../../lib/support';
import { listWebhooks, sendTest, type Webhook } from './webhooks';
import { SecretDialog, WebhookForm } from './WebhooksPage';
import { SlackDialog, slackConnected } from './SlackDialog';
import './integrations.css';
import { SHOW_SOON } from '../../../lib/bientot';
import { ChoiceList } from '../../../components/ChoiceList';

type Cat = 'automation' | 'communication' | 'audience' | 'crm';
type Filter = 'all' | 'connected' | Cat;
/** Valeur de ?categorie= (français, lisible dans l'adresse) pour chaque filtre. */
const PARAM: Record<Filter, string> = {
  all: '',
  connected: 'connectees',
  communication: 'communication',
  audience: 'mesure',
  automation: 'automatisation',
  crm: 'relation',
};
const FILTERS: Filter[] = ['all', 'connected', 'communication', 'audience', 'automation', 'crm'];
/** Ordre des groupes avec « Toutes » (tableau de la spec §1). */
const CATS: Cat[] = ['automation', 'communication', 'audience', 'crm'];
/** Lignes « Bientôt » : logo officiel (src/assets/brands/CREDITS.md) ou icône Lucide. */
const SOON: Array<{ k: string; cat: Cat; logo?: string; icon?: ReactNode }> = [
  { k: 'zapier', cat: 'automation', logo: zapierLogo },
  { k: 'keys', cat: 'automation', icon: <KeyRound /> },
  { k: 'remote', cat: 'automation', icon: <Gamepad2 /> },
  { k: 'teams', cat: 'communication', logo: teamsLogo },
  { k: 'ga', cat: 'audience', logo: gaLogo },
  { k: 'matomo', cat: 'audience', logo: matomoLogo },
  { k: 'crm', cat: 'crm', icon: <Building2 /> },
];

export function IntegrationsPage() {
  const { t } = useTranslation();
  const { current, can } = useWorkspace();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const [hooks, setHooks] = useState<Webhook[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [secret, setSecret] = useState<{ id: string; secret: string } | null>(null);
  // ALERT-01 : webhook entrant Slack de l'espace (null : état pas encore lu)
  const [slack, setSlack] = useState<boolean | null>(null);
  const [slackOpen, setSlackOpen] = useState(false);
  const segRef = useRef<HTMLDivElement>(null);
  const ws = current?.id;
  const allowed = can('integrations.manage');
  const filter = FILTERS.find((f) => f !== 'all' && PARAM[f] === params.get('categorie')) ?? 'all';
  const setFilter = (f: Filter) => {
    const next = new URLSearchParams(params);
    if (f === 'all') next.delete('categorie');
    else next.set('categorie', PARAM[f]);
    setParams(next, { replace: true });
  };

  // Anciens liens /settings/integrations#webhooks : la page Webhooks
  useEffect(() => {
    if (location.hash === '#webhooks') navigate('/settings/integrations/webhooks', { replace: true });
  }, [location.hash, navigate]);
  const load = useCallback(async () => {
    if (!ws) return;
    setHooks(await listWebhooks(ws));
    setSlack(await slackConnected(ws));
  }, [ws]);
  useEffect(() => {
    if (allowed) void load();
  }, [load, allowed]);

  if (!allowed)
    return (
      <SettingsShell legacy={false}>
        <div className="stg-empty" role="status">
          <span className="stg-empty__tile" aria-hidden="true">
            <Unlink size={20} />
          </span>
          <h2>{t('integrations.noAccess')}</h2>
          <div className="stg-empty__acts">
            <Link className="fd-btn" to="/settings/workspace">
              {t('integrations.backGeneral')}
            </Link>
          </div>
        </div>
      </SettingsShell>
    );

  const active = hooks?.filter((h) => h.state === 'active').length ?? 0;
  const pausedAuto = hooks?.filter((h) => h.state === 'paused_auto').length ?? 0;
  const ask = current ? supportHref(current.settings, t('integrations.requestSubject')) : null;

  const webhookRow = (
    <IntRow
      key="webhooks"
      icon={<WebhookIcon />}
      name={t('integrations.webhooks')}
      body={t('integrations.webhooksRow')}
      warn={pausedAuto ? t('integrations.pausedCount', { count: pausedAuto }) : undefined}
      to={hooks && hooks.length > 0 ? '/settings/integrations/webhooks' : undefined}
      state={
        hooks === null ? null : hooks.length === 0 ? (
          <Button onClick={() => setAdding(true)}>{t('integrations.connect')}</Button>
        ) : (
          <span className="int-on">
            <StatusBadge tone="success">{t('integrations.activeCount', { count: active })}</StatusBadge>
            <ChevronRight aria-hidden="true" />
          </span>
        )
      }
    />
  );
  // ALERT-01 §7 : Slack, connecté par un webhook entrant (alertes analytics)
  const slackRow = (
    <IntRow
      key="slack"
      logo={slackLogo}
      name={t('integrations.soon_slack')}
      body={t('integrations.slack.row')}
      state={
        slack ? (
          <span className="int-acts">
            <StatusBadge tone="success">{t('integrations.slack.connected')}</StatusBadge>
            <Button aria-label={t('integrations.slack.manage')} onClick={() => setSlackOpen(true)}>
              {t('integrations.open')}
            </Button>
          </span>
        ) : (
          <Button aria-label={t('integrations.slack.connect')} onClick={() => setSlackOpen(true)}>
            {t('integrations.connect')}
          </Button>
        )
      }
    />
  );
  const soonRow = (c: (typeof SOON)[number]) =>
    // L'API v1 existe : la ligne ouvre Paramètres › Clés d'accès (plus de « Bientôt »)
    c.k === 'keys' ? (
      <IntRow
        key={c.k}
        icon={c.icon}
        name={t('integrations.soon_keys')}
        body={t('integrations.soon_keys_body')}
        to="/settings/keys"
        state={
          <span className="int-on int-open">
            {t('integrations.open')}
            <ChevronRight aria-hidden="true" />
          </span>
        }
      />
    ) : (
      <IntRow
        key={c.k}
        logo={c.logo}
        icon={c.icon}
        name={t(`integrations.soon_${c.k}`)}
        body={t(`integrations.soon_${c.k}_body`)}
        soon
      />
    );
  // VB-02 : outils d'e-mailing, avec l'alternative active (webhooks) : la ligne garde son lien
  const emailingRow = (
    <IntRow
      key="emailing"
      icon={<Mail />}
      name={t('soon.emailing.title')}
      body={t('soon.emailing.body')}
      extra={
        <>
          {t('integrations.emailingWhy')}{' '}
          <Link to="/settings/integrations/webhooks">{t('integrations.useWebhook')}</Link>
        </>
      }
      soon
      keepLinks
    />
  );
  // L48-A §4 : enrichissement des visiteurs (ancienne page « Fonctions à venir ») rangé ici
  const enrichRow = (
    <IntRow
      key="enrich"
      icon={<Users />}
      name={t('soon.enrich.title')}
      body={t('soon.enrich.body')}
      extra={t('soon.enrich.why')}
      soon
    />
  );
  // r113 (D24) : les intégrations à venir sont abandonnées ; leurs cartes (« Bientôt », enrichissement des
  // visiteurs) ne sont plus rendues, sans section « Prévues ». Seules restent celles qui marchent.
  const rowsOf = (c: Cat): ReactNode[] => [
    ...(c === 'automation' ? [webhookRow] : []),
    ...(c === 'communication' ? [slackRow] : []),
    ...SOON.filter((x) => x.cat === c && (SHOW_SOON || x.k === 'keys')).map(soonRow),
    ...(SHOW_SOON && c === 'communication' ? [emailingRow] : []),
    ...(SHOW_SOON && c === 'crm' ? [enrichRow] : []),
  ];
  // Un groupe sans carte disparaît, et son onglet de filtre avec lui
  const cats = CATS.filter((c) => rowsOf(c).length > 0);
  const filters = FILTERS.filter((f) => f === 'all' || f === 'connected' || cats.includes(f as Cat));
  // Une ancienne adresse vers un groupe disparu (?categorie=…) revient à « Toutes »
  const shown: Filter = filters.includes(filter) ? filter : 'all';

  const onSegKey = (e: KeyboardEvent<HTMLButtonElement>, f: Filter) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const i = filters.indexOf(f);
    const n = filters[(i + (e.key === 'ArrowRight' ? 1 : filters.length - 1)) % filters.length]!;
    setFilter(n);
    requestAnimationFrame(() => segRef.current?.querySelector<HTMLElement>(`[data-f="${n}"]`)?.focus());
  };

  return (
    <SettingsShell
      legacy={false}
      actions={
        <Link className="fd-btn int-wh-link" to="/settings/integrations/webhooks">
          <WebhookIcon size={16} aria-hidden="true" />
          {t('integrations.webhooks')}
        </Link>
      }
    >
      <div className="l23 int">
        <ChoiceList
          label={t('integrations.category')}
          className="int-choice"
          value={shown}
          onChange={setFilter}
          options={filters.map((x) => ({ value: x, label: t(`integrations.cat.${x}`) }))}
        >
          <div
            ref={segRef}
            className="segmented stg-seg int-seg"
            role="radiogroup"
            aria-label={t('integrations.category')}
            /* §18.6 : filtre à 24 px de la première section (maquette lot1-parametres/integrations) */
            data-gap-exempt=""
          >
            {filters.map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                data-f={f}
                aria-checked={shown === f}
                tabIndex={shown === f ? 0 : -1}
                onClick={() => setFilter(f)}
                onKeyDown={(e) => onSegKey(e, f)}
              >
                {t(`integrations.cat.${f}`)}
              </button>
            ))}
          </div>
        </ChoiceList>
        {shown === 'connected' ? (
          hooks === null ? null : active > 0 || slack ? (
            <ul className="int-list int-list--bare">
              {active > 0 && webhookRow}
              {slack && slackRow}
            </ul>
          ) : (
            // EMPTY-01 : l'état vide ne répète pas « Ajouter un webhook » ; il renvoie à la liste complète
            <EmptyState
              illustration={3}
              title={t('integrations.noneConnected')}
              body={t('integrations.noneConnectedBody')}
              action={<Button onClick={() => setFilter('all')}>{t('integrations.seeAll')}</Button>}
            />
          )
        ) : (
          (shown === 'all' ? cats : [shown as Cat]).map((c) => (
            <section key={c} className="stg-sec int-group" aria-labelledby={`int-g-${c}`}>
              <div className="stg-sec__head">
                <div>
                  <h2 className={shown === 'all' ? 'int-group__t' : undefined} id={`int-g-${c}`}>
                    {t(`integrations.cat.${c}`)}
                  </h2>
                  <p>{t(`integrations.catSub.${c}`)}</p>
                </div>
              </div>
              {/* §18.6 : cartes de la liste à 12 px (maquette lot1-parametres/integrations) */}
              <ul className="int-list">{rowsOf(c)}</ul>
            </section>
          ))
        )}
        {/* §1.1 : une ligne de texte, sans encadré, à 24 px de la dernière carte (maquette).
            Recette r113 : sans lien du support, rien n'est affiché (la ligne s'adressait à l'administrateur) */}
        {ask && (
          <p className="int-need" data-gap-exempt="">
            {t('integrations.needOther')}{' '}
            <a href={ask} target={ask.startsWith('https:') ? '_blank' : undefined} rel="noopener noreferrer">
              {t('integrations.askIt')}
            </a>
            .
          </p>
        )}
      </div>
      {adding && ws && (
        <WebhookForm
          ws={ws}
          hook={null}
          onClose={() => setAdding(false)}
          onCreated={(id, s) => {
            setAdding(false);
            setSecret({ id, secret: s });
            void load();
          }}
          onSaved={() => setAdding(false)}
        />
      )}
      {slackOpen && ws && (
        <SlackDialog
          ws={ws}
          connected={!!slack}
          logo={slackLogo}
          onClose={() => setSlackOpen(false)}
          onChanged={async () => setSlack(await slackConnected(ws))}
        />
      )}
      {secret && (
        <SecretDialog
          title={t('integrations.secretCreated')}
          secret={secret.secret}
          onTest={() => sendTest(secret.id)}
          onDone={(failed) => {
            const id = secret.id;
            setSecret(null);
            if (failed) navigate(`/settings/integrations/${id}`, { state: { testFailure: failed } });
          }}
        />
      )}
    </SettingsShell>
  );
}

/** Ligne de la liste (T4) : logo ou icône, nom et phrase, état à droite. */
function IntRow({
  logo,
  icon,
  name,
  body,
  extra,
  warn,
  state,
  to,
  soon = false,
  keepLinks = false,
}: {
  logo?: string;
  icon?: ReactNode;
  name: string;
  body: string;
  extra?: ReactNode;
  warn?: string;
  state?: ReactNode;
  to?: string;
  soon?: boolean;
  /** La ligne contient un lien actif (e-mailing) : pas d'aria-disabled, qui le rendrait inactif. */
  keepLinks?: boolean;
}) {
  const { t } = useTranslation();
  const inner = (
    <>
      <span className="int-row__logo" aria-hidden="true">
        {logo ? <img src={logo} alt="" width={28} height={28} /> : icon}
      </span>
      <span className="int-row__txt">
        <b>{name}</b>
        <span>{body}</span>
        {extra && <span>{extra}</span>}
        {warn && <span className="int-row__warn">{warn}</span>}
      </span>
      <span className="int-row__state">
        {soon ? <span className="int-soon">{t('shell.soon')}</span> : state}
      </span>
    </>
  );
  return (
    <li aria-disabled={soon && !keepLinks ? 'true' : undefined}>
      {to ? (
        <Link className="int-row int-row--link" to={to}>
          {inner}
        </Link>
      ) : (
        <div className="int-row">{inner}</div>
      )}
    </li>
  );
}
