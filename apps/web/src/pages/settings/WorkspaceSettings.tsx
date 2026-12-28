import { SettingsShell } from './SettingsShell';
import { useConfirm } from '../../components/ConfirmDialog';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { refreshLogo } from '../../lib/storedLogo';
import { deleteSummary, deleteWorkspace, updateWorkspace, type DeleteSummary } from './api';
import { ExportLeadsLink } from './ExportLeadsLink';
import { check, useAction } from '../../lib/useAction';
import { formatNumber } from '../../lib/format';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { useToast } from '../../components/Toast';
import { CircleAlert } from 'lucide-react';
import { Alert, Button, Select } from '@flowdsiml/ui';
import { SUPPORT_EMAIL_RE, SUPPORT_HTTPS_RE } from '../../lib/support';
import { ONE_LANGUAGE } from '../../lib/uneLangue';
import { SHOW_SOON } from '../../lib/bientot';
import { BusyButton } from '../../components/BusyButton';

const HTTPS = /^https:\/\/\S+$/;

/**
 * Paramètres › Général, maquette lot1-parametres/general : trois sections posées sur le fond de contenu
 * (Identité, Confidentialité et partage, Langue et région) en rangées « libellé et aide | contrôle »,
 * Annuler et Enregistrer dans la barre de page, puis la Zone de danger encadrée à part. Le site web est
 * rangé dans workspaces.settings (comme la politique de confidentialité) ; le logo, la langue des
 * nouvelles démos et le fuseau horaire sont annoncés « Bientôt ».
 */
export function WorkspaceSettings() {
  const { t } = useTranslation();
  const toast = useToast();
  const [dialog, ask] = useConfirm();
  const navigate = useNavigate();
  const { current, can, reload } = useWorkspace();
  const ws = current!;
  const wsSettings = (ws.settings ?? {}) as Record<string, unknown>;
  const str = (k: string) => (typeof wsSettings[k] === 'string' ? (wsSettings[k] as string) : '');
  const savedPrivacy = str('privacyUrl');
  const savedWebsite = str('websiteUrl');
  // L26-02 : contact d'aide (e-mail ou lien https) proposé en bas du panneau d'aide
  const savedHelp = str('helpContact');
  const [helpContact, setHelpContact] = useState(savedHelp);
  const [name, setName] = useState(ws.name);
  const [slug, setSlug] = useState(ws.slug);
  const [website, setWebsite] = useState(savedWebsite);
  const [privacyUrl, setPrivacyUrl] = useState(savedPrivacy);
  const [urlError, setUrlError] = useState<{ id: string; text: string } | null>(null);
  const [counts, setCounts] = useState<DeleteSummary | null>(null);
  // ERR-01 §1.1 : chiffres de la zone de danger non lus ; jamais « 0 », « Réessayer » à leur place
  const [countsFailed, setCountsFailed] = useState(false);
  const [countsTry, setCountsTry] = useState(0);
  const [reading, setReading] = useState(false);
  const { busy, error, run } = useAction();
  const editable = can('workspace.settings');
  const soon = <span className="stg-soon">{t('shell.soon')}</span>;

  const reset = () => {
    setName(ws.name);
    setSlug(ws.slug);
    setWebsite(savedWebsite);
    setPrivacyUrl(savedPrivacy);
    setHelpContact(savedHelp);
    setUrlError(null);
  };

  useEffect(reset, [ws.name, ws.slug, savedPrivacy, savedWebsite, savedHelp]);
  const dirty =
    name !== ws.name ||
    slug !== ws.slug ||
    website !== savedWebsite ||
    privacyUrl !== savedPrivacy ||
    helpContact !== savedHelp;

  // PRM-06 / PRM-11 : conséquences chiffrées de la suppression
  useEffect(() => {
    if (!can('workspace.delete')) return;
    let alive = true;
    // PLAN-01 §4 (P2-2) : démos, leads, membres, apprenants et médiathèque, en une lecture
    void deleteSummary(ws.id).then(({ data, error }) => {
      if (!alive) return;
      const c = data as DeleteSummary | null;
      const failed = !!error || !c;
      setCountsFailed(failed);
      setCounts(failed ? null : c);
    });
    return () => {
      alive = false;
    };
  }, [ws.id, can, countsTry]);

  async function save(e: FormEvent) {
    e.preventDefault();
    for (const [id, v] of [
      ['ws-site', website],
      ['ws-privacy', privacyUrl],
    ] as const) {
      if (v.trim() && !HTTPS.test(v.trim())) {
        setUrlError({ id, text: t('validation.httpsUrl') });
        document.getElementById(id)?.focus();
        return;
      }
    }
    const hc = helpContact.trim();
    if (hc && !SUPPORT_HTTPS_RE.test(hc) && !SUPPORT_EMAIL_RE.test(hc)) {
      setUrlError({ id: 'ws-help', text: t('help.contactInvalid') });
      document.getElementById('ws-help')?.focus();
      return;
    }
    setUrlError(null);
    const settings = {
      ...wsSettings,
      helpContact: hc || null,
      privacyUrl: privacyUrl.trim() || null,
      websiteUrl: website.trim() || null,
    };
    await run(async () => {
      check(await updateWorkspace(ws.id, { name, slug, settings }));
      void refreshLogo(ws.logo_path);
      await reload();
      toast(t('workspace.saved'));
    });
  }

  /**
   * AD-02 : une phrase, qui ne cite que ce qui existe (démos et statistiques, leads, apprenants, médiathèque), puis les
   * membres. AD-01 : avec au moins un lead, « Exporter les leads (CSV) » juste dessous.
   */
  function deleteBody(c: DeleteSummary) {
    const what = [
      ...(c.demos
        ? [
            t('workspace.deleteDemos', { count: c.demos, n: formatNumber(c.demos) }),
            t('workspace.deleteStats', { count: c.demos }),
          ]
        : []),
      ...(c.leads ? [t('workspace.nLeads', { count: c.leads, n: formatNumber(c.leads) })] : []),
      ...(c.learners ? [t('workspace.deleteLearners', { count: c.learners })] : []),
      ...(c.media ? [t('workspace.deleteMedia', { count: c.media })] : []),
    ];
    return (
      <>
        <p>
          {what.length
            ? t('workspace.deleteBodyCounts', {
                what: new Intl.ListFormat('fr', { type: 'conjunction' }).format(what),
              })
            : t('workspace.deleteBodyEmpty')}{' '}
          {t('workspace.deleteBodyMembers', { count: c.members })}
        </p>
        {c.leads > 0 && <ExportLeadsLink wsId={ws.id} />}
      </>
    );
  }

  /**
   * Les nombres sont relus au clic, avant d'ouvrir la fenêtre : ceux de la page peuvent manquer (pas encore arrivés) ou dater, et
   * sans eux l'export des leads n'était pas proposé. Lecture en échec : phrase générale, et l'export quand même.
   */
  async function remove() {
    setReading(true);
    const { data, error: unread } = await deleteSummary(ws.id);
    setReading(false);
    const fresh = unread ? null : (data as DeleteSummary | null);
    setCounts(fresh);
    setCountsFailed(!fresh);
    if (
      !(await ask({
        title: t('workspace.deleteTitle', { name: ws.name }),
        body: fresh ? (
          deleteBody(fresh)
        ) : (
          <>
            <p>{t('workspace.deleteHint')}</p>
            <ExportLeadsLink wsId={ws.id} />
          </>
        ),
        confirmLabel: t('workspace.deleteForever'),
        danger: true,
        requireText: ws.name,
        requireLabel: (
          <>
            {t('workspace.typeName1')} <b>{ws.name}</b> {t('workspace.typeName2')}
          </>
        ),
      }))
    )
      return;
    void run(async () => {
      check(await deleteWorkspace(ws.id));
      await reload();
      navigate('/', { replace: true });
    });
  }

  const errFor = (id: string) =>
    urlError?.id === id ? (
      <p id={`${id}-error`} className="stg-error">
        <CircleAlert size={16} aria-hidden="true" />
        {urlError.text}
      </p>
    ) : null;
  const described = (id: string, help?: string) =>
    [urlError?.id === id ? `${id}-error` : null, help].filter(Boolean).join(' ') || undefined;

  return (
    <SettingsShell
      legacy={false}
      pending={editable && dirty}
      actions={
        editable ? (
          <>
            <Button onClick={reset} disabled={busy || !dirty}>
              {t('common.cancel')}
            </Button>
            <BusyButton
              variant="primary"
              type="submit"
              form="ws-form"
              busy={busy}
              busyLabel={t('common.saving')}
              disabled={!dirty}
            >
              {t('common.save')}
            </BusyButton>
          </>
        ) : undefined
      }
    >
      {dialog}
      <form id="ws-form" onSubmit={save} noValidate={false}>
        {error && <Alert kind="error">{error}</Alert>}
        <section className="stg-sec" aria-labelledby="ws-sec-identity">
          <div className="stg-sec__head">
            <div>
              <h2 id="ws-sec-identity">{t('workspace.identity')}</h2>
              <p>{t('workspace.identityHelp')}</p>
            </div>
          </div>
          {/* §18.6 : rangées à filets, l'écart est porté par leur padding de 20 px ; dans une rangée,
              l'aide suit son libellé à 4 px (maquette, « aide sous son champ ») */}
          <div data-gap-exempt="">
            <div className="stg-row">
              <div className="stg-text" data-gap-exempt="">
                <div className="stg-lab">{t('workspace.logo')}</div>
                {/* Le logo se règle à un seul endroit : Thème et couleurs */}
                <div className="stg-help">{t('workspace.logoWhere')}</div>
              </div>
              <div className="stg-ctl">
                <Link className="fd-btn" to="/settings/brand">
                  {t('workspace.logoOpen')}
                </Link>
              </div>
            </div>
            <div className="stg-row">
              <div className="stg-text" data-gap-exempt="">
                <label className="stg-lab" htmlFor="ws-name">
                  {t('workspace.wsName')}
                </label>
              </div>
              <div className="stg-ctl">
                <input
                  id="ws-name"
                  className="fd-input"
                  required
                  maxLength={80}
                  autoComplete="organization"
                  disabled={!editable}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            </div>
            <div className="stg-row">
              <div className="stg-text" data-gap-exempt="">
                <label className="stg-lab" htmlFor="ws-site">
                  {t('workspace.website')}
                </label>
              </div>
              <div className="stg-ctl">
                <input
                  id="ws-site"
                  className="fd-input"
                  type="url"
                  inputMode="url"
                  autoComplete="url"
                  placeholder={t('workspace.websitePlaceholder')}
                  maxLength={500}
                  disabled={!editable}
                  value={website}
                  aria-invalid={urlError?.id === 'ws-site' ? true : undefined}
                  aria-describedby={described('ws-site')}
                  onChange={(e) => {
                    setWebsite(e.target.value);
                    setUrlError(null);
                  }}
                />
                {errFor('ws-site')}
              </div>
            </div>
            <div className="stg-row">
              <div className="stg-text" data-gap-exempt="">
                <label className="stg-lab" htmlFor="ws-slug">
                  {t('workspace.slug')}
                </label>
                <div id="ws-slug-help" className="stg-help">
                  {t('workspace.slugHelp')}
                </div>
              </div>
              <div className="stg-ctl">
                <div className="stg-group stg-short">
                  <span className="stg-group__pre" aria-hidden="true">
                    {t('workspace.slugPrefix')}
                  </span>
                  <input
                    id="ws-slug"
                    required
                    pattern="[a-z0-9][a-z0-9-]{1,59}"
                    autoComplete="off"
                    disabled={!editable}
                    value={slug}
                    aria-describedby="ws-slug-help"
                    onChange={(e) => setSlug(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="stg-sec" aria-labelledby="ws-sec-sharing">
          <div className="stg-sec__head">
            <div>
              <h2 id="ws-sec-sharing">{t('workspace.sharing')}</h2>
              <p>{t('workspace.sharingHelp')}</p>
            </div>
          </div>
          <div data-gap-exempt="">
            <div className="stg-row">
              <div className="stg-text" data-gap-exempt="">
                <label className="stg-lab" htmlFor="ws-privacy">
                  {t('workspace.privacyUrl')}
                </label>
                <div id="ws-privacy-help" className="stg-help">
                  {t('workspace.privacyUrlHelp')}
                </div>
              </div>
              <div className="stg-ctl">
                <input
                  id="ws-privacy"
                  className="fd-input"
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  placeholder={t('workspace.privacyPlaceholder')}
                  maxLength={500}
                  disabled={!editable}
                  value={privacyUrl}
                  aria-invalid={urlError?.id === 'ws-privacy' ? true : undefined}
                  aria-describedby={described('ws-privacy', 'ws-privacy-help')}
                  onChange={(e) => {
                    setPrivacyUrl(e.target.value);
                    setUrlError(null);
                  }}
                />
                {errFor('ws-privacy')}
              </div>
            </div>
            <div className="stg-row">
              <div className="stg-text" data-gap-exempt="">
                <label className="stg-lab" htmlFor="ws-help">
                  {t('help.contactLabel')}
                </label>
                <div id="ws-help-help" className="stg-help">
                  {t('help.contactHelp')}
                </div>
              </div>
              <div className="stg-ctl">
                <input
                  id="ws-help"
                  className="fd-input"
                  inputMode="email"
                  autoComplete="off"
                  placeholder={t('workspace.supportPlaceholder')}
                  maxLength={500}
                  disabled={!editable}
                  value={helpContact}
                  aria-invalid={urlError?.id === 'ws-help' ? true : undefined}
                  aria-describedby={described('ws-help', 'ws-help-help')}
                  onChange={(e) => {
                    setHelpContact(e.target.value);
                    setUrlError(null);
                  }}
                />
                {errFor('ws-help')}
              </div>
            </div>
            <div className="stg-row stg-row--inline">
              <div className="stg-text" data-gap-exempt="">
                <div className="stg-lab" id="ws-public-label">
                  {t('workspace.publicLinks')}
                </div>
                <div id="ws-public-help" className="stg-help">
                  {t('workspace.publicLinksHelp')}
                  {!editable && ` ${t('workspace.publicLinksAdmin')}`}
                </div>
              </div>
              <div className="stg-ctl">
                <label className="fd-switch">
                  <input
                    type="checkbox"
                    role="switch"
                    aria-labelledby="ws-public-label"
                    aria-describedby="ws-public-help"
                    checked={ws.public_links_enabled}
                    disabled={!editable || busy}
                    onChange={(e) => {
                      const enabled = e.target.checked;
                      void run(async () => {
                        check(await updateWorkspace(ws.id, { public_links_enabled: enabled }));
                        await reload();
                        toast(t('workspace.saved'));
                      });
                    }}
                  />
                  <span className="fd-switch__track" aria-hidden="true" />
                </label>
              </div>
            </div>
          </div>
        </section>

        {/* r113 : la section ne contient plus que le fuseau, pas encore réglable : elle n'est pas rendue */}
        {SHOW_SOON && (
          <section className="stg-sec" aria-labelledby="ws-sec-region">
            <div className="stg-sec__head">
              <div>
                <h2 id="ws-sec-region">{t('workspace.region')}</h2>
              </div>
            </div>
            <div data-gap-exempt="">
              {/* D23 (r105) : une seule langue, plus de « Langue des nouvelles démos » ; le fuseau garde la section */}
              {!ONE_LANGUAGE && (
                <div className="stg-row">
                  <div className="stg-text" data-gap-exempt="">
                    <label className="stg-lab" htmlFor="ws-lang">
                      {t('workspace.defaultLang')} {soon}
                    </label>
                  </div>
                  <div className="stg-ctl">
                    <Select id="ws-lang" className="stg-short" disabled defaultValue="fr">
                      <option value="fr">Français</option>
                      <option value="en">English</option>
                    </Select>
                  </div>
                </div>
              )}
              <div className="stg-row">
                <div className="stg-text" data-gap-exempt="">
                  <label className="stg-lab" htmlFor="ws-tz">
                    {t('workspace.timezone')} {soon}
                  </label>
                </div>
                <div className="stg-ctl">
                  <Select id="ws-tz" className="stg-short" disabled defaultValue="Europe/Paris">
                    <option value="Europe/Paris">Europe/Paris</option>
                  </Select>
                </div>
              </div>
            </div>
          </section>
        )}
      </form>

      {can('workspace.delete') && (
        <section className="stg-danger" aria-labelledby="ws-danger">
          <div>
            <h2 id="ws-danger">{t('workspace.danger')}</h2>
            <p>
              {counts?.demos
                ? t('workspace.deleteHintCounts', {
                    count: counts.demos,
                    demos: t('workspace.ownDemos', { count: counts.demos, n: formatNumber(counts.demos) }),
                  })
                : t('workspace.deleteHint')}
            </p>
            {countsFailed && (
              <Button
                size="sm"
                onClick={() => {
                  setCountsFailed(false);
                  setCountsTry((n) => n + 1);
                }}
              >
                {t('loading.retry')}
              </Button>
            )}
          </div>
          <BusyButton
            className="stg-btn-danger"
            busy={reading}
            busyLabel={t('common.loading')}
            onClick={() => void remove()}
          >
            {t('workspace.delete')}
          </BusyButton>
        </section>
      )}
    </SettingsShell>
  );
}
