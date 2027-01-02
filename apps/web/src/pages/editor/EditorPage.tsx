import { noteImport } from './ImportNotice';
import { SettingsTab } from './panels/SettingsTab';
import { FormPanel } from './panels/FormPanel';
import { FormPreview } from './FormPreview';
import {
  CircleHelp,
  History,
  Copy,
  LayoutTemplate,
  ListChecks,
  Upload,
  Keyboard,
  PenLine,
  Presentation,
  Redo2,
  Search,
  Send,
  Sparkles,
  Share2,
  Undo2,
  Languages,
  Lightbulb,
  EyeOff,
  CircleAlert,
} from 'lucide-react';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { isOnline } from '../../lib/demoState';
import {
  EditorRail,
  SHORTCUT_ORDER,
  TOOL_KEY,
  TOOL_ORDER,
  ToolPanel,
  savedTool,
  type ToolId,
} from './EditorRail';
import { HotspotsTool } from './panels/HotspotsTool';
import { BlurToolPanel } from './panels/BlurToolPanel';
import { HtmlBlurPanel } from './html/HtmlBlurPanel';
import { focusReview } from './DetectMark';
import { SpotlightPanel } from './panels/SpotlightPanel';
import { AgentPanel } from '../../assistant/AgentPanel';
import { SuggestionsPanel } from '../../assistant/SuggestionsPanel';
import { TranslateDialog } from '../../assistant/TranslateDialog';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
} from 'react';
import { useToast } from '../../components/Toast';
import { activityOf, type EditTable, type PresencePayload } from './presence/presence';
import { usePresenceCalm, usePresenceChannel } from './presence/usePresence';
import { CoBanner, PresenceStack, RemoteCursors } from './presence/PresenceUI';
import { useShowCursors } from './presence/showCursors';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../lib/errors';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { useDemoEditor } from './useDemoEditor';
import { EditorTitleState } from './EditorTitleState';
import { EditorTabs } from './EditorTabs';
import { Canvas, type Tool } from './Canvas';
import { PreviewSwitch, useVarText } from './vars/varPreview';
import { LiveFixedBand, LiveNotesBand } from './html/LiveFixedBand';
import { useLiveCheck } from './html/liveCheck';
import { useHeldPages } from './html/heldPages';
import { SandboxPlan } from './html/SandboxPlan';
import { ChecklistPreview } from './ChecklistPreview';
import { BrowserBar } from './capture/BrowserBar';
import { demoFrame } from './capture/FrameFields';
import { CropCanvas, CropPanel, cropDraftFor, type CropDraft } from './capture/Crop';
import { StepList } from './StepList';
import { CaptureMoreBanner, useCaptureMore } from './capture/CaptureMore';
import { ProvisionalStep } from './capture/ProvisionalStep';
import { LiveAnnounce } from '../../components/capture/LiveParts';
import { useArrival } from './capture/Arrival';
import { useStepComments } from './comments/useStepComments';
import { CommentsDock, readDock, storeDock, type DockState } from './comments/CommentsDock';
import { useDockFit, useScrollable } from './comments/useDockFit';
import { useStageFlip } from './useStageFlip';
import { useAuth } from '../../auth/AuthProvider';
import { StepPanel } from './panels/StepPanel';
import { AbCanvasSwitch, asVariantB, useAbTest } from './ab/AbTest';
import { fontFaceCss } from '@flowdsiml/player-core';
import { themeSchema } from '@flowdsiml/manifest';
import { asSettings, asStepOptions, freeSpotlightOf } from './types';
import { ThemePanel } from './panels/ThemePanel';
import { buildDraftManifest, sandboxOf } from './draftManifest';
import { shownIndex, shownSteps } from './hiddenSteps';
import { HiddenStepLine } from './useHideStep';
import { toPlace, unanchored } from './bubbleAnchor';
import { ToPlaceLine, usePlaceBubble } from './usePlaceBubble';
import type { Selection } from './types';
import { PublishButton } from './PublishButton';
import { RepublishCropBanner, useDemoReview } from './RepublishCropBanner';
import { canPublishWith, useShareRules } from '../../lib/shareRules';
import { PublishRequestContext } from './publishRequest';
import { useUnpublished } from './useUnpublished';
import { HistoryPanel } from './history/HistoryPanel';
import { VersionsPanel } from './versions/VersionsPanel';
import { PreviewDialog } from './PreviewDialog';
import { ColumnGrip, useColumn, type ColumnBounds } from '../../components/ColumnGrip';

const STEPS_BOUNDS: ColumnBounds = { min: 232, max: 360, def: 264 };
/** Ancienne préférence (bouton de l'en-tête) : « 0 » voulait dire replié. */
function stepsClosedBefore() {
  try {
    return localStorage.getItem('fd.editor.steps') === '0';
  } catch {
    return false;
  }
}
import { PresentDialog } from '../present/PresentDialog';
import { ONE_LANGUAGE } from '../../lib/uneLangue';
import { noteStepChoice, watchStepChoice } from './stepChoice';
import { closeRemoveToast } from './useRemoveStep';
import { foldBelow } from './panelWidth';
import { FindBar } from './FindBar';
import { ShortcutsDialog, isMac } from '../../components/ShortcutsDialog';
import type { Manifest } from '@flowdsiml/manifest';
import '@flowdsiml/player-core/player-core.css';
import './editor.css';
import './images/images.css';
import { EditorThemeButton } from '../../components/QuickTheme';
import { Menu } from '../../components/Menu';
import { SaveTemplateDialog } from './SaveTemplateDialog';
import { LoadError, LoadStatus, SlowLine, useSkeleton } from '../../components/Skeleton';
import { EditorSkeleton, storeEditorGeometry } from './EditorSkeleton';
import { EditorNarrowView } from './EditorNarrow';
import { GuideBar } from './GuideBar';
import { useNarrow } from '../../lib/useNarrow';
import { useHelp } from '../../help/HelpProvider';
import { duplicateDemo, rowById } from './api';
import { DatasetDialog } from './data/DatasetDialog';
import { BackButton, EmptyState } from '@flowdsiml/ui';
import { ImagePanel } from './images/ImagePanel';
import { asLayers, layerName } from '../../lib/layers';
import { ShareDialog, useShareWindow } from '../share/ShareDialog';
import { useUnpublish } from '../share/useUnpublish';
import { usePublicPageList } from '../share/usePublicPageList';
import { useCanvasZoom } from './zoom/useCanvasZoom';
import { ZoomControl } from './zoom/ZoomControl';
import { SkipLink } from '../../components/SkipLink';

// L32 : boîtes de dialogue chargées à l'ouverture (hors du chargement initial de la page)
const DistributeDialog = lazy(() =>
  import('../share/DistributeDialog').then((m) => ({ default: m.DistributeDialog })),
);

const CrumbLink = (p: { to: string; className?: string; title?: string; children?: ReactNode }) => (
  <Link {...p} />
);

/** Focus donné par le code, sans anneau (option des navigateurs récents, absente des types DOM) */
const NO_RING: FocusOptions & { focusVisible?: boolean } = { focusVisible: false };

export function EditorPage() {
  // SAVE-01 : sous 1 280 px, le statut de publication ne garde que sa pastille (texte en sr-only + infobulle),
  // et « Démos » que sa flèche
  const narrowBar = useMediaQuery('(max-width: 1279px)');
  const { t } = useTranslation();
  const { demoId = '' } = useParams();
  const { can, current: ws } = useWorkspace();
  const rawEditor = useDemoEditor(demoId);
  const { user } = useAuth();
  const toast = useToast();
  const comments = useStepComments(demoId, ws?.id, user?.id);

  // L22-08 : présence (canal privé demo:<id>), modifications des autres fusionnées champ par champ
  const presence = usePresenceChannel(demoId, user?.id);
  const others = usePresenceCalm(presence.store);
  const [showCursors, setShowCursors] = useShowCursors();
  const names: Record<string, string> = Object.fromEntries(
    Object.values(comments.authors).map((a) => [a.user_id, a.full_name || a.email]),
  );
  const replacePicker = useRef<HTMLInputElement>(null);
  /** MEDIA-01 : « Remplacer la capture… » du menu de l'étape ouvre la médiathèque dans le panneau Image. */
  const [captureLibrary, setCaptureLibrary] = useState(false);
  const captureLibraryOpened = useCallback(() => setCaptureLibrary(false), []);
  // ED-01 : emplacement de l'action de l'état vide, rempli par la colonne des étapes
  const [emptySlot, setEmptySlot] = useState<HTMLElement | null>(null);
  // Retours client du 24/11 §1 : import d'une image ajoutée (outil Image ouvert), appelé par le dépôt
  const layerImport = useRef<((file: File) => void) | null>(null);
  const [stageDrop, setStageDrop] = useState(false);
  /** Mes dernières modifications par ligne et champ (pour signaler un écrasement). */
  const myEdits = useRef(new Map<string, number>());
  const noteEdit = (tb: EditTable, id: string, fields: string[]) => {
    const at = Date.now();
    for (const f of fields) myEdits.current.set(`${tb}:${id}:${f}`, at);
    if (fields[0]) presence.update({ e: { tb, id, f: fields[0], at }, t: at });
  };
  const editor = useMemo(
    () => ({
      ...rawEditor,
      updateStep: (id: string, patch: Parameters<typeof rawEditor.updateStep>[1]) => {
        noteEdit('steps', id, Object.keys(patch));
        rawEditor.updateStep(id, patch);
      },
      updateHotspot: (id: string, patch: Parameters<typeof rawEditor.updateHotspot>[1]) => {
        noteEdit('hotspots', id, Object.keys(patch));
        rawEditor.updateHotspot(id, patch);
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rawEditor],
  );
  // Recette UX d17c1528 : titre d'étape du fil avec ses variables remplacées (jamais « {{company}} »)
  const varText = useVarText(rawEditor.variables);
  const seenEdits = useRef(new Map<string, number>());
  useEffect(() => {
    for (const p of others) {
      const e = p.e;
      if (!e || (seenEdits.current.get(p.u) ?? 0) >= e.at) continue;
      const first = !seenEdits.current.has(p.u);
      seenEdits.current.set(p.u, e.at);
      if (first && Date.now() - e.at > 5000) continue; // modification ancienne, déjà dans le chargement
      const key = `${e.tb}:${e.id}:${e.f}`;
      const mine = myEdits.current.get(key);
      // Mes champs modifiés il y a moins de 3 s restent (enregistrement en cours)
      const keep = [...myEdits.current]
        .filter(([k, at]) => k.startsWith(`${e.tb}:${e.id}:`) && Date.now() - at < 3000)
        .map(([k]) => k.split(':')[2]!);
      void rowById(e.tb, e.id).then(({ data }) => {
        if (data) rawEditor.mergeRemote(e.tb, data as Record<string, unknown> & { id: string }, keep);
      });
      if (mine && e.at > mine && Date.now() - mine < 10 * 60_000) {
        myEdits.current.delete(key);
        toast(t('presence.conflict', { name: names[p.u] || t('presence.someone') }));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [others]);
  const [index, setIndex] = useState(0);
  const [tool, setTool] = useState<Tool>('select');
  const toolRef = useRef(tool);
  toolRef.current = tool;
  // L25-02 : brouillon du recadrage (cadre et panneau)
  const [cropDraft, setCropDraft] = useState<CropDraft | null>(null);
  // L25-04 : « Choisir un champ » du panneau Animation (clic suivant sur le canevas)
  useEffect(() => {
    const on = () => setTool('field');
    window.addEventListener('fd:pick-field', on);
    return () => window.removeEventListener('fd:pick-field', on);
  }, []);
  // L38-10 : « Étape suivante » de la voix off : l'outil « Voix off » de l'étape suivante, pour enchaîner
  // les enregistrements (refonte INSPECTOR : la voix off ne vit plus dans la vue Hotspot)
  useEffect(() => {
    const on = () => {
      const i = Math.min(index + 1, editor.steps.length - 1);
      if (!editor.steps[i] || i === index) return;
      setIndex(i);
      setSelection({ kind: 'step' });
      setPanel('voice');
    };
    window.addEventListener('fd:next-step', on);
    return () => window.removeEventListener('fd:next-step', on);
  }, [index, editor.steps, editor.hotspots]);
  // AGENT-01 A3b : l'assistant ajoute ou déplace des étapes ; l'étape sélectionnée reste la même (§1.9), à sa
  // nouvelle place dans l'ordre donné, sans rien ouvrir
  useEffect(() => {
    const on = (e: Event) => {
      const { id, order } = (e as CustomEvent<{ id: string; order: string[] }>).detail;
      const i = order.indexOf(id);
      if (i >= 0) setIndex(i);
    };
    window.addEventListener('fd:keep-step', on);
    return () => window.removeEventListener('fd:keep-step', on);
  }, []);
  // L38-8 : « Ajouter un hotspot » du panneau Étape
  useEffect(() => {
    const on = () => setTool('hotspot');
    window.addEventListener('fd:add-hotspot', on);
    return () => window.removeEventListener('fd:add-hotspot', on);
  }, []);
  // VIDEO-ZOOM-01 §3 : la frise ouvre le panneau Étape (modifier ou générer les sous-titres)
  useEffect(() => {
    const on = () => {
      setSelection({ kind: 'step' });
      setPanel('step');
    };
    window.addEventListener('fd:open-step-panel', on);
    return () => window.removeEventListener('fd:open-step-panel', on);
  }, []);
  // L18 : police de la médiathèque (règle @font-face contrôlée)
  const fontCss = editor.demo
    ? fontFaceCss(themeSchema.parse(asSettings(editor.demo.settings).theme ?? {}))
    : '';
  // L18 : test A/B en cours de la démo
  const ab = useAbTest(demoId);
  const [selection, setSelection] = useState<Selection>({ kind: 'step' });
  // EXT-02 §8 : capturer de nouvelles étapes avec l'extension, insérées après l'étape choisie
  const selectStep = useCallback((i: number) => {
    setIndex(i);
    setSelection({ kind: 'step' });
  }, []);
  const capture = useCaptureMore(editor, demoId, selectStep);
  // L60 §3 : démo arrivée de l'extension : toast « Démo prête », étapes « Nouvelle »
  const arrival = useArrival(editor, demoId, () => preview());
  // Une étape ajoutée perd sa pastille « Nouveau » à sa première ouverture
  const openedStep = editor.steps[index]?.id;
  const seenStep = capture.seen;
  const firstFresh = capture.fresh[0];
  useEffect(() => {
    // La première étape ajoutée est sélectionnée par l'insertion : elle garde sa pastille jusqu'à ce
    // qu'on en ouvre une autre
    if (openedStep && openedStep !== firstFresh) seenStep(openedStep);
  }, [openedStep, firstFresh, seenStep]);
  // r013 : choisir une vraie étape quitte l'étape provisoire affichée
  const pickLive = capture.pick;
  useEffect(() => pickLive(null), [index, selection, pickLive]);
  const liveShown = !!capture.picked;
  /** Outils du rail visibles (Assistant : éditeurs), dans l'ordre (raccourcis Alt + 1 à 9). */
  const railOrder = TOOL_ORDER.filter((x) => x !== 'assistant' || can('demo.edit'));
  const [params, setParams] = useSearchParams();
  // PUB-02 §2 : un seul point d'entrée pour publier (Partager, agent) ; ?publier=1 ouvre la fenêtre à l'arrivée
  const publishRef = useRef<(() => void) | null>(null);
  const registerPublish = useCallback((open: (() => void) | null) => {
    publishRef.current = open;
  }, []);
  const requestPublish = useCallback(() => publishRef.current?.(), []);
  const shareRules = useShareRules(ws?.id);
  const review = useDemoReview(
    ws?.id,
    editor.demo?.id,
    editor.demo?.status === 'published' ? editor.demo.current_version_id : null,
  );
  useEffect(() => {
    // Retiré une fois la fenêtre demandée (le bouton s'est enregistré) : recharger ne la rouvre pas
    if (params.get('publier') !== '1' || !publishRef.current) return;
    const next = new URLSearchParams(params);
    next.delete('publier');
    setParams(next, { replace: true });
  });
  const location = useLocation();
  const autoPublish = useRef(
    params.get('publier') === '1' || !!(location.state as { publish?: boolean } | null)?.publish,
  ).current;
  // §1 : fenêtre Partager au-dessus de l'éditeur ; « Publier » de son bandeau lance la publication d'ici
  const share = useShareWindow();
  const publicPage = usePublicPageList(ws?.id);
  const [unpublishDialog, unpublish] = useUnpublish(editor.demo, () => void editor.reload());
  const shareWindow = share.view && demoId && (
    <ShareDialog
      demoId={demoId}
      view={share.view}
      onView={share.setView}
      onClose={share.close}
      justPublished={share.justPublished}
    />
  );
  // L48-E §3 : outil du rail ouvert (un seul panneau) ; ANA-09 : ?tab=settings ouvre les Réglages
  const [panel, setPanelState] = useState<ToolId | null>(() =>
    params.get('tab') === 'settings' ? 'settings' : savedTool(),
  );
  // Retours client 21/11 §1 : panneau Commentaires sous le canevas. Un lien vers un commentaire
  // (?outil=commentaires, ?comment=) l'ouvre sans changer l'état retenu.
  const [dock, setDockState] = useState<DockState>(() => {
    const d = readDock();
    return params.get('outil') === 'commentaires' || params.get('comment') ? { ...d, open: true } : d;
  });
  const setDock = (next: (d: DockState) => DockState) =>
    setDockState((d) => {
      const n = next(d);
      storeDock(n);
      return n;
    });
  const toggleDock = () => setDock((d) => ({ ...d, open: !d.open }));
  /** Champ de l'Assistant ; désactivé, il ne prend pas le focus : le titre du panneau le reçoit. */
  const assistantField = () =>
    document.querySelector<HTMLElement>('[data-tool-panel="assistant"] textarea:not(:disabled)') ??
    document.getElementById('ed-tool-title');
  const setPanel = (p: ToolId | null) => {
    setPanelState(p);
    if (p && p !== 'blur' && p !== 'assistant')
      try {
        localStorage.setItem(TOOL_KEY, p);
      } catch {
        /* préférence non gardée */
      }
    // Le titre du panneau prend le focus à l'ouverture, sans anneau (L12 : même ouvert au clavier, par Z) ;
    // l'Assistant donne le focus à son champ (L30-08)
    if (p)
      requestAnimationFrame(() =>
        p === 'assistant'
          ? assistantField()?.focus()
          : document.getElementById('ed-tool-title')?.focus(NO_RING),
      );
  };
  const panelRef = useRef(panel);
  panelRef.current = panel;
  const stepsNow = useRef(editor.steps);
  stepsNow.current = editor.steps;
  /** Étape choisie dans la liste ou au clavier. */
  const pick = (i: number) => {
    noteStepChoice(editor.steps[i]?.id);
    setIndex(i);
  };
  /** Ctrl Z, Ctrl Maj Z et leurs boutons : la notification dit ce qui a été défait ou refait ; l'étape revenue s'affiche. */
  const stepHistory = async (redo: boolean) => {
    const choice = watchStepChoice();
    const done = await (redo ? editor.redo() : editor.undo());
    if (!done) return;
    closeRemoveToast(done.id);
    // Étape choisie pendant la réponse du serveur : elle le reste, à son rang du moment
    const kept = choice(stepsNow.current);
    if (kept !== null) setIndex(kept);
    else {
      if (done.struct) setSelection({ kind: 'step' });
      if (done.index !== null) setIndex(done.index);
    }
    const what = t(`editor.undoWhat.${done.what.key}`, done.what.params);
    toast(t(redo ? 'editor.redone' : 'editor.undone', { what }));
  };
  /** CR-02 : ouvre une image importée là où elle se vérifie (« Voir » de Publier et de l'avis d'import). */
  const reviewImported = (i: number) => {
    const kind = editor.steps[i]?.kind;
    setIndex(i);
    setSelection({ kind: 'step' });
    const masks = kind === 'image' || kind === 'html';
    setPanel(masks ? 'blur' : 'step');
    // Prêt à tracer, comme depuis le rail ; la bulle ne cache pas l'image à relire
    setTool(masks && !readOnly ? 'blur' : 'select');
    focusReview('imported');
  };
  // L26-02 : les articles « Sur cette page » de l'aide suivent l'outil ouvert
  const help = useHelp();
  const setHelpTab = help?.setEditorTab;
  const helpTab = panel === 'design' ? 'design' : panel === 'settings' ? 'settings' : 'step';
  useEffect(() => {
    setHelpTab?.(helpTab);
    return () => setHelpTab?.(null);
  }, [helpTab, setHelpTab]);
  const readOnly = !can('demo.edit');
  const narrow = useNarrow(1024);
  const [previewManifest, setPreviewManifest] = useState<Manifest | null>(null);
  // AG3-6 : filtre « Suppressions » de l'Historique
  const [historyDeletions, setHistoryDeletions] = useState(false);
  const openDeletions = () => {
    setHistoryDeletions(true);
    setPanel('history');
  };
  /**
   * COL-02 (COMP-01 §19) : colonne Étapes de 232 à 360 px (264 par défaut), repliée en rail de 48 px par la
   * poignée de son bord ; largeur et repli gardés sur ce navigateur (ancien choix « replié » repris).
   */
  const stepsCol = useColumn('fd.editor.stepscol', STEPS_BOUNDS, stepsClosedBefore());
  const [stepsDrag, setStepsDrag] = useState(false);
  /** VE-01 : version publiée ouverte en lecture seule (texte du bandeau de l'aperçu). */
  const [previewNote, setPreviewNote] = useState<string | undefined>(undefined);
  /** P1-1 : « Lire depuis ici » : étape de départ de l'aperçu. */
  const [previewStart, setPreviewStart] = useState<number | undefined>(undefined);
  // L12 : rechercher-remplacer (pastilles du rail) et modale des raccourcis
  const [findOpen, setFindOpen] = useState(false);
  const [findHits, setFindHits] = useState<Record<number, number>>({});
  const [keysOpen, setKeysOpen] = useState(false);
  // A8 (L20-02) : plan du Sandbox (démo de pages HTML reliées)
  const sandbox = editor.demo?.kind === 'sandbox';
  const [planView, setPlanView] = useState(false);
  // Modifications non publiées (statut de l'en-tête, PUB-02 : même calcul que la vue étroite)
  const unpublished = useUnpublished(editor.demo);
  // L26-05 : enregistrer comme modèle
  const [savingTpl, setSavingTpl] = useState(false);
  // L16 : « Diffuser » (menu « … », aussi ouvert par #/demos/:id/distribute → ?distribute=1)
  const [translating, setTranslating] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [distributing, setDistributing] = useState(() => params.get('distribute') === '1');
  const pageTitle = useRef<HTMLHeadingElement>(null);
  // L22-02 : « Présenter » (aussi ouvert depuis le menu d'une démo par ?present=1)
  // L22-05 : lien d'une notification (?step=…&comment=…) → étape choisie une fois chargée
  const focusStep = params.get('step');
  const focusComment = params.get('comment');
  const [stepApplied, setStepApplied] = useState(false);
  useEffect(() => {
    if (stepApplied || !focusStep || !editor.steps.length) return;
    const i = editor.steps.findIndex((st) => st.id === focusStep);
    if (i >= 0) setIndex(i);
    setStepApplied(true);
  }, [stepApplied, focusStep, editor.steps]);
  const [presenting, setPresenting] = useState(() => params.get('present') === '1');
  // L38-8 : guidage après un import d'images (?guide=1) : outil Hotspot actif dès l'étape 1
  const [guide, setGuide] = useState(() => params.get('guide') === '1');
  useEffect(() => {
    if (guide) setTool('hotspot');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const navigate = useNavigate();

  const step = editor.steps[Math.min(index, editor.steps.length - 1)];
  // r076 : la page vivante de l'étape montre-t-elle l'écran capturé ? (bande « Cette page demande une connexion »).
  // Sandbox seulement : une démo HTML guidée montre toujours la copie fixe (spec html-guidee-copie-fixe)
  const liveCheck = useLiveCheck(editor, sandbox ? step : undefined);
  // Spec vivant-repli §9 : page retenue parce que son code contient un texte masqué sur une autre page
  const { held } = useHeldPages(editor);
  const heldBy = step && held.has(step.id) ? editor.steps.findIndex((s) => s.id === held.get(step.id)) : null;
  // EXT-02 §6.3 : projecteur libre de la démo (aperçu dans le canevas quand l'outil est ouvert)
  const freeSpot = freeSpotlightOf(asSettings(editor.demo?.settings));
  // MEDIA-01 : remplacer la capture d'une étape (menu, bouton du panneau, dépôt sur la carte ou le canevas)
  const canDropImage = !readOnly && step?.kind === 'image';
  const selectedLayer =
    selection.kind === 'image' && step
      ? asLayers(step.options).find((l) => l.id === selection.id)
      : undefined;
  const replaceImage = (stepId: string, file: File) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast(t('editor.replaceBadType'), undefined, { tone: 'warning' });
      return;
    }
    void editor.captureStep(stepId, file).then((r) => {
      if (r) noteImport(editor.demo!.id);
    });
  };
  // L25-02 : changer d'étape quitte le recadrage (le brouillon appartient à l'étape)
  useEffect(() => {
    setSelection((cur) => (cur.kind === 'crop' ? { kind: 'step' } : cur));
  }, [step?.id]);
  useEffect(() => {
    presence.update({ s: step?.id ?? null, t: Date.now() });
  }, [step?.id, presence]);
  useEffect(() => {
    let lastActive = Date.now();
    const active = () => {
      if (Date.now() - lastActive > 20_000) {
        lastActive = Date.now();
        presence.update({ t: lastActive });
      }
    };
    const onFocus = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el?.closest?.('.ed-tool')) return;
      lastActive = Date.now();
      presence.update({ a: activityOf(el.id), t: lastActive });
    };
    const onBlur = (e: FocusEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('.ed-tool')) presence.update({ a: null });
    };
    const onMove = (e: PointerEvent) => {
      active();
      const frame = document.querySelector<HTMLElement>('.canvas-frame');
      const r = frame?.getBoundingClientRect();
      const inside =
        r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      presence.update({
        c: inside
          ? [+((e.clientX - r.left) / r.width).toFixed(3), +((e.clientY - r.top) / r.height).toFixed(3)]
          : null,
      });
    };
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', onBlur);
    document.addEventListener('pointermove', onMove);
    document.addEventListener('keydown', active);
    return () => {
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', onBlur);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('keydown', active);
    };
  }, [presence]);
  const [frameEl, setFrameEl] = useState<HTMLElement | null>(null);
  const stageInner = useRef<HTMLDivElement>(null);
  // VIDEO-ZOOM-01 §5 : taille réelle d'une page HTML = la fenêtre capturée (html_meta), comme dans HtmlCanvas
  const zoomMeta = step?.kind === 'html' ? step.html_meta : step?.element_meta;
  const zoom = useCanvasZoom(stageInner, step?.id, zoomMeta);
  useDockFit(stageInner, dock.open, zoom.level === 'fit', [dock.height, step?.id, selection, step?.kind]);
  const stageScrolls = useScrollable(stageInner, [step?.id, dock.open, dock.height, zoom.level]);
  useEffect(() => {
    setFrameEl(document.querySelector<HTMLElement>('.canvas-frame'));
  }, [step?.id, rawEditor.loading, narrow]);
  const byStep: Record<string, PresencePayload[]> = {};
  for (const p of others) if (p.s) (byStep[p.s] ||= []).push(p);
  const firstBubble = step
    ? editor.hotspots.filter((h) => h.step_id === step.id).sort((a, b) => a.position - b.position)[0]?.id
    : undefined;
  const stepIndexOf = (id: string | null) => editor.steps.findIndex((st) => st.id === id);

  // Changement d'étape → sélection de l'étape. Sauf le formulaire de lead, qui se sélectionne en même
  // temps que l'étape qu'il précède, et une bulle de la nouvelle étape (« Étape suivante » de la voix
  // off ouvre l'étape sur sa première bulle, L38-10).
  useEffect(
    () =>
      setSelection((s) =>
        (s.kind === 'form' && editor.steps[index]?.gate_form_id === s.id) ||
        (s.kind === 'hotspot' &&
          editor.hotspots.find((h) => h.id === s.id)?.step_id === editor.steps[index]?.id)
          ? s
          : { kind: 'step' },
      ),
    [index], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // « Bulle à placer » : l'outil de placement est prêt à l'ouverture de l'étape
  const { place } = usePlaceBubble(editor);
  const placing = !readOnly && toPlace(step);
  useEffect(() => {
    if (!placing) return;
    setTool('hotspot');
    // Placement annulé : la bulle n'est plus sur l'écran, le panneau revient à l'étape
    setSelection((s) => (s.kind === 'hotspot' ? { kind: 'step' } : s));
  }, [placing, step?.id]);
  // Guidage : l'aide demande de cliquer sur l'écran, l'outil est prêt sur chaque étape sans bulle, et rendu sur les autres.
  // Pas pendant un masquage
  const guided =
    guide && !readOnly && step?.kind === 'image' && !editor.hotspots.some((h) => h.step_id === step.id);
  useEffect(() => {
    if (!guide || placing || panelRef.current === 'blur') return;
    setTool((cur) => (guided ? 'hotspot' : cur === 'hotspot' ? 'select' : cur));
    // PA-01 : le panneau de l'étape parle de « bulle », comme l'aide (jamais l'outil Hotspots vide)
    if (guided) {
      setPanelState('step');
      setSelection({ kind: 'step' });
    }
  }, [guide, guided, placing, step?.id]);
  /** Au clavier : la bulle au centre, prête à être déplacée avec les flèches. */
  function placeAtCenter(s: NonNullable<typeof step>) {
    const id = place(s, { x: 0.5, y: 0.5 });
    if (!id) return;
    setTool('select');
    setSelection({ kind: 'hotspot', id });
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-hotspot="${id}"]`)?.focus());
  }
  const selectedForm =
    selection.kind === 'form' ? editor.forms.find((f) => f.id === selection.id) : undefined;
  // MOTION-01 §2 : la scène suit l'ouverture et la fermeture des panneaux (après l'ajustement au dock)
  const panelOpen = !!(selectedForm || panel);
  /** INSPECTOR-01 v1.1 : hotspot choisi sur une capture, sous-objet du panneau Points d'intérêt (retour ‹). */
  const [ctaHotspotId, setCtaHotspotId] = useState<string | null>(null);
  const subHotspot = (() => {
    if (selectedForm || panel !== 'hotspots' || selection.kind !== 'hotspot' || step?.kind !== 'image')
      return null;
    const list = editor.hotspots.filter((h) => h.step_id === step.id).sort((a, b) => a.position - b.position);
    const i = list.findIndex((h) => h.id === selection.id);
    return i < 0 ? null : { n: i + 1 };
  })();
  // ED-02 : panneau ouvert et fenêtre trop étroite pour laisser 560 px au canevas, la colonne des étapes se replie d'office.
  // Rouverte à la main, elle le reste tant que le panneau est là ; le choix gardé dans le navigateur ne change pas.
  const tight = useMediaQuery(
    `(max-width: ${foldBelow(stepsCol.width, !selectedForm && panel === 'assistant') - 1}px)`,
  );
  const mustFold = panelOpen && tight;
  const [stepsKept, setStepsKept] = useState(false);
  if (stepsKept && !mustFold) setStepsKept(false);
  const stepsCollapsed = stepsCol.closed || (mustFold && !stepsKept);
  useStageFlip(
    stageInner,
    `${panelOpen ? 1 : 0}|${dock.open ? 1 : 0}|${zoom.level}|${stepsCollapsed ? 1 : 0}`,
  );
  // Le panneau n'entre en mouvement qu'après un geste : jamais d'animation au premier affichage
  const [panelMoves, setPanelMoves] = useState(false);
  // L48-E §3 : lien avec le canevas. Un point choisi ouvre « Points d'intérêt » ; une zone floutée
  // ouvre la modale du flou sur cette zone ; le recadrage a son panneau.
  useEffect(() => {
    if (selection.kind === 'hotspot') setPanelState('hotspots');
    else if (selection.kind === 'crop') setPanelState('crop');
    else if (selection.kind === 'image') setPanelState('image');
    // r087 : une zone choisie au canevas ouvre le panneau « Flou ou masque » sur elle
    else if (selection.kind === 'blur') setPanelState('blur');
  }, [selection]);

  // Raccourcis clavier : flèches pour naviguer, Suppr pour le hotspot sélectionné.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      // L12 : raccourcis globaux, actifs même pendant la saisie
      if (mod && key === 'f' && !e.altKey) {
        e.preventDefault();
        setFindOpen(true);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      const typing =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        !!(e.target as HTMLElement)?.isContentEditable;
      // §1 du 21/11 : Alt + C ouvre ou ferme les Commentaires, aussi depuis leur champ de saisie
      // (sauf sur Mac, où Option + C tape « ç »)
      if (e.altKey && !mod && !e.shiftKey && e.code === 'KeyC' && !(isMac && typing)) {
        e.preventDefault();
        toggleDock();
        return;
      }
      if (typing) return;
      // Ctrl Entrée : aperçu (hors saisie, où il sert à envoyer un commentaire)
      if (mod && e.key === 'Enter') {
        e.preventDefault();
        setPreviewManifest(buildDraftManifest(editor, ws?.name ?? ''));
        return;
      }
      // Annuler / rétablir (le champ en cours de saisie garde son propre Ctrl Z)
      if (mod && key === 'z' && !readOnly) {
        e.preventDefault();
        void stepHistory(e.shiftKey);
        return;
      }
      if (mod && key === 'y' && !readOnly) {
        e.preventDefault();
        void stepHistory(true);
        return;
      }
      // r013 : étape provisoire affichée : rien à modifier, déplacer ni supprimer ; Échap revient à la démo
      if (liveShown) {
        if (e.key === 'Escape') pickLive(null);
        return;
      }
      // L48-E §2 : Alt + 1 à 9 ouvre les outils du rail ; L12-06 : Z ouvre le Zoom (jamais pendant la saisie)
      const altDigit = e.altKey && !mod && /^Digit[1-9]$/.test(e.code);
      if (altDigit || (key === 'z' && !mod && !e.altKey && !readOnly)) {
        const id = !altDigit
          ? 'zoom'
          : railOrder.filter((x) => SHORTCUT_ORDER.includes(x))[Number(e.code.slice(5)) - 1];
        if (id) {
          e.preventDefault();
          document.querySelector<HTMLButtonElement>(`.ed-rail button[data-tool="${id}"]`)?.click();
        }
        return;
      }
      if (mod || e.altKey) return;
      // Raccourcis à une lettre : jamais pendant la saisie (vérifié plus haut)
      if (e.key === '?') {
        e.preventDefault();
        setKeysOpen(true);
        return;
      }
      // L17 : pas d'outil hotspot ni flou sur une étape Avant / Après
      if (
        !readOnly &&
        (key === 'h' || key === 'b') &&
        step?.kind !== 'before_after' &&
        step?.kind !== 'video'
      ) {
        // r087 : B ouvre le panneau « Flou ou masque » en mode tracé (capture seulement)
        if (key === 'b') {
          if ((step?.kind === 'image' || step?.kind === 'html') && panelRef.current !== 'blur')
            toggleTool('blur');
          return;
        }
        setTool((cur) => (cur === 'hotspot' ? 'select' : 'hotspot'));
        return;
      }
      const target = e.target as HTMLElement;
      if (target?.closest?.('.cm, #fd-portal, .ed-rail')) return;
      // Audit clavier n° 4 : une touche partie d'une fenêtre modale (Traduire…) est à elle ; sinon Échap, qui la
      // ferme, déplacerait aussi le focus sur « Étape » au lieu de le rendre à « Plus d'options »
      if (target?.closest?.('[role="dialog"][aria-modal="true"], dialog[open]')) return;
      // Flèches et Suppr d'un élément du canevas sont gérées par l'élément ; Échap reste global (L48-E §3)
      if (target?.closest?.('[data-canvas-item]') && e.key !== 'Escape') return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') pick(Math.min(index + 1, editor.steps.length - 1));
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') pick(Math.max(index - 1, 0));
      if ((e.key === 'Delete' || e.key === 'Backspace') && selection.kind === 'hotspot' && !readOnly) {
        void editor.deleteHotspot(selection.id);
        setSelection({ kind: 'step' });
      }
      if (e.key === 'Escape') {
        // r087 : Échap sort d'abord du mode tracé du Flou, puis ferme le panneau
        if (panelRef.current === 'blur' && toolRef.current === 'blur') return setTool('select');
        setTool('select');
        setSelection({ kind: 'step' });
        // L48-E §3 : Échap ferme le panneau et rend le focus à l'outil
        if (panelRef.current && !document.querySelector('dialog[open]')) {
          const id = panelRef.current;
          setPanelState(null);
          focusOrigin(id);
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- railOrder suit les droits
  }, [editor, selection, readOnly, ws, index, step?.kind, liveShown, pickLive]);

  // L32 : squelette (même géométrie), erreur, délais (docs/ux/specs/l32-squelettes.md §3-4)
  const sk = useSkeleton(editor.loading);
  const ready = sk.phase === 'content' && !!editor.demo && !narrow;
  useEffect(() => {
    if (ready) storeEditorGeometry(demoId);
  }, [ready, demoId]);
  // §9 : « Aperçu » cliqué depuis une autre vue de la démo (Analytics, Leads, Visiteurs)
  const wantPreview = useRef(!!(location.state as { preview?: boolean } | null)?.preview);
  useEffect(() => {
    if (!ready || !wantPreview.current || !editor.steps.length) return;
    wantPreview.current = false;
    preview();
    // Une seule fois, quand la démo est chargée
  }, [ready, editor.steps.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (narrow)
    return (
      <PublishRequestContext.Provider value={requestPublish}>
        <EditorNarrowView
          capture={readOnly ? undefined : capture}
          editor={editor}
          comments={comments}
          index={index}
          setIndex={setIndex}
          onShare={share.open}
          registerPublish={registerPublish}
          autoPublish={autoPublish}
        />
        {/* ERR-01 n° 7 : Partager s'ouvre sur une démo chargée, jamais par-dessus LoadError */}
        {editor.demo && !editor.loadError && shareWindow}
      </PublishRequestContext.Provider>
    );
  const backToDemos = (primary = false) => (
    <Link to="/" className={`fd-btn${primary ? ' fd-btn--primary' : ''}`}>
      {t('loading.backToDemos')}
    </Link>
  );
  if ((editor.loading || sk.phase !== 'content') && !(sk.timedOut && editor.loading))
    return (
      <EditorSkeleton
        demoId={demoId}
        showBlocks={sk.phase === 'skeleton'}
        status={<LoadStatus loading busy={t('loading.editor')} done="" longLoad={false} />}
        after={sk.slow && <SlowLine onRetry={() => void editor.reload()} />}
      />
    );
  if (editor.loadError || editor.loading)
    return (
      <EditorSkeleton demoId={demoId} showBlocks={false}>
        <LoadError
          title={t('loading.editorError')}
          body={t('loading.errorBody')}
          onRetry={() => void editor.reload()}
          extra={backToDemos()}
        />
      </EditorSkeleton>
    );
  // Démo introuvable ou accès retiré : même message (ne jamais révéler si elle existe)
  if (editor.notFound || !editor.demo)
    return (
      <EditorSkeleton demoId={demoId} showBlocks={false}>
        <LoadError
          title={t('loading.unavailableTitle')}
          body={t('loading.unavailableBody')}
          extra={backToDemos(true)}
        />
      </EditorSkeleton>
    );

  function preview(from?: number) {
    // P2-3 : l'aperçu n'a que les étapes visibles ; depuis une étape masquée, il s'ouvre sur la suivante
    setPreviewStart(typeof from === 'number' ? shownIndex(editor.steps, from) : undefined);
    setPreviewNote(undefined);
    setPreviewManifest(buildDraftManifest(editor, ws?.name ?? ''));
  }

  const safeIndex = Math.min(index, editor.steps.length - 1);
  /** Auteur de la démo (ligne sous le titre), quand son nom est connu. */
  const author = editor.demo.created_by ? (names[editor.demo.created_by] ?? null) : null;
  // L48-E §2 : outils sans objet pour l'étape : visibles, désactivés, avec la raison
  const capOnly = t('editor.rail.why.capture');
  const noStep = step ? undefined : t('editor.rail.why.noStep');
  const why: Partial<Record<ToolId, string>> = step
    ? {
        cta: step.kind === 'before_after' || step.kind === 'video' ? t('editor.rail.why.cta') : undefined,
        // A8 : sur une page de Sandbox avec guide, les points sont les bulles du guide
        // A8 / L30-05 : sur une page HTML, les points sont les bulles posées sur un élément (guide du
        // Sandbox activé, ou étape de démo guidée qui porte déjà une bulle, générée depuis une capture HTML)
        hotspots:
          step.kind === 'image' ||
          (step.kind === 'html' &&
            (sandbox
              ? sandboxOf(editor.demo!.sandbox, editor.steps).guide
              : editor.hotspots.some((h) => h.step_id === step.id)))
            ? undefined
            : capOnly,
        next: asStepOptions(step.options).choices.length ? t('editor.rail.why.next') : undefined,
        // r087 (b) : sur une étape HTML, le Flou choisit des éléments
        blur: step.kind !== 'image' && step.kind !== 'html' ? capOnly : undefined,
        zoom:
          step.kind === 'html' ? t('editor.rail.why.zoomHtml') : step.kind !== 'image' ? capOnly : undefined,
        crop: readOnly
          ? t('editor.rail.why.readOnly')
          : step.kind === 'html'
            ? t('editor.rail.why.cropHtml')
            : step.kind !== 'image' || !step.image_path
              ? capOnly
              : undefined,
        image: readOnly ? t('editor.rail.why.readOnly') : step.kind !== 'image' ? capOnly : undefined,
      }
    : {
        step: noStep,
        cta: noStep,
        hotspots: noStep,
        voice: noStep,
        next: noStep,
        blur: noStep,
        zoom: noStep,
        crop: noStep,
        image: noStep,
      };
  /**
   * Focus rendu à ce qui a ouvert le panneau : son bouton du rail, ou « … » pour l'Historique et les versions, ouverts depuis ce menu
   * (recette UX A3d).
   */
  function focusOrigin(id: string | null) {
    requestAnimationFrame(() =>
      (
        document.querySelector<HTMLButtonElement>(`.ed-rail button[data-tool="${id}"]`) ??
        (id === 'history' || id === 'versions'
          ? document.querySelector<HTMLButtonElement>(`button[aria-label="${CSS.escape(t('editor.more'))}"]`)
          : null)
      )?.focus(),
    );
  }
  function closePanel() {
    if (selectedForm) return setSelection({ kind: 'step' });
    const id = panel;
    if (id === 'hotspots' || id === 'blur') setTool('select');
    if (id === 'crop' || id === 'hotspots' || id === 'blur') setSelection({ kind: 'step' });
    setPanelState(null);
    focusOrigin(id);
  }
  function toggleTool(id: ToolId) {
    setPanelMoves(true);
    // Recette du 01/12 : Bouton d'action ouvert depuis un hotspot sélectionné : il règle le bouton de ce hotspot
    setCtaHotspotId(id === 'cta' && selection.kind === 'hotspot' ? selection.id : null);
    // Retour client P1 du 21/11 : l'Assistant s'ouvre dans l'emplacement des panneaux, comme les autres
    if (id === 'assistant') setSuggesting(false);
    if (id === panel && !selectedForm) return closePanel();
    if (selectedForm || panel === 'crop' || panel === 'hotspots' || panel === 'image' || panel === 'blur')
      setSelection({ kind: 'step' });
    // r087 : le Flou ouvre son panneau et met le canevas en mode tracé (capture d'écran)
    setTool(
      id === 'hotspots'
        ? 'hotspot'
        : id === 'blur' && (step?.kind === 'image' || step?.kind === 'html') && !readOnly
          ? 'blur'
          : 'select',
    );
    if (id === 'crop' && step) {
      setCropDraft(cropDraftFor(step));
      setSelection({ kind: 'crop' });
    }
    setPanel(id);
  }
  function panelBody() {
    if (selectedForm)
      return (
        <FormPanel
          editor={editor}
          readOnly={readOnly}
          form={selectedForm}
          onBack={() => setSelection({ kind: 'step' })}
          onMove={(i) => {
            setSelection({ kind: 'form', id: selectedForm.id });
            setIndex(i);
          }}
        />
      );
    if (panel === 'history')
      return (
        <HistoryPanel
          editor={editor}
          onGoToStep={(i) => setIndex(i)}
          deletions={historyDeletions}
          onDeletions={setHistoryDeletions}
        />
      );
    if (panel === 'versions')
      return (
        <VersionsPanel
          editor={editor}
          names={names}
          readOnly={readOnly}
          onReverted={() => setSelection({ kind: 'step' })}
          onView={(manifest, note) => {
            setPreviewNote(note);
            setPreviewManifest(manifest);
          }}
        />
      );
    if (panel === 'design') return <ThemePanel editor={editor} readOnly={readOnly} />;
    if (panel === 'spotlight') return <SpotlightPanel editor={editor} step={step} readOnly={readOnly} />;
    if (panel === 'blur' && step?.kind === 'html')
      return <HtmlBlurPanel editor={editor} step={step} readOnly={readOnly} names={names} />;
    if (panel === 'blur' && step?.kind === 'image')
      return (
        <BlurToolPanel
          editor={editor}
          step={step}
          readOnly={readOnly}
          selection={selection}
          setSelection={setSelection}
          names={names}
        />
      );
    if (panel === 'assistant')
      return ws && can('demo.edit') ? (
        <AgentPanel
          editor={editor}
          ws={ws.id}
          stepIndex={Math.min(index, Math.max(0, editor.steps.length - 1))}
          onClose={closePanel}
        />
      ) : null;
    if (panel === 'settings')
      return (
        <SettingsTab
          editor={editor}
          readOnly={readOnly}
          showCursors={showCursors}
          onShowCursors={setShowCursors}
          onOpenForm={(i, id) => {
            setSelection({ kind: 'form', id });
            setIndex(i);
          }}
        />
      );
    if (!step || !panel) return <p className="help">{t('editor.emptyPanel')}</p>;
    const reason = why[panel];
    if (reason) return <p className="help ed-tool__why">{reason}</p>;
    if (panel === 'hotspots')
      return (
        <HotspotsTool
          editor={editor}
          step={step}
          selection={selection}
          setSelection={setSelection}
          readOnly={readOnly}
          onAdd={() => (unanchored(step) ? placeAtCenter(step) : setTool('hotspot'))}
        />
      );
    if (panel === 'crop')
      return selection.kind === 'crop' && cropDraft ? (
        <CropPanel
          editor={editor}
          step={step}
          draft={cropDraft}
          setDraft={setCropDraft}
          onClose={() => closePanel()}
        />
      ) : null;
    const section =
      panel === 'cta' || panel === 'voice' || panel === 'next' || panel === 'zoom' || panel === 'image'
        ? panel
        : 'step';
    if (panel === 'image' && ws)
      return (
        <ImagePanel
          editor={editor}
          step={step}
          wsId={ws.id}
          readOnly={readOnly}
          selection={selection}
          setSelection={setSelection}
          importRef={layerImport}
          captureLibrary={captureLibrary}
          onCaptureLibraryOpened={captureLibraryOpened}
          onImportCapture={() => replacePicker.current?.click()}
          onCaptureFile={(f) => replaceImage(step.id, f)}
          onCrop={() => toggleTool('crop')}
        >
          <StepPanel editor={editor} step={step} index={index} readOnly={readOnly} ab={ab} section="image" />
        </ImagePanel>
      );
    // Recette du 01/12 : Bouton d'action d'un hotspot sélectionné (« Sur : Hotspot N »)
    const ctaHotspot =
      section === 'cta' && ctaHotspotId
        ? editor.hotspots.find((h) => h.id === ctaHotspotId && h.step_id === step.id)
        : undefined;
    return (
      <StepPanel
        editor={editor}
        step={step}
        index={index}
        readOnly={readOnly}
        ab={ab}
        section={section}
        ctaHotspot={ctaHotspot}
        names={names}
        videosToCheck={review.videos}
        onSelectStep={(i) => {
          setIndex(i);
          setSelection({ kind: 'step' });
        }}
      />
    );
  }

  return (
    <PublishRequestContext.Provider value={requestPublish}>
      <main className="mk ed" id="main" aria-busy="false">
        {/* Audit clavier n° 3 : la barre compte plus de 10 contrôles ; le lien mène au corps de l'éditeur */}
        <SkipLink target="ed-contenu" />
        <LoadStatus loading={false} longLoad={sk.longLoad} busy="" done={t('loading.editorDone')} />
        {/* L25-09 : modale « Jeu de données » (Réglages ou graphique) */}
        <DatasetDialog editor={editor} readOnly={readOnly} />
        <Suspense fallback={null}></Suspense>
        {savingTpl && demoId && (
          <SaveTemplateDialog
            demoId={demoId}
            demoTitle={editor.demo?.title ?? ''}
            onClose={() => setSavingTpl(false)}
            onSaved={() => {
              setSavingTpl(false);
              toast(t('templates.save.done'));
            }}
          />
        )}
        {suggesting && ws && can('demo.edit') && (
          <SuggestionsPanel
            editor={editor}
            ws={ws.id}
            onClose={() => setSuggesting(false)}
            onOpenStep={(id) => {
              const i = editor.steps.findIndex((st) => st.id === id);
              if (i >= 0) {
                setIndex(i);
                setSelection({ kind: 'step' });
                setPanel('step');
              }
            }}
          />
        )}
        {translating && ws && can('demo.edit') && (
          <TranslateDialog editor={editor} ws={ws.id} onClose={() => setTranslating(false)} />
        )}
        <Suspense fallback={null}>
          {shareWindow}
          {unpublishDialog}
          {distributing && demoId && can('demo.edit') && (
            <DistributeDialog
              demoId={demoId}
              onClose={() => {
                setDistributing(false);
                // Audit clavier n° 4 : ouverte par l'adresse, la fenêtre n'a pas d'élément d'origine ; le focus va
                // sur le titre de la page (h1 de la barre) au lieu de tomber sur la page
                requestAnimationFrame(() => {
                  const active = document.activeElement;
                  if (active && active !== document.body && active.isConnected) return;
                  pageTitle.current?.focus();
                });
              }}
            />
          )}
        </Suspense>
        {presenting && demoId && editor.steps.length > 0 && (
          <PresentDialog
            demoId={demoId}
            title={editor.demo.title || t('demos.untitled')}
            steps={shownSteps(editor.steps).map((st) => st.title ?? '')}
            onClose={() => setPresenting(false)}
          />
        )}
        {/* PAGE-01 §16.1 : variante éditeur de la barre commune ; le h1 de la page est dans la barre */}
        <header className="fd-page-header fd-page-header--editor ed-bar" data-tip-side="bottom">
          <h1 ref={pageTitle} id="ed-page-title" tabIndex={-1} className="sr-only">
            {t('editor.pageTitle', { title: editor.demo.title || t('demos.untitled') })}
          </h1>
          {/* Lot 3 : retour « Démos », filet, titre modifiable sur place (crayon), puis auteur, statut et
            enregistrement sur une ligne de 12 px */}
          <div className="ed-bar__l">
            <BackButton
              to="/"
              label={t('demos.title')}
              ariaLabel={t('editor.backToDemos')}
              iconOnly={narrowBar}
              as={CrumbLink}
            />
            <span className="ed-vsep" aria-hidden="true" />
            <EditorTitleState
              title={editor.demo.title}
              status={
                editor.demo.status === 'published' && !isOnline(editor.demo) ? 'draft' : editor.demo.status
              }
              unpublished={unpublished}
              author={author}
              saveState={editor.saveState}
              saveGaveUp={editor.saveGaveUp}
              readOnly={readOnly}
              onTitle={(title) => editor.updateDemo({ title })}
            />
          </div>
          {/* Lot 3 : onglets segmentés au centre. Édition et Aperçu basculent sur place ; Analytics et Leads
            ouvrent les pages de la démo */}
          <EditorTabs
            demoId={demoId}
            previewing={!!previewManifest && !previewNote}
            canPreview={!!editor.steps.length}
            canLeads={can('leads.view')}
            compact={narrowBar}
            onEdit={() => setPreviewManifest(null)}
            onPreview={() => preview()}
          />
          <div className="ed-bar__r">
            {/* BAS-01 §2.5 : bouton rapide « Thème sombre », séparé du reste par le filet vertical */}
            <EditorThemeButton />
            <span className="ed-vsep" aria-hidden="true" />
            {user && (
              <PresenceStack
                others={others}
                names={names}
                stepIndexOf={stepIndexOf}
                me={{ id: user.id, name: names[user.id] || user.email || '?' }}
                myStep={safeIndex}
                onGo={(i) => {
                  setIndex(i);
                  setSelection({ kind: 'step' });
                }}
              />
            )}
            {/* L12 : annuler / rétablir (Ctrl Z, Ctrl Maj Z) */}
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-icon"
              aria-label={t('editor.undo')}
              title={`${t('editor.undo')} (${isMac ? '⌘' : 'Ctrl'} Z)`}
              disabled={readOnly || !editor.canUndo}
              onClick={() => void stepHistory(false)}
            >
              <Undo2 aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-icon"
              aria-label={t('editor.redo')}
              title={`${t('editor.redo')} (${isMac ? '⌘' : 'Ctrl'} ${t('editor.keys.shift')} Z)`}
              disabled={readOnly || !editor.canRedo}
              onClick={() => void stepHistory(true)}
            >
              <Redo2 aria-hidden="true" />
            </button>
            <Menu
              label={t('editor.more')}
              items={[
                // L48-E §6 : Présenter, Diffuser, Exporter, Traduire, Rédiger, Quiz, Rechercher ; puis l'aide
                {
                  label: t('present.button'),
                  icon: <Presentation />,
                  disabled: !editor.steps.length,
                  hint: editor.steps.length ? undefined : t('menuWhy.noStep'),
                  onSelect: () => setPresenting(true),
                },
                ...(can('demo.edit')
                  ? [{ label: t('distribute.menu'), icon: <Send />, onSelect: () => setDistributing(true) }]
                  : []),
                // L30-03 : copie traduite (Assistance IA) ; D23 (r105) : cachée, une seule langue
                ...(can('demo.edit') && !ONE_LANGUAGE
                  ? [
                      {
                        label: t('ai.translate.menu'),
                        icon: <Languages />,
                        onSelect: () => setTranslating(true),
                      },
                    ]
                  : []),
                // L30-02 : « Rédiger les textes » ouvre le menu Assistance IA de la première bulle de l'étape
                {
                  label: t('editor.aiWriter'),
                  icon: <PenLine />,
                  disabled: !firstBubble,
                  hint: firstBubble ? undefined : t('ai.write.noBubble'),
                  onSelect: () => {
                    if (!firstBubble) return;
                    setSelection({ kind: 'hotspot', id: firstBubble });
                    window.setTimeout(
                      () =>
                        document
                          .querySelector<HTMLButtonElement>('.ai-write .menu-trigger, .ai-entry')
                          ?.focus(),
                      50,
                    );
                  },
                },
                // L30-04 : suggestions de l'IA (l'ancienne ampoule de l'en-tête)
                ...(can('demo.edit') && ws
                  ? [
                      {
                        label: t('ai.suggest.open_btn'),
                        icon: <Lightbulb />,
                        onSelect: () => {
                          if (panel === 'assistant') setPanelState(null);
                          setSuggesting(true);
                        },
                      },
                    ]
                  : []),
                {
                  label:
                    t('editor.quiz.open') + (editor.questions.length ? ` (${editor.questions.length})` : ''),
                  icon: <ListChecks />,
                  onSelect: () => navigate(`/demos/${demoId}/quiz`),
                },
                {
                  label: t('editor.find.label'),
                  icon: <Search />,
                  end: <kbd className="menu-kbd">{isMac ? '⌘' : 'Ctrl'} F</kbd>,
                  onSelect: () => setFindOpen(true),
                },
                'separator',
                {
                  label: t('editor.shortcuts'),
                  icon: <Keyboard />,
                  end: <kbd className="menu-kbd">?</kbd>,
                  onSelect: () => setKeysOpen(true),
                },
                ...(help
                  ? [
                      {
                        label: t('help.open'),
                        icon: <CircleHelp />,
                        end: <kbd className="menu-kbd">F1</kbd>,
                        onSelect: () => help.toggle(),
                      },
                    ]
                  : []),
                // Panneaux visibles de tout membre : versions publiées (VE-01), Historique de l'assistant (AGENT-01)
                {
                  label: t('editor.rail.versions'),
                  icon: <History />,
                  onSelect: () => setPanel('versions'),
                },
                {
                  label: t('history.title'),
                  icon: <Sparkles />,
                  onSelect: () => {
                    setHistoryDeletions(false);
                    setPanel('history');
                  },
                },
                ...(can('demo.edit')
                  ? ([
                      'separator',
                      {
                        label: t('editor.duplicateDemo'),
                        icon: <Copy />,
                        onSelect: () =>
                          void duplicateDemo({ p_demo: demoId }).then(({ data }) => {
                            const id =
                              typeof data === 'string'
                                ? data
                                : (data as unknown as { id?: string } | null)?.id;
                            navigate(id ? `/demos/${id}/edit` : '/');
                          }),
                      },
                      {
                        label: t('templates.save.menu'),
                        icon: <LayoutTemplate />,
                        onSelect: () => setSavingTpl(true),
                      },
                    ] as const)
                  : []),
                // §1 : place de la démo sur la page publique de l'espace, puis l'état de publication
                ...(publicPage.itemFor(editor.demo).length
                  ? ['separator' as const, ...publicPage.itemFor(editor.demo)]
                  : []),
                ...(can('demo.publish') && editor.demo.status === 'published'
                  ? [
                      'separator' as const,
                      {
                        label: t('share.unpublishMenu'),
                        icon: <EyeOff />,
                        danger: true,
                        onSelect: () => void unpublish(),
                      },
                    ]
                  : []),
              ]}
            />
            {/* §1 : Partager s'ouvre en fenêtre, au-dessus de la démo (?share=…) */}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              data-share-open=""
              onClick={share.open}
            >
              <Share2 aria-hidden="true" />
              {t('editor.share')}
            </button>
            {can('demo.publish') && (
              <span className="ed-publish">
                <PublishButton
                  editor={editor}
                  autoOpen={autoPublish}
                  register={registerPublish}
                  republishLabel={t('publish.publish')}
                  onDeletions={openDeletions}
                  onReviewStep={(i, what) => {
                    if (what === 'imported') return reviewImported(i);
                    setIndex(i);
                    setSelection({ kind: 'step' });
                    // ED-07-b : une donnée ignorée se rétablit dans « Flou ou masque »
                    setPanel(what === 'ignored' ? 'blur' : 'step');
                    if (what) return focusReview(what);
                    // Bulle à placer : l'outil est prêt, même si cette étape était déjà ouverte
                    if (!readOnly && toPlace(editor.steps[i])) return setTool('hotspot');
                    // ED-03 : étape sans bulle, le lien « Voir » mène au bouton qui l'ajoute
                    requestAnimationFrame(() =>
                      requestAnimationFrame(() => document.getElementById('st-add-bubble')?.focus()),
                    );
                  }}
                  onRename={() =>
                    requestAnimationFrame(() => {
                      const el = document.querySelector<HTMLInputElement>('.ed-title');
                      el?.focus();
                      el?.select();
                    })
                  }
                  onPlan={sandbox ? () => setPlanView(true) : undefined}
                />
              </span>
            )}
          </div>
        </header>
        {editor.lastError != null && (
          <div className="ed-error">
            {editor.saveGaveUp ? (
              // Enregistrement refusé de façon définitive (essais automatiques épuisés) : texte fixe, jamais celui du
              // serveur ; « Réessayer » à droite (recette UX)
              <div className="alert alert-danger ed-error__save" role="alert">
                <CircleAlert className="ed-error__ic" aria-hidden="true" />
                <span className="ed-error__msg">{t('editor.saveFailed')}</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void editor.retrySave()}
                >
                  {t('editor.saveRetry')}
                </button>
              </div>
            ) : (
              <div className="alert alert-danger" role="alert">
                {errorMessage(t, editor.lastError)}
              </div>
            )}
          </div>
        )}
        {!readOnly && <CaptureMoreBanner capture={capture} existing={editor.steps.length} />}
        <LiveAnnounce live={capture.live} />
        <div
          id="ed-contenu"
          tabIndex={-1}
          className={`ed-body${stepsDrag ? ' is-col-drag' : ''}`}
          style={{ '--rail-w': `${stepsCol.width}px` } as CSSProperties}
        >
          <nav
            id="etapes"
            className={`rail${stepsCollapsed ? ' rail--collapsed' : ''}`}
            aria-label={t('editor.steps')}
          >
            <StepList
              emptySlot={emptySlot}
              collapsed={stepsCollapsed}
              headerMenu={panelOpen && panel === 'step' && !selectedForm && !subHotspot}
              capture={readOnly ? undefined : capture}
              arrived={readOnly ? [] : arrival.fresh}
              editor={editor}
              current={index}
              onSelect={(i) => {
                pick(i);
                setSelection({ kind: 'step' });
              }}
              readOnly={readOnly}
              onPlayFrom={(i) => preview(i)}
              onDeleted={openDeletions}
              onSeeImported={reviewImported}
              onReplaceImage={(i, file) => {
                const s = editor.steps[i];
                if (!s) return;
                if (file) return replaceImage(s.id, file);
                setIndex(i);
                setSelection({ kind: 'step' });
                setPanel('image');
                setCaptureLibrary(true);
              }}
              onEdit={(i) => {
                setIndex(i);
                setSelection({ kind: 'step' });
                setPanel('step');
              }}
              findHits={findOpen ? findHits : undefined}
              openComments={comments.openByStep}
              presence={byStep}
              presenceNames={names}
              selectedFormId={selectedForm?.id ?? null}
              onSelectForm={(i, id) => {
                setSelection({ kind: 'form', id });
                setIndex(i);
              }}
            />
          </nav>
          <ColumnGrip
            controls="etapes"
            width={stepsCol.width}
            closed={stepsCollapsed}
            bounds={STEPS_BOUNDS}
            labels={{
              collapse: t('editor.collapseSteps'),
              expand: t('editor.expandSteps'),
              width: t('editor.stepsWidth'),
            }}
            onWidth={(w) => {
              setStepsKept(mustFold);
              stepsCol.setWidth(w);
            }}
            onClosed={(closed) => {
              setStepsKept(!closed && mustFold);
              stepsCol.setClosed(closed);
            }}
            onDragging={setStepsDrag}
          />
          {/* r013 : étape encore dans le navigateur, à regarder seulement (ni outil, ni panneau) */}
          {capture.live && capture.picked && (
            <ProvisionalStep capture={capture} live={capture.live} step={capture.picked} />
          )}
          <section
            style={capture.picked ? { display: 'none' } : undefined}
            className={`stage${stageDrop ? ' is-file-over' : ''}`}
            aria-label={t('editor.canvas')}
            id="canvas"
            // MEDIA-01 : une image déposée sur le canevas remplace la capture de l'étape affichée
            onDragOver={(e) => {
              if (!canDropImage || !e.dataTransfer.types.includes('Files')) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
              setStageDrop(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setStageDrop(false);
            }}
            onDrop={(e) => {
              if (!canDropImage || !e.dataTransfer.files.length) return;
              e.preventDefault();
              setStageDrop(false);
              // Outil Image ouvert : le fichier déposé s'ajoute par-dessus la capture
              if (panel === 'image' && layerImport.current) layerImport.current(e.dataTransfer.files[0]!);
              else if (step) replaceImage(step.id, e.dataTransfer.files[0]!);
            }}
          >
            {stageDrop && (
              <span className="fd-drop__veil stage-drop" aria-hidden="true">
                <Upload />
                {/* Le dépôt dit ce qu'il fera : ajouter une image (outil Image ouvert) ou remplacer la capture */}
                {t(panel === 'image' ? 'editor.image.dropAdd' : 'editor.image.dropReplace')}
              </span>
            )}
            {/* Version en ligne au recadrage ou au masquage d'avant la mise à jour */}
            <RepublishCropBanner
              review={review}
              canPublish={canPublishWith(shareRules, ws?.role)}
              onRepublish={requestPublish}
            />
            <div className="row stage-head">
              <span className="t-caption muted">
                {selectedForm
                  ? `${t('editor.leadForm')} · ${t('editor.form.beforeStepShort', { n: safeIndex + 1 })}`
                  : step
                    ? `${t('editor.stepN', { n: safeIndex + 1 })} · ${varText(step.title) || t('editor.untitled')}`
                    : ''}
              </span>
              <span className="grow" />
              {sandbox && (
                <div
                  className="segmented stage-view"
                  role="radiogroup"
                  aria-label={t('editor.sandbox.viewLabel')}
                >
                  {(['page', 'plan'] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={(v === 'plan') === planView}
                      onClick={() => setPlanView(v === 'plan')}
                    >
                      {v === 'plan' ? t('editor.sandbox.viewPlan') : t('editor.sandbox.viewPage')}
                    </button>
                  ))}
                </div>
              )}
              <ZoomControl zoom={zoom} />
            </div>
            <HiddenStepLine editor={editor} index={safeIndex} readOnly={readOnly} />
            <ToPlaceLine
              editor={editor}
              index={safeIndex}
              readOnly={readOnly}
              onCentered={() => setTool('select')}
            />
            {findOpen && (
              <FindBar
                editor={editor}
                readOnly={readOnly}
                onHits={setFindHits}
                onClose={() => setFindOpen(false)}
                onGoto={(i, hotspotId) => {
                  setIndex(i);
                  setSelection(hotspotId ? { kind: 'hotspot', id: hotspotId } : { kind: 'step' });
                  if (!hotspotId) setPanel('step');
                }}
              />
            )}
            {keysOpen && <ShortcutsDialog onClose={() => setKeysOpen(false)} />}
            <CoBanner others={others} stepId={step?.id ?? null} names={names} />
            {showCursors && (
              <RemoteCursors store={presence.store} stepId={step?.id ?? null} names={names} frame={frameEl} />
            )}
            <div className="stage-main">
              <div className="stage-inner" ref={stageInner} tabIndex={stageScrolls ? 0 : undefined}>
                {step && ab.test?.step_id === step.id && <AbCanvasSwitch ab={ab} />}
                {sandbox && planView ? (
                  <SandboxPlan
                    editor={editor}
                    readOnly={readOnly}
                    onOpen={(i) => {
                      if (i >= 0) setIndex(i);
                      setSelection({ kind: 'step' });
                      setPlanView(false);
                    }}
                    onEditBubble={(i, id) => {
                      if (i >= 0) setIndex(i);
                      setSelection({ kind: 'hotspot', id });
                      setPlanView(false);
                    }}
                  />
                ) : step ? (
                  <>
                    {guide && !readOnly && (
                      <GuideBar
                        editor={editor}
                        index={safeIndex}
                        tool={tool}
                        onNext={(i) => {
                          setIndex(i);
                          setSelection({ kind: 'step' });
                          setTool('hotspot');
                        }}
                        onHide={() => setGuide(false)}
                      />
                    )}
                    {step.kind === 'html' && <div id="html-crumbs-slot" className="html-crumbs-slot" />}
                    <PreviewSwitch
                      visible={
                        /\{\{/.test(step.title + step.body) ||
                        editor.hotspots.some((h) => h.step_id === step.id && /\{\{/.test(h.title + h.body))
                      }
                    />
                    {/* r076 : page qui demande une connexion, le lecteur montrera sa copie fixe */}
                    {(liveCheck.fixed || heldBy !== null) && (
                      <LiveFixedBand
                        why={liveCheck}
                        other={
                          heldBy === null
                            ? undefined
                            : { title: editor.steps[heldBy]?.title, open: () => setIndex(heldBy) }
                        }
                      />
                    )}
                    <LiveNotesBand kind="externalNotes" count={liveCheck.notes} />
                    <LiveNotesBand kind="videoNotes" count={liveCheck.videos} />
                    <div className="frame fd-player-scope">
                      {step.kind !== 'html' && <ChecklistPreview editor={editor} index={safeIndex} />}
                      {/* L18 : police de la médiathèque appliquée au canevas, comme dans le lecteur */}
                      {fontCss && <style>{fontCss}</style>}
                      <BrowserBar
                        steps={editor.steps}
                        index={safeIndex}
                        frame={demoFrame(editor)}
                        demoTitle={editor.demo?.title ?? ''}
                      />
                      <div className="shot">
                        {selection.kind === 'crop' && cropDraft && step.kind === 'image' ? (
                          <CropCanvas
                            step={step}
                            url={step.image_path ? editor.imageUrls[step.image_path] : undefined}
                            draft={cropDraft}
                            setDraft={setCropDraft}
                          />
                        ) : (
                          <Canvas
                            editor={editor}
                            step={step}
                            tool={tool}
                            setTool={setTool}
                            selection={selection}
                            setSelection={setSelection}
                            readOnly={readOnly}
                            onEditForm={() =>
                              step.gate_form_id && setSelection({ kind: 'form', id: step.gate_form_id })
                            }
                            hideFormChip={!!selectedForm}
                            freeSpot={panel === 'spotlight' && freeSpot.enabled ? freeSpot : null}
                            layersActive={panel === 'image'}
                            abPreview={
                              ab.test && ab.view === 'B' && ab.test.step_id === step.id && ab.test.hotspot_id
                                ? {
                                    hotspotId: ab.test.hotspot_id,
                                    title: asVariantB(ab.test.variant_b).title ?? '',
                                    body: asVariantB(ab.test.variant_b).body ?? '',
                                    cta: asVariantB(ab.test.variant_b).cta ?? null,
                                  }
                                : null
                            }
                          />
                        )}
                        {selectedForm && <FormPreview form={selectedForm} editor={editor} />}
                      </div>
                    </div>
                    {step.kind === 'video' && <div id="video-tl-slot" className="video-tl-slot" />}
                  </>
                ) : (
                  // ED-01 : la même action que la colonne des étapes, qui place son menu dans cet emplacement
                  <EmptyState
                    title={t('editor.emptyTitle')}
                    body={readOnly ? undefined : t('editor.emptyBody')}
                    action={!readOnly && <span ref={setEmptySlot} />}
                  />
                )}
                {tool === 'blur' && panel === 'blur'
                  ? // r087 : pastille du mode tracé, sous la capture ; sur une étape HTML, la consigne est dans la
                    // barre « Page capturée » (r087 b)
                    step?.kind === 'image' && (
                      <p className="flo-pill" role="status">
                        {t('editor.blurTool.draw')} <kbd>{t('editor.blurTool.esc')}</kbd>{' '}
                        {t('editor.blurTool.end')}
                      </p>
                    )
                  : // PA-03 : l'aide du guide donne déjà la consigne
                    tool !== 'select' &&
                    !(tool === 'hotspot' && guide && !readOnly) && (
                      <p className="muted canvas-hint">{t(`editor.hint_${tool}`)}</p>
                    )}
                {tool === 'select' && panel === 'image' && step?.kind === 'image' && !readOnly && (
                  <p className="muted canvas-hint" role="status">
                    {selectedLayer
                      ? t('editor.image.selectedHint', {
                          name: layerName(selectedLayer, t('editor.image.untitled')),
                        })
                      : t('editor.image.dropHint')}
                  </p>
                )}
              </div>
            </div>
            <CommentsDock
              stepId={step?.id ?? null}
              stepIndex={safeIndex}
              api={comments}
              myId={user?.id}
              focusComment={focusComment}
              open={dock.open}
              height={dock.height}
              onToggle={toggleDock}
              onHeight={(height) => setDock((d) => ({ ...d, height }))}
            />
          </section>
          {/* L48-E §3 : panneau de l'outil actif (un seul à la fois), puis le rail d'outils */}
          {panelOpen && !capture.picked && (
            <ToolPanel
              enter={panelMoves}
              id={selectedForm ? 'form' : panel!}
              resizable={!selectedForm && panel === 'assistant'}
              title={
                subHotspot
                  ? t('editor.hs.titleN', { n: subHotspot.n })
                  : selectedForm
                    ? t('editor.leadForm')
                    : // INSPECTOR-01 v1.1 : le panneau Étape porte le numéro de l'étape (« Étape 1 »)
                      panel === 'step' && step && step.kind !== 'text'
                      ? t('editor.stepN', { n: editor.steps.indexOf(step) + 1 })
                      : t(`editor.rail.${panel}`)
              }
              back={
                subHotspot
                  ? {
                      label: t('editor.hs.backToList', { name: t('editor.rail.hotspots') }),
                      onClick: () => setSelection({ kind: 'step' }),
                    }
                  : undefined
              }
              onClose={closePanel}
            >
              {panelBody()}
            </ToolPanel>
          )}
          {!capture.picked && (
            <EditorRail
              active={selectedForm ? null : panel}
              onToggle={toggleTool}
              disabled={why}
              hidden={can('demo.edit') ? [] : ['assistant']}
            />
          )}
          {/* REV-06 : remplacer l'image de l'étape (image importée, signalée et comptée au bilan RGPD) */}
          <input
            ref={replacePicker}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            /* COMP-01 §5 : le champ reste dans la page, masqué à l'œil et relié à son bouton */
            id="editorpage-file"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            aria-label={t('editor.toolReplace')}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f && step) replaceImage(step.id, f);
            }}
          />
        </div>
        <PreviewDialog
          manifest={previewManifest}
          variables={editor.variables}
          startStep={previewStart}
          note={previewNote}
          allSaved={editor.saveState === 'saved' || editor.saveState === 'idle'}
          onClose={() => {
            setPreviewManifest(null);
            setPreviewStart(undefined);
          }}
          // EXT-02 §3.3 : l'aperçu se ferme sur l'étape sans zone, prête à recevoir un lien
          onAddZone={(stepId) => {
            const i = editor.steps.findIndex((s) => s.id === stepId);
            setPreviewManifest(null);
            setPreviewStart(undefined);
            if (i < 0) return;
            setIndex(i);
            setSelection({ kind: 'step' });
            setPanel('step');
            toast(t('editor.html.addZoneHint'));
          }}
        />
      </main>
    </PublishRequestContext.Provider>
  );
}
