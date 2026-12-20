import {
  lazy,
  Suspense,
  useCallback,
  type CSSProperties,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useExtensionCardShown } from '../../components/ExtensionCard';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { EXTENSION_URL } from '../../lib/env';
import { offerInstall } from '../extension/extension';
import { initials } from '../../lib/initials';
import { AvatarPhoto } from '../../components/AvatarPhoto';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { withRestLocale } from '../../i18n';
import {
  Archive,
  ArrowUpDown,
  ArrowRight,
  BarChart3,
  Check,
  Copy,
  FolderInput,
  FolderOpen,
  Lock,
  LayoutGrid,
  Link2,
  List,
  Pencil,
  Plus,
  Presentation,
  Search,
  Send,
  Share2,
  Tag,
  Trash2,
  Puzzle,
  Users,
  Shapes,
  Upload,
  Play,
} from 'lucide-react';
import type { Tables } from '@flowdsiml/supabase-types';
import { Alert, Button, EmptyState, PageHeader, Select, StatusBadge } from '@flowdsiml/ui';
import { DemosPreview, FolderPreview, SandboxPreview } from '../../components/EmptyPreviews';
import { TourDialog } from '../../help/TourDialog';
import { NoMatch } from '../../components/empty/NoMatch';
import { completionRate, contentType, countTrend, rateTrend, type ContentType } from '@flowdsiml/core';
import { TypeBadge } from '../../components/TypeBadge';
import { TrendBadge } from '../../components/kpi/KpiTabs';
import {
  deleteFolder,
  duplicateDemo,
  htmlStepsOf,
  insertDemo,
  insertFolder,
  listMembers,
  removePublished,
  signedCaptureUrls,
  unpublishDemo,
  updateDemo,
  updateFolder,
} from './api';
import type { StepRow } from '../editor/types';
import { check, useAction } from '../../lib/useAction';
import { formatDateTime, formatNumber, formatRelativeShort } from '../../lib/format';
import { useAuth } from '../../auth/AuthProvider';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { LoadError, LoadStatus, SlowLine, useMainBusy, useSkeleton } from '../../components/Skeleton';
import { DEMO_STATUS_TONE, type DemoStatusKey } from './demoStatus';
import { DemosSkeleton } from './DemosSkeleton';
import { Menu, endCheck, type MenuItem } from '../../components/Menu';
import { useToast } from '../../components/Toast';
import { publicDemoUrl } from '../../lib/embed';
import { createDemoFromImages } from './importImages';
import {
  OnboardingButton,
  OnboardingPanel,
  onboardingProgress,
  useOnboarding,
  useOnboardingOpen,
} from './OnboardingCard';
import { loadHome, type Stats } from './home';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FilterMenu, ListToolbar } from '../../components/toolbar/ListToolbar';
import { CardTags, TagFilter, TagsDialog, useWorkspaceTags } from '../../components/Tags';
import './demos.css';
import { DEMO_DRAG, FolderColumn, type Scope } from './FolderColumn';
import { ColumnGrip, useColumn, type ColumnBounds } from '../../components/ColumnGrip';
import { useShiftFlip } from '../../lib/shiftFlip';

/** COL-02 : colonne Dossiers de 200 à 360 px, 232 par défaut */
const FOLDERS_BOUNDS: ColumnBounds = { min: 200, max: 360, def: 232 };
/** Sans choix gardé : repliée sous 1 280 px, ou si la personne l'avait masquée (ancienne préférence) */
function colClosedByDefault(userId: string | undefined) {
  try {
    if (localStorage.getItem(`fd.folders.hidden.${userId ?? ''}`) === '1') return true;
  } catch {
    /* pas d'ancienne préférence lisible */
  }
  return !window.matchMedia('(min-width: 1280px)').matches;
}
import { useMediaQuery } from '../../lib/useMediaQuery';
import { LazyNotificationBell } from '../../components/notifications/LazyNotificationBell';
import { usePublicPageList } from '../share/usePublicPageList';
import { SHOW_SOON } from '../../lib/bientot';

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const CrumbLink = (p: { to: string; className?: string; title?: string; children?: ReactNode }) => (
  <Link {...p} />
);

// L32 : boîtes de dialogue chargées à l'ouverture (hors du chargement initial de la page)
// L33 : boîtes ouvertes au clic, hors du premier rendu ; leur code est demandé une fois la page affichée
const newDemoChunk = () => import('./NewDemoDialog');
const templatesChunk = () => import('./TemplatesDialog');
const NewDemoDialog = lazy(() => newDemoChunk().then((m) => ({ default: m.NewDemoDialog })));
const TemplatesDialog = lazy(() => templatesChunk().then((m) => ({ default: m.TemplatesDialog })));
const FolderAccessDialog = lazy(() =>
  import('./FolderAccessDialog').then((m) => ({ default: m.FolderAccessDialog })),
);
const GenerateDialog = lazy(() =>
  import('../../assistant/GenerateDialog').then((m) => ({ default: m.GenerateDialog })),
);

/** Vrai dès la première ouverture : la boîte reste ensuite montée (fermeture et retour du focus inchangés). */
function useMountedOnce(open: boolean) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) setMounted(true);
  }, [open]);
  return open || mounted;
}

const DistributeDialog = lazy(() =>
  withRestLocale(() => import('../share/DistributeDialog')).then((m) => ({ default: m.DistributeDialog })),
);

type Demo = Tables<'demos'>;
type FolderRow = Tables<'folders'>;
type Kpis = Stats;
type StatusFilter = 'all' | 'draft' | 'published';
type Sort = 'updated' | 'created' | 'title' | 'views';

type TypeFilter = 'all' | 'captures' | 'html' | 'video';

/**
 * Page Démos ; L48-G §4 : la même page sert le Sandbox (/sandbox), filtrée sur kind = sandbox, avec ses
 * propres titres ; Démos regroupe les démos guidées (captures et HTML), avec un filtre Type et un badge.
 */
export function DemosPage({ sandbox = false }: { sandbox?: boolean }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const extCardShown = useExtensionCardShown();
  const { current, can } = useWorkspace();
  const publicPage = usePublicPageList(current?.id);
  const ws = current!;
  const [demos, setDemos] = useState<Demo[] | null>(null);
  // EMPTY-01 : démo d'exemple fictive (Acme CRM), jouée par le lecteur en aperçu
  const [example, setExample] = useState(false);
  const onb = useOnboarding({ deferred: true });
  // L32 : erreur de la requête de démarrage (carte d'erreur, « Réessayer »)
  const [loadError, setLoadError] = useState(false);
  // L27-07 : démos bloquées par les règles (mot de passe exigé, aucun défini) : « Accès à régler »
  const [lockedIds, setLockedIds] = useState<Set<string>>(new Set());
  const [folders, setFolders] = useState<FolderRow[]>([]);
  const [stats, setStats] = useState<Record<string, Stats>>({});
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [stepCounts, setStepCounts] = useState<Record<string, number>>({});
  /** L48-G : liens sans page de chaque Sandbox (même calcul que le plan, deadLinks). */
  const [deadCounts, setDeadCounts] = useState<Record<string, number>>({});
  const [htmlCounts, setHtmlCounts] = useState<Record<string, number>>({});
  const [videoCounts, setVideoCounts] = useState<Record<string, number>>({});
  /** L48-G §2 : type de contenu d'une démo de la liste. */
  const typeOf = (d: Demo): ContentType =>
    contentType(d, {
      total: stepCounts[d.id] ?? 0,
      html: htmlCounts[d.id] ?? 0,
      video: videoCounts[d.id] ?? 0,
    });
  const [ctype, setCtype] = useState<TypeFilter>('all');
  /** DSH-10 : date de la dernière publication, pour le badge « Modifiée ». */
  const [publishedAt, setPublishedAt] = useState<Record<string, string>>({});
  // L48-A §2 : entrée choisie dans l'adresse (?dossier={id}, ?vue=mes-demos, ?vue=archivees)
  const [params, setParams] = useSearchParams();
  const vue = params.get('vue');
  const scope: Scope =
    vue === 'mes-demos' ? 'mine' : vue === 'archivees' ? 'archived' : (params.get('dossier') ?? 'all');
  /** Dossier choisi (« none » : sans dossier), sinon « all ». */
  const folder = scope === 'mine' || scope === 'archived' ? 'all' : scope;
  const setFolder = (s: Scope) => {
    const next = new URLSearchParams(params);
    next.delete('vue');
    next.delete('dossier');
    if (s === 'mine') next.set('vue', 'mes-demos');
    else if (s === 'archived') next.set('vue', 'archivees');
    else if (s !== 'all') next.set('dossier', s);
    setParams(next, { replace: true });
  };
  /** Toutes les entrées hors Archivées excluent les démos archivées. */
  const inScope = (d: Demo, s: Scope = scope) =>
    s === 'archived'
      ? d.status === 'archived'
      : d.status !== 'archived' &&
        (s === 'all' ||
          (s === 'mine' ? d.created_by === user?.id : s === 'none' ? !d.folder_id : d.folder_id === s));
  // L48-A §3 : « Créé par » (tous, moi, ou un membre)
  const [author, setAuthor] = useState<'all' | 'me' | string>('all');
  const [people, setPeople] = useState<Array<{ user_id: string; full_name: string; email: string }>>([]);
  useEffect(() => {
    void listMembers({ p_workspace: ws.id }).then(({ data }) =>
      setPeople((data ?? []) as Array<{ user_id: string; full_name: string; email: string }>),
    );
  }, [ws.id]);
  const byAuthor = (d: Demo) => author === 'all' || d.created_by === (author === 'me' ? user?.id : author);
  // §10 : nombre de démos par membre, dans la vue en cours (dossier ou toutes les démos)
  const inFolder = (demos ?? []).filter((d) => inScope(d));
  const authorCount = (id: string | undefined) => inFolder.filter((d) => d.created_by === id).length;
  const authorAvatar = (id: string | undefined, name: string) => (
    <span className="avatar demos-author__av" aria-hidden="true">
      {initials(name)}
      <AvatarPhoto userId={id} />
    </span>
  );
  const authorEnd = (on: boolean, n: number) => (
    <span className="demos-author__end">
      <span className="demos-author__n">
        <span aria-hidden="true">{n}</span>
        <span className="sr-only">{t('folders.authorCount', { count: n })}</span>
      </span>
      {on && <Check aria-hidden="true" />}
    </span>
  );
  // L48-A §2 : colonne Dossiers au-dessus de 1 024 px ; repli gardé pour la personne
  const wide = useMediaQuery('(min-width: 1024px)');
  // COL-02 (COMP-01 §19) : largeur et repli gardés pour la personne ; repliée par défaut sous 1 280 px
  const col = useColumn(`fd.folders.col.${user?.id ?? ''}`, FOLDERS_BOUNDS, colClosedByDefault(user?.id));
  // MOTION-01 §3 : la colonne bascule d'un coup, le contenu suit par FLIP (200 ms) ; à l'ouverture
  // par le bouton, la colonne entre en fondu (jamais au premier affichage)
  const demosMain = useRef<HTMLDivElement>(null);
  useShiftFlip(demosMain, col.closed ? 'closed' : 'open', {
    clip: () => demosMain.current?.parentElement ?? null,
  });
  const [colOpening, setColOpening] = useState(false);
  const colWasClosed = useRef(col.closed);
  useEffect(() => {
    if (colWasClosed.current === col.closed) return;
    colWasClosed.current = col.closed;
    setColOpening(!col.closed);
  }, [col.closed]);
  const [colDrag, setColDrag] = useState(false);
  const [drawer, setDrawer] = useState(false);
  // Lot 2 : sous 1 024 px, la bascule « Dossiers » est dans la barre mobile et ouvre un tiroir
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setSlot(document.getElementById('topbar-slot')), []);
  const foldersBtn = useRef<HTMLButtonElement>(null);
  const [newFolderParent, setNewFolderParent] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [sort, setSort] = useState<Sort>('updated');
  // DSH-02 : affichage grille / liste, mémorisé dans ce navigateur
  const [view, setView] = useState<'grid' | 'list'>(() => {
    try {
      return localStorage.getItem('fd.demos.view') === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const chooseView = (v: 'grid' | 'list') => {
    setView(v);
    try {
      localStorage.setItem('fd.demos.view', v);
    } catch {
      /* stockage indisponible */
    }
  };
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [toDelete, setToDelete] = useState<Demo | null>(null);
  const [distributing, setDistributing] = useState<string | null>(null);
  const [folderToDelete, setFolderToDelete] = useState<FolderRow | null>(null);
  // L27-09 : accès par dossier (administrateurs ; ouvert à tous les espaces depuis L48-A)
  const [folderAccess, setFolderAccess] = useState<FolderRow | null>(null);
  const [hidden, setHidden] = useState<Record<string, number>>({});
  const [memberCount, setMemberCount] = useState(0);
  const [pendingMove, setPendingMove] = useState<{ demoId: string; folderId: string; n: number } | null>(
    null,
  );
  const [moving, setMoving] = useState<Demo | null>(null);
  // L12-07 : étiquettes des démos (filtre, pastilles, menu de la carte)
  const tagStore = useWorkspaceTags(ws.id);
  // L52 §1 : filtre Étiquettes dans l'adresse (?etiquettes=id1,id2), combiné à ?dossier= et ?vue=
  // État local (la case suit le clic sans attendre la navigation), recopié depuis l'adresse quand elle change
  const urlTags = params.get('etiquettes') ?? '';
  const [tagFilter, setTagState] = useState<string[]>(() => urlTags.split(',').filter(Boolean));
  useEffect(() => setTagState(urlTags.split(',').filter(Boolean)), [urlTags]);
  const setTagFilter = (ids: string[]) => {
    setTagState(ids);
    const next = new URLSearchParams(params);
    if (ids.length) next.set('etiquettes', ids.join(','));
    else next.delete('etiquettes');
    setParams(next, { replace: true });
  };
  const [tagMode, setTagMode] = useState<'any' | 'all'>('any');
  const [tagging, setTagging] = useState<Demo | null>(null);
  const { error, run } = useAction();
  const editable = can('demo.edit');
  const [kpis, setKpis] = useState<{ cur: Kpis; prev: Kpis | null } | null>(null);

  const load = useCallback(async () => {
    // L32 : une seule lecture (dashboard_home) pour la liste, les dossiers, les indicateurs et les cartes
    let h;
    try {
      h = await loadHome({ id: ws.id });
    } catch {
      setLoadError(true);
      return;
    }
    setLoadError(false);
    onb.provide(h.onboarding);
    setMemberCount(h.memberCount);
    setLockedIds(new Set(h.locked));
    // Liste et indicateurs affichés ensemble (aucun saut de mise en page au chargement)
    setFolders(h.folders);
    setHidden(h.hidden);
    setStats(Object.fromEntries(h.overview.map((r) => [r.demo_id, r])));
    setStepCounts(h.stepCounts);
    setHtmlCounts(h.htmlCounts);
    setVideoCounts(h.videoCounts ?? {});
    setPublishedAt(h.publishedAt);
    // L48-G §4 : Démos sans les Sandbox ; Sandbox seulement les Sandbox
    const list = h.demos.filter((d) => (d.kind === 'sandbox') === sandbox);
    setDemos(list);
    if (sandbox && list.length)
      void htmlStepsOf(list.map((d) => d.id)).then(async ({ data }) => {
        // Calcul du plan chargé à la demande (page Sandbox seulement)
        const { deadLinks } = await import('../editor/html/sandboxGraph');
        const by = new Map<string, StepRow[]>();
        for (const r of (data ?? []) as unknown as StepRow[])
          by.set(r.demo_id, [...(by.get(r.demo_id) ?? []), r]);
        setDeadCounts(
          Object.fromEntries(list.map((d) => [d.id, deadLinks(by.get(d.id) ?? [], d.sandbox).dead.length])),
        );
      });
    if (h.kpis.cur) setKpis({ cur: h.kpis.cur, prev: h.kpis.prev });
    else {
      // Repli sur la somme de workspace_overview si workspace_kpis manque
      const sum = (k: keyof Kpis) => h.overview.reduce((acc, r) => acc + Number(r[k] ?? 0), 0);
      setKpis({
        cur: {
          views: sum('views'),
          visitors: sum('visitors'),
          completions: sum('completions'),
          leads: sum('leads'),
        },
        prev: null,
      });
    }
    // Couvertures : URL signées après l'affichage de la liste
    const first = Object.entries(h.covers);
    if (first.length) {
      const signed = await signedCaptureUrls(first.map(([, path]) => path));
      const byPath = new Map((signed.data ?? []).map((x) => [x.path, x.signedUrl]));
      setCovers(Object.fromEntries(first.map(([demoId, path]) => [demoId, byPath.get(path) ?? ''])));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onb.provide est stable (useCallback)
  }, [ws.id]);

  useEffect(() => {
    setDemos(null);
    void load();
  }, [load]);
  const sk = useSkeleton(!demos || !onb.ready);
  // ONB-01 : panneau de prise en main à droite, ouvert ou fermé selon le dernier choix de la personne
  const onbAdmin = ws.role === 'owner' || ws.role === 'admin';
  const onbProgress = onboardingProgress(onb.state, onbAdmin, can('demo.edit'));
  // Espace tout neuf (aucune étape faite) : ouvert à la première visite du propriétaire ou d'un admin
  const [onbOpen, setOnbOpen, onbResumed] = useOnboardingOpen(ws.id, onbAdmin && onbProgress?.n === 0);
  const closeOnb = useCallback(() => setOnbOpen(false), [setOnbOpen]);
  useMainBusy((!demos || !onb.ready || sk.phase !== 'content') && !loadError);
  const retry = () => {
    setLoadError(false);
    setDemos(null);
    void load();
  };

  const visible = useMemo(() => {
    const matchTags = (demoId: string) => {
      const own = new Set(tagStore.links.filter((l) => l.demo_id === demoId).map((l) => l.tag_id));
      return tagMode === 'all' ? tagFilter.every((x) => own.has(x)) : tagFilter.some((x) => own.has(x));
    };
    const needle = q.trim().toLowerCase();
    const list = (demos ?? []).filter(
      (d) =>
        inScope(d) &&
        byAuthor(d) &&
        (status === 'all' || d.status === status) &&
        (ctype === 'all' || typeOf(d) === ctype) &&
        (!needle || d.title.toLowerCase().includes(needle)) &&
        (tagFilter.length === 0 || matchTags(d.id)),
    );
    if (sort === 'title') return [...list].sort((a, b) => a.title.localeCompare(b.title, i18n.language));
    if (sort === 'created') return [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
    if (sort === 'views')
      return [...list].sort((a, b) => (stats[b.id]?.views ?? 0) - (stats[a.id]?.views ?? 0));
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- inScope et byAuthor suivent scope, author, user
  }, [
    demos,
    scope,
    author,
    user,
    status,
    ctype,
    htmlCounts,
    videoCounts,
    stepCounts,
    q,
    sort,
    stats,
    i18n.language,
    tagFilter,
    tagMode,
    tagStore.links,
  ]);

  const [newOpen, setNewOpen] = useState(false);
  // Images déposées sur la page (voile plein contenu), passées à « Nouvelle démo »
  const [droppedFiles, setDroppedFiles] = useState<File[]>([]);
  const [fileOver, setFileOver] = useState(false);
  const fileDepth = useRef(0);
  const canDropFiles = (e: DragEvent) =>
    editable && !sandbox && !newOpen && [...e.dataTransfer.types].includes('Files');
  const [generating, setGenerating] = useState<{ folder: string | null } | null>(null);
  // L26-04 : bibliothèque de modèles (dossier choisi dans « Nouvelle démo »)
  const [tplFolder, setTplFolder] = useState<string | null | undefined>(undefined);
  // REV-04 : « Démarrer » de l'onboarding arrive ici avec ?new=1 et ouvre « Nouvelle démo » ; ONB-02 §2 :
  // « Partir d'un modèle » arrive avec ?new=modeles et ouvre directement les modèles
  useEffect(() => {
    const v = params.get('new');
    if (v !== '1' && v !== 'modeles') return;
    if (v === 'modeles') setTplFolder(null);
    else setNewOpen(true);
    const next = new URLSearchParams(params);
    next.delete('new');
    setParams(next, { replace: true });
  }, [params, setParams]);
  const newMounted = useMountedOnce(newOpen);
  const tplMounted = useMountedOnce(tplFolder !== undefined);
  // L33 : code des boîtes « Nouvelle démo » et « Modèles » demandé une fois la page affichée
  useEffect(() => {
    const id = window.setTimeout(() => {
      void newDemoChunk();
      void templatesChunk();
    }, 2000);
    return () => window.clearTimeout(id);
  }, []);
  // Audit clavier n° 4 : élément qui a lancé « Nouvelle démo » ; « Générer avec l'IA » ferme cette fenêtre, Échap
  // dans « Générer » rend donc le focus ici (le bouton « Générer avec l'IA » n'existe plus)
  const flowOpener = useRef<HTMLElement | null>(null);
  const openNew = () => {
    flowOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setNewOpen(true);
  };
  // NAV-03 : ⌘K (ou Ctrl K) place le focus dans la recherche du PageHeader
  const searchRef = useRef<HTMLInputElement>(null);
  /** Sous 768 px, la recherche est un bouton d'icône qui ouvre le champ à la place du titre. */
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  const anyPublished = (demos ?? []).some((d) => d.status === 'published');

  async function moveDemo(demoId: string, target: string, undo = true) {
    const before = demos?.find((d) => d.id === demoId)?.folder_id ?? '';
    await run(async () => {
      check(await updateDemo(demoId, { folder_id: target || null }));
      await load();
      // L48-A §2 : « Annuler » remet la démo dans son dossier d'origine
      toast(
        t('toast.moved', { folder: folders.find((f) => f.id === target)?.name ?? t('demos.noFolder') }),
        undo
          ? { label: t('common.undo'), onClick: () => void moveDemo(demoId, before, false), durationMs: 8000 }
          : undefined,
      );
    });
  }
  /** Dépôt (glisser ou menu) : confirmation avant un dossier restreint (L27-09). */
  const requestMove = (demoId: string, target: string) => {
    if (demos?.find((d) => d.id === demoId)?.folder_id === (target || null)) return;
    if (target && (hidden[target] ?? 0) > 0) {
      setPendingMove({ demoId, folderId: target, n: hidden[target]! });
      return;
    }
    void moveDemo(demoId, target);
  };

  /** REV-06 : une démo à partir d'images (une étape par image), depuis « Nouvelle démo » ou la tuile. */
  async function importImages(files: File[], folderId: string | null) {
    const id = await run(async () =>
      createDemoFromImages({
        workspaceId: ws.id,
        userId: user!.id,
        folderId,
        title: t('demos.untitled'),
        files,
      }),
    );
    if (!id) return;
    setNewOpen(false);
    toast(t('editor.importWarnMany', { count: files.length }), undefined, { tone: 'warning' });
    // L38-8 : l'éditeur s'ouvre en mode guidé (outil Hotspot et aide)
    navigate(`/demos/${id}/edit?guide=1`);
  }

  async function createDemo(folderId: string | null = folder !== 'all' && folder !== 'none' ? folder : null) {
    const d = await run(async () =>
      check(
        await insertDemo({
          workspace_id: ws.id,
          title: t('demos.untitled'),
          created_by: user!.id,
          folder_id: folderId,
        }),
      ),
    );
    if (d) navigate(`/demos/${d.id}/edit`);
  }

  async function saveFolder(e?: FormEvent) {
    e?.preventDefault();
    const name = (renaming ? renaming.name : (newFolder ?? '')).trim().slice(0, 80);
    if (!name) return;
    await run(async () => {
      if (renaming) check(await updateFolder(renaming.id, { name }));
      else check(await insertFolder({ workspace_id: ws.id, name, parent_id: newFolderParent }));
      toast(renaming ? t('toast.folderRenamed') : t('toast.folderCreated', { name }));
      setRenaming(null);
      setNewFolder(null);
      await load();
    });
  }

  const scopeName =
    scope === 'all'
      ? null
      : scope === 'mine'
        ? t(sandbox ? 'sandboxPage.mine' : 'folders.mine')
        : scope === 'archived'
          ? t('folders.archived')
          : scope === 'none'
            ? t('demos.noFolder')
            : (folders.find((f) => f.id === scope)?.name ?? null);
  // L32 : squelette (même géométrie que la page), erreur et délais (docs/ux/specs/l32-squelettes.md)
  function pageHead(loading: boolean) {
    const root = sandbox ? t('sandboxPage.title') : t('demos.title');
    const searchLabel = t(sandbox ? 'sandboxPage.search' : 'demos.search');
    const dir = folders.find((f) => f.id === scope) ?? null;
    // L48-B : espace sans démo, une seule action au centre ; ni recherche ni « Nouvelle démo » dans l'en-tête
    const noDemos = !!demos && demos.length === 0;
    const accessHint = (f: FolderRow) =>
      f.restricted
        ? t('folderAccess.visibleBy', { count: memberCount - (hidden[f.id] ?? 0) })
        : t('folders.visibleAll');
    return (
      <PageHeader
        // Même clé au chargement et une fois le contenu là : l'en-tête et « Nouvelle démo » ne sont pas remontés, et
        // une fenêtre ouverte pendant le chargement rend bien le focus à son bouton (dettes.md, 08/12)
        key="demos-head"
        title={scopeName ?? root}
        /* NAV-03 : fil d'Ariane « Démos › {entrée} » ; le lien sans paramètre revient à toutes les démos */
        crumbs={scopeName ? [{ label: root, to: sandbox ? '/sandbox' : '/' }] : []}
        mobileBack={
          scopeName
            ? { to: sandbox ? '/sandbox' : '/', ariaLabel: t('folders.backTo', { page: root }) }
            : undefined
        }
        labels={{ breadcrumb: t('folders.breadcrumb'), moreActions: t('nav.moreActions') }}
        as={CrumbLink}
        tools={<LazyNotificationBell />}
        actions={
          <>
            {!scopeName && !noDemos && (
              <button
                type="button"
                className="fd-btn fd-btn--ghost fd-btn--icon ph-search-btn"
                aria-label={searchLabel}
                aria-expanded={searchOpen}
                onClick={() => {
                  setSearchOpen(true);
                  // Le champ apparaît au rendu suivant : le focus y va dès qu'il est affiché
                  requestAnimationFrame(() => searchRef.current?.focus());
                }}
              >
                <Search aria-hidden="true" />
              </button>
            )}
            {!scopeName && !noDemos && (
              <label className={`ph-search${searchOpen || q ? ' is-open' : ''}`}>
                <span className="sr-only">{searchLabel}</span>
                <Search size={16} aria-hidden="true" />
                <input
                  ref={searchRef}
                  type="search"
                  placeholder={searchLabel}
                  aria-keyshortcuts="Control+K Meta+K"
                  value={q}
                  aria-disabled={loading || undefined}
                  readOnly={loading}
                  onChange={(e) => setQ(e.target.value)}
                  onBlur={() => setSearchOpen(false)}
                />
                <kbd aria-hidden="true">{IS_MAC ? '⌘K' : 'Ctrl K'}</kbd>
              </label>
            )}
            {dir && can('workspace.settings') && (
              <span id="folder-access-hint" className="sr-only">
                {accessHint(dir)}
              </span>
            )}
            {dir && can('workspace.settings') && (
              <Button
                className="ph-wide"
                icon={<Lock />}
                /* PAGE-01 : qui voit le dossier est dit par l'infobulle du bouton, plus dans le contenu */
                data-tip={accessHint(dir)}
                aria-describedby="folder-access-hint"
                onClick={() => setFolderAccess(dir)}
              >
                {t('folders.access')}
              </Button>
            )}
            {dir && editable && (
              <Menu
                label={t('folders.actions', { name: dir.name })}
                align="end"
                items={[
                  {
                    label: t('demos.rename'),
                    icon: <Pencil />,
                    onSelect: () => setRenaming({ id: dir.id, name: dir.name }),
                  },
                  ...(can('workspace.settings')
                    ? [
                        {
                          label: t('folderAccess.menu'),
                          icon: <Lock />,
                          onSelect: () => setFolderAccess(dir),
                        },
                      ]
                    : []),
                  'separator',
                  {
                    label: t('demos.deleteFolderShort'),
                    icon: <Trash2 />,
                    danger: true,
                    onSelect: () => setFolderToDelete(dir),
                  },
                ]}
              />
            )}
            {/* ONB-01 : point d'entrée de la prise en main (page Démos, toutes les démos) */}
            {!sandbox && !scopeName && !loading && (
              <OnboardingButton onb={onb} open={onbOpen} onToggle={() => setOnbOpen(!onbOpen)} />
            )}
            {/* §10 : tant que l'extension publiée n'a pas été détectée, un bouton secondaire mène à la
                page Extension ; « Nouvelle démo » reste le seul primaire */}
            {/* EXT-CARD-01 (recette 32b06e12) : pas de bouton tant que la ligne de la barre invite déjà à installer */}
            {!sandbox &&
              !extCardShown &&
              offerInstall({ storeUrl: EXTENSION_URL, seenAt: profile?.extension_seen_at, editable }) && (
                <Link className="fd-btn demos-ext" to="/extension" aria-label={t('demos.installExtension')}>
                  <Puzzle aria-hidden="true" />
                  <span className="ph-wide">{t('demos.installExtension')}</span>
                </Link>
              )}
            {/* EMPTY-01 : l'action de création est toujours dans l'en-tête, même liste vide (jamais répétée
                dans l'état vide) */}
            {editable && (
              <Button
                variant="primary"
                icon={<Plus />}
                /* Sous 768 px le libellé visible est court ; le nom accessible reste complet */
                aria-label={sandbox ? t('sandboxPage.new') : t('demos.new')}
                onClick={openNew}
              >
                <span className="ph-wide">{sandbox ? t('sandboxPage.new') : t('demos.new')}</span>
                <span className="ph-narrow">{t(sandbox ? 'sandboxPage.newShort' : 'demos.newShort')}</span>
              </Button>
            )}
          </>
        }
      />
    );
  }
  /** Cadre de la page : PageHeader sur toute la largeur, contenu sur 1 200 px au plus. */
  const frame = (body: ReactNode) => (
    <div className="demos-layout" data-gap-exempt="">
      {/* Même clé que la zone principale chargée : React la garde d'un rendu à l'autre */}
      <div key="demos-main" className="demos-main">
        {pageHead(true)}
        <div className="stack page-wide demos-wrap">{body}</div>
      </div>
    </div>
  );
  if (loadError || (sk.timedOut && !demos))
    return frame(<LoadError title={t('loading.demosError')} body={t('loading.errorBody')} onRetry={retry} />);
  if (!demos || !onb.ready || sk.phase !== 'content')
    return frame(
      <>
        <LoadStatus loading busy={t('loading.demos')} done="" longLoad={false} />
        {sk.phase === 'skeleton' && <DemosSkeleton />}
        {sk.slow && <SlowLine onRetry={retry} />}
      </>,
    );

  // ONB-01 : le panneau ne concerne que « Toutes les démos »
  // Tout est fait : le panneau reste proposé tant que l'état terminé l'est (7 jours, ou « Masquer ») ;
  // ensuite il ne revient que par « Reprendre » dans l'aide
  const onbShown =
    onbOpen &&
    !sandbox &&
    scope === 'all' &&
    !!onbProgress &&
    (!onbProgress.complete || onbProgress.finished || onbResumed);

  /** DSH-10 : publiée puis modifiée (changements non publiés). */
  const isModified = (d: Demo) =>
    d.status === 'published' &&
    !!publishedAt[d.id] &&
    new Date(d.updated_at).getTime() - new Date(publishedAt[d.id]!).getTime() > 2000;
  const statusOf = (d: Demo): DemoStatusKey => (isModified(d) ? 'modified' : d.status);
  const toneOf = (d: Demo) => DEMO_STATUS_TONE[statusOf(d)];
  // « Modifiée » : la phrase complète en infobulle et pour les lecteurs d'écran
  const hintOf = (d: Demo) => (statusOf(d) === 'modified' ? t('status.modifiedHint') : undefined);

  async function copyLink(d: Demo) {
    try {
      await navigator.clipboard.writeText(publicDemoUrl(d.id));
      toast(t('toast.linkCopied'));
    } catch {
      /* presse-papiers indisponible : rien à annoncer */
    }
  }
  const duplicate = (d: Demo) =>
    void run(async () => {
      check(await duplicateDemo({ p_demo: d.id }));
      await load();
      toast(t('toast.duplicated'));
    });
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';

  const menuFor = (d: Demo): Array<MenuItem | 'separator'> => [
    { label: t('demos.openEditor'), icon: <Pencil />, onSelect: () => navigate(`/demos/${d.id}/edit`) },
    {
      label: t('present.button'),
      icon: <Presentation />,
      disabled: !stepCounts[d.id],
      hint: stepCounts[d.id] ? undefined : t('menuWhy.noStep'),
      onSelect: () => navigate(`/demos/${d.id}/edit?present=1`),
    },
    {
      label: t('editor.share'),
      icon: <Share2 />,
      onSelect: () => navigate(`/demos/${d.id}/edit?share=lien`),
    },
    // §1 : place de la démo sur la page publique de l'espace (administrateurs)
    ...publicPage.itemFor(d),
    ...(can('demo.edit') && d.status !== 'archived'
      ? [{ label: t('distribute.menu'), icon: <Send />, onSelect: () => setDistributing(d.id) }]
      : []),
    { label: t('nav.analytics'), icon: <BarChart3 />, onSelect: () => navigate(`/demos/${d.id}/analytics`) },
    {
      label: t('demos.copyLink'),
      icon: <Link2 />,
      disabled: d.status !== 'published',
      hint: d.status !== 'published' ? t('menuWhy.unpublished') : undefined,
      onSelect: () => void copyLink(d),
    },
    ...(editable
      ? ([
          'separator',
          {
            label: t('demos.duplicate'),
            icon: <Copy />,
            end: <kbd className="menu-kbd">{mod}+D</kbd>,
            onSelect: () => duplicate(d),
          },
          { label: t('tags.title'), icon: <Tag />, onSelect: () => setTagging(d) },
          { label: t('demos.moveTo'), icon: <FolderInput />, onSelect: () => setMoving(d) },
          // r113 : « Archiver » arrive avec r107 ; d'ici là, l'entrée n'est pas rendue
          ...(SHOW_SOON
            ? [
                {
                  label: t('demos.archive'),
                  icon: <Archive />,
                  disabled: true,
                  end: <span className="soon-text">{t('shell.soon')}</span>,
                  onSelect: () => {},
                },
              ]
            : []),
          'separator',
          { label: t('common.delete'), icon: <Trash2 />, danger: true, onSelect: () => setToDelete(d) },
        ] as Array<MenuItem | 'separator'>)
      : []),
  ];

  // DSH-09 : les compteurs suivent le dossier affiché
  const inView = demos.filter((d) => inScope(d) && byAuthor(d));
  const counts = {
    all: inView.length,
    published: inView.filter((d) => d.status === 'published').length,
    draft: inView.filter((d) => d.status === 'draft').length,
  };
  /** Compteur d'une entrée de la colonne : suit le filtre de statut (sauf Archivées). */
  const colCount = (s: Scope) =>
    demos.filter((d) => inScope(d, s) && (s === 'archived' || status === 'all' || d.status === status))
      .length;
  const demoDrag = (d: Demo) =>
    editable
      ? {
          draggable: true,
          onDragStart: (e: DragEvent) => {
            e.dataTransfer.setData(DEMO_DRAG, d.id);
            e.dataTransfer.effectAllowed = 'move';
          },
        }
      : {};
  const sortLabels: Record<Sort, string> = {
    updated: t('demos.sortUpdated'),
    created: t('demos.sortCreated'),
    title: t('demos.sortTitle'),
    views: t('demos.sortViews'),
  };
  return (
    <div className="demos-layout" data-gap-exempt="">
      {!wide &&
        slot &&
        createPortal(
          <button
            ref={foldersBtn}
            type="button"
            className="fd-btn fd-btn--ghost fd-btn--icon"
            aria-label={t('folders.title')}
            aria-expanded={drawer}
            onClick={() => setDrawer(true)}
          >
            <FolderOpen aria-hidden="true" />
          </button>,
          slot,
        )}
      {!wide && drawer && (
        // T1 (recette UX) : avec le voile, le tiroir est modal ; Tab reste dans le tiroir
        <div
          className="fcol-sheet"
          role="dialog"
          aria-modal="true"
          aria-label={t('folders.title')}
          onKeyDown={(e) => {
            if (e.key !== 'Tab') return;
            const items = [
              ...e.currentTarget.querySelectorAll<HTMLElement>(
                'a[href], button:not(:disabled), [tabindex]:not([tabindex="-1"])',
              ),
            ].filter((x) => x.offsetParent !== null);
            if (!items.length) return;
            const first = items[0]!;
            const last = items[items.length - 1]!;
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          }}
        >
          <FolderColumn
            folders={folders}
            scope={scope}
            count={colCount}
            editable={editable}
            canManageAccess={can('workspace.settings')}
            onSelect={(s) => {
              setFolder(s);
              setDrawer(false);
            }}
            overlay
            onToggle={() => {
              setDrawer(false);
              foldersBtn.current?.focus();
            }}
            onNew={(parent) => {
              setDrawer(false);
              setNewFolderParent(parent);
              setNewFolder('');
            }}
            onRename={(f) => {
              setDrawer(false);
              setRenaming({ id: f.id, name: f.name });
            }}
            onAccess={(f) => {
              setDrawer(false);
              setFolderAccess(f);
            }}
            onDelete={(f) => {
              setDrawer(false);
              setFolderToDelete(f);
            }}
            onDropDemo={requestMove}
            sandbox={sandbox}
          />
        </div>
      )}
      {wide && (
        <div
          className={`fcol-slot${col.closed ? ' is-closed' : ''}${colDrag ? ' is-drag' : ''}${colOpening ? ' is-opening' : ''}`}
          onAnimationEnd={colOpening ? () => setColOpening(false) : undefined}
          style={{ '--fcol-w': `${col.width}px` } as CSSProperties}
        >
          <div className="fcol-clip">
            <FolderColumn
              id="fcol-dossiers"
              folders={folders}
              scope={scope}
              count={colCount}
              editable={editable}
              canManageAccess={can('workspace.settings')}
              onSelect={setFolder}
              onToggle={() => col.setClosed(true)}
              onNew={(parent) => {
                setNewFolderParent(parent);
                setNewFolder('');
              }}
              onRename={(f) => setRenaming({ id: f.id, name: f.name })}
              onAccess={setFolderAccess}
              onDelete={setFolderToDelete}
              onDropDemo={requestMove}
              sandbox={sandbox}
            />
          </div>
          <ColumnGrip
            controls="fcol-dossiers"
            width={col.width}
            closed={col.closed}
            bounds={FOLDERS_BOUNDS}
            labels={{
              collapse: t('folders.collapseColumn'),
              expand: t('folders.expandColumn'),
              width: t('folders.width'),
            }}
            onWidth={col.setWidth}
            onClosed={col.setClosed}
            onDragging={setColDrag}
          />
        </div>
      )}
      <div
        key="demos-main"
        ref={demosMain}
        className={`demos-main${onbShown ? ' demos-main--onb' : ''}${fileOver ? ' is-file-over' : ''}`}
        // MEDIA-01 §18.3 : pas de zone visible ; des images glissées sur la page affichent un voile
        onDragEnter={(e) => {
          if (!canDropFiles(e)) return;
          e.preventDefault();
          fileDepth.current++;
          setFileOver(true);
        }}
        onDragOver={(e) => {
          if (!canDropFiles(e)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }}
        onDragLeave={() => {
          if (!fileOver) return;
          fileDepth.current = Math.max(0, fileDepth.current - 1);
          if (fileDepth.current === 0) setFileOver(false);
        }}
        onDrop={(e) => {
          if (!canDropFiles(e)) return;
          e.preventDefault();
          fileDepth.current = 0;
          setFileOver(false);
          const files = [...e.dataTransfer.files];
          if (!files.length) return;
          // La fenêtre « Nouvelle démo » s'ouvre déjà remplie
          setDroppedFiles(files);
          setNewOpen(true);
        }}
      >
        {fileOver && (
          <div className="demos-drop" aria-hidden="true">
            <Upload />
            {t('demos.dropToCreate')}
          </div>
        )}
        {pageHead(false)}
        <div className="demos-row">
          <div className={`stack page-wide demos-wrap${scopeName ? ' demos-wrap--scoped' : ''}`}>
            <Suspense fallback={null}>
              {distributing && (
                <DistributeDialog demoId={distributing} onClose={() => setDistributing(null)} />
              )}
            </Suspense>
            <LoadStatus loading={false} longLoad={sk.longLoad} busy="" done={t('loading.demosDone')} />
            {error && <Alert kind="error">{error}</Alert>}

            <section aria-labelledby="demos-list-title" className="demos-section">
              {/* PAGE-01 (COMP-01 §16) : le contenu ne répète pas le titre de la page ; le titre de la liste reste
                pour les lecteurs d'écran, le nombre est dans le segmenté (« Toutes · 4 ») */}
              <h2 id="demos-list-title" className="sr-only">
                {scopeName
                  ? t('demos.resultCount', { count: visible.length })
                  : sandbox
                    ? t('sandboxPage.all')
                    : t('demos.allDemos')}
              </h2>
              {/* L40 : Statut, Dossier, Étiquettes et Réinitialiser à gauche ; tri et affichage à droite */}
              {/* L48-B §4 : pas de barre de liste tant qu'il n'y a aucune démo */}
              {demos.length > 0 && (
                <ListToolbar
                  className="list-toolbar--cq"
                  activeCount={
                    (status !== 'all' ? 1 : 0) +
                    (ctype !== 'all' ? 1 : 0) +
                    (author !== 'all' ? 1 : 0) +
                    (tagFilter.length ? 1 : 0)
                  }
                  onReset={() => {
                    setStatus('all');
                    setCtype('all');
                    setAuthor('all');
                    setTagFilter([]);
                  }}
                  status={t('demos.resultCount', { count: visible.length })}
                  lead={
                    <>
                      <div className="fd-segmented" role="group" aria-label={t('demos.status')}>
                        {(['all', 'published', 'draft'] as StatusFilter[]).map((k) => (
                          <button
                            key={k}
                            type="button"
                            aria-pressed={status === k}
                            onClick={() => setStatus(k)}
                          >
                            {t(`demos.filter_${k}`)} · {counts[k]}
                          </button>
                        ))}
                      </div>
                    </>
                  }
                  filters={
                    <>
                      {/* L48-G §4 : Type (pas sur la page Sandbox), en menu : la barre reste sur une ligne */}
                      {!sandbox && (
                        <FilterMenu
                          icon={<Shapes />}
                          compact
                          label={t('ctype.filter')}
                          value={ctype === 'all' ? t('ctype.all') : t(`ctype.short.${ctype}`)}
                          active={ctype !== 'all'}
                          items={(['all', 'captures', 'html', 'video'] as TypeFilter[]).map((k) => ({
                            label: k === 'all' ? t('ctype.all') : t(`ctype.short.${k}`),
                            // CHOIX-01 : coche à droite, aucune colonne vide à gauche
                            radio: true,
                            current: ctype === k,
                            end: endCheck(ctype === k),
                            onSelect: () => setCtype(k),
                          }))}
                        />
                      )}
                      <FilterMenu
                        icon={<Users />}
                        label={t('folders.author')}
                        value={
                          author === 'all'
                            ? t('toolbar.all')
                            : author === 'me'
                              ? t('folders.me')
                              : (people.find((p) => p.user_id === author)?.full_name ?? t('toolbar.all'))
                        }
                        active={author !== 'all'}
                        /* §10 : recherche de membres, avatar (photo ou initiales) et nombre de démos ;
                           « Moi » en premier */
                        search={{ label: t('folders.authorSearch'), empty: t('folders.authorNone'), keep: 2 }}
                        items={[
                          {
                            label: t('toolbar.all'),
                            icon: <Users />,
                            radio: true,
                            current: author === 'all',
                            end: authorEnd(author === 'all', inFolder.length),
                            onSelect: () => setAuthor('all'),
                          },
                          {
                            label: t('folders.me'),
                            icon: authorAvatar(user?.id, profile?.full_name || user?.email || ''),
                            radio: true,
                            current: author === 'me',
                            end: authorEnd(author === 'me', authorCount(user?.id)),
                            onSelect: () => setAuthor('me'),
                          },
                          ...(people.some((p) => p.user_id !== user?.id) ? (['separator'] as const) : []),
                          ...people
                            .filter((p) => p.user_id !== user?.id)
                            .sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email))
                            .map((p) => ({
                              label: p.full_name || p.email,
                              icon: authorAvatar(p.user_id, p.full_name || p.email),
                              radio: true,
                              current: author === p.user_id,
                              end: authorEnd(author === p.user_id, authorCount(p.user_id)),
                              onSelect: () => setAuthor(p.user_id),
                            })),
                        ]}
                      />
                      <TagFilter
                        store={tagStore}
                        selected={tagFilter}
                        setSelected={setTagFilter}
                        mode={tagMode}
                        setMode={setTagMode}
                        manage={editable}
                      />
                    </>
                  }
                  end={
                    <>
                      <FilterMenu
                        sort
                        align="end"
                        icon={<ArrowUpDown />}
                        label={t('demos.sortLabel')}
                        value={sortLabels[sort]}
                        items={(Object.keys(sortLabels) as Sort[]).map((k) => ({
                          label: sortLabels[k],
                          radio: true,
                          current: sort === k,
                          end: endCheck(sort === k),
                          onSelect: () => setSort(k),
                        }))}
                      />
                      <div
                        className="fd-segmented fd-segmented--icons"
                        role="radiogroup"
                        aria-label={t('demos.view')}
                      >
                        <button
                          type="button"
                          role="radio"
                          aria-checked={view === 'grid'}
                          aria-label={t('demos.viewGrid')}
                          title={t('demos.viewGrid')}
                          onClick={() => chooseView('grid')}
                        >
                          <LayoutGrid aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={view === 'list'}
                          aria-label={t('demos.viewList')}
                          title={t('demos.viewList')}
                          onClick={() => chooseView('list')}
                        >
                          <List aria-hidden="true" />
                        </button>
                      </div>
                    </>
                  }
                />
              )}

              {/* PAGE-01 : la barre de filtres est la première ligne, les indicateurs viennent ensuite */}
              {/* L48-B §4 : indicateurs masqués tant qu'aucune démo n'est publiée */}
              {kpis && anyPublished && !sandbox && scope === 'all' && (
                <nav className="kpi-short" aria-label={t('kpi.shortcuts')}>
                  {(
                    [
                      [
                        'views',
                        t('kpi.views'),
                        formatNumber(kpis.cur.views),
                        countTrend(kpis.cur.views, kpis.prev?.views ?? 0),
                      ],
                      [
                        'visitors',
                        t('kpi.visitorsUnique'),
                        formatNumber(kpis.cur.visitors),
                        countTrend(kpis.cur.visitors, kpis.prev?.visitors ?? 0),
                      ],
                      [
                        'completion',
                        t('kpi.completion'),
                        `${Math.round(completionRate(kpis.cur.visitors, kpis.cur.completions) * 100)}\u00a0%`,
                        rateTrend(
                          completionRate(kpis.cur.visitors, kpis.cur.completions),
                          kpis.prev ? completionRate(kpis.prev.visitors, kpis.prev.completions) : 0,
                          kpis.prev?.visitors ?? 0,
                        ),
                      ],
                      [
                        'leads',
                        t('kpi.leads'),
                        formatNumber(kpis.cur.leads),
                        countTrend(kpis.cur.leads, kpis.prev?.leads ?? 0),
                      ],
                    ] as const
                  ).map(([k, label, value, trend]) => (
                    // Indicateur : écarts internes de 4 px (maquette du lot 2)
                    <Link key={k} className="kpi-sc" to={`/analytics?indicateur=${k}`} data-gap-exempt="">
                      <span className="kpi-tab__l">{label}</span>
                      <span className="kpi-tab__v">{value}</span>
                      {kpis.prev ? (
                        <TrendBadge trend={trend} days={30} />
                      ) : (
                        <span className="kpi-trend">{'\u00a0'}</span>
                      )}
                      <span className="kpi-sc__go" aria-hidden="true">
                        <span className="kpi-sc__go-t">{t('kpi.analytics')}</span>
                        <ArrowRight />
                      </span>
                      <span className="sr-only">{t('kpi.seeAnalytics')}</span>
                    </Link>
                  ))}
                </nav>
              )}

              {demos.length === 0 && sandbox ? (
                // EMPTY-01 : l'action « Nouveau Sandbox » est dans l'en-tête, jamais répétée ici
                <EmptyState
                  preview={<SandboxPreview />}
                  title={t('sandboxPage.emptyTitle')}
                  body={t('sandboxPage.emptyBody')}
                />
              ) : demos.length === 0 ? (
                // EMPTY-01 : aperçu du résultat ; « Nouvelle démo » reste dans l'en-tête ; « Voir un exemple »
                // ouvre la démo d'exemple fictive (Acme CRM) dans le lecteur, sans statistiques
                <EmptyState
                  preview={<DemosPreview />}
                  title={editable ? t('demos.empty.title') : t('demos.empty.titleViewer')}
                  body={editable ? t('demos.empty.body') : t('demos.empty.bodyViewer')}
                  action={
                    <Button variant="default" icon={<Play />} onClick={() => setExample(true)}>
                      {t('demos.empty.example')}
                    </Button>
                  }
                />
              ) : visible.length === 0 && inView.length === 0 && scope === 'archived' ? (
                <EmptyState
                  icon={<Archive />}
                  title={t('demos.empty.archivedTitle')}
                  body={t('demos.empty.archivedBody')}
                />
              ) : visible.length === 0 && inView.length === 0 && folder !== 'all' ? (
                // EMPTY-01 : « Nouvelle démo » de l'en-tête crée déjà dans le dossier ouvert
                <EmptyState
                  preview={<FolderPreview />}
                  title={t('demos.empty.folderTitle')}
                  body={t('demos.empty.folderBody', { folder: scopeName ?? '' })}
                />
              ) : visible.length === 0 ? (
                <NoMatch
                  what="demo"
                  query={q}
                  filters={
                    (status !== 'all' ? 1 : 0) +
                    (ctype !== 'all' ? 1 : 0) +
                    (author !== 'all' ? 1 : 0) +
                    (tagFilter.length ? 1 : 0) +
                    (scope !== 'all' && !wide ? 1 : 0)
                  }
                  onReset={() => {
                    setQ('');
                    setStatus('all');
                    setCtype('all');
                    setAuthor('all');
                    setTagFilter([]);
                  }}
                />
              ) : view === 'list' ? (
                <div className="fd-card demo-table-wrap">
                  <table className="demo-table">
                    <caption className="sr-only">{t('demos.listCaption')}</caption>
                    <thead>
                      <tr>
                        <th scope="col">{t('demos.colName')}</th>
                        {!sandbox && (
                          <th scope="col" className="dt-md">
                            {t('ctype.col')}
                          </th>
                        )}
                        <th scope="col" className="dt-md">
                          {t('demos.colStatus')}
                        </th>
                        {/* Décision UX du 22/11 : Dossier et Complétion masquées sous 1 280 px */}
                        <th scope="col" className="dt-xl">
                          {t('demos.colFolder')}
                        </th>
                        <th scope="col">{t('tags.title')}</th>
                        <th scope="col" className="r dt-md">
                          {t('demos.colViews')}
                        </th>
                        <th scope="col" className="r dt-xl">
                          {t('demos.colCompletion')}
                        </th>
                        <th scope="col">{t('demos.colUpdated')}</th>
                        <th scope="col">
                          <span className="sr-only">{t('demos.colActions')}</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visible.map((d) => {
                        const s = stats[d.id];
                        const rate = s ? Math.round(completionRate(s.visitors, s.completions) * 100) : 0;
                        return (
                          <tr key={d.id} {...demoDrag(d)}>
                            <td>
                              <span className="dt-name">
                                <span className="dt-thumb" aria-hidden="true">
                                  {covers[d.id] ? <img src={covers[d.id]} alt="" loading="lazy" /> : null}
                                </span>
                                <Link to={`/demos/${d.id}/edit`}>{d.title}</Link>
                              </span>
                            </td>
                            {!sandbox && (
                              <td className="dt-md">
                                <TypeBadge type={typeOf(d)} tone />
                              </td>
                            )}
                            <td className="dt-md">
                              <span className="dt-status">
                                <StatusBadge tone={toneOf(d)} title={hintOf(d)} aria-description={hintOf(d)}>
                                  {t(`status.${statusOf(d)}`)}
                                </StatusBadge>
                                {lockedIds.has(d.id) && (
                                  <StatusBadge tone="attention" title={t('rules.accessToFixHelp')}>
                                    {t('rules.accessToFix')}
                                  </StatusBadge>
                                )}
                              </span>
                            </td>
                            <td className="fd-muted dt-xl">
                              {folders.find((f) => f.id === d.folder_id)?.name ?? '—'}
                            </td>
                            <td>
                              <CardTags demo={d} store={tagStore} editable={editable} list />
                            </td>
                            <td className="r num dt-md">{formatNumber(s?.views ?? 0)}</td>
                            <td className="r nowrap dt-xl">
                              <span className="dt-rate">
                                <span className="dt-bar" aria-hidden="true">
                                  <span style={{ width: `${rate}%` }} />
                                </span>
                                <span className="num">{`${rate}\u00a0%`}</span>
                              </span>
                            </td>
                            <td className="fd-muted nowrap">
                              <time dateTime={d.updated_at} title={formatDateTime(d.updated_at)}>
                                {formatRelativeShort(d.updated_at)}
                              </time>
                            </td>
                            <td className="r">
                              <Menu wide label={t('demos.actions', { title: d.title })} items={menuFor(d)} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <ul className="demo-grid">
                  {visible.map((d) => {
                    const s = stats[d.id];
                    return (
                      <li
                        key={d.id}
                        {...demoDrag(d)}
                        className="fd-card demo-card"
                        onKeyDown={(e) => {
                          // DSH-05 : ⌘D / Ctrl+D duplique la démo dont la carte a le focus
                          if (editable && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
                            e.preventDefault();
                            duplicate(d);
                          }
                        }}
                      >
                        {!sandbox && <TypeBadge type={typeOf(d)} cover tone />}
                        <div
                          className={`demo-cover${covers[d.id] ? ' fd-player-scope' : ''}`}
                          aria-hidden="true"
                        >
                          {covers[d.id] ? (
                            <img src={covers[d.id]} alt="" loading="lazy" />
                          ) : (
                            <span className="demo-cover-empty">
                              <span className="fake fd-player-scope" />
                              <span className="dot" style={dotPosition(d.id)} />
                            </span>
                          )}
                        </div>
                        <div className="demo-body">
                          <div className="demo-head">
                            <h3>
                              {/* Lien étendu : toute la carte est cliquable */}
                              <Link className="demo-link" to={`/demos/${d.id}/edit`}>
                                {d.title}
                              </Link>
                            </h3>
                            <Menu wide label={t('demos.actions', { title: d.title })} items={menuFor(d)} />
                          </div>
                          <div className="demo-meta">
                            <StatusBadge tone={toneOf(d)} title={hintOf(d)} aria-description={hintOf(d)}>
                              {t(`status.${statusOf(d)}`)}
                            </StatusBadge>
                            {lockedIds.has(d.id) && (
                              <StatusBadge tone="attention" title={t('rules.accessToFixHelp')}>
                                {t('rules.accessToFix')}
                              </StatusBadge>
                            )}
                            <span>
                              {/* L48-G §4 : un Sandbox dit toujours son nombre de pages */}
                              {sandbox && <>{t('sandboxPage.pages', { count: stepCounts[d.id] ?? 0 })} · </>}
                              {sandbox && (deadCounts[d.id] ?? 0) > 0 && (
                                <>
                                  <span className="sb-dead-count">
                                    {t('sandboxPage.deadLinks', { count: deadCounts[d.id] })}
                                  </span>{' '}
                                  ·{' '}
                                </>
                              )}
                              {d.status === 'published' ? (
                                <>
                                  {t('demos.views', { count: s?.views ?? 0, n: formatNumber(s?.views ?? 0) })}{' '}
                                  ·{' '}
                                  {t('demos.leads', { count: s?.leads ?? 0, n: formatNumber(s?.leads ?? 0) })}{' '}
                                  ·{' '}
                                </>
                              ) : (
                                !sandbox && <>{t('demos.steps', { count: stepCounts[d.id] ?? 0 })} · </>
                              )}
                              <time dateTime={d.updated_at} title={formatDateTime(d.updated_at)}>
                                {formatRelativeShort(d.updated_at)}
                              </time>
                            </span>
                          </div>
                          <CardTags demo={d} store={tagStore} editable={editable} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {tagging && <TagsDialog demo={tagging} store={tagStore} onClose={() => setTagging(null)} />}
            <Suspense fallback={null}>
              {/* L30-05 : démo générée depuis un plan texte (langue de l'interface) */}
              {generating && (
                <GenerateDialog
                  ws={ws.id}
                  userId={user!.id}
                  folderId={generating.folder}
                  lang={i18n.language.startsWith('en') ? 'en' : 'fr'}
                  onClose={() => {
                    setGenerating(null);
                    requestAnimationFrame(() => {
                      const el = flowOpener.current;
                      const lost = !document.activeElement || document.activeElement === document.body;
                      if (lost && el?.isConnected) el.focus();
                    });
                  }}
                />
              )}
              {newMounted && (
                <NewDemoDialog
                  open={newOpen}
                  folders={folders}
                  defaultFolder={folder !== 'all' && folder !== 'none' ? folder : null}
                  onClose={() => {
                    setNewOpen(false);
                    setDroppedFiles([]);
                  }}
                  initialType={sandbox ? 'sandbox' : undefined}
                  initialFiles={droppedFiles}
                  onEmpty={async (f) => {
                    setNewOpen(false);
                    await createDemo(f);
                  }}
                  onImport={importImages}
                  onVideo={(id) => {
                    setNewOpen(false);
                    toast(t('videoImport.created'));
                    navigate(`/demos/${id}/edit`);
                  }}
                  ws={ws.id}
                  onGenerate={(f) => {
                    setNewOpen(false);
                    setGenerating({ folder: f });
                  }}
                  onTemplate={(f) => {
                    setNewOpen(false);
                    setTplFolder(f);
                  }}
                  onExtension={() => {
                    setNewOpen(false);
                    // §7 : l'extension a sa page (installation, état, conseils)
                    navigate('/extension');
                  }}
                />
              )}
              {tplMounted && (
                <TemplatesDialog
                  open={tplFolder !== undefined}
                  workspaceId={ws.id}
                  folderId={tplFolder ?? null}
                  canManage={can('demo.edit')}
                  onClose={() => setTplFolder(undefined)}
                  onCreated={(id) => {
                    setTplFolder(undefined);
                    toast(t('templates.created'));
                    navigate(`/demos/${id}/edit`);
                  }}
                />
              )}
            </Suspense>
            <ConfirmDialog
              open={newFolder !== null || renaming !== null}
              title={renaming ? t('demos.renameFolder', { name: '' }).trim() : t('demos.newFolder')}
              body={
                // REV-11 : pas de formulaire imbriqué : Entrée soumet le formulaire de la modale (onConfirm)
                <label className="fd-field">
                  <span className="sr-only">{t('demos.folderName')}</span>
                  <input
                    className="fd-input"
                    autoFocus
                    maxLength={80}
                    placeholder={t('demos.folderName')}
                    value={renaming ? renaming.name : (newFolder ?? '')}
                    onChange={(e) =>
                      renaming
                        ? setRenaming({ ...renaming, name: e.target.value })
                        : setNewFolder(e.target.value)
                    }
                  />
                </label>
              }
              confirmLabel={t('common.save')}
              onClose={() => {
                setNewFolder(null);
                setRenaming(null);
              }}
              onConfirm={() => saveFolder()}
            />
            <ConfirmDialog
              open={!!toDelete}
              title={t('demos.deleteTitle', { title: toDelete?.title ?? '' })}
              body={t('demos.confirmDelete', { title: toDelete?.title ?? '' })}
              confirmLabel={t('demos.deleteDemo')}
              danger
              onClose={() => setToDelete(null)}
              onConfirm={() =>
                run(async () => {
                  const d = toDelete!;
                  if (d.status === 'published') check(await unpublishDemo({ p_demo: d.id }));
                  check(await updateDemo(d.id, { deleted_at: new Date().toISOString() }));
                  await removePublished([`${d.id}/latest.json`]);
                  await load();
                  toast(t('toast.demoDeleted'));
                }).then(() => undefined)
              }
            />
            <ConfirmDialog
              open={!!folderToDelete}
              title={t('demos.deleteFolder', { name: folderToDelete?.name ?? '' })}
              body={t(sandbox ? 'sandboxPage.confirmDeleteFolder' : 'demos.confirmDeleteFolder', {
                name: folderToDelete?.name ?? '',
              })}
              confirmLabel={t('common.delete')}
              danger
              onClose={() => setFolderToDelete(null)}
              onConfirm={() =>
                run(async () => {
                  check(await deleteFolder(folderToDelete!.id));
                  if (folder === folderToDelete!.id) setFolder('all');
                  await load();
                  toast(t('toast.folderDeleted'));
                }).then(() => undefined)
              }
            />
            {folderAccess && (
              <Suspense fallback={null}>
                <FolderAccessDialog
                  folder={folderAccess}
                  onClose={() => setFolderAccess(null)}
                  onSaved={() => {
                    toast(t('folderAccess.saved'));
                    void load();
                  }}
                />
              </Suspense>
            )}
            <ConfirmDialog
              open={!!pendingMove}
              title={t('demos.moveTo')}
              body={pendingMove ? t('folderAccess.moveWarn', { count: pendingMove.n }) : ''}
              confirmLabel={t('folderAccess.moveConfirm')}
              onClose={() => setPendingMove(null)}
              onConfirm={async () => {
                const m = pendingMove!;
                setPendingMove(null);
                await moveDemo(m.demoId, m.folderId);
              }}
            />
            <ConfirmDialog
              open={!!moving}
              title={t('demos.moveTo')}
              body={
                moving && (
                  <Select
                    aria-label={t('demos.moveTo')}
                    defaultValue={moving.folder_id ?? ''}
                    onChange={(e) => {
                      const target = e.target.value;
                      // L27-09 : confirmation avant de déplacer une démo vers un dossier restreint
                      if (target && (hidden[target] ?? 0) > 0) {
                        setPendingMove({ demoId: moving.id, folderId: target, n: hidden[target]! });
                        setMoving(null);
                        return;
                      }
                      void moveDemo(moving.id, target);
                    }}
                  >
                    <option value="">{t('demos.noFolder')}</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </Select>
                )
              }
              confirmLabel={t('common.close')}
              onClose={() => setMoving(null)}
              onConfirm={() => undefined}
            />
          </div>
          {onbShown && (
            <OnboardingPanel
              onb={onb}
              drawer={!wide}
              onClose={closeOnb}
              onCapture={openNew}
              latestDemoId={demos[0]?.id ?? null}
              publishedDemoId={demos.find((d) => d.status === 'published')?.id ?? null}
            />
          )}
          {example && (
            <TourDialog
              tourId={i18n.language.startsWith('en') ? 'example-crm-en' : 'example-crm'}
              title={t('demos.empty.exampleTitle')}
              onClose={() => setExample(false)}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/** Position stable du point chaud d'une vignette sans capture (comme les vignettes de la maquette). */
function dotPosition(id: string) {
  let h = 0;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return { left: `${22 + (h % 46)}%`, top: `${30 + ((h >>> 8) % 34)}%` };
}
