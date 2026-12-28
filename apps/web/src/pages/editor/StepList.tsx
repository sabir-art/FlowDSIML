import { useRemoveStep } from './useRemoveStep';
import { openDetections } from './detections';
import { ImportNotice, noteImport } from './ImportNotice';
import { importedCount, unverifiedCount, verification } from './importedImages';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { useVarText } from './vars/varPreview';
import { branchOf } from './branch';
import { condRules, missingDest } from './rules';
import type { ChoiceAction } from '@flowdsiml/manifest';
import { stepTab, tabChanged } from './capture/tabs';
import { asCrop, cropImageStyle, outOfFrame, thumbSrcdoc } from '@flowdsiml/player-core';
import { asVideo } from './video/videoModel';
import type { PresencePayload } from './presence/presence';
import { RailWho } from './presence/PresenceUI';
import {
  AppWindow,
  TriangleAlert,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Download,
  EyeOff,
  Pencil,
  Scissors,
  Trash2,
  PanelsTopLeft,
  ArrowDown,
  AudioLines,
  ArrowUp,
  ClipboardList,
  Code,
  Droplet,
  Camera,
  Flag,
  CornerDownRight,
  GitBranch,
  ListChecks,
  MapPinOff,
  GripVertical,
  ImageOff,
  ImagePlus,
  Layers,
  MessageCircle,
  MessageSquare,
  MousePointerClick,
  Play,
  Plus,
  Target,
  Type,
  ZoomIn,
} from 'lucide-react';
import { Menu, type MenuItem } from '../../components/Menu';
import { asSettings, asStepOptions, type HotspotRow, type StepRow } from './types';
import { StepsImportDialog } from './steps-import/StepsImportDialog';
import { downloadCapture } from './captureDownload';
import { DeletedStepsLink } from './history/DeletedStepsLink';
import { useStepCover } from './stepCover';
import { toPlace, unanchored } from './bubbleAnchor';
import { isHidden } from './hiddenSteps';
import { useFocusStep } from './useFocusStep';
import { useHideStep } from './useHideStep';
import { SelectionBar, StepCheck, dragGhost } from './selection/SelectionBar';
import { useSelectionActions } from './selection/useSelectionActions';
import { useStepSelection } from './selection/useStepSelection';
import { slugify } from '@flowdsiml/core';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../components/Toast';
import { useFlip } from '../../lib/flip';
import { CaptureMoreDialog, CaptureMoreMarker, type CaptureMore } from './capture/CaptureMore';
import { LiveRows } from '../../components/capture/LiveParts';
import { useConfirm } from '../../components/ConfirmDialog';
import { deleteFormWithUndo } from './formDelete';
import { copyStepToClipboard, readStepClipboard, useStepClipboard, type StepClip } from './stepClipboard';

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
import type { DemoEditor } from './useDemoEditor';

/** État dit dans le nom de l'étape : masquée d'abord, puis bulle à placer. */
const statusName = (s: StepRow) =>
  isHidden(s) ? 'editor.hiddenStep.name' : toPlace(s) ? 'editor.toPlace.name' : null;

export function StepList({
  editor,
  current,
  onSelect,
  readOnly,
  openComments = {},
  findHits,
  selectedFormId = null,
  onSelectForm,
  presence = {},
  presenceNames = {},
  onPlayFrom,
  onSeeImported,
  onReplaceImage,
  onEdit,
  emptySlot = null,
  collapsed = false,
  capture,
  arrived = [],
  headerMenu = false,
  onDeleted,
}: {
  /** AG3-6 : « Étapes supprimées », ouvre l'Historique filtré. */
  onDeleted?: () => void;
  /** INSPECTOR-01 v1.1 : menu ⋯ de l'étape courante dans l'en-tête du panneau Étape (mêmes actions). */
  headerMenu?: boolean;
  /** L60 §3 : étapes arrivées de l'extension, « Nouvelle » jusqu'à leur première modification. */
  arrived?: string[];
  /** EXT-02 §8 : capturer de nouvelles étapes avec l'extension (fenêtre, repère, pastille « Nouveau »). */
  capture?: CaptureMore;
  /** ED-01 : emplacement de « Ajouter une étape » au centre, tant que la démo n'a pas d'étape. */
  emptySlot?: HTMLElement | null;
  /** Lot 3 : colonne repliée en rail de 48 px (pastilles numérotées, « Ajouter une étape » en icône). */
  collapsed?: boolean;
  /** P1-1 : « Lire depuis ici » ouvre l'aperçu à cette étape. */
  onPlayFrom?: (i: number) => void;
  /** CR-02 : « Voir » de l'avis d'import : première image à vérifier. */
  onSeeImported?: (i: number) => void;
  /** MEDIA-01 : remplacer la capture d'une étape image (sans fichier : ouvrir le choix de fichier). */
  onReplaceImage?: (i: number, file?: File) => void;
  /** P1-1 : « Modifier » choisit l'étape et ouvre le panneau Étape. */
  onEdit?: (i: number) => void;
  editor: DemoEditor;
  current: number;
  onSelect: (i: number) => void;
  /** EDT-08 : formulaire sélectionné dans le rail. */
  selectedFormId?: string | null;
  onSelectForm?: (stepIndex: number, formId: string) => void;
  readOnly: boolean;
  /** Nombre de commentaires ouverts par étape (badge du rail). */
  openComments?: Record<string, number>;
  /** L12-04 : nombre de résultats de recherche par index d'étape (pastille orange). */
  findHits?: Record<number, number>;
  /** L22-08 : personnes présentes par étape (avatars sur la vignette). */
  presence?: Record<string, PresencePayload[]>;
  presenceNames?: Record<string, string>;
}) {
  // Recette UX d17c1528 : variables du titre remplacées comme dans le canevas
  const varText = useVarText(editor.variables);
  const toast = useToast();
  const { t } = useTranslation();
  const [confirmDialog, ask] = useConfirm();
  /** L25-10 : destination d'une règle de suite dans le rail. */
  const railDest = (a: ChoiceAction, from: number) => {
    if (missingDest(a)) return '?';
    if (a.type === 'next') return String(from + 2);
    if (a.type === 'goto') return String(editor.steps.findIndex((x) => x.id === a.stepId) + 1 || '?');
    if (a.type === 'chapter') return editor.chapters.find((c) => c.id === a.chapterId)?.title || '?';
    return a.type === 'end' ? t('editor.rules.railEnd') : t('editor.rules.railUrl');
  };
  /** r013 : numéro affiché ; les étapes en cours de capture décalent les suivantes. */
  const num = (i: number) => capture?.number(i) ?? i + 1;
  const { current: ws } = useWorkspace();
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  /** Carte d'étape survolée avec un fichier (dépôt pour remplacer la capture) */
  const [fileOver, setFileOver] = useState<number | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  /** P1-2 : copie tout ou rien ; toast du résultat, et des liens repassés à « Étape suivante » s'il y en a. */
  const importSteps = async (src: { steps: StepRow[]; hotspots: HotspotRow[] }) => {
    setImporting(false);
    const r = await editor.importSteps(src, current, onSelect);
    if (!r) {
      toast(t('editor.import.failed'), undefined, { tone: 'warning' });
      return;
    }
    // Un seul toast, en succès (spec 3b52e6c6) : les liens remis sont ajoutés à la suite, sans alerte
    toast(
      [
        t('editor.import.done', { count: r.count }),
        ...(r.relinked ? [t('editor.import.relinked', { count: r.relinked })] : []),
        ...(r.inert ? [t('editor.import.inert', { count: r.inert })] : []),
      ].join(' '),
    );
  };
  /** Index après lequel insérer l'image choisie depuis « Capturer de nouvelles étapes ». */
  const importAfter = useRef<number | undefined>(undefined);
  const chapterTitle = (id: string | null) => editor.chapters.find((c) => c.id === id)?.title;

  // ===== P1-1 : actions d'une étape (menu « … », clic droit et raccourcis de la liste) =====
  const clip = useStepClipboard();
  // Le toast « Annuler » agit après un rendu : il passe par l'éditeur à jour, pas par celui du clic
  const live = useRef(editor);
  live.current = editor;
  const mod = IS_MAC ? '⌘' : 'Ctrl';
  /** L'étape de fin (« Merci ! ») ne se copie pas, ne se coupe pas, ne se duplique pas et ne se supprime pas. */
  const isEnd = (s: StepRow, i: number) =>
    i === editor.steps.length - 1 && s.kind === 'text' && asStepOptions(s.options).display !== 'window';
  const snapshot = (s: StepRow): StepClip => ({
    step: s,
    hotspots: editor.hotspots.filter((h) => h.step_id === s.id),
  });
  const copyStep = (s: StepRow, i: number) => {
    copyStepToClipboard(snapshot(s));
    setAnnounce(t('editor.stepMenu.copied', { n: i + 1 }));
  };
  const pasteAfter = async (i: number) => {
    const c = readStepClipboard();
    if (!c) return;
    const made = await editor.pasteStep(c, i, 'paste', onSelect);
    if (!made) return;
    setAnnounce(t('editor.stepMenu.pasted', { n: i + 2 }));
    // Une page vivante (Sandbox v2) collée devient une image fixe : on le dit (recette UX P1-2)
    if (c.step.html_live_path) toast(t('editor.import.inert', { count: 1 }));
  };
  const duplicateStep = async (s: StepRow, i: number) => {
    // La copie est choisie dès qu'elle s'affiche : un ajout fait aussitôt part d'elle
    const made = await editor.pasteStep(snapshot(s), i, 'duplicate', onSelect);
    if (!made) return;
    setAnnounce(t('editor.stepMenu.duplicated', { n: i + 2 }));
    if (s.html_live_path) toast(t('editor.import.inert', { count: 1 }));
  };
  /** Suppression sans confirmation : elle s'annule depuis la notification pendant 6 s, et avec Ctrl Z. */
  const remove = useRemoveStep(editor, onSelect);
  const currentNow = useRef(current);
  currentNow.current = current;
  const removeStep = (s: StepRow, i: number) => {
    const n = editor.steps.length;
    return remove(s.id, i, () => {
      // Autre étape choisie pendant la réponse du serveur : elle le reste, à son nouveau rang
      const now = currentNow.current;
      const kept = now !== current && now !== i;
      onSelect(kept ? (now > i ? now - 1 : now) : Math.max(0, Math.min(i, n - 2)));
    });
  };
  const cutStep = (s: StepRow, i: number) => {
    copyStepToClipboard(snapshot(s));
    void removeStep(s, i);
  };
  /** Monter ou descendre d'un rang (menu et Alt + flèches) : le focus suit, le déplacement est annoncé. */
  const moveBy = (i: number, d: -1 | 1) => {
    const to = i + d;
    if (to < 0 || to >= editor.steps.length) return;
    const shown = () => {
      onSelect(to);
      focusStep(to, editor.steps[i]?.id);
    };
    void editor.moveStep(i, to, shown).then(() => {
      setAnnounce(t('editor.stepMove.moved', { n: to + 1, total: editor.steps.length }));
    });
  };
  // r108 : « Utiliser comme vignette » / « Revenir à la vignette par défaut »
  const coverItems = useStepCover(editor, readOnly);
  // P2-3 : « Masquer l'étape » / « Afficher l'étape »
  const hide = useHideStep(editor, readOnly);
  const stepMenu = (s: StepRow, i: number): Array<MenuItem | 'separator'> => {
    const end = isEnd(s, i);
    const kbd = (k: string) => <kbd className="menu-kbd">{k}</kbd>;
    return [
      {
        label: t('editor.stepMenu.edit'),
        icon: <Pencil />,
        end: kbd(t('editor.stepMenu.keyEnter')),
        onSelect: () => (onEdit ? onEdit(i) : onSelect(i)),
      },
      ...(end
        ? []
        : [
            {
              label: t('editor.stepMenu.copy'),
              icon: <Copy />,
              end: kbd(`${mod} C`),
              onSelect: () => copyStep(s, i),
            },
          ]),
      // EXT-02 §8.1 : la capture s'insère après cette étape
      ...(capture && !end
        ? [
            {
              label: t('editor.captureMore.afterStep'),
              icon: <MousePointerClick />,
              onSelect: () => capture.open(s.id),
            },
          ]
        : []),
      {
        label: t('editor.stepMenu.pasteAfter'),
        icon: <ClipboardPaste />,
        end: kbd(`${mod} V`),
        disabled: !clip,
        hint: clip ? undefined : t('menuWhy.noClip'),
        onSelect: () => void pasteAfter(i),
      },
      ...(end
        ? []
        : [
            {
              label: t('editor.stepMenu.cut'),
              icon: <Scissors />,
              end: kbd(`${mod} X`),
              onSelect: () => cutStep(s, i),
            },
            {
              label: t('editor.stepMenu.duplicate'),
              icon: <CopyPlus />,
              end: kbd(`${mod} D`),
              onSelect: () => void duplicateStep(s, i),
            },
          ]),
      // MEDIA-01 (recette UX du 16/12) : l'entrée ouvre le panneau Image et la fenêtre de la médiathèque, dont la zone
      // d'import en tête garde le choix d'un fichier
      ...(s.kind === 'image' && onReplaceImage && !readOnly
        ? [
            {
              label: t('editor.stepMenu.replace'),
              icon: <ImagePlus />,
              onSelect: () => onReplaceImage(i),
            },
          ]
        : []),
      // P1-1 (spec editeur-densite-p1.md §2.2) : PNG de la capture, flous gravés ; jamais la capture brute
      ...(s.kind === 'image' && s.image_path
        ? [
            {
              label: t('editor.stepMenu.download'),
              icon: <Download />,
              onSelect: () =>
                void downloadCapture(
                  s,
                  `${slugify(editor.demo?.title ?? '')}-${t('editor.stepMenu.downloadName', { n: i + 1 })}`,
                ).then(
                  (ok) => ok || toast(t('editor.stepMenu.downloadFailed'), undefined, { tone: 'warning' }),
                ),
            },
          ]
        : []),
      ...coverItems(s, i === current),
      {
        label: t('editor.moveUp'),
        icon: <ArrowUp />,
        end: kbd('Alt ↑'),
        disabled: i === 0,
        hint: i === 0 ? t('menuWhy.first') : undefined,
        onSelect: () => moveBy(i, -1),
      },
      {
        label: t('editor.moveDown'),
        icon: <ArrowDown />,
        end: kbd('Alt ↓'),
        disabled: i === editor.steps.length - 1,
        hint: i === editor.steps.length - 1 ? t('menuWhy.last') : undefined,
        onSelect: () => moveBy(i, 1),
      },
      ...hide.items(s, i, kbd(IS_MAC ? '⌘ ⇧ H' : `Ctrl ${t('editor.keys.shift')} H`)),
      ...(end
        ? []
        : ([
            'separator',
            {
              label: t('common.delete'),
              icon: <Trash2 />,
              danger: true,
              end: kbd(t('editor.stepMenu.keyDelete')),
              onSelect: () => void removeStep(s, i),
            },
          ] as Array<MenuItem | 'separator'>)),
    ];
  };
  /** Raccourcis de la liste : seulement quand le focus est sur une vignette d'étape. */
  const onStepShortcut = (e: KeyboardEvent<HTMLElement>, s: StepRow, i: number) => {
    if (readOnly || !(e.target as HTMLElement).classList.contains('step')) return false;
    const cmd = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();
    const end = isEnd(s, i);
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) moveBy(i, e.key === 'ArrowUp' ? -1 : 1);
    else if (cmd && k === 'c' && !end) copyStep(s, i);
    else if (cmd && k === 'v') void pasteAfter(i);
    else if (cmd && k === 'x' && !end) cutStep(s, i);
    else if (cmd && k === 'd' && !end) void duplicateStep(s, i);
    else if (cmd && e.shiftKey && k === 'h') hide.toggle(s, i);
    else if (!cmd && (e.key === 'Delete' || e.key === 'Backspace') && !end) void removeStep(s, i);
    else return false;
    e.preventDefault();
    return true;
  };

  const addItems: Array<MenuItem | 'separator'> = [
    // EDT-03 : ordre et libellés de la maquette
    {
      label: t('editor.add.capture'),
      icon: <MousePointerClick />,
      onSelect: () => capture?.open(editor.steps[current]?.id ?? null),
    },
    { label: t('editor.add.image'), icon: <ImagePlus />, onSelect: () => file.current?.click() },
    // P1-2 (spec editeur-densite-p1.md §2.4) : étapes copiées d'une autre démo de l'espace
    { label: t('editor.add.fromDemo'), icon: <Layers />, onSelect: () => setImporting(true) },
    {
      label: t('editor.addTextStep'),
      icon: <Type />,
      onSelect: () => void editor.addTextStep(current, t('editor.newTextStep'), undefined, onSelect),
    },
    {
      label: t('editor.add.popup'),
      icon: <MessageCircle />,
      onSelect: () =>
        void editor.addTextStep(
          current,
          t('editor.advanced.stepTypes.popup'),
          { display: 'popup' },
          onSelect,
        ),
    },
    // EXT-02 §6.1 : fenêtre image + texte
    {
      label: t('editor.advanced.stepTypes.window'),
      icon: <AppWindow />,
      onSelect: () =>
        void editor.addTextStep(current, t('editor.window.newTitle'), { display: 'window' }, onSelect),
    },
    {
      label: t('editor.advanced.stepTypes.choice'),
      icon: <GitBranch />,
      onSelect: () =>
        void editor.addTextStep(
          current,
          t('editor.advanced.choice.question'),
          {
            display: 'popup',
            choices: [1, 2].map((n) => ({
              label: t('editor.advanced.choice.option', { n }),
              action: { type: 'end' as const },
            })),
          },
          onSelect,
        ),
    },
    // L17-02 : étape Avant / Après (captures choisies ensuite dans le panneau)
    {
      label: t('editor.add.beforeAfter'),
      icon: <Layers />,
      onSelect: () => void editor.addBeforeAfterStep(current, t('editor.ba.newTitle'), onSelect),
    },
    'separator',
    // EDT-08 : le formulaire de lead se place avant l'étape courante (un seul formulaire par démo)
    {
      label: t('editor.add.form'),
      icon: <ClipboardList />,
      onSelect: () =>
        void (async () => {
          const target = editor.steps[current];
          if (!target) return;
          const form = editor.forms[0] ?? (await editor.createForm(ws?.name ?? ''));
          if (!form) return;
          await placeForm(form.id, current);
          onSelectForm?.(current, form.id);
        })(),
    },
  ];

  // EDT-04 : au clavier, le focus suit les flèches ; Espace « saisit » l'étape, les flèches la
  // déplacent, Espace la pose, Échap la repose.
  const [grabbed, setGrabbed] = useState<number | null>(null);
  const [announce, setAnnounce] = useState('');
  const listRef = useRef<HTMLOListElement>(null);
  /** CR-02 : première étape dont une image importée n'est pas vérifiée. */
  const toVerify = editor.steps.findIndex((s) => importedCount(s) > 0 && !verification(s));
  // MOTION-01 : réordonnancement, ajout ou retrait d'une étape : les autres glissent à leur place (FLIP)
  useFlip(listRef, editor.steps.map((x) => x.id).join());
  const focusStep = useFocusStep(listRef);
  function onRailKey(e: React.KeyboardEvent, i: number) {
    const n = editor.steps.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      const to = Math.min(n - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)));
      if (to === i) return;
      if (grabbed !== null && !readOnly) {
        const shown = () => {
          setGrabbed(to);
          onSelect(to);
          focusStep(to, editor.steps[i]?.id);
        };
        void editor.moveStep(i, to, shown).then(() => {
          setAnnounce(t('editor.stepMove.moved', { n: to + 1, total: n }));
        });
      } else {
        onSelect(to);
        focusStep(to, editor.steps[to]?.id);
      }
    } else if (e.key === ' ' && !readOnly) {
      e.preventDefault();
      e.stopPropagation();
      if (grabbed === null) {
        setGrabbed(i);
        setAnnounce(t('editor.stepMove.grabbed', { n: i + 1 }));
      } else {
        setGrabbed(null);
        setAnnounce(t('editor.stepMove.dropped', { n: i + 1 }));
      }
    } else if (e.key === 'Escape' && grabbed !== null) {
      e.preventDefault();
      e.stopPropagation();
      setGrabbed(null);
      setAnnounce(t('editor.stepMove.dropped', { n: i + 1 }));
    }
  }

  // SEL-M : étapes cochées, distinctes de l'étape ouverte sur le canevas
  const sel = useStepSelection(
    editor.steps.map((s) => s.id),
    (id) => {
      const i = editor.steps.findIndex((s) => s.id === id);
      return i >= 0 && !isEnd(editor.steps[i]!, i);
    },
    !readOnly && !collapsed,
  );
  const act = useSelectionActions({ editor, sel, hide, remove, current, onSelect, focusStep });

  /** Déplacer le formulaire dans le rail = changer l'étape qu'il précède. */
  async function placeForm(formId: string, to: number) {
    const target = editor.steps[to];
    if (!target) return;
    for (const s of editor.steps)
      if (s.gate_form_id === formId && s.id !== target.id) editor.updateStep(s.id, { gate_form_id: null });
    if (target.gate_form_id !== formId) editor.updateStep(target.id, { gate_form_id: formId });
  }

  // Emplacement du menu ⋯ dans l'en-tête du panneau Étape (rendu par ToolPanel après la liste)
  const [menuSlot, setMenuSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    setMenuSlot(headerMenu ? document.getElementById('ed-tool-menu') : null);
  }, [headerMenu]);
  const cur = editor.steps[current];

  return (
    <>
      {menuSlot &&
        cur &&
        !readOnly &&
        createPortal(
          <Menu wide label={t('editor.stepMenu.headerActions')} items={stepMenu(cur, current)} />,
          menuSlot,
        )}
      {emptySlot &&
        !readOnly &&
        createPortal(
          <Menu
            label={t('editor.addStep')}
            trigger={{ icon: <Plus />, text: t('editor.addStep'), primary: true }}
            items={addItems}
          />,
          emptySlot,
        )}
      {confirmDialog}
      {/* Lot 3 : en-tête (nom et nombre), puis « Ajouter une étape » en bouton pleine largeur ; SEL-M : la barre des étapes
          cochées prend leur place */}
      <SelectionBar sel={sel} act={act}>
        <div className="rail-head">
          {!collapsed && (
            <b className="t-label">
              {t('editor.steps')} <span className="subtle">{editor.steps.length}</span>
            </b>
          )}
        </div>
        {!readOnly && !collapsed && (
          <div className="rail-foot">
            <Menu
              label={t('editor.addStep')}
              align="start"
              trigger={{ icon: <Plus />, text: t('editor.addStep'), block: true }}
              items={addItems}
            />
          </div>
        )}
      </SelectionBar>
      {collapsed && (
        <>
          {/* COL-02 : rail de 48 px. « Ajouter une étape » en haut, un filet, puis une pastille par étape */}
          {!readOnly && (
            <div className="rail-pills__add">
              <Menu label={t('editor.addStep')} align="start" icon={<Plus />} items={addItems} />
            </div>
          )}
          <ol className="rail-pills" aria-label={t('editor.steps')}>
            {editor.steps.map((s, i) => (
              <li key={s.id}>
                <button
                  type="button"
                  className={`rail-pill${isHidden(s) ? ' is-hidden' : ''}`}
                  aria-current={i === current && !selectedFormId ? 'step' : undefined}
                  aria-label={t(statusName(s) ?? 'editor.stepPill', {
                    n: num(i),
                    title: s.title || t('editor.untitled'),
                  })}
                  data-tip={s.title || t('editor.untitled')}
                  data-tip-side="right"
                  onClick={() => onSelect(i)}
                >
                  {num(i)}
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
      {!readOnly && (
        <input
          ref={file}
          type="file"
          /* COMP-01 §5 : le champ reste dans la page, masqué à l'œil et relié à son bouton */
          id="steplist-file"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          /* Ouvert par l'entrée « Image » du menu « Ajouter une étape » : le champ porte son nom */
          aria-label={t('editor.add.image')}
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            // EXT-02 §8.2 : « Importer des images à cet endroit » insère après l'étape choisie
            const at = importAfter.current === undefined ? current : importAfter.current;
            importAfter.current = undefined;
            // REV-07 : avertissement à l'import (aucune détection automatique)
            if (f)
              void editor.addImageStep(at, f, onSelect).then((r) => {
                if (r) noteImport(editor.demo!.id);
              });
            e.target.value = '';
          }}
        />
      )}
      <span className="sr-only" aria-live="assertive">
        {announce}
      </span>
      {importing && ws && editor.demo && (
        <StepsImportDialog
          workspaceId={ws.id}
          demoId={editor.demo.id}
          onClose={() => setImporting(false)}
          onAdd={(src) => void importSteps(src)}
        />
      )}
      {capture && ws && (
        <CaptureMoreDialog
          capture={capture}
          editor={editor}
          workspaceId={ws.id}
          onImport={(afterId) => {
            importAfter.current = afterId ? editor.steps.findIndex((x) => x.id === afterId) : -1;
            file.current?.click();
          }}
        />
      )}
      <ImportNotice
        demoId={editor.demo?.id}
        left={unverifiedCount(editor.steps)}
        asToast={collapsed}
        onSee={
          toVerify >= 0 && onSeeImported && !readOnly
            ? { n: toVerify + 1, open: () => onSeeImported(toVerify) }
            : undefined
        }
      />
      <ol
        className={`rail-list${sel.count ? ' is-picking' : ''}`}
        aria-label={t('editor.railLabel')}
        ref={listRef}
        onKeyDown={act.listKey}
      >
        {capture?.pending && capture.at < 0 && <CaptureProvisional capture={capture} />}
        {editor.steps.map((s, i) => {
          // F7 : vignette d'une étape vidéo = image de sa première pause, sinon icône de lecture
          const firstFrame = s.kind === 'video' ? Object.values(asVideo(s.video).frames)[0] : undefined;
          const thumbPath = s.image_path ?? firstFrame;
          const url = thumbPath ? editor.imageUrls[thumbPath] : undefined;
          const chapter = chapterTitle(s.chapter_id);
          const showChapter = chapter && chapterTitle(editor.steps[i - 1]?.chapter_id ?? null) !== chapter;
          const form = s.gate_form_id ? editor.forms.find((f) => f.id === s.gate_form_id) : undefined;
          const formSelected = !!form && selectedFormId === form.id;
          return (
            <Fragment key={s.id}>
              {form && (
                <li key={`f-${form.id}`} className="rail-li rail-li--form">
                  <button
                    type="button"
                    className="step step--form"
                    aria-current={formSelected ? 'step' : undefined}
                    onClick={() => onSelectForm?.(i, form.id)}
                  >
                    <span className="n" aria-hidden="true" />
                    <span className="th th--form" aria-hidden="true">
                      <ClipboardList />
                    </span>
                    <span className="meta">
                      <b>{form.title || t('editor.leadForm')}</b>
                      <span className="icons">{t('editor.form.beforeStep', { n: num(i) })}</span>
                    </span>
                  </button>
                  {/* Même menu ⋯ que les étapes, avec les entrées qui valent pour un formulaire */}
                  {!readOnly && (
                    <span className="rail-acts">
                      <Menu
                        wide
                        label={t('editor.form.actions')}
                        items={[
                          {
                            label: t('editor.stepMenu.edit'),
                            icon: <Pencil />,
                            onSelect: () => onSelectForm?.(i, form.id),
                          },
                          {
                            label: t('editor.moveUp'),
                            icon: <ArrowUp />,
                            disabled: i === 0,
                            hint: i === 0 ? t('menuWhy.first') : undefined,
                            onSelect: () =>
                              void placeForm(form.id, i - 1).then(() => onSelectForm?.(i - 1, form.id)),
                          },
                          {
                            label: t('editor.moveDown'),
                            icon: <ArrowDown />,
                            disabled: i === editor.steps.length - 1,
                            hint: i === editor.steps.length - 1 ? t('menuWhy.last') : undefined,
                            onSelect: () =>
                              void placeForm(form.id, i + 1).then(() => onSelectForm?.(i + 1, form.id)),
                          },
                          'separator',
                          {
                            label: t('common.delete'),
                            icon: <Trash2 />,
                            danger: true,
                            onSelect: () =>
                              void deleteFormWithUndo(live.current, form, ask, toast, t).then(
                                (done) => done && onSelect(i),
                              ),
                          },
                        ]}
                      />
                    </span>
                  )}
                </li>
              )}
              <li
                data-flip={s.id}
                draggable={!readOnly}
                onDragStart={(e) => {
                  setDragFrom(i);
                  if (sel.has(s.id) && sel.count > 1)
                    dragGhost(e, varText(s.title) || t('editor.untitled'), sel.count);
                }}
                onDragOver={(e) => {
                  // MEDIA-01 : un fichier glissé sur la carte d'une étape image remplace sa capture
                  if (e.dataTransfer.types.includes('Files')) {
                    if (s.kind !== 'image' || !onReplaceImage || readOnly) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'copy';
                    setFileOver(i);
                    return;
                  }
                  e.preventDefault();
                  setOver(i);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFileOver(null);
                }}
                onDragEnd={() => {
                  setDragFrom(null);
                  setOver(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.files[0];
                  if (dropped && dragFrom === null) {
                    setFileOver(null);
                    if (s.kind === 'image' && onReplaceImage && !readOnly) onReplaceImage(i, dropped);
                    return;
                  }
                  const dragged = dragFrom === null ? undefined : editor.steps[dragFrom]?.id;
                  if (dragged && sel.has(dragged) && sel.count > 1) act.drop(dragged, s.id);
                  else if (dragFrom !== null && dragFrom !== i) {
                    void editor.moveStep(dragFrom, i);
                    onSelect(i);
                  }
                  setDragFrom(null);
                  setOver(null);
                }}
                className={`rail-li${fileOver === i ? ' is-file-over' : ''}`}
              >
                {showChapter && <div className="rail-chapter">{chapter}</div>}
                {over === i && dragFrom !== null && dragFrom !== i && (
                  <div className="insert" aria-hidden="true" />
                )}
                {sel.selectable(s.id) && (
                  <StepCheck
                    id={s.id}
                    label={t(isHidden(s) ? 'editor.selection.selectHidden' : 'editor.selection.select', {
                      n: num(i),
                      title: varText(s.title) || t('editor.untitled'),
                    })}
                    sel={sel}
                    onKey={(e) => act.key(e, i, false)}
                  />
                )}
                <button
                  type="button"
                  className={`step${grabbed === i ? ' is-grabbed' : ''}${isHidden(s) ? ' is-hidden' : ''}${sel.has(s.id) ? ' is-picked' : ''}`}
                  aria-current={i === current && !selectedFormId && !capture?.picked ? 'step' : undefined}
                  data-step-index={i}
                  onClick={(e) => {
                    if (!act.click(e, s.id)) onSelect(i);
                  }}
                  onKeyDown={(e) => {
                    if (!act.key(e, i, grabbed !== null) && !onStepShortcut(e, s, i)) onRailKey(e, i);
                  }}
                  onContextMenu={(e) => {
                    // Clic droit : le même menu que « … »
                    if (readOnly) return;
                    e.preventDefault();
                    (
                      e.currentTarget.parentElement?.querySelector(
                        '.rail-acts .menu-trigger',
                      ) as HTMLElement | null
                    )?.click();
                  }}
                >
                  {!readOnly && (
                    <span className="grip" aria-hidden="true">
                      <GripVertical />
                    </span>
                  )}
                  {/* P2-3 : étape masquée ou bulle à placer, nommée d'une phrase ; numéro, vignette et titre restent à l'œil */}
                  {statusName(s) && (
                    <span className="sr-only">
                      {t(statusName(s)!, {
                        n: num(i),
                        title: varText(s.title) || t('editor.untitled'),
                      })}
                    </span>
                  )}
                  <span className="n" aria-hidden={!!statusName(s) || undefined}>
                    {num(i)}
                  </span>
                  <span className="th" aria-hidden={!!statusName(s) || undefined}>
                    {url ? (
                      <>
                        {/* L25-02 : vignette recadrée comme la capture */}
                        <img
                          src={url}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          style={cropImageStyle(asCrop((s.options as { crop?: unknown } | null)?.crop))}
                        />
                        {(() => {
                          // EDT-04 : point du premier hotspot sur la vignette
                          const h = editor.hotspots.find((x) => x.step_id === s.id);
                          return h && !unanchored(s) ? (
                            <span
                              className="th-dot"
                              style={{ left: `${(h.x + h.w / 2) * 100}%`, top: `${(h.y + h.h / 2) * 100}%` }}
                            />
                          ) : null;
                        })()}
                      </>
                    ) : s.kind === 'video' ? (
                      <Play aria-hidden="true" className="th-missing" />
                    ) : s.kind === 'html' ? (
                      <HtmlThumb
                        label={s.title || t('editor.untitled')}
                        url={s.html_path ? editor.imageUrls[s.html_path] : undefined}
                        width={(s.html_meta as { viewport?: { w?: number } } | null)?.viewport?.w ?? 1280}
                        height={(s.html_meta as { viewport?: { h?: number } } | null)?.viewport?.h ?? 800}
                      />
                    ) : s.kind === 'text' ? (
                      <span className="th-card fd-player-scope">{s.title || t('editor.untitled')}</span>
                    ) : s.to_capture ? (
                      <span className="th-tocapture">
                        <Camera aria-hidden="true" />
                        {t('editor.toCapture.badge')}
                      </span>
                    ) : (
                      <ImageOff aria-hidden="true" className="th-missing" />
                    )}
                    {isHidden(s) && (
                      <span className="hidstep-badge">
                        <EyeOff aria-hidden="true" />
                        {t('editor.hiddenStep.badge')}
                      </span>
                    )}
                    {/* Une étape masquée n'est pas publiée : son badge passe devant */}
                    {!isHidden(s) && toPlace(s) && (
                      <span className="hidstep-badge">
                        <MapPinOff aria-hidden="true" />
                        {t('editor.toPlace.badge')}
                      </span>
                    )}
                    <RailWho people={presence[s.id] ?? []} names={presenceNames} />
                    <DetectBadge step={s} />
                    {!!findHits?.[i] && (
                      <span className="rail-hits">
                        <span aria-hidden="true">{findHits[i]}</span>
                        <span className="sr-only">{t('editor.find.railHits', { count: findHits[i] })}</span>
                      </span>
                    )}
                  </span>
                  <span className="meta">
                    <StepName title={varText(s.title) || t('editor.untitled')} quiet={!!statusName(s)} />
                    {/* EXT-02 §8.4 : étape ajoutée par la capture, jusqu'à sa première ouverture */}
                    {capture?.fresh.includes(s.id) ? (
                      <span className="fd-badge rail-new">{t('editor.captureMore.new')}</span>
                    ) : (
                      arrived.includes(s.id) && (
                        <span className="fd-badge rail-arrived">{t('editor.arrival.new')}</span>
                      )
                    )}
                    {/* L25-06 : l'étape change d'onglet */}
                    {tabChanged(editor.steps, i) && (
                      <span className="rail-tab">
                        <PanelsTopLeft aria-hidden="true" />
                        {t('editor.capture.railTab', { n: stepTab(s)!.n })}
                      </span>
                    )}
                    <span className="icons">
                      <StepBadges
                        step={s}
                        hotspots={editor.hotspots.filter((h) => h.step_id === s.id).length}
                        isLast={i === editor.steps.length - 1}
                        outside={editor.hotspots.some((h) => h.step_id === s.id && outOfFrame(h))}
                        railDest={(a) => railDest(a, i)}
                      />
                      {(openComments[s.id] ?? 0) > 0 && (
                        <span className="rail-comments">
                          <MessageSquare aria-hidden="true" />
                          <span aria-hidden="true">
                            {openComments[s.id]! > 99 ? '99+' : openComments[s.id]}
                          </span>
                          <span className="sr-only">
                            {t('editor.comments.railBadge', { count: openComments[s.id] })}
                          </span>
                        </span>
                      )}
                    </span>
                  </span>
                </button>
                {/* P1-1 : « Lire depuis ici » et le menu de l'étape, au survol, au focus et sur l'étape choisie */}
                <span className="rail-acts">
                  {onPlayFrom && (
                    <button
                      type="button"
                      className="rail-act"
                      aria-label={t('editor.stepMenu.playFrom', { n: num(i) })}
                      title={t('editor.stepMenu.playFromShort')}
                      onClick={() => onPlayFrom(i)}
                    >
                      <Play aria-hidden="true" />
                    </button>
                  )}
                  {!readOnly && (
                    <Menu wide label={t('editor.stepMenu.actions', { n: num(i) })} items={stepMenu(s, i)} />
                  )}
                </span>
              </li>
              {capture?.pending && capture.at === i && <CaptureProvisional capture={capture} />}
            </Fragment>
          );
        })}
      </ol>
      {onDeleted && !collapsed && !readOnly && <DeletedStepsLink editor={editor} onOpen={onDeleted} />}
      {/* REV-08 : le quiz (après la dernière étape) est visible dans le rail et s'ouvre en un clic */}
      {/* L38-6 : toujours présent pour un éditeur : « Ajouter un quiz », ou questions et seuil */}
      {editor.demo && (editor.questions.length > 0 || !readOnly) && (
        <Link
          className={`rail-quiz${editor.questions.length ? '' : ' rail-quiz--add'}`}
          to={`/demos/${editor.demo.id}/quiz`}
          // Rail replié : le lien est une icône, son texte reste son nom (infobulle à droite)
          data-tip={
            collapsed
              ? editor.questions.length
                ? t('editor.quiz.title')
                : t('editor.railQuizAdd')
              : undefined
          }
          data-tip-side={collapsed ? 'right' : undefined}
        >
          <ListChecks aria-hidden="true" />
          <span>
            {!editor.questions.length
              ? t('editor.railQuizAdd')
              : asSettings(editor.demo.settings).quiz?.mode === 'survey'
                ? t('editor.railQuiz', { count: editor.questions.length })
                : t('editor.railQuizThreshold', {
                    count: editor.questions.length,
                    pct: `${asSettings(editor.demo.settings).quiz?.threshold ?? 70}\u00a0%`,
                  })}
          </span>
        </Link>
      )}
    </>
  );
}

/** r013 : étapes que l'extension garde encore dans le navigateur, puis l'endroit où arrivent les suivantes. */
function CaptureProvisional({ capture }: { capture: CaptureMore }) {
  const { live, at } = capture;
  return (
    <>
      {live && (
        <LiveRows
          live={live}
          thumbs={capture.thumbs}
          from={at + 2}
          selected={capture.picked?.id ?? null}
          onSelect={capture.pick}
        />
      )}
      {(!live || live.state === 'recording' || live.state === 'paused') && (
        <CaptureMoreMarker n={at + 1 + (live?.steps.length ?? 0)} receiving={capture.receiving} />
      )}
    </>
  );
}

/** Icônes d'état d'une étape dans le rail (ED10). */
function StepBadges({
  step,
  hotspots,
  isLast,
  outside = false,
  railDest,
}: {
  step: StepRow;
  hotspots: number;
  isLast: boolean;
  /** L25-10 : destination d'une règle de suite, en clair (« 7 », « Les bases », « Fin »). */
  railDest: (a: ChoiceAction) => string;
  /** L25-02 : un hotspot sort du cadre après un recadrage (alerte, publication non bloquée). */
  outside?: boolean;
}) {
  const { t } = useTranslation();
  const blurs = Array.isArray(step.blurs) ? step.blurs.length : 0;
  const opts = asStepOptions(step.options);
  const items = [
    outside && { icon: <TriangleAlert className="rail-warn" />, label: t('editor.crop.outside') },
    opts.choices.length > 0 && {
      icon: <GitBranch />,
      // L22-09 : « n règles » (règles de suite du menu de choix)
      label: t('editor.branch.railRules', { count: branchOf(opts).rules.length }),
    },
    // L25-10 : flèche secondaire vers chaque destination des règles de suite
    !opts.choices.length &&
      condRules(opts).length > 0 && {
        icon: <CornerDownRight />,
        label: t('editor.rules.rail', {
          dests: condRules(opts)
            .map((r) => railDest(r.goto))
            .join(', '),
        }),
      },
    !opts.choices.length &&
      step.kind === 'text' &&
      opts.display === 'popup' && { icon: <MessageCircle />, label: t('editor.advanced.stepTypes.popup') },
    !opts.choices.length &&
      step.kind === 'text' &&
      opts.display === 'window' && { icon: <AppWindow />, label: t('editor.advanced.stepTypes.window') },
    // EDT-04 : icône de type pour l'étape de texte ou de fin
    !opts.choices.length &&
      step.kind === 'text' &&
      opts.display === 'screen' &&
      (isLast
        ? { icon: <Flag />, label: t('editor.end.title') }
        : { icon: <Type />, label: t('editor.end.textTitle') }),
    step.kind === 'before_after' && { icon: <Layers />, label: t('editor.add.beforeAfter') },
    step.kind === 'video' && { icon: <Play />, label: t('editor.video.kind') },
    step.kind === 'html' && { icon: <Code />, label: t('editor.html.kind') },
    // L28-02 : étape avec voix off
    // L30-10 : voix de synthèse appliquée, repère « IA »
    step.voice_path &&
      ((step.options as { aiVoice?: boolean } | null)?.aiVoice
        ? { icon: <AudioLines />, label: t('editor.voice.railIconAi'), ai: true }
        : { icon: <AudioLines />, label: t('editor.voice.railIcon') }),
    hotspots > 0 && { icon: <Target />, label: t('editor.badgeHotspots', { count: hotspots }) },
    step.gate_form_id && { icon: <ClipboardList />, label: t('editor.badgeForm') },
    step.cta && { icon: <MousePointerClick />, label: t('editor.badgeCta') },
    step.zoom && { icon: <ZoomIn />, label: t('editor.badgeZoom') },
    blurs > 0 && { icon: <Droplet />, label: t('editor.badgeBlurs', { count: blurs }) },
  ].filter(Boolean) as Array<{ icon: React.ReactNode; label: string; ai?: boolean }>;
  if (!items.length) return null;
  // Trois icônes au plus : le reste se lit dans « +2 », sur l'infobulle et pour les lecteurs d'écran
  const rest = items.slice(3).map((b) => b.label.replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase()));
  const also = rest.length ? t('editor.badgeMore', { list: rest.join(', ') }) : '';
  return (
    <>
      {items.slice(0, 3).map((b) => (
        <span
          key={b.label}
          title={b.label}
          aria-label={b.label}
          role="img"
          className={b.ai ? 'rail-ai' : undefined}
        >
          {b.icon}
          {b.ai && <span aria-hidden="true">{t('ai.badge')}</span>}
        </span>
      ))}
      {also && (
        <span className="rail-more" title={also} aria-label={also} role="img">
          <span aria-hidden="true">+{rest.length}</span>
        </span>
      )}
    </>
  );
}

/** ED-01 : données repérées à la capture et encore lisibles, sur la vignette. */
function DetectBadge({ step }: { step: StepRow }) {
  const { t } = useTranslation();
  // Étape masquée : rien n'en est publié, ses données ne sont plus à vérifier
  const count = isHidden(step) ? 0 : openDetections(step).length;
  if (!count) return null;
  const label = t('editor.detect.badge', { count });
  return (
    <span className="th-alert" role="img" aria-label={label} title={label}>
      <TriangleAlert aria-hidden="true" />
    </span>
  );
}

/** Pages HTML déjà lues, par adresse signée : une vignette ne relit pas la page à chaque rendu. */
const thumbDocs = new Map<string, Promise<string>>();

/**
 * Lot B (recette UX §3.3) : vignette d'une étape HTML, rendu réduit de la page copiée (sans script,
 * sandbox vide, hors de l'ordre de tabulation) ; le type « HTML » passe en pastille dans le coin.
 */
function HtmlThumb({
  label,
  url,
  width,
  height,
}: {
  label: string;
  url: string | undefined;
  width: number;
  height: number;
}) {
  const [doc, setDoc] = useState<string | null>(null);
  const box = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    let p = thumbDocs.get(url);
    if (!p) {
      p = fetch(url).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))));
      thumbDocs.set(url, p);
      p.catch(() => thumbDocs.delete(url));
    }
    p.then((html) => alive && setDoc(thumbSrcdoc(html))).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [url]);
  useEffect(() => {
    const el = box.current?.parentElement;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, doc]);
  return (
    <>
      {doc ? (
        <span className="th-html" ref={box} aria-hidden="true">
          <iframe
            srcDoc={doc}
            sandbox=""
            tabIndex={-1}
            title={label}
            loading="lazy"
            style={{ width, height, transform: `scale(${scale})` }}
          />
        </span>
      ) : (
        <span ref={box} hidden />
      )}
      <Code aria-hidden="true" className={doc ? 'th-kind' : 'th-missing'} />
    </>
  );
}

/**
 * Lot B (recette UX §3.3) : nom d'une étape sur deux lignes au plus, nom complet en infobulle. Un nom
 * « Écran · Partie » montre l'écran (petit, gris) puis la partie, qui distingue les étapes entre elles.
 */
function StepName({ title, quiet }: { title: string; quiet: boolean }) {
  const cut = title.indexOf(' · ');
  return (
    <span className="rail-name" aria-hidden={quiet || undefined} data-tip={title} data-tip-side="right">
      {cut > 0 ? (
        <>
          <span className="rail-screen">{title.slice(0, cut)}</span>
          <b className="rail-part">{title.slice(cut + 3)}</b>
        </>
      ) : (
        <b>{title}</b>
      )}
    </span>
  );
}
