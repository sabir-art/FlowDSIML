/**
 * L16 : modale « Diffuser » (maquette reference/diffusion.html, spec l16-diffusion.md). Onglets SCORM,
 * Intranet, E-mail et « Où elle est diffusée ». Aucun envoi par TutoClick : paquet téléchargé, code à
 * coller, lien mailto. Réservée aux propriétaires, admins et éditeurs.
 */
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Globe, GraduationCap, Info, Mail, Package, Pencil, Send, Share2, WifiOff, X } from 'lucide-react';
import { parseManifest, type Manifest } from '@flowdsiml/manifest';
import { demoById, versionForDistribute } from './api';
import { publicDemoUrl } from '../../lib/embed';
import { formatDate } from '../../lib/format';
import { isOnline } from '../../lib/demoState';
import { LoadError } from '../../components/Skeleton';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { useToast } from '../../components/Toast';
import { asSettings } from '../editor/types';
import { useDemoEditor } from '../editor/useDemoEditor';
import { PublishButton } from '../editor/PublishButton';
import { download } from '../export/exportData';
import { useDemoAccess } from './AccessPanel';
import { canPublishWith, useShareRules } from '../../lib/shareRules';
import { recordDiffusion, type Diffusion, type Tab } from './distribute';
import { clearScormJob, getScormJob, startScormJob, useScormJob } from './scormJobs';
import { OfflinePanel } from './OfflinePanel';
import './distribute.css';
import { StatusBadge } from '@flowdsiml/ui';
import { TrainingSection } from './TrainingCard';
import type { DemoInfo, ScormSettings } from './distributeTypes';
import { type WhereRow, whereRows, WherePanel } from './DistributeWhere';
import { type MailState, MailPanel, MailFoot } from './DistributeMail';
import { IntranetPanel } from './DistributeIntranet';
import { passOf, scormDefaults, ScormPanel, ScormFoot } from './DistributeScorm';
import { useScrollFade } from '../../components/useScrollFade';

type Info = DemoInfo;

const TABS: Array<{ id: Tab; icon: ReactNode }> = [
  // §1 (retours du 24/11, 2e série) : les parcours de formation de la démo, en première section
  { id: 'training', icon: <GraduationCap aria-hidden="true" /> },
  { id: 'scorm', icon: <Package aria-hidden="true" /> },
  { id: 'intranet', icon: <Globe aria-hidden="true" /> },
  // §8 : archive autonome, avec le SCORM et l'intranet
  { id: 'offline', icon: <WifiOff aria-hidden="true" /> },
  { id: 'mail', icon: <Mail aria-hidden="true" /> },
  { id: 'where', icon: <Share2 aria-hidden="true" /> },
];

/** Dernier onglet utilisé : gardé par personne (sur cet appareil), pas par démo. */
const TAB_KEY = 'tc.diffuser.tab';
function readTab(): Tab {
  try {
    const v = localStorage.getItem(TAB_KEY);
    // Première ouverture : le premier onglet affiché (l'ordre affiché est l'ordre par défaut)
    return v === 'scorm' || v === 'intranet' || v === 'offline' || v === 'mail' || v === 'where'
      ? v
      : 'training';
  } catch {
    return 'training';
  }
}

export function DistributeDialog({
  demoId,
  onClose,
  initialTab,
}: {
  demoId: string;
  onClose: () => void;
  initialTab?: Tab;
}) {
  const { t } = useTranslation();
  // r109 A4 : fondu aux bords et onglet actif ramené dans la vue
  const tabRow = useScrollFade<HTMLDivElement>();
  const toast = useToast();
  const navigate = useNavigate();
  const { can, current } = useWorkspace();
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  // L27-08 : règles de partage (diffusion réservée aux administrateurs, exports hors de l'app)
  const rules = useShareRules(current?.id);
  const pubBlocked = !canPublishWith(rules, current?.role);
  const editor = useDemoEditor(demoId);
  const access = useDemoAccess(demoId).access;
  const [info, setInfo] = useState<Info | null>(null);
  /** Démo ou version en ligne illisible (réseau) : on le dit, au lieu d'annoncer « jamais publiée ». */
  const [failed, setFailed] = useState(false);
  const [tab, setTabState] = useState<Tab>(() => initialTab ?? readTab());
  const [rows, setRows] = useState<WhereRow[] | null>(null);
  const job = useScormJob(demoId);
  const running = job?.state.status === 'running';
  const [scorm, setScorm] = useState<ScormSettings | null>(null);
  const [mail, setMail] = useState<MailState | null>(null);

  const setTab = (v: Tab) => {
    setTabState(v);
    try {
      localStorage.setItem(TAB_KEY, v);
    } catch {
      /* stockage indisponible */
    }
  };

  const load = useCallback(async () => {
    setFailed(false);
    const unread = () => {
      setInfo(null);
      setFailed(true);
    };
    const d = await demoById(demoId);
    if (!d.data) return unread();
    let version: Info['version'] = null;
    let manifest: Manifest | null = null;
    if (isOnline(d.data)) {
      const v = await versionForDistribute(d.data.current_version_id);
      if (!v.data) return unread();
      version = { id: v.data.id, number: v.data.number ?? 1, published_at: v.data.published_at };
      try {
        manifest = parseManifest(v.data.manifest);
      } catch {
        manifest = null;
      }
    }
    setInfo({
      demo: d.data,
      version,
      manifest,
      allowed: asSettings(d.data.settings).allowedEmbedOrigins ?? [],
    });
    const quiz = manifest?.quiz?.mode === 'quiz' ? manifest.quiz : null;
    // Réglages SCORM : ceux d'une génération en cours ou terminée, sinon valeurs par défaut
    setScorm((x) => x ?? scormDefaults(getScormJob(demoId)?.opts, null, quiz?.threshold ?? null));
    setMail(
      (x) =>
        x ?? {
          to: '',
          toError: null,
          subject: t('distribute.mail.subjectDefault', { title: d.data!.title }),
          body: t('distribute.mail.bodyDefault', { title: d.data!.title, url: publicDemoUrl(demoId) }),
        },
    );
  }, [demoId, t]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    // Focus sur l'onglet actif (showModal le donnerait au premier élément : le bouton Fermer)
    d?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
  }, []);

  const published = !!info?.version;
  const modified =
    !!info?.version?.published_at &&
    Date.parse(info.demo.updated_at) > Date.parse(info.version.published_at) + 2000;

  const loadRows = useCallback(async () => {
    if (!info) return;
    setRows(await whereRows(info, current?.public_links_enabled !== false, access.expires_at));
  }, [info, current?.public_links_enabled, access.expires_at]);
  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  const record = (kind: Diffusion['kind'], label: string, settings: Record<string, unknown>) => {
    if (!can('demo.edit')) return;
    void recordDiffusion(demoId, kind, label, settings).then(() => void loadRows());
  };

  const quizThreshold = info?.manifest?.quiz?.mode === 'quiz' ? info.manifest.quiz.threshold : null;
  // Changer un réglage invalide le fichier prêt (ou l'erreur) : retour à « Générer le paquet »
  const changeScorm = (patch: Partial<ScormSettings>) => {
    if (job && job.state.status !== 'running') clearScormJob(demoId);
    setScorm((x) => (x ? { ...x, ...patch } : x));
  };
  const generate = () => {
    if (!scorm) return;
    const s = scorm;
    startScormJob(
      demoId,
      { version: s.version, pass: passOf(s), stats: s.stats },
      {
        onReady: (b) =>
          record('scorm', `SCORM ${s.version} · v${b.versionNumber}`, {
            version: s.version,
            pass: passOf(s),
            stats: s.stats,
            number: b.versionNumber,
          }),
        onReadyInBackground: (b) =>
          toast(t('distribute.scorm.readyToast'), {
            label: t('distribute.scorm.download'),
            onClick: () => download(b.bytes, b.name, 'application/zip'),
          }),
      },
    );
  };

  const close = () => ref.current?.close();
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const n = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]!.id;
    document.getElementById(`${id}-tab-${n}`)?.focus();
    if (published || n === 'where') setTab(n);
  };

  const title = info?.demo.title ?? '';
  const publishBtn = (label?: string) =>
    editor.demo && can('demo.publish') ? (
      <PublishButton
        editor={editor}
        republishLabel={label}
        onPublished={(n) => {
          toast(t('distribute.published', { n }));
          setTab('scorm');
          void load();
        }}
      />
    ) : null;

  const disabledTab = (v: Tab) => !published && v !== 'where' && v !== 'training';
  let body: ReactNode = null;
  let foot: ReactNode = (
    <button type="button" className="btn btn-secondary" onClick={close}>
      {t('common.close')}
    </button>
  );
  if (info && tab === 'training') {
    // Parcours de formation : la démo y est ajoutée même avant sa publication
    body = (
      <TrainingSection demoId={demoId} workspaceId={info.demo.workspace_id} editable={can('demo.edit')} />
    );
  } else if (info && !published && tab !== 'where') {
    body = (
      <div className="empty dif-empty" role="status">
        <span className="dif-file-ic" aria-hidden="true">
          <Send />
        </span>
        <h3>{t('distribute.np.title')}</h3>
        <p className="muted">{t('distribute.np.text')}</p>
        <div className="row dif-np-actions">
          <Link className="btn btn-secondary" to={`/demos/${demoId}/edit`} onClick={close}>
            <Pencil aria-hidden="true" />
            {t('distribute.np.open')}
          </Link>
          {publishBtn()}
        </div>
      </div>
    );
  } else if (info && tab === 'scorm' && scorm) {
    body = (
      <ScormPanel
        info={info}
        s={scorm}
        change={changeScorm}
        retry={generate}
        onOpenStep={(stepId) => {
          close();
          navigate(`/demos/${demoId}/edit?step=${encodeURIComponent(stepId)}`);
        }}
      />
    );
    foot = (
      <ScormFoot
        demoId={demoId}
        close={close}
        generate={generate}
        blocked={pubBlocked || !rules.exports_allowed ? `${id}-rule` : null}
      />
    );
  } else if (info && tab === 'intranet') {
    body = (
      <IntranetPanel
        info={info}
        editable={can('demo.edit')}
        onAllowed={() => void load()}
        record={(label, settings) => record('intranet', label, settings)}
        ruled={pubBlocked ? `${id}-rule` : null}
      />
    );
  } else if (info && tab === 'offline') {
    body = (
      <OfflinePanel
        demoId={demoId}
        manifest={info.manifest}
        editable={can('demo.edit')}
        blocked={pubBlocked || !rules.exports_allowed ? `${id}-rule` : null}
      />
    );
  } else if (info && tab === 'mail' && mail) {
    body = <MailPanel m={mail} set={(patch) => setMail((x) => (x ? { ...x, ...patch } : x))} />;
    foot = <MailFoot m={mail} />;
  } else if (info && tab === 'where') {
    body = (
      <WherePanel
        rows={rows}
        onRegenerate={(preset) => {
          clearScormJob(demoId);
          setScorm(scormDefaults(undefined, preset, quizThreshold));
          setTab('scorm');
        }}
      />
    );
  }

  return (
    <dialog
      ref={ref}
      className="mk dif-dialog"
      aria-labelledby={`${id}-t`}
      // Échap ferme ; une génération lancée continue hors de la modale (toast à la fin). PUB-02 : la fermeture de la
      // fenêtre de publication ouverte depuis l'encart remonte jusqu'ici (événement React) : seule la nôtre compte
      onClose={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal-head">
        <div>
          <h2 id={`${id}-t`}>{title ? t('distribute.title', { title }) : t('distribute.menu')}</h2>
          {info && (
            <p className="dif-sub">
              {published ? (
                <>
                  <StatusBadge tone={modified ? 'attention' : 'success'}>
                    {t(modified ? 'distribute.modified' : 'distribute.published_badge')}
                  </StatusBadge>
                  {info.version?.published_at
                    ? t('distribute.versionOn', {
                        n: info.version.number,
                        date: formatDate(info.version.published_at),
                      })
                    : t('distribute.versionN', { n: info.version?.number })}
                </>
              ) : (
                <>
                  <StatusBadge tone="neutral">{t('distribute.draft')}</StatusBadge>
                  {t('distribute.neverPublished')}
                </>
              )}
            </p>
          )}
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
          aria-label={t('common.close')}
          onClick={close}
        >
          <X aria-hidden="true" />
        </button>
      </div>
      <div className="modal-body">
        {/* PUB-02 §3 : brouillon, l'encart en tête dit quoi faire ; les canaux restent visibles, inactifs, avec
            cette raison (sans le droit de publier : l'encart sans bouton) */}
        {info && !published && (
          <div className="alert alert-info dif-draft" role="note">
            <Info aria-hidden="true" />
            <span id={`${id}-draft`}>{t('share.publishFirst')}</span>
            <span className="dif-draft__act">{publishBtn()}</span>
          </div>
        )}
        <div
          className="tabs fd-scroll-x"
          role="tablist"
          aria-label={t('distribute.channel')}
          data-scroll-x=""
          ref={tabRow}
        >
          {TABS.map((x, i) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              id={`${id}-tab-${x.id}`}
              aria-controls={`${id}-panel`}
              aria-selected={tab === x.id}
              aria-disabled={disabledTab(x.id) || undefined}
              aria-describedby={disabledTab(x.id) ? `${id}-draft` : undefined}
              tabIndex={tab === x.id ? 0 : -1}
              onClick={() => !disabledTab(x.id) && setTab(x.id)}
              onKeyDown={(e) => onTabKey(e, i)}
            >
              {x.icon}
              {t(`distribute.tab.${x.id}`)}
              {x.id === 'where' && published && rows !== null && (
                <span className="tab-count" aria-label={t('distribute.where.count', { count: rows.length })}>
                  {rows.length}
                </span>
              )}
            </button>
          ))}
        </div>
        <section role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${tab}`}>
          {modified && tab !== 'where' && tab !== 'training' && (
            <div className="alert alert-info dif-modified" role="note">
              <Info aria-hidden="true" />
              <span>
                {t('distribute.modifiedNote', { n: info?.version?.number })}{' '}
                {publishBtn(t('distribute.publish'))}
              </span>
            </div>
          )}
          {(pubBlocked || ((tab === 'scorm' || tab === 'offline') && !rules.exports_allowed)) &&
            tab !== 'where' &&
            tab !== 'training' && (
              <div className="alert alert-info dif-modified" role="note" id={`${id}-rule`}>
                <Info aria-hidden="true" />
                <span>{pubBlocked ? t('rules.errPublish') : t('rules.errExports')}</span>
              </div>
            )}
          {info ? (
            body
          ) : failed ? (
            <LoadError
              title={t('distribute.loadError')}
              body={t('loading.errorBody')}
              onRetry={() => void load()}
            />
          ) : (
            <p className="muted">{t('common.loading')}</p>
          )}
        </section>
      </div>
      {foot && <div className="modal-foot">{foot}</div>}
      {running && <span className="sr-only">{t('distribute.scorm.running')}</span>}
    </dialog>
  );
}
