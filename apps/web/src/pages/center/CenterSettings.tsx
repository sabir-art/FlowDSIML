import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { ExternalLink, TriangleAlert } from 'lucide-react';
import type { Json } from '@flowdsiml/supabase-types';
import { Alert, Button } from '@flowdsiml/ui';
import {
  catalogInfo,
  centerOf,
  demoAccessOf,
  demoTagsOf,
  demosOf,
  learnersProgress,
  logoPublicUrl,
  pathModulesOf,
  pathsOf,
  publishCenter,
  removeUnusedLogo,
  saveCenterDraft,
  slugAvailable,
  tagsOf,
} from './api';
import { check, useAction } from '../../lib/useAction';
import { contrastRatio } from '../../lib/contrast';
import { PLAYER_URL } from '../../lib/env';
import { refreshLogo } from '../../lib/storedLogo';
import { DemoCenterCard } from './DemoCenterCard';
import { CenterGuide, guideSteps, useGuideHidden } from './CenterGuide';
import { useAuth } from '../../auth/AuthProvider';
import { VisibleCoursesCard } from './VisibleCoursesCard';
import { SectionDialog, type SectionDialogState } from './SectionDialog';
import {
  applySections,
  sectionsOf,
  syncPathSections,
  type DraftSection,
  type ModuleSection,
} from './centerSections';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { LoadError, LoadStatus, SlowLine, useMainBusy, useSkeleton } from '../../components/Skeleton';
import { CenterPreviewPane } from './CenterPreviewPane';
import { CenterFooterCard } from './CenterFooterCard';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { useToast } from '../../components/Toast';
import { CatalogNotice } from './CatalogNotice';
import { CatalogDemosCard } from './CatalogDemosCard';
import { CenterAddressCard, type SlugState } from './CenterAddressCard';
import { CenterIdentityCard, ratio } from './CenterIdentityCard';
import { CenterSkeleton } from './CenterSkeleton';
import { CenterStyleCard } from './CenterStyleCard';
import { CenterAccessCard } from './CenterAccessCard';
import { mediaPublicUrl } from '../../components/media/api';
import { PathsDialog } from '../learners/PathsDialog';
import { buildRows, learnerCounts, type ProgressData } from '../learners/progress';
import {
  catalogFromReserve,
  centerUrl,
  defaultSlug,
  pendingChanges,
  publishable,
  type CenterDraft,
  type PathSummary,
} from './centerDraft';
import './center.css';
import { AppPage } from '../../components/AppPage';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { CenterToc } from './CenterToc';

type Row = {
  slug: string;
  draft: CenterDraft;
  published: CenterDraft | null;
  published_at: string | null;
  access_mode: string;
  password_changed_at: string | null;
  /** r119 : réglages de l'ancienne page publique, réserve en lecture seule (préremplit le Catalogue). */
  public_page?: Json;
  /** r119 : encart « Compris » à montrer une fois (réglages gardés dans le type Catalogue). */
  catalog_notice?: boolean;
};

/** L14-08 / L14-09 : réglages du centre de formation (propriétaires et admins). */
/** Adresse publique sans le domaine : « /c/mission-locale-exemple ». */
const shortUrl = (url: string) => '/' + url.replace(/^https?:\/\/[^/]+\/?#?\/?/, '');

export function CenterSettings() {
  // r109 B3 : sommaire des réglages à partir de 1280 px
  const wide = useMediaQuery('(min-width: 1280px)');
  const { t } = useTranslation();
  const { current, can } = useWorkspace();
  const { user } = useAuth();
  const toast = useToast();
  const { error, run, busy } = useAction();
  const ws = current?.id ?? '';
  const [row, setRow] = useState<Row | null>(null);
  const [slug, setSlug] = useState('');
  const [draft, setDraft] = useState<CenterDraft>({});
  const [paths, setPaths] = useState<PathSummary[]>([]);
  const [counts, setCounts] = useState<{ paths: Record<string, number>; structures: Record<string, number> }>(
    {
      paths: {},
      structures: {},
    },
  );
  // ERR-01 §1.5 : « checkError » quand la vérification échoue ; jamais « prise » sans réponse qui le dise
  const [slugState, setSlugState] = useState<SlugState>('ok');
  /** Publication possible : adresse libre, ou vérification impossible (le serveur revérifie à la publication). */
  const slugUsable = slugState === 'ok' || slugState === 'checkError';
  const [colorErr, setColorErr] = useState<string | undefined>();
  const [brandInput, setBrandInput] = useState('');
  const [managing, setManaging] = useState(false);
  // Lot 2 (F4 §3) : démos publiées et étiquettes de l'espace (Collection, Automatique), fenêtres des sections
  const [pickDemos, setPickDemos] = useState<Array<{ id: string; title: string }>>([]);
  const [pickTags, setPickTags] = useState<Array<{ id: string; name: string }>>([]);
  const [secDialog, setSecDialog] = useState<SectionDialogState | null>(null);
  const [secDelete, setSecDelete] = useState<ModuleSection | null>(null);
  /** Guide : « Créer une formation » ouvre la même fenêtre, sur le champ de la nouvelle formation. */
  const [creating, setCreating] = useState(false);
  // ERR-01 §1.6 : centre non lu, aucun formulaire (jamais un brouillon par défaut à enregistrer)
  const [centerFailed, setCenterFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  /** Le même état pour une lecture en route : la seconde ne remplace jamais ce qui a été saisi après la première. */
  const loadedNow = useRef(false);
  const sk = useSkeleton(!loaded && !centerFailed);
  useMainBusy(!centerFailed && sk.phase !== 'content');
  /** r119 : démos montrables dans le Catalogue (publiées, accès ouvert, hors dossier restreint). */
  const [catalogDemos, setCatalogDemos] = useState<Array<{ id: string; title: string }>>([]);
  const location = useLocation();
  // r119 : ancienne adresse Paramètres › Page publique : « Démos affichées » en vue si le Centre est un
  // Catalogue, sinon le choix du type « Catalogue de démos » (le type ne change jamais tout seul)
  const focusDone = useRef(false);
  useEffect(() => {
    const st = location.state as { focus?: string } | null;
    if (sk.phase !== 'content' || focusDone.current || st?.focus !== 'catalog-demos') return;
    focusDone.current = true;
    const el =
      draft.kind === 'demo'
        ? document.getElementById('catalog-demos')
        : document.querySelector<HTMLElement>('input[name="center-kind"][value="demo"]');
    el?.scrollIntoView({ block: 'center' });
    el?.focus();
  }, [sk.phase, draft.kind, location.state]);
  // ERR-01 §1.6 : formations non lues, LoadError dans leur carte et brouillon gardé tel quel
  const [pathsFailed, setPathsFailed] = useState(false);
  const saveTimer = useRef<number | undefined>(undefined);
  const allowed = can('members.manage');

  const load = useCallback(async () => {
    if (!ws) return;
    const [tc, p, m, d, dt, tg, acc, prog, cat] = await Promise.all([
      centerOf(ws),
      pathsOf(ws),
      pathModulesOf(ws),
      demosOf(ws),
      demoTagsOf(ws),
      tagsOf(ws),
      demoAccessOf(ws),
      learnersProgress(ws),
      catalogInfo(ws),
    ]);
    if (tc.error) return setCenterFailed(true);
    setCatalogDemos(
      ((cat.data as { demos?: Array<{ id: string; title: string }> } | null)?.demos ?? []).slice(),
    );
    setCenterFailed(false);
    const noPaths = !!(p.error || m.error);
    setPathsFailed(noPaths);
    const demos = new Map((d.data ?? []).map((x) => [x.id, x]));
    const tagName = new Map((tg.data ?? []).map((x) => [x.id, x.name]));
    const access = new Map((acc.data ?? []).map((x) => [x.demo_id, x]));
    const list: PathSummary[] = (p.data ?? []).map((x) => {
      const mods = (m.data ?? []).filter((y) => y.path_id === x.id);
      const live = mods.filter((y) => {
        const dm = demos.get(y.demo_id);
        return dm && dm.status === 'published' && !dm.deleted_at;
      });
      return {
        id: x.id,
        title: x.title,
        ordered: x.ordered,
        modules: mods.length,
        published: live.length,
        protectedCount: live.filter((y) => access.get(y.demo_id)?.mode === 'password').length,
        expiredCount: live.filter((y) => {
          const e = access.get(y.demo_id)?.expires_at;
          return !!e && Date.parse(e) <= Date.now();
        }).length,
        tags: [
          ...new Set(
            (dt.data ?? [])
              .filter((y) => live.some((l) => l.demo_id === y.demo_id))
              .map((y) => tagName.get(y.tag_id) ?? '')
              .filter(Boolean),
          ),
        ],
      };
    });
    setPaths(list);
    setPickDemos(
      (d.data ?? [])
        .filter((x) => x.status === 'published' && !x.deleted_at)
        .map((x) => ({ id: x.id, title: x.title }))
        .sort((a, b) => a.title.localeCompare(b.title, 'fr')),
    );
    setPickTags(
      (tg.data ?? [])
        .map((x) => ({ id: x.id, name: x.name }))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    );
    if (prog.data) setCounts(learnerCounts(buildRows(prog.data as unknown as ProgressData, Date.now())));
    const r = tc.data as unknown as Row | null;
    const again = loadedNow.current;
    loadedNow.current = true;
    setRow(r);
    setSlug((s) => s || r?.slug || defaultSlug(current?.slug || current?.name || ''));
    setDraft((prev) => {
      const base: CenterDraft = r?.draft ?? {
        title: current?.name ?? '',
        intro: '',
        style: 'workspace',
        a11y: 'non_evalue',
        indexable: false,
        paths: list.map((x) => ({ id: x.id, visible: true })),
      };
      const known = new Set((base.paths ?? []).map((x) => x.id));
      // Formations créées depuis : ajoutées en fin de liste, masquées
      const merged = {
        ...base,
        // Formations non lues : la liste du brouillon reste telle quelle (ne rien retirer sur un échec)
        paths: noPaths
          ? (base.paths ?? [])
          : [
              ...(base.paths ?? []).filter((x) => list.some((y) => y.id === x.id)),
              ...list.filter((x) => !known.has(x.id)).map((x) => ({ id: x.id, visible: false })),
            ],
      };
      // Lot 2 : les sections Parcours suivent les formations (supprimée retirée, nouvelle ajoutée masquée)
      const src = again ? prev : merged;
      const sections =
        src.sections && !noPaths
          ? syncPathSections(
              src.sections,
              list.map((x) => x.id),
            )
          : src.sections;
      const withSecs = sections ? { sections, ...applySections({ sections }, sections) } : {};
      return again ? { ...prev, paths: merged.paths, ...withSecs } : { ...merged, ...withSecs };
    });
    setLoaded(true);
  }, [ws, current?.slug, current?.name]);
  useEffect(() => {
    if (allowed) void load();
  }, [allowed, ws]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => setBrandInput(draft.brand ?? '#A3195B'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loaded],
  );

  // Vérification de l'adresse en direct
  useEffect(() => {
    if (!loaded || !ws) return;
    if (!/^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/.test(slug)) return setSlugState('invalid');
    setSlugState('checking');
    const id = setTimeout(async () => {
      const { data, error } = await slugAvailable(slug, ws);
      setSlugState(error || typeof data !== 'boolean' ? 'checkError' : data ? 'ok' : 'taken');
    }, 300);
    return () => clearTimeout(id);
  }, [slug, ws, loaded]);

  /** Enregistrement automatique du brouillon (la page publique ne change qu'à la publication). */
  const save = useCallback(
    (next: CenterDraft, nextSlug = slug) => {
      clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(async () => {
        if (!/^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/.test(nextSlug)) return;
        const { error: e } = await saveCenterDraft(ws, nextSlug, next as unknown as Json);
        if (e) {
          if (/SLUG_TAKEN/.test(e.message)) setSlugState('taken');
          return;
        }
        // Logo du brouillon et logo en ligne : ce sont parfois deux fichiers
        void refreshLogo(next.logoPath);
        void refreshLogo(row?.published?.logoPath);
        setRow((r) => (r ? { ...r, slug: nextSlug, draft: next } : r));
        if (!row) await load();
      }, 500);
    },
    [slug, ws, row, load],
  );
  const update = (patch: Partial<CenterDraft>) => {
    // r119 : passer au Catalogue reprend les réglages de l'ancienne page publique (réserve), sans rien écraser
    const fromReserve =
      patch.kind === 'demo' && draft.kind !== 'demo'
        ? catalogFromReserve(row?.public_page, draft, t('center.demo.ctaDefault'))
        : {};
    const next = { ...draft, ...fromReserve, ...patch };
    setDraft(next);
    save(next);
  };

  const visible = useMemo(
    () =>
      (draft.paths ?? [])
        .map((x) => ({ ...x, info: paths.find((p) => p.id === x.id) }))
        .filter((x) => x.info),
    [draft.paths, paths],
  );
  const sections = useMemo(() => sectionsOf(draft), [draft]);
  const setSections = (next: DraftSection[]) => update(applySections(draft, next));
  const tagNames = useMemo(() => new Map(pickTags.map((x) => [x.id, x.name])), [pickTags]);
  const saveSection = (sec: ModuleSection) => {
    const known = sections.some((x) => x.id === sec.id);
    setSections(known ? sections.map((x) => (x.id === sec.id ? sec : x)) : [...sections, sec]);
    setSecDialog(null);
  };
  const canPublish = publishable(draft, paths);
  const pending = row?.published ? pendingChanges(row.draft, row.published) : null;
  // Guide v2 : 3 étapes calculées (formations, formations visibles, publication) ; masqué pour un catalogue
  const steps = guideSteps({ courses: paths.length, publishable: canPublish, published: !!row?.published });
  const guide = useGuideHidden(user?.id, ws);
  const showGuide = loaded && draft.kind !== 'demo' && !(guide.hidden && steps.every((x) => x === 'done'));
  const url = centerUrl(PLAYER_URL, row?.slug ?? slug);
  // r112 : un bouton grisé dit toujours pourquoi (rien pendant l'envoi : le bouton le montre déjà)
  const publishWhy = !loaded
    ? null
    : !canPublish
      ? t(paths.length ? 'center.whyNoVisible' : 'center.whyNoCourse')
      : !slugUsable
        ? t('center.whySlug')
        : row?.published && !pending
          ? t('center.whyNoChange')
          : null;

  // Couleur principale du centre (la couleur d'accent a été retirée : la clé stockée est ignorée)
  function setBrandColor(value: string) {
    setBrandInput(value);
    if (!/^#[0-9a-fA-F]{6}$/.test(value)) return setColorErr(t('center.colorFormat'));
    const r = contrastRatio(value, '#FFFFFF');
    if (r < 4.5) return setColorErr(t('center.brandTooLight', { ratio: ratio(r) }));
    setColorErr(undefined);
    update({ brand: value.toUpperCase() });
  }

  /** Enregistre le brouillon tout de suite, sans attendre l'enregistrement automatique. */
  async function saveDraftNow() {
    clearTimeout(saveTimer.current);
    check(await saveCenterDraft(ws, slug, draft as unknown as Json));
  }

  if (!allowed)
    return (
      <div className="mk cfg14-page">
        <h1>{t('center.title')}</h1>
        <Alert kind="warning">{t('center.forbidden')}</Alert>
      </div>
    );

  if (centerFailed || (sk.timedOut && !loaded))
    return (
      <AppPage className="mk cfg14-page" title={t('center.title')}>
        <LoadError
          title={t('loading.pageError')}
          body={t('loading.errorBody')}
          onRetry={() => {
            void load();
          }}
        />
      </AppPage>
    );

  // Rien à modifier avant la lecture : une saisie serait perdue, ou enregistrée à la place du vrai brouillon
  if (sk.phase !== 'content')
    return (
      <AppPage className="mk cfg14-page" title={t('center.title')}>
        <LoadStatus loading busy={t('common.loading')} done="" longLoad={false} />
        {sk.phase === 'skeleton' && <CenterSkeleton />}
        {sk.slow && <SlowLine onRetry={() => void load()} />}
      </AppPage>
    );

  // r119 : sans logo du centre, celui repris de l'ancienne page publique (médiathèque)
  const logoUrl = draft.logoPath
    ? logoPublicUrl(draft.logoPath)
    : draft.logoMedia
      ? mediaPublicUrl(draft.logoMedia)
      : null;
  const brand = colorErr ? (draft.brand ?? '#A3195B') : brandInput;

  return (
    // PAGE-01 (COMP-01 §16.1) : barre « Centre de formation » avec le statut en badge, puis les actions
    <AppPage
      className="mk cfg14-page"
      title={t('center.title')}
      after={
        <>
          {publishWhy && (
            <span className="cfg-pub-why cfg-pub-why--under" aria-hidden="true">
              {publishWhy}
            </span>
          )}
          {row?.published ? (
            <>
              <span className="fd-pill">{t('center.statusPublished')}</span>
              {/* Recette UX (20/12) : sous 480 px, l'adresse sans le domaine sur sa ligne, l'adresse entière en
                  infobulle ; le nombre de modifications sur la ligne suivante, en entier */}
              <a className="cfg-url" href={url} title={url} target="_blank" rel="noopener noreferrer">
                <span className="cfg-url__full">{url.replace(/^https?:\/\//, '')}</span>
                <span className="cfg-url__short">{shortUrl(url)}</span>
              </a>
              {pending ? (
                <span className="cfg-pending">{t('center.pending', { count: pending })}</span>
              ) : null}
            </>
          ) : (
            <span className="fd-pill" data-tip={t('center.statusDraft')} tabIndex={0}>
              {t('center.statusDraftShort')}
            </span>
          )}
        </>
      }
      actions={
        <>
          {/* « Ouvrir » la page publiée : seulement quand le centre est publié (recette UX du 22/11) */}
          {row?.published && (
            <a className="fd-btn" href={url} target="_blank" rel="noopener noreferrer">
              <span className="fd-btn__icon" aria-hidden="true">
                <ExternalLink />
              </span>
              {t('center.open')}
            </a>
          )}
          {/* Recette du lot B r109 : la raison ne prend plus de place dans la ligne (elle coupait le titre à 1 440 px) ;
              info-bulle sur l'enveloppe (un bouton désactivé n'en reçoit pas), aria-describedby vers le texte masqué */}
          <span className="cfg-pub" data-tip={publishWhy ?? undefined}>
            <Button
              variant="primary"
              disabled={!canPublish || busy || !slugUsable || (!!row?.published && !pending)}
              aria-describedby={
                [publishWhy && 'cfg-pub-why', !canPublish && loaded && 'cfg-why'].filter(Boolean).join(' ') ||
                undefined
              }
              onClick={() =>
                void run(async () => {
                  const before = row?.published?.logoPath;
                  await saveDraftNow();
                  check(await publishCenter(ws));
                  if (before && before !== draft.logoPath) await removeUnusedLogo(ws, before);
                  void refreshLogo(draft.logoPath);
                  await load();
                  toast(t('center.published'));
                })
              }
            >
              {row?.published ? t('center.publishChanges') : t('center.publish')}
            </Button>
            {publishWhy && (
              <span className="cfg-pub-why" id="cfg-pub-why">
                {publishWhy}
              </span>
            )}
          </span>
        </>
      }
    >
      {error && <Alert kind="error">{error}</Alert>}
      {row?.catalog_notice && ws && (
        <CatalogNotice ws={ws} onDone={() => setRow({ ...row, catalog_notice: false })} />
      )}

      {showGuide && (
        <CenterGuide
          steps={steps}
          onManage={() => setManaging(true)}
          onCreate={() => {
            setCreating(true);
            setManaging(true);
          }}
          onHide={guide.hide}
        />
      )}

      <div className="cfg14">
        <div className="col">
          {/* Le guide dit déjà ce qu'il manque : pas d'avertissement en double */}
          {!canPublish && loaded && !showGuide && (
            <div className="warn14" id="cfg-why">
              <TriangleAlert aria-hidden="true" />
              <span>{t('center.noVisible')}</span>
            </div>
          )}

          <DemoCenterCard draft={draft} update={update} />

          <CenterAddressCard
            slug={slug}
            slugState={slugState}
            onSlug={(v) => {
              setSlug(v);
              if (/^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/.test(v)) save(draft, v);
            }}
            draft={draft}
            update={update}
          />

          <CenterIdentityCard
            ws={ws}
            wsName={current?.name}
            draft={draft}
            update={update}
            run={run}
            logoUrl={logoUrl}
            brand={brand}
            brandInput={brandInput}
            colorErr={colorErr}
            setBrandColor={setBrandColor}
          />

          <CenterStyleCard draft={draft} update={update} />

          {draft.kind !== 'demo' && (
            <VisibleCoursesCard
              sections={sections}
              paths={paths}
              tagNames={tagNames}
              counts={counts}
              onChange={setSections}
              onManage={() => setManaging(true)}
              onCreate={() => {
                setCreating(true);
                setManaging(true);
              }}
              onAdd={(type) => setSecDialog({ mode: 'new', type })}
              onEdit={(section) => setSecDialog({ mode: 'edit', section })}
              onRename={(section) => setSecDialog({ mode: 'rename', section })}
              onDelete={setSecDelete}
              failed={pathsFailed}
              onRetry={() => void load()}
            />
          )}

          {draft.kind === 'demo' && <CatalogDemosCard draft={draft} demos={catalogDemos} update={update} />}

          <CenterFooterCard draft={draft} loaded={loaded} update={update} />

          <CenterAccessCard
            ws={ws}
            row={row}
            slugUsable={slugUsable}
            run={run}
            reload={load}
            saveDraftNow={saveDraftNow}
          />
        </div>

        {/* r109 B3 : colonne de l'aperçu, avec le sommaire collant dessous à partir de 1280 px */}
        <div className="cfg14-side">
          <CenterPreviewPane
            draft={draft}
            visible={visible}
            sections={sections}
            canPublish={canPublish}
            logoUrl={logoUrl}
            brand={brand}
            wsName={current?.name}
            catalogDemos={catalogDemos}
          />
          {wide && <CenterToc catalog={draft.kind === 'demo'} />}
        </div>
      </div>
      {managing && (
        <PathsDialog
          wsId={ws}
          counts={counts}
          create={creating}
          onClose={() => {
            setManaging(false);
            setCreating(false);
            void load();
          }}
        />
      )}
      {secDialog && (
        <SectionDialog
          state={secDialog}
          demos={pickDemos}
          tags={pickTags}
          onSave={saveSection}
          onClose={() => setSecDialog(null)}
        />
      )}
      <ConfirmDialog
        open={!!secDelete}
        danger
        title={t('center.sections.deleteTitle', { title: secDelete?.title ?? '' })}
        body={t('center.sections.deleteBody')}
        confirmLabel={t('center.sections.deleteConfirm')}
        onConfirm={() => {
          if (secDelete) setSections(sections.filter((x) => x.id !== secDelete.id));
          setSecDelete(null);
        }}
        onClose={() => setSecDelete(null)}
      />
    </AppPage>
  );
}
