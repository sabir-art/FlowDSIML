import i18n from '../../i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { moveItem } from '@flowdsiml/core';
import type { Json, TablesUpdate } from '@flowdsiml/supabase-types';
import {
  chaptersOf,
  copyFile,
  deleteChapterRow,
  deleteFormRow,
  deleteHotspotRow,
  deleteQuizQuestionRow,
  deleteStepRow,
  deleteSteps,
  deleteVariableRow,
  demoById,
  editorLoad,
  formsOf,
  hotspotsOf,
  hotspotsOfSteps,
  insertChapterRow,
  insertFormRow,
  insertHotspotRow,
  insertQuizQuestionRow,
  insertStepRow,
  insertStepRows,
  insertHotspotRows,
  insertVariableRow,
  quizQuestionsOf,
  restoreAgentAction,
  restoreDraft,
  restoreSteps,
  restoreVersion,
  softDeleteSteps,
  trashSteps,
  signedUrl,
  signedUrls,
  stepsByIds,
  stepsOf,
  trashHotspots,
  trashQuestions,
  updateQuizQuestionRow,
  updateRow,
  updateStepRow,
  updateStepReturning,
  uploadFile,
  variablesOf,
  removeFiles,
} from './api';
import { titleFromFile } from './fileTitle';
import { copySteps } from './steps-import/copySteps';
import { formRewire } from './formDelete';
import { anchorOptions, unanchored } from './bubbleAnchor';
import type { ChapterRow, DemoRow, FormRow, HotspotRow, QuestionRow, StepRow, VariableRow } from './types';
import { asVideo } from './video/videoModel';
import { isMissingFunction } from '../demos/home';
import { asLayers } from '../../lib/layers';
import { plainFile } from '../../lib/plainImage';
import { newAnswerId } from './quizValidation';
import { GIVE_UP_AFTER, createSaveQueue, type SaveState } from './saveQueue';
import {
  arrange,
  describeEntry,
  many,
  type Change,
  type HistoryEntry,
  type Patch,
  type StepVerb,
  type StructOp,
  type UndoLabel,
} from './history/undoHistory';
import { dropVerification, setVerified } from './importedImages';

type Table = 'demos' | 'steps' | 'hotspots' | 'chapters' | 'forms' | 'variables' | 'quiz_questions';
/** Modification de l'assistant : mêmes lignes qu'une saisie manuelle (docs/tech/assistant-agent.md §1.5). */
export type AgentChange = {
  table: 'steps' | 'hotspots' | 'chapters' | 'demos' | 'quiz_questions' | 'variables' | 'forms';
  id: string;
  before: Patch;
  after: Patch;
};
/**
 * Action de structure de l'assistant (A3b) : étape de texte ajoutée, étapes déplacées, chapitre créé. Même forme que
 * `StructOp` de assistant/agentStructure.ts (l'éditeur ne dépend pas de l'assistant).
 */
export type AgentStructOp =
  | { op: 'add_step'; at: number; title: string; body: string; created?: string }
  | { op: 'move_steps'; before: string[]; after: string[] }
  | {
      op: 'add_chapter';
      title: string;
      steps: string[];
      previous: Record<string, string | null>;
      created?: string;
    }
  /** Variable de l'espace créée (AGENT-01 §1 quater) ; `created` : son identifiant. */
  | { op: 'add_variable'; key: string; label: string; value: string; created?: string }
  /** Variable de l'espace supprimée (utilisée nulle part) ; `removed` : la ligne, pour l'annulation. */
  | { op: 'delete_variable'; id: string; removed?: Record<string, unknown> }
  /** Formulaire supprimé (§1 quinquies) ; `removed` : la ligne, `steps` : les étapes qui l'affichaient. */
  | { op: 'delete_form'; id: string; removed?: Record<string, unknown>; steps?: string[] }
  /** Questions à choix unique ajoutées au quiz (A3d). */
  | {
      op: 'add_questions';
      rows: Array<{ prompt: string; answers: Array<{ label: string; correct: boolean }> }>;
      created?: string[];
    }
  /** Suppressions de classe C (C1), confirmées dans la fenêtre ; les lignes retirées sont gardées pour l'annulation. */
  /** `log` : ligne d'Historique (AGENT-03) ; l'annulation passe alors par le même rétablissement que l'Historique. */
  | { op: 'delete_steps'; ids: string[]; order?: string[]; log?: number }
  /** Bulles à la corbeille : `trash` l'entrée de corbeille, `log` la ligne d'Historique qui la rétablit. */
  | {
      op: 'delete_hotspots';
      ids: string[];
      removed?: Array<Record<string, unknown>>;
      trash?: string;
      log?: number;
    }
  | { op: 'delete_chapter'; id: string; removed?: Record<string, unknown>; steps?: string[] }
  /** Questions à la corbeille (AGENT-03) : `whole` pour le quiz entier, `trash` l'entrée de corbeille, `log` sa ligne. */
  | {
      op: 'delete_questions';
      ids: string[];
      whole?: boolean;
      removed?: Array<Record<string, unknown>>;
      trash?: string;
      log?: number;
    }
  /** Bulle ajoutée par l'agent sur un élément désigné (boîte de l'élément cliqué, ou sélecteur d'une page HTML). */
  | {
      op: 'add_hotspot';
      stepId: string;
      rect: { x: number; y: number; w: number; h: number };
      sel: string | null;
      title: string;
      body: string;
      created?: string;
    };
/** Résultat de Ctrl Z ou Ctrl Maj Z : ce qui a été défait, et l'étape à montrer (elle vient de revenir). */
export interface UndoDone {
  what: UndoLabel;
  /** Numéro de l'action de structure, celui que rend `deleteSteps`. */
  id?: number;
  /** Action de structure : la sélection peut désigner un élément qui n'existe plus. */
  struct: boolean;
  /** Rang de l'étape revenue ; null : l'affichage ne bouge pas. */
  index: number | null;
}
/** Saisies successives d'un même champ fusionnées en une seule étape d'annulation. */
const COALESCE_MS = 1500;

export type { SaveState };

/**
 * État de l'éditeur + persistance optimiste : chaque modification est appliquée localement
 * immédiatement, puis écrite en base après un court délai (fusion des patchs par ligne).
 */
/** Tout ce que l'éditeur charge au démarrage (RPC editor_load, L32). */
interface EditorData {
  demo: DemoRow;
  steps: StepRow[];
  hotspots: HotspotRow[];
  chapters: ChapterRow[];
  forms: FormRow[];
  variables: VariableRow[];
  questions: QuestionRow[];
}

/** Repli : lectures séparées, si la RPC editor_load n'est pas encore déployée. */
async function loadSeparately(demoId: string): Promise<EditorData | null> {
  const d = await demoById(demoId);
  if (!d.data) return null;
  const [s, h, c, f, v, q] = await Promise.all([
    stepsOf(demoId),
    hotspotsOf(demoId),
    chaptersOf(demoId),
    formsOf(demoId),
    variablesOf(d.data.workspace_id),
    quizQuestionsOf(demoId),
  ]);
  return {
    demo: d.data,
    steps: s.data ?? [],
    hotspots: h.data ?? [],
    chapters: c.data ?? [],
    forms: f.data ?? [],
    variables: v.data ?? [],
    questions: q.data ?? [],
  };
}

export function useDemoEditor(demoId: string) {
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  // L32 : erreur de la requête de démarrage (carte d'erreur et « Réessayer »)
  const [loadError, setLoadError] = useState(false);
  const [demo, setDemo] = useState<DemoRow | null>(null);
  const [steps, setSteps] = useState<StepRow[]>([]);
  const [hotspots, setHotspots] = useState<HotspotRow[]>([]);
  const [chapters, setChapters] = useState<ChapterRow[]>([]);
  const [forms, setForms] = useState<FormRow[]>([]);
  const [variables, setVariables] = useState<VariableRow[]>([]);
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [lastError, setLastError] = useState<unknown>(null);
  // Écriture refusée devenue définitive (GIVE_UP_AFTER échecs de suite) : bandeau et « Réessayer ». Avant, l'état
  // « nouvel essai automatique » suffit ; effacée dès qu'un essai passe (décision du chef, 08/12)
  const [saveError, setSaveError] = useState<unknown>(null);
  // L12 : historique d'annulation (Ctrl Z / Ctrl Maj Z) des modifications de démo, étapes et hotspots
  const undoStack = useRef<HistoryEntry[]>([]);
  const redoStack = useRef<HistoryEntry[]>([]);
  const batchRef = useRef<Change[] | null>(null);
  const [history, setHistory] = useState({ undo: 0, redo: 0 });
  const entrySeq = useRef(0);
  // Une action de structure s'écrit en plusieurs requêtes : Ctrl Z attend la précédente, et lit l'état à jour
  const structBusy = useRef<Promise<unknown> | null>(null);
  /** Ctrl Z ou Ctrl Maj Z en cours, jusqu'à ce que l'action soit rangée dans l'autre pile. */
  const stepBusy = useRef<Promise<unknown> | null>(null);
  /** Dernière écriture des rangs (persistOrder), réussie ou non : la suivante l'attend. */
  const orderBusy = useRef<Promise<unknown>>(Promise.resolve());
  // Actions en cours d'écriture : pas encore dans l'historique tant que le serveur n'a pas répondu
  const running = useRef(new Set<Promise<unknown>>());
  /** Leur nombre, pour l'indicateur : « Enregistrement… » jusqu'à la dernière écriture de l'action. */
  const [writing, setWriting] = useState(0);
  const live = useRef({ steps, hotspots, chapters, forms, questions });
  live.current = { steps, hotspots, chapters, forms, questions };
  const syncHistory = () => setHistory({ undo: undoStack.current.length, redo: redoStack.current.length });
  // Ctrl + Z ou Ctrl + Maj + Z d'une modification de l'assistant : la carte du panneau suit
  const agentListener = useRef<((tag: string, undone: boolean) => void) | null>(null);

  // File d'écriture (saveQueue.ts) : une écriture refusée est remise dans la file, jamais perdue
  const saves = useRef(
    createSaveQueue<Table>({
      write: async ({ table, id, patch }) => {
        const { error } = await updateRow(table, id, patch as TablesUpdate<typeof table>);
        if (error) throw error;
      },
      onState: (st) => {
        setSaveState(st);
        if (st === 'saved') setSaveError(null);
      },
      onError: (e, failures) => {
        if (failures < GIVE_UP_AFTER) return;
        setSaveError(e);
        // Le texte du serveur n'est jamais montré à l'auteur (recette UX) : il va dans la console, pour le support
        if (failures === GIVE_UP_AFTER) console.error('Enregistrement refusé', e);
      },
    }),
  );
  const timer = useRef<number | undefined>(undefined);

  /** Écrit la file ; rend `true` si tout est enregistré. */
  const flush = useCallback(async (): Promise<boolean> => {
    window.clearTimeout(timer.current);
    return saves.current.flush();
  }, []);

  /** Comme la base (private.content_dates_demo) : un changement du contenu date la démo, donc son statut « Modifiée ». */
  const touch = useCallback(() => {
    setDemo((d) => (d ? { ...d, updated_at: new Date().toISOString() } : d));
  }, []);

  const queue = useCallback(
    (table: Table, id: string, patch: Patch) => {
      // Ni les variables de l'espace, ni les notes d'une étape, jamais publiées
      if (
        table === 'demos' ||
        (table !== 'variables' && Object.keys(patch).some((k) => k !== 'presenter_notes'))
      )
        touch();
      saves.current.add(table, id, patch);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), 600);
      setSaveState('saving');
    },
    [flush, touch],
  );

  // Écrit les modifications en attente avant de quitter la page.
  // Reprise des écritures refusées au retour du réseau.
  // r075 (décision du client), étendue le 29/12 : confirmation du navigateur en quittant l'éditeur tant qu'une écriture
  // reste à faire, en échec ou en route : une série « toutes les étapes » s'écrit étape par étape, une action de
  // structure (étape ajoutée, supprimée, déplacée…) en plusieurs requêtes. Jamais une fois tout enregistré
  useEffect(() => {
    // La file est créée une fois et jamais remplacée : la même est libérée au nettoyage
    const queue = saves.current;
    queue.resume();
    const handler = () => void flush();
    const onLeave = (e: BeforeUnloadEvent) => {
      const unsaved = saves.current.busy() || running.current.size > 0;
      void flush();
      if (!unsaved) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onLeave);
    window.addEventListener('online', handler);
    return () => {
      window.removeEventListener('beforeunload', onLeave);
      window.removeEventListener('online', handler);
      void flush();
      // Page quittée : plus de nouvel essai à minuterie
      queue.dispose();
    };
  }, [flush]);

  const signImages = useCallback(async (rows: StepRow[]) => {
    const paths = [
      ...new Set(
        rows
          .flatMap((s) => [
            s.image_path,
            s.before_image_path,
            ...Object.values(asVideo(s.video).frames),
            // L25-01 : capture pleine page (aperçu du défilement)
            (s.options as { fullPage?: { path?: string } } | null)?.fullPage?.path,
            // Images ajoutées par-dessus la capture
            ...asLayers(s.options).map((l) => l.path),
          ])
          .filter((p): p is string => !!p),
      ),
    ];
    // F7 : vidéos et webcams à part (VIDEO-ZOOM-01 §1), bucket videos, signées dans la même table d'adresses
    const videos = rows.flatMap((s) => [s.video_path, s.webcam_path]).filter((p): p is string => !!p);
    // A8 : pages HTML (bucket html)
    const pages = [...new Set(rows.map((s) => s.html_path).filter((p): p is string => !!p))];
    // Sandbox v2 : enregistrements vivants (bucket html_live), pour l'aperçu
    const lives = [...new Set(rows.map((s) => s.html_live_path).filter((p): p is string => !!p))];
    if (!paths.length && !videos.length && !pages.length && !lives.length) return;
    const [img, vid, htm, liv] = await Promise.all([
      paths.length ? signedUrls('captures', paths, 3600) : { data: [] },
      videos.length ? signedUrls('videos', videos, 3600) : { data: [] },
      pages.length ? signedUrls('html', pages, 3600) : { data: [] },
      lives.length ? signedUrls('html_live', lives, 3600) : { data: [] },
    ]);
    setImageUrls((prev) => {
      const next = { ...prev };
      for (const d of [...(img.data ?? []), ...(vid.data ?? []), ...(htm.data ?? []), ...(liv.data ?? [])])
        if (d.path && d.signedUrl) next[d.path] = d.signedUrl;
      return next;
    });
  }, []);

  const fill = useCallback(
    async (data: EditorData) => {
      setDemo(data.demo);
      setSteps(data.steps);
      setHotspots(data.hotspots);
      setChapters(data.chapters);
      setForms(data.forms);
      setVariables(data.variables);
      setQuestions(data.questions);
      await signImages(data.steps);
    },
    [signImages],
  );
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    setNotFound(false);
    // L32 : une seule lecture (editor_load), sinon les lectures séparées (migration pas encore appliquée)
    const one = await editorLoad({ p_demo: demoId });
    let data: EditorData | null;
    if (!one.error) data = (one.data as unknown as EditorData | null) ?? null;
    else if (isMissingFunction(one.error)) data = await loadSeparately(demoId);
    else {
      setLoadError(true);
      setLoading(false);
      return;
    }
    if (!data) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    await fill(data);
    setLoading(false);
  }, [demoId, fill]);
  /** Relit la démo sans squelette : l'éditeur reste en place (VE-02). Refusé : chargement entier, jamais l'ancien contenu. */
  const refresh = useCallback(async () => {
    const { data, error } = await editorLoad({ p_demo: demoId });
    if (error || !data) return load();
    return fill(data as unknown as EditorData);
  }, [demoId, fill, load]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = useCallback(async <T>(fn: () => Promise<T>): Promise<T | undefined> => {
    const p = (async () => {
      try {
        setLastError(null);
        return await fn();
      } catch (e) {
        setLastError(e);
        return undefined;
      }
    })();
    running.current.add(p);
    setWriting(running.current.size);
    void p.finally(() => {
      running.current.delete(p);
      setWriting(running.current.size);
    });
    return p;
  }, []);

  const api = useMemo(() => {
    const apply = (table: Change['table'], id: string, patch: Patch) => {
      if (table === 'demos') setDemo((d) => (d ? { ...d, ...patch } : d));
      if (table === 'steps') setSteps((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
      if (table === 'hotspots')
        setHotspots((list) => list.map((h) => (h.id === id ? { ...h, ...patch } : h)));
      if (table === 'chapters')
        setChapters((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
      if (table === 'quiz_questions')
        setQuestions((list) => list.map((q) => (q.id === id ? { ...q, ...patch } : q)));
      if (table === 'variables')
        setVariables((list) => list.map((v) => (v.id === id ? { ...v, ...patch } : v)));
      // Champs du formulaire modifiés par l'assistant (agent-01-outils-plus-tard.md §4)
      if (table === 'forms') setForms((list) => list.map((f) => (f.id === id ? { ...f, ...patch } : f)));
      queue(table, id, patch);
    };
    const record = (table: Change['table'], id: string, row: Patch | undefined, patch: Patch) => {
      if (!row) return;
      // Champ absent = null (undefined disparaîtrait de la requête et ne serait pas rétabli)
      const before = Object.fromEntries(Object.keys(patch).map((k) => [k, row[k] ?? null]));
      const change: Change = { table, id, before, after: { ...patch } };
      if (batchRef.current) return void batchRef.current.push(change);
      const key = `${table}:${id}:${Object.keys(patch).sort().join(',')}`;
      const top = undoStack.current[undoStack.current.length - 1];
      if (top && top.key === key && Date.now() - top.at < COALESCE_MS) {
        Object.assign(top.changes[0]!.after, patch);
        top.at = Date.now();
      } else {
        undoStack.current.push({ changes: [change], key, at: Date.now() });
        if (undoStack.current.length > 100) undoStack.current.shift();
      }
      redoStack.current = [];
      syncHistory();
    };
    const edit = (table: Change['table'], id: string, row: Patch | undefined, patch: Patch) => {
      record(table, id, row, patch);
      apply(table, id, patch);
    };
    const push = (e: HistoryEntry) => {
      // Version reprise : la démo relue porte déjà sa date
      if (e.struct && e.struct.kind !== 'version') touch();
      undoStack.current.push(e);
      if (undoStack.current.length > 100) undoStack.current.shift();
      redoStack.current = [];
      syncHistory();
    };
    /** Garde une action de structure ; rend son numéro, pour l'« Annuler » de sa notification. */
    const recordStruct = (struct: StructOp, changes: Change[] = []): number => {
      const id = ++entrySeq.current;
      push({ changes, key: null, at: Date.now(), struct, id });
      return id;
    };
    /** Action de structure de l'assistant : même Ctrl Z que les autres, marquée de sa carte (`tag`). */
    const recordAgent = (tag: string, struct: StructOp) =>
      push({ changes: [], key: null, at: Date.now(), struct, tag });
    /** Étape après laquelle insérer, suivie par son identifiant : la liste peut changer pendant l'écriture. */
    const anchorAt = (index: number) => steps[index]?.id ?? null;
    /**
     * Met des étapes neuves à leur place dans la liste du moment, pas dans celle du clic : un autre ajout a pu aboutir
     * entre-temps. `shown` est appelé dès qu'elles s'affichent, avant la fin de l'écriture : l'ajout entre alors dans
     * l'historique (ce qu'on écrit ensuite dans l'étape vient après lui) et la sélection les suit, donc l'ajout suivant
     * part de la bonne étape. Ancre supprimée entre-temps : à la fin ; null : au début.
     */
    const placeSteps = async (
      anchor: string | null,
      added: StepRow[],
      shown: (next: StepRow[], index: number) => void,
    ) => {
      const next = [...live.current.steps];
      const found = anchor ? next.findIndex((x) => x.id === anchor) : -1;
      const at = anchor && found < 0 ? next.length : found + 1;
      next.splice(at, 0, ...added);
      const saved = persistOrder(next);
      shown(next, at);
      await saved;
      return next;
    };
    /** Étapes qui viennent d'être ajoutées, déjà à leur place. */
    const recordAdded = (verb: StepVerb, added: StepRow[], spots: HotspotRow[], next: StepRow[]) =>
      recordStruct({
        kind: 'steps',
        removed: false,
        verb,
        steps: added,
        hotspots: spots,
        order: next.map((x) => x.id),
        // Dupliquer : c'est l'étape d'origine qu'on nomme, juste avant sa copie
        n: next.findIndex((x) => x.id === added[0]?.id) + (verb === 'duplicate' ? 0 : 1),
      });
    /** `byHand` : suppression de l'auteur, gardée dans l'Historique (AG3-6) ; sinon un ajout défait. Rend « encore en ligne ». */
    const dropStepRows = async (ids: string[], shown?: () => void, byHand = false): Promise<boolean> => {
      const { data, error } = await (byHand ? trashSteps(demoId, ids) : softDeleteSteps(ids));
      if (error) throw error;
      setHotspots((l) => l.filter((h) => !ids.includes(h.step_id)));
      const saved = persistOrder(live.current.steps.filter((x) => !ids.includes(x.id)));
      shown?.();
      await saved;
      return (data as { online?: boolean } | null)?.online === true;
    };
    /** Joue une action de structure, à l'endroit (`redo`) ou à l'envers. */
    const playStruct = async (op: StructOp, redo: boolean): Promise<void> => {
      const now = live.current;
      if (op.kind === 'many') {
        for (const x of redo ? op.ops : [...op.ops].reverse()) await playStruct(x, redo);
        return;
      }
      if (op.kind === 'version') {
        const { data, error } = await restoreDraft(op.kept);
        if (error) throw error;
        op.kept = (data as { kept: string }).kept;
        return refresh();
      }
      if (op.kind === 'move') return persistOrder(arrange(now.steps, redo ? op.after : op.before));
      const present = redo !== op.removed;
      if (op.kind === 'steps') {
        const ids = op.steps.map((x) => x.id);
        if (!present) {
          // Contenu du moment : ce qui a été écrit depuis l'ajout revient avec l'étape
          op.steps = now.steps.filter((x) => ids.includes(x.id));
          op.hotspots = now.hotspots.filter((h) => ids.includes(h.step_id));
          return void (await dropStepRows(ids, undefined, op.byHand));
        }
        // Déjà revenues par l'Historique : il n'y a plus rien à défaire
        if (ids.every((id) => now.steps.some((x) => x.id === id))) return;
        const gone = ids.filter((id) => !now.steps.some((x) => x.id === id));
        const { error } = await restoreSteps(demoId, gone);
        if (error) throw error;
        setHotspots((l) => [...l.filter((h) => !ids.includes(h.step_id)), ...op.hotspots]);
        await persistOrder(arrange([...now.steps.filter((x) => !ids.includes(x.id)), ...op.steps], op.order));
        return signImages(op.steps);
      }
      const { id } = op.row;
      if (op.kind === 'hotspot') {
        if (!present) {
          op.row = now.hotspots.find((h) => h.id === id) ?? op.row;
          const { error } = await deleteHotspotRow(id);
          if (error) throw error;
          return setHotspots((l) => l.filter((h) => h.id !== id));
        }
        const { data, error } = await insertHotspotRow(op.row);
        if (error) throw error;
        return setHotspots((l) => [...l.filter((h) => h.id !== id), data]);
      }
      if (op.kind === 'question') {
        const renumber = (l: QuestionRow[]) =>
          l.sort((a, b) => a.position - b.position).map((x, i) => ({ ...x, position: i }));
        if (!present) {
          op.row = now.questions.find((x) => x.id === id) ?? op.row;
          const { error } = await deleteQuizQuestionRow(id);
          if (error) throw error;
          return setQuestions((l) => renumber(l.filter((x) => x.id !== id)));
        }
        const { data, error } = await insertQuizQuestionRow(op.row);
        if (error) throw error;
        // Rétablie avant celle qui a pris sa place
        return setQuestions((l) => renumber([data, ...l.filter((x) => x.id !== id)]));
      }
      // Chapitre et formulaire : la ligne, puis les étapes qui y étaient reliées
      const field = op.kind === 'chapter' ? 'chapter_id' : 'gate_form_id';
      if (!present) {
        op.steps = now.steps.filter((x) => x[field] === id).map((x) => x.id);
        const { error } = await (op.kind === 'chapter' ? deleteChapterRow(id) : deleteFormRow(id));
        if (error) throw error;
        if (op.kind === 'chapter') setChapters((l) => l.filter((c) => c.id !== id));
        else setForms((l) => l.filter((f) => f.id !== id));
        return setSteps((l) => l.map((x) => (x[field] === id ? { ...x, [field]: null } : x)));
      }
      if (op.kind === 'chapter') {
        const { data, error } = await insertChapterRow(op.row);
        if (error) throw error;
        setChapters((l) => [...l.filter((c) => c.id !== id), data].sort((a, b) => a.position - b.position));
      } else {
        const { data, error } = await insertFormRow(op.row);
        if (error) throw error;
        setForms((l) => [...l.filter((f) => f.id !== id), data]);
      }
      // Une étape reliée à autre chose depuis garde son choix
      for (const stepId of op.steps)
        if (now.steps.some((x) => x.id === stepId && !x[field])) apply('steps', stepId, { [field]: id });
    };
    /** Une action de structure à la fois ; rend `true` si elle est écrite. */
    const lockStruct = async (op: StructOp, redo: boolean) => {
      const p = run(async () => {
        await flush();
        await playStruct(op, redo);
        if (op.kind !== 'version') touch();
        return true;
      });
      structBusy.current = p;
      const done = await p;
      if (structBusy.current === p) structBusy.current = null;
      return !!done;
    };
    /**
     * Attend que l'action en cours soit dans l'historique : un Ctrl Z juste après un ajout défait cet ajout, pas l'action
     * d'avant. Un long envoi de fichier ne bloque pas Ctrl Z : 2 s au plus (`until`). La boucle reste dans l'appelant :
     * rien ne doit se glisser entre la dernière vérification et le début de son action.
     */
    const busy = (until: number): Promise<unknown> | null =>
      stepBusy.current ??
      structBusy.current ??
      (running.current.size && Date.now() < until
        ? Promise.race([...running.current, new Promise((r) => setTimeout(r, until - Date.now()))])
        : null);
    const labelOf = (e: HistoryEntry) =>
      describeEntry(e, {
        stepNumber: (id) => live.current.steps.findIndex((x) => x.id === id) + 1,
        stepOfHotspot: (id) => live.current.hotspots.find((h) => h.id === id)?.step_id,
      });
    /** Une touche à la fois : la suivante trouve les deux piles à jour (sinon « refaire » tapé trop tôt était perdu). */
    const oneStep = async <T>(play: () => Promise<T>): Promise<T> => {
      const p = play();
      stepBusy.current = p;
      try {
        return await p;
      } finally {
        if (stepBusy.current === p) stepBusy.current = null;
      }
    };
    /** Ctrl Z (`redo` faux) ou Ctrl Maj Z. Sans action de structure en cours, le champ change tout de suite. */
    const step = async (redo: boolean): Promise<UndoDone | null> => {
      const until = Date.now() + 2000;
      for (let w = busy(until); w; w = busy(until)) await w;
      return oneStep(() => playStep(redo));
    };
    const playStep = async (redo: boolean): Promise<UndoDone | null> => {
      const [from, to] = redo ? [redoStack, undoStack] : [undoStack, redoStack];
      const e = from.current.pop();
      if (!e) return null;
      const what = labelOf(e);
      if (e.struct && !(await lockStruct(e.struct, redo))) {
        // Refusé (réseau) : l'action reste la prochaine à défaire
        from.current.push(e);
        syncHistory();
        return null;
      }
      const changes = redo ? e.changes : [...e.changes].reverse();
      for (const c of changes) apply(c.table, c.id, redo ? c.after : c.before);
      if (redo) e.key = null;
      to.current.push(e);
      syncHistory();
      if (e.tag) agentListener.current?.(e.tag, !redo);
      const back =
        e.struct?.kind === 'steps' && redo !== e.struct.removed ? e.struct.steps[0]?.id : undefined;
      const index = back ? live.current.steps.findIndex((x) => x.id === back) : -1;
      return { what, id: e.id, struct: !!e.struct, index: index < 0 ? null : index };
    };
    /** « Annuler » d'une notification : cette action-là, même si d'autres ont suivi. */
    const undoEntry = async (id: number | undefined): Promise<UndoDone | null> => {
      const until = Date.now() + 2000;
      for (let w = busy(until); w; w = busy(until)) await w;
      const at = undoStack.current.findIndex((x) => x.id === id);
      const e = undoStack.current[at];
      if (!e?.struct) return null;
      if (at === undoStack.current.length - 1) return step(false);
      // Le brouillon entier revient : ce qui a suivi se défait d'abord, et se refait avec Ctrl Maj Z
      if (e.struct.kind === 'version') {
        for (;;) {
          const done = await step(false);
          if (!done || done.id === id) return done;
        }
      }
      const { struct } = e;
      return oneStep(async () => {
        undoStack.current.splice(at, 1);
        const what = labelOf(e);
        const done = await lockStruct(struct, false);
        if (!done) undoStack.current.splice(at, 0, e);
        syncHistory();
        return done ? { what, struct: true, index: null } : null;
      });
    };
    return {
      undoEntry,
      /**
       * VE-02 : le brouillon devient celui d'une version publiée ; la version en ligne ne change pas. Rend le numéro de
       * l'action et le nombre de voix off dont le fichier n'existe plus ; undefined : refusé, rien n'a changé.
       */
      async revertTo(version: { id: string; number: number }) {
        const until = Date.now() + 2000;
        for (let w = busy(until); w; w = busy(until)) await w;
        const p = run(async () => {
          if (!(await flush())) throw new Error('NOT_SAVED');
          const { data, error } = await restoreVersion(version.id);
          if (error) throw error;
          const { kept, voices } = data as { kept: string; voices: number };
          const entry = recordStruct({ kind: 'version', n: version.number, kept });
          await refresh();
          return { entry, voices };
        });
        structBusy.current = p;
        const done = await p;
        if (structBusy.current === p) structBusy.current = null;
        return done;
      },
      updateDemo(patch: Partial<DemoRow>) {
        edit('demos', demoId, demo as Patch | undefined, patch as Patch);
      },
      updateStep(id: string, patch: Partial<StepRow>) {
        const next = dropVerification(
          steps.find((s) => s.id === id),
          patch,
        );
        edit('steps', id, next.row as Patch | undefined, next.patch as Patch);
      },
      updateHotspot(id: string, patch: Partial<HotspotRow>) {
        edit('hotspots', id, hotspots.find((h) => h.id === id) as Patch | undefined, patch as Patch);
      },
      /** Regroupe plusieurs modifications en une seule étape d'annulation (actions de masse). */
      batch(fn: () => void) {
        // r087 (b) : un lot dans un lot (retirer puis poser) reste une seule annulation
        if (batchRef.current) return fn();
        batchRef.current = [];
        try {
          fn();
        } finally {
          const changes = batchRef.current;
          batchRef.current = null;
          if (changes.length) {
            undoStack.current.push({ changes, key: null, at: Date.now() });
            redoStack.current = [];
            syncHistory();
          }
        }
      },
      /** Défait la dernière action, quelle qu'elle soit ; rend ce qui a été défait (null : rien). */
      undo: () => step(false),
      redo: () => step(true),
      // ===== Assistant (AGENT-01 A3a, docs/tech/assistant-agent.md §1.5, §1.6) =====
      // Écritures sans sélection, sans outil ouvert ni défilement : rien ne bouge dans l'éditeur.
      /**
       * Applique une modification de l'assistant : une entrée d'annulation (Ctrl + Z) marquée de sa carte, puis
       * l'écriture tout de suite. Rend `true` quand la sauvegarde est confirmée, `false` si elle a échoué (les
       * écritures restent dans la file, « Réessayer » relance `agentRetry`).
       */
      agentApply(changes: AgentChange[], tag: string): Promise<boolean> {
        for (const c of changes) apply(c.table, c.id, c.after);
        // Champs écrits à la suite d'une action de structure de la même carte : une seule annulation
        const top = undoStack.current[undoStack.current.length - 1];
        if (top?.tag === tag && top.struct) top.changes.push(...changes.map((c) => ({ ...c })));
        else push({ changes: changes.map((c) => ({ ...c })), key: null, at: Date.now(), tag });
        return flush();
      },
      /**
       * Annule une modification de l'assistant (carte, demande, « Tout annuler ») : `patches` porte déjà les valeurs à
       * remettre, champs modifiés depuis par la personne exclus (agentEdits.undoPatches). Son entrée Ctrl + Z est retirée.
       */
      agentRevert(patches: AgentChange[], tag: string): Promise<boolean> {
        for (const c of patches) apply(c.table, c.id, c.after);
        undoStack.current = undoStack.current.filter((e) => e.tag !== tag);
        redoStack.current = redoStack.current.filter((e) => e.tag !== tag);
        syncHistory();
        return flush();
      },
      /** Valeurs actuelles d'une ligne (conflits de l'annulation). */
      agentRow(table: AgentChange['table'], id: string): Patch | undefined {
        if (table === 'demos') return demo && demo.id === id ? (demo as Patch) : undefined;
        const list: Patch[] =
          table === 'steps'
            ? steps
            : table === 'hotspots'
              ? hotspots
              : table === 'quiz_questions'
                ? questions
                : table === 'variables'
                  ? (variables as unknown as Patch[])
                  : table === 'forms'
                    ? (forms as unknown as Patch[])
                    : chapters;
        return list.find((r) => r.id === id);
      },
      /**
       * Fait une action de structure de l'assistant (A3b), sans sélectionner ni faire défiler : rend l'action complétée
       * (`created` : identifiant de la ligne créée) et l'état de l'enregistrement ; undefined si elle a échoué.
       */
      agentStruct: (op: AgentStructOp, tag: string) =>
        run(async (): Promise<{ op: AgentStructOp; saved: boolean; order: string[] }> => {
          const anchor = op.op === 'add_step' ? anchorAt(op.at - 1) : null;
          const saved = await flush();
          if (op.op === 'add_step') {
            const { data, error } = await insertStepRow({
              demo_id: demoId,
              workspace_id: demo!.workspace_id,
              kind: 'text',
              title: op.title,
              body: op.body,
              position: op.at,
            });
            if (error) throw error;
            const next = await placeSteps(anchor, [data], (list, at) =>
              recordAgent(tag, {
                kind: 'steps',
                removed: false,
                verb: 'add',
                steps: [data],
                hotspots: [],
                order: list.map((x) => x.id),
                n: at + 1,
              }),
            );
            return { op: { ...op, created: data.id }, saved, order: next.map((x) => x.id) };
          }
          if (op.op === 'move_steps') {
            const next = op.after.flatMap((id) => steps.filter((s) => s.id === id));
            await persistOrder(next);
            const after = next.map((x) => x.id);
            const before = steps.map((x) => x.id);
            recordAgent(tag, {
              kind: 'move',
              before,
              after,
              n: before.findIndex((id, k) => after[k] !== id) + 1,
            });
            return { op, saved, order: after };
          }
          if (op.op === 'add_hotspot') {
            const { data, error } = await insertHotspotRow({
              step_id: op.stepId,
              demo_id: demoId,
              workspace_id: demo!.workspace_id,
              ...op.rect,
              sel: op.sel,
              title: op.title,
              body: op.body,
              position: hotspots.filter((h) => h.step_id === op.stepId).length,
            });
            if (error) throw error;
            setHotspots((l) => [...l, data]);
            recordAgent(tag, { kind: 'hotspot', removed: false, row: data });
            return { op: { ...op, created: data.id }, saved, order: steps.map((x) => x.id) };
          }
          // ----- Suppressions C1 (après le clic dans la fenêtre de confirmation) -----
          if (op.op === 'delete_steps') {
            // Corbeille : les étapes gardent leur position en base, pour revenir à leur place
            const order = steps.map((x) => x.id);
            const { error } = await softDeleteSteps(op.ids);
            if (error) throw error;
            recordAgent(tag, {
              kind: 'steps',
              removed: true,
              verb: 'delete',
              steps: steps.filter((x) => op.ids.includes(x.id)),
              hotspots: hotspots.filter((h) => op.ids.includes(h.step_id)),
              order,
              n: order.findIndex((id) => op.ids.includes(id)) + 1,
            });
            setSteps((l) => l.filter((x) => !op.ids.includes(x.id)));
            setHotspots((l) => l.filter((h) => !op.ids.includes(h.step_id)));
            return { op: { ...op, order }, saved, order: order.filter((id) => !op.ids.includes(id)) };
          }
          if (op.op === 'delete_hotspots') {
            // Corbeille de 30 jours, côté serveur, toutes les bulles ou aucune
            const removed = hotspots.filter((h) => op.ids.includes(h.id));
            const { data: trash, error } = await trashHotspots(demoId, op.ids);
            if (error) throw error;
            setHotspots((l) => l.filter((h) => !op.ids.includes(h.id)));
            recordAgent(tag, many(removed.map((row) => ({ kind: 'hotspot', removed: true, row }))));
            return {
              op: {
                ...op,
                removed: removed as unknown as Array<Record<string, unknown>>,
                ...(trash ? { trash } : {}),
              },
              saved,
              order: steps.map((x) => x.id),
            };
          }
          if (op.op === 'delete_chapter') {
            const removed = chapters.find((c) => c.id === op.id);
            const inIt = steps.filter((x) => x.chapter_id === op.id).map((x) => x.id);
            for (const id of inIt) apply('steps', id, { chapter_id: null });
            await flush();
            const { error } = await deleteChapterRow(op.id);
            if (error) throw error;
            setChapters((l) => l.filter((c) => c.id !== op.id));
            if (removed) recordAgent(tag, { kind: 'chapter', removed: true, row: removed, steps: inIt });
            return {
              op: { ...op, removed: removed as unknown as Record<string, unknown>, steps: inIt },
              saved,
              order: steps.map((x) => x.id),
            };
          }
          if (op.op === 'delete_questions') {
            // AGENT-03 : corbeille de 30 jours, côté serveur, toutes les questions ou aucune
            const removed = questions.filter((q) => op.ids.includes(q.id));
            const { data: trash, error } = await trashQuestions(demoId, op.ids, !!op.whole);
            if (error) throw error;
            setQuestions((l) =>
              l.filter((q) => !op.ids.includes(q.id)).map((q, i) => ({ ...q, position: i })),
            );
            recordAgent(tag, many(removed.map((row) => ({ kind: 'question', removed: true, row }))));
            return {
              op: {
                ...op,
                removed: removed as unknown as Array<Record<string, unknown>>,
                ...(trash ? { trash } : {}),
              },
              saved,
              order: steps.map((x) => x.id),
            };
          }
          if (op.op === 'add_variable') {
            // Variable de l'espace : visible dans toutes les démos, sans rien y changer tant qu'on ne l'y met pas
            const { data, error } = await insertVariableRow({
              workspace_id: demo!.workspace_id,
              key: op.key,
              label: op.label,
              default_value: op.value,
            });
            if (error) throw error;
            setVariables((l) => [...l, data].sort((a, b) => a.key.localeCompare(b.key)));
            return { op: { ...op, created: data.id }, saved, order: steps.map((x) => x.id) };
          }
          if (op.op === 'delete_variable') {
            // Variable utilisée nulle part (vérifié juste avant) : la ligne est gardée pour l'annulation
            const removed = variables.find((v) => v.id === op.id);
            if (!removed) throw new Error('variable');
            const { error } = await deleteVariableRow(op.id);
            if (error) throw error;
            setVariables((l) => l.filter((v) => v.id !== op.id));
            return {
              op: { ...op, removed: removed as unknown as Record<string, unknown> },
              saved,
              order: steps.map((x) => x.id),
            };
          }
          if (op.op === 'delete_form') {
            // §1 quinquies : la ligne et les étapes qui l'affichaient sont gardées pour « Annuler » ; les leads restent
            const removed = forms.find((f) => f.id === op.id);
            if (!removed) throw new Error('form');
            const wired = steps.filter((x) => x.gate_form_id === op.id).map((x) => x.id);
            for (const id of wired) apply('steps', id, { gate_form_id: null });
            await flush();
            const { error } = await deleteFormRow(op.id);
            if (error) throw error;
            setForms((l) => l.filter((f) => f.id !== op.id));
            recordAgent(tag, { kind: 'form', removed: true, row: removed, steps: wired });
            return {
              op: { ...op, removed: removed as unknown as Record<string, unknown>, steps: wired },
              saved,
              order: steps.map((x) => x.id),
            };
          }
          if (op.op === 'add_questions') {
            // Questions à choix unique, à la suite du quiz (A3d)
            const created: string[] = [];
            const added: QuestionRow[] = [];
            let position = questions.length;
            for (const r of op.rows) {
              const { data, error } = await insertQuizQuestionRow({
                demo_id: demoId,
                workspace_id: demo!.workspace_id,
                position: position++,
                prompt: r.prompt,
                explanation: '',
                points: 1,
                step_id: null,
                type: 'single',
                answers: r.answers.map((a) => ({ id: newAnswerId(), ...a })),
              });
              if (error) throw error;
              created.push(data.id);
              added.push(data);
              setQuestions((l) => [...l, data]);
            }
            recordAgent(tag, many(added.map((row) => ({ kind: 'question', removed: false, row }))));
            return { op: { ...op, created }, saved, order: steps.map((x) => x.id) };
          }
          const { data, error } = await insertChapterRow({
            demo_id: demoId,
            workspace_id: demo!.workspace_id,
            title: op.title,
            position: chapters.length,
          });
          if (error) throw error;
          setChapters((l) => [...l, data]);
          recordAgent(tag, { kind: 'chapter', removed: false, row: data, steps: op.steps });
          for (const id of op.steps) apply('steps', id, { chapter_id: data.id });
          return {
            op: { ...op, created: data.id },
            saved: (await flush()) && saved,
            order: steps.map((x) => x.id),
          };
        }),
      /**
       * Annule une action de structure de l'assistant. Rien de ce que la personne a changé depuis n'est défait : une
       * étape ajoutée puis modifiée est gardée, un ordre changé depuis n'est pas remis. Rend le nombre d'éléments gardés.
       */
      agentStructUndo: (op: AgentStructOp) =>
        run(async (): Promise<{ kept: number; order: string[]; rewire?: number }> => {
          await flush();
          const ids = steps.map((x) => x.id);
          if (op.op === 'delete_form') {
            // Formulaire remis tel quel (même identifiant), puis rebranché sur les étapes restées sans formulaire
            if (!op.removed) return { kept: 0, order: ids };
            const { data, error } = await insertFormRow(op.removed as unknown as FormRow);
            if (error) throw error;
            setForms((l) => (l.some((f) => f.id === data.id) ? l : [...l, data]));
            const back = formRewire(steps, op.steps ?? []);
            for (const id of back.rewire) apply('steps', id, { gate_form_id: op.id });
            await flush();
            return { kept: 0, order: ids, ...(back.blocked ? { rewire: back.blocked } : {}) };
          }
          if (op.op === 'add_step') {
            const s = steps.find((x) => x.id === op.created);
            if (!s) return { kept: 0, order: ids };
            if (s.title !== op.title || (s.body ?? '') !== op.body) return { kept: 1, order: ids };
            const { error } = await deleteStepRow(s.id);
            if (error) throw error;
            setHotspots((l) => l.filter((h) => h.step_id !== s.id));
            const next = steps.filter((x) => x.id !== s.id);
            await persistOrder(next);
            return { kept: 0, order: next.map((x) => x.id) };
          }
          if (op.op === 'delete_variable') {
            // Même clé recréée depuis : rien à rétablir
            const r = op.removed as VariableRow | undefined;
            if (!r || variables.some((v) => v.key === r.key)) return { kept: r ? 1 : 0, order: ids };
            const { data, error } = await insertVariableRow({
              workspace_id: r.workspace_id,
              key: r.key,
              label: r.label,
              default_value: r.default_value,
              description: r.description,
              example: r.example,
              value: r.value,
            });
            if (error) throw error;
            setVariables((l) => [...l, data].sort((a, b) => a.key.localeCompare(b.key)));
            return { kept: 0, order: ids };
          }
          if (op.op === 'add_variable') {
            // Variable changée depuis, ou mise depuis dans un texte de la démo : gardée
            const v = variables.find((x) => x.id === op.created);
            if (!v) return { kept: 0, order: ids };
            const re = new RegExp(`\\{\\{\\s*${v.key}\\s*(\\|[^}]*)?\\}\\}`);
            const used = [...steps, ...hotspots].some((r) => re.test(`${r.title ?? ''} ${r.body ?? ''}`));
            if (v.label !== op.label || v.default_value !== op.value || used) return { kept: 1, order: ids };
            const { error } = await deleteVariableRow(v.id);
            if (error) throw error;
            setVariables((l) => l.filter((x) => x.id !== v.id));
            return { kept: 0, order: ids };
          }
          if (op.op === 'add_hotspot') {
            // Bulle changée depuis par la personne : gardée
            const h = hotspots.find((x) => x.id === op.created);
            if (!h) return { kept: 0, order: ids };
            if (h.title !== op.title || (h.body ?? '') !== op.body) return { kept: 1, order: ids };
            const { error } = await deleteHotspotRow(h.id);
            if (error) throw error;
            setHotspots((l) => l.filter((x) => x.id !== h.id));
            return { kept: 0, order: ids };
          }
          if (op.op === 'move_steps') {
            if (ids.join() !== op.after.join()) return { kept: 1, order: ids };
            const next = op.before.flatMap((id) => steps.filter((x) => x.id === id));
            await persistOrder(next);
            return { kept: 0, order: next.map((x) => x.id) };
          }
          // ----- Annulation des suppressions C1 : tout revient à sa place -----
          if (op.op === 'delete_steps') {
            if (op.log) {
              // Même rétablissement que l'Historique : la ligne y passe à « Rétablies par vous »
              const { error } = await restoreAgentAction(op.log);
              if (error) throw error;
            } else {
              const { error } = await restoreSteps(demoId, op.ids);
              if (error) throw error;
            }
            const back = await stepsByIds(demoId, op.ids);
            if (back.error) throw back.error;
            const hs = await hotspotsOfSteps(demoId, op.ids);
            if (hs.error) throw hs.error;
            setHotspots((l) => [...l, ...((hs.data ?? []) as HotspotRow[])]);
            const all = [...steps, ...((back.data ?? []) as StepRow[])];
            const next = (op.order ?? all.map((x) => x.id)).flatMap((id) => all.filter((x) => x.id === id));
            await persistOrder(next);
            await signImages((back.data ?? []) as StepRow[]);
            return { kept: 0, order: next.map((x) => x.id) };
          }
          if (op.op === 'delete_hotspots' && op.log) {
            // Rétablies depuis la corbeille, à leur place ; la ligne d'Historique passe à « Rétablies »
            const { error } = await restoreAgentAction(op.log);
            if (error) throw error;
            const back = await hotspotsOf(demoId);
            if (back.error) throw back.error;
            setHotspots((back.data ?? []) as HotspotRow[]);
            return { kept: 0, order: ids };
          }
          if (op.op === 'delete_hotspots') {
            const back: HotspotRow[] = [];
            for (const r of op.removed ?? []) {
              const { data, error } = await insertHotspotRow(
                r as unknown as Parameters<typeof insertHotspotRow>[0],
              );
              if (error) throw error;
              back.push(data as HotspotRow);
            }
            setHotspots((l) => [...l, ...back]);
            return { kept: 0, order: ids };
          }
          if (op.op === 'delete_chapter') {
            if (op.removed) {
              const { data, error } = await insertChapterRow(
                op.removed as unknown as Parameters<typeof insertChapterRow>[0],
              );
              if (error) throw error;
              setChapters((l) => [...l, data].sort((a, b) => a.position - b.position));
              // Les étapes rangées depuis dans un autre chapitre y restent
              let keptC = 0;
              for (const id of op.steps ?? []) {
                const st = steps.find((x) => x.id === id);
                if (st && st.chapter_id === null) apply('steps', id, { chapter_id: op.id });
                else keptC++;
              }
              await flush();
              return { kept: keptC, order: ids };
            }
            return { kept: 0, order: ids };
          }
          if (op.op === 'delete_questions' && op.log) {
            // AGENT-03 : rétablies depuis la corbeille, à leur place ; la ligne d'Historique passe à « Rétablies »
            const { error } = await restoreAgentAction(op.log);
            if (error) throw error;
            const back = await quizQuestionsOf(demoId);
            if (back.error) throw back.error;
            setQuestions((back.data ?? []) as QuestionRow[]);
            return { kept: 0, order: ids };
          }
          if (op.op === 'delete_questions') {
            const back: QuestionRow[] = [];
            for (const r of op.removed ?? []) {
              const { data, error } = await insertQuizQuestionRow(
                r as unknown as Parameters<typeof insertQuizQuestionRow>[0],
              );
              if (error) throw error;
              back.push(data as QuestionRow);
            }
            setQuestions((l) =>
              [...l, ...back].sort((a, b) => a.position - b.position).map((q, i) => ({ ...q, position: i })),
            );
            return { kept: 0, order: ids };
          }
          if (op.op === 'add_questions') {
            // Une question modifiée depuis par la personne est gardée
            let keptQ = 0;
            const gone: string[] = [];
            for (const [k, id] of (op.created ?? []).entries()) {
              const q = questions.find((x) => x.id === id);
              if (!q) continue;
              if (q.prompt !== op.rows[k]?.prompt) {
                keptQ++;
                continue;
              }
              const { error } = await deleteQuizQuestionRow(id);
              if (error) throw error;
              gone.push(id);
            }
            setQuestions((l) => l.filter((q) => !gone.includes(q.id)).map((q, i) => ({ ...q, position: i })));
            return { kept: keptQ, order: ids };
          }
          let kept = 0;
          for (const id of op.steps) {
            const s = steps.find((x) => x.id === id);
            if (s && s.chapter_id === op.created) apply('steps', id, { chapter_id: op.previous[id] ?? null });
            else kept++;
          }
          await flush();
          if (op.created) {
            const { error } = await deleteChapterRow(op.created);
            if (error) throw error;
            setChapters((l) => l.filter((c) => c.id !== op.created));
          }
          return { kept, order: ids };
        }),
      /** « Réessayer » d'une carte « Non enregistré » : renvoie les écritures restées dans la file. */
      agentRetry: () => flush(),
      /**
       * AGENT-03 : « Rétablir » de l'Historique ou d'un rappel d'outil. Les écritures en attente partent d'abord, puis le
       * serveur rétablit ; l'éditeur relit ce qui a changé (étapes et bulles, quiz, ou l'étape de la voix off). Rend la
       * réponse du serveur (`kind`, `count`, `step`) ou l'erreur, dont le code (`VOICE_EXISTS`…) est dans `message`.
       */
      async restoreFromHistory(
        logId: number,
        replace = false,
      ): Promise<{
        data: { kind: string; count: number; step: number | null; unlinked: number } | null;
        error: { message: string } | null;
      }> {
        await flush();
        const { data, error } = await restoreAgentAction(logId, replace);
        if (error) return { data: null, error: { message: error.message } };
        const r = (data ?? {}) as { kind?: string; count?: number; step?: number | null; unlinked?: number };
        const kind = r.kind ?? '';
        if (kind === 'steps' || kind === 'voice' || kind === 'bubbles') {
          const [s, h] = await Promise.all([stepsOf(demoId), hotspotsOf(demoId)]);
          if (s.data) {
            setSteps(s.data);
            await signImages(s.data);
          }
          if (h.data) setHotspots(h.data);
        } else {
          const q = await quizQuestionsOf(demoId);
          if (q.data) setQuestions(q.data);
        }
        return {
          data: { kind, count: r.count ?? 0, step: r.step ?? null, unlinked: r.unlinked ?? 0 },
          error: null,
        };
      },
      /**
       * Relit la ligne de la démo seulement (statut, version en ligne), sans recharger l'éditeur : l'assistant garde sa
       * conversation après une dépublication (C2).
       */
      refreshDemo: async () => {
        const { data } = await demoById(demoId);
        if (data) setDemo(data);
      },
      /** Le panneau de l'assistant suit Ctrl + Z / Ctrl + Maj + Z de ses modifications (null : plus de suivi). */
      onAgentHistory(fn: ((tag: string, undone: boolean) => void) | null) {
        agentListener.current = fn;
      },
      canUndo: history.undo > 0,
      canRedo: history.redo > 0,
      /** L18 : une modification faite côté serveur (test A/B) rend la démo « non publiée ». */
      markDirty() {
        touch();
      },
      updateChapter(id: string, patch: Partial<ChapterRow>) {
        setChapters((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
        queue('chapters', id, patch);
      },
      updateForm(id: string, patch: Partial<FormRow>) {
        setForms((list) => list.map((f) => (f.id === id ? { ...f, ...patch } : f)));
        queue('forms', id, patch);
      },
      updateQuestion(id: string, patch: Partial<QuestionRow>) {
        setQuestions((list) => list.map((q) => (q.id === id ? { ...q, ...patch } : q)));
        queue('quiz_questions', id, patch);
      },
      updateVariable(id: string, patch: Partial<VariableRow>) {
        setVariables((list) => list.map((v) => (v.id === id ? { ...v, ...patch } : v)));
        queue('variables', id, patch);
      },

      addTextStep: (
        afterIndex: number,
        title: string,
        options?: StepRow['options'],
        placed?: (index: number) => void,
      ) =>
        run(async () => {
          const anchor = anchorAt(afterIndex);
          await flush();
          const position = afterIndex + 1;
          const { data, error } = await insertStepRow({
            demo_id: demoId,
            workspace_id: demo!.workspace_id,
            kind: 'text',
            title,
            position,
            ...(options ? { options } : {}),
          });
          if (error) throw error;
          await placeSteps(anchor, [data], (next, at) => {
            recordAdded('add', [data], [], next);
            placed?.(at);
          });
          return data;
        }),

      /**
       * F7 : « Créer n étapes captures » : une capture par pause-étape (image de la pause copiée,
       * texte de la bulle), juste après l'étape vidéo. La vidéo reste en place.
       */
      convertVideo: (stepId: string) =>
        run(async () => {
          await flush();
          const src = steps.find((x) => x.id === stepId);
          if (!src) return 0;
          const v = asVideo(src.video);
          const pauses = [...v.pauses].sort((a, b) => a.t - b.t);
          const at = steps.indexOf(src);
          const created: StepRow[] = [];
          for (const [i, pz] of pauses.entries()) {
            const frame = v.frames[pz.id];
            let image: string | null = null;
            if (frame) {
              image = `${demo!.workspace_id}/${demoId}/${crypto.randomUUID()}.webp`;
              const cp = await copyFile('captures', frame, image);
              if (cp.error) image = null;
            }
            const { data, error } = await insertStepRow({
              demo_id: demoId,
              workspace_id: demo!.workspace_id,
              kind: image ? 'image' : 'text',
              title: pz.title,
              body: pz.body,
              position: at + 1 + i,
              image_path: image,
            });
            if (error) throw error;
            created.push(data);
          }
          await placeSteps(src.id, created, (next) => {
            if (created.length) recordAdded('add', created, [], next);
          });
          await signImages(created);
          return created.length;
        }),

      /** L17 : étape Avant / Après vide (captures choisies ensuite dans le panneau). */
      addBeforeAfterStep: (afterIndex: number, title: string, placed?: (index: number) => void) =>
        run(async () => {
          const anchor = anchorAt(afterIndex);
          await flush();
          const position = afterIndex + 1;
          const { data, error } = await insertStepRow({
            demo_id: demoId,
            workspace_id: demo!.workspace_id,
            kind: 'before_after',
            title,
            position,
            options: {
              beforeAfter: {
                layout: 'side',
                // L17-02 : libellés préremplis (modifiables)
                labels: { before: i18n.t('editor.ba.before'), after: i18n.t('editor.ba.after') },
                notes: { before: '', after: '' },
                sources: {},
              },
            },
          });
          if (error) throw error;
          await placeSteps(anchor, [data], (next, at) => {
            recordAdded('add', [data], [], next);
            placed?.(at);
          });
          return data;
        }),

      /**
       * L17 : capture « Avant » ou « Maintenant » d'une étape Avant / Après. Une étape source est
       * copiée (fichier et flous) : la modifier ensuite ne change pas l'Avant / Après.
       */
      setBeforeAfterImage: (
        stepId: string,
        side: 'before' | 'after',
        from: { stepId: string } | { file: File },
      ) =>
        run(async () => {
          await flush();
          const target = steps.find((s) => s.id === stepId)!;
          let path: string;
          let width: number;
          let height: number;
          let blurs: NonNullable<Json> = [];
          let source: NonNullable<Json>;
          if ('stepId' in from) {
            const src = steps.find((s) => s.id === from.stepId);
            if (!src?.image_path) throw new Error('NO_IMAGE');
            const ext = src.image_path.split('.').pop() || 'webp';
            path = `${demo!.workspace_id}/${demoId}/${stepId}-${side}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
            const cp = await copyFile('captures', src.image_path, path);
            if (cp.error) throw cp.error;
            width = src.image_width ?? 1280;
            height = src.image_height ?? 800;
            blurs = src.blurs;
            source = { kind: 'step', stepId: src.id };
          } else {
            const file = from.file;
            const bmp = await createImageBitmap(file);
            const plain = await plainFile(file);
            path = `${demo!.workspace_id}/${demoId}/${stepId}-${side}-${crypto.randomUUID().slice(0, 8)}.${plain.ext}`;
            const up = await uploadFile('captures', path, plain.file, plain.file.type);
            if (up.error) throw up.error;
            width = bmp.width;
            height = bmp.height;
            source = { kind: 'upload', name: file.name.slice(0, 120) };
          }
          const opts = (target.options ?? {}) as Record<string, unknown>;
          const ba = (opts.beforeAfter ?? {}) as Record<string, unknown>;
          const patch =
            side === 'after'
              ? { image_path: path, image_width: width, image_height: height, blurs }
              : {
                  before_image_path: path,
                  before_image_width: width,
                  before_image_height: height,
                  before_blurs: blurs,
                };
          const options = {
            ...opts,
            beforeAfter: { ...ba, sources: { ...((ba.sources as object) ?? {}), [side]: source } },
          } as NonNullable<Json>;
          const { data, error } = await updateStepReturning(stepId, { ...patch, options });
          if (error) throw error;
          record('steps', stepId, target as unknown as Patch, { ...patch, options });
          await signImages([data]);
          setSteps((list) => list.map((s) => (s.id === stepId ? data : s)));
          return data;
        }),

      /** L26-04 : capture d'une étape « À capturer » (image importée ; l'extension fait de même). */
      captureStep: (stepId: string, file: File) =>
        run(async () => {
          await flush();
          const bmp = await createImageBitmap(file);
          const plain = await plainFile(file);
          const path = `${demo!.workspace_id}/${demoId}/${stepId}-${crypto.randomUUID().slice(0, 8)}.${plain.ext}`;
          const up = await uploadFile('captures', path, plain.file, plain.file.type);
          if (up.error) throw up.error;
          const target = steps.find((x) => x.id === stepId)!;
          const patch = {
            image_path: path,
            image_width: bmp.width,
            image_height: bmp.height,
            to_capture: false,
            // REV-07 : image importée (aucune détection automatique des données personnelles), comptée au bilan RGPD
            element_meta: {
              ...(setVerified(target, null) as object),
              // Les données repérées étaient celles de l'image d'avant
              pii: [],
              imported: true,
              fileName: file.name.slice(0, 120),
            },
          };
          const { data, error } = await updateStepReturning(stepId, patch);
          if (error) throw error;
          record('steps', stepId, dropVerification(target, patch).row as unknown as Patch, patch);
          await signImages([data]);
          setSteps((list) => list.map((s) => (s.id === stepId ? data : s)));
          return data;
        }),

      /** Image ajoutée par-dessus une capture : fichier déposé dans les captures de la démo. */
      uploadLayer: (file: Blob) =>
        run(async () => {
          const plain = await plainFile(file);
          const path = `${demo!.workspace_id}/${demoId}/img-${crypto.randomUUID().slice(0, 8)}.${plain.ext}`;
          const up = await uploadFile('captures', path, plain.file, plain.file.type);
          if (up.error) throw up.error;
          const signed = await signedUrl('captures', path, 3600);
          if (signed.error) throw signed.error;
          setImageUrls((prev) => ({ ...prev, [path]: signed.data.signedUrl }));
          return path;
        }),

      addImageStep: (afterIndex: number, file: File, placed?: (index: number) => void) =>
        run(async () => {
          const anchor = anchorAt(afterIndex);
          await flush();
          const bmp = await createImageBitmap(file);
          const id = crypto.randomUUID();
          const plain = await plainFile(file);
          const path = `${demo!.workspace_id}/${demoId}/${id}.${plain.ext}`;
          const up = await uploadFile('captures', path, plain.file, plain.file.type);
          if (up.error) throw up.error;
          const { data, error } = await insertStepRow({
            id,
            demo_id: demoId,
            workspace_id: demo!.workspace_id,
            kind: 'image',
            image_path: path,
            image_width: bmp.width,
            image_height: bmp.height,
            position: afterIndex + 1,
            title: titleFromFile(file.name.slice(0, 120)),
            element_meta: { imported: true, file_name: file.name.slice(0, 120) },
          });
          if (error) throw error;
          await signImages([data]);
          await placeSteps(anchor, [data], (next, at) => {
            recordAdded('add', [data], [], next);
            placed?.(at);
          });
          return data;
        }),

      /**
       * EXT-02 §8 : étapes capturées par l'extension pour cette démo (ajoutées en fin de démo côté
       * serveur). L'éditeur les lit, les place après l'étape choisie (suivie par son identifiant, pas
       * par son numéro) et renvoie les étapes ajoutées. `afterId` null : au début.
       */
      adoptSteps: (ids: string[], afterId: string | null) =>
        run(async () => {
          await flush();
          const wanted = ids.filter((id) => !steps.some((s) => s.id === id));
          if (!wanted.length) return [] as StepRow[];
          const [st, hs] = await Promise.all([stepsByIds(demoId, wanted), hotspotsOfSteps(demoId, wanted)]);
          if (st.error) throw st.error;
          if (hs.error) throw hs.error;
          const added = (st.data ?? []) as StepRow[];
          if (!added.length) return added;
          const spots = (hs.data ?? []) as HotspotRow[];
          setHotspots((l) => [...l, ...spots]);
          await placeSteps(afterId, added, (next) => recordAdded('capture', added, spots, next));
          await signImages(added);
          return added;
        }),
      /** « Annuler » du toast d'ajout : retire les étapes insérées. */
      dropSteps: async (ids: string[]) => {
        const e = undoStack.current.find(
          (x) => x.struct?.kind === 'steps' && !x.struct.removed && x.struct.steps[0]?.id === ids[0],
        );
        if (e) return void (await undoEntry(e.id));
        await run(() => dropStepRows(ids));
      },
      /**
       * Étapes à la corbeille (30 jours), en une action ; rend son numéro, pour `undoEntry`, et si l'une est encore en ligne.
       * `shown` : elles viennent de quitter la liste (l'écriture des rangs suit).
       */
      deleteSteps: (ids: string[], shown?: () => void) =>
        run(async () => {
          await flush();
          const gone = steps.filter((x) => ids.includes(x.id));
          if (!gone.length) return undefined;
          const spots = hotspots.filter((h) => ids.includes(h.step_id));
          const online = await dropStepRows(
            gone.map((x) => x.id),
            shown,
            true,
          );
          const entry = recordStruct({
            kind: 'steps',
            removed: true,
            byHand: true,
            verb: 'delete',
            steps: gone,
            hotspots: spots,
            order: steps.map((x) => x.id),
            n: steps.indexOf(gone[0]!) + 1,
          });
          return { entry, online };
        }),

      /**
       * P1-1 : insère une copie d'une étape après `afterIndex` (dupliquer, coller, couper-coller), y
       * compris depuis une autre démo de l'espace. Les fichiers sont copiés dans cette démo (aucun
       * fichier partagé entre deux étapes), ainsi que les hotspots et leurs bulles. Venue d'une autre
       * démo, l'étape perd son chapitre et son formulaire, et ses liens vers d'autres étapes.
       */
      pasteStep: (
        src: { step: StepRow; hotspots: HotspotRow[] },
        afterIndex: number,
        verb: 'paste' | 'duplicate' = 'paste',
        placed?: (index: number) => void,
      ) =>
        run(async () => {
          const anchor = anchorAt(afterIndex);
          await flush();
          const sameDemo = src.step.demo_id === demoId;
          const dir = `${demo!.workspace_id}/${demoId}`;
          const copy = async (bucket: string, path: string | null) => {
            if (!path) return null;
            const ext = path.includes('.') ? path.slice(path.lastIndexOf('.')) : '';
            const to = `${dir}/${crypto.randomUUID()}${ext}`;
            const cp = await copyFile(bucket, path, to);
            if (cp.error) throw cp.error;
            return to;
          };
          const {
            id: _id,
            created_at: _c,
            updated_at: _u,
            position: _p,
            ...rest
          } = src.step as StepRow & { created_at?: string; updated_at?: string };
          void _id;
          void _c;
          void _u;
          void _p;
          const position = afterIndex + 1;
          const { data, error } = await insertStepRow({
            ...rest,
            demo_id: demoId,
            workspace_id: demo!.workspace_id,
            position,
            chapter_id: sameDemo ? rest.chapter_id : null,
            gate_form_id: null,
            image_path: await copy('captures', rest.image_path),
            before_image_path: await copy('captures', rest.before_image_path),
            snapshot_path: await copy('captures', rest.snapshot_path),
            voice_path: await copy('voices', rest.voice_path),
            video_path: await copy('videos', rest.video_path),
            html_path: await copy('html', rest.html_path),
            // Sandbox v2 : la copie d'une page reste inerte (l'enregistrement vivant n'est pas dupliqué)
            html_live_path: null,
          } as never);
          if (error) throw error;
          const step = data as StepRow;
          const spots: HotspotRow[] = [];
          for (const h of src.hotspots) {
            const {
              id: _hid,
              created_at: _hc,
              updated_at: _hu,
              ...hrest
            } = h as HotspotRow & { created_at?: string; updated_at?: string };
            void _hid;
            void _hc;
            void _hu;
            const act = hrest.action as { type?: string } | null;
            const linked = !sameDemo && !!act && (act.type === 'goto' || act.type === 'chapter');
            const ins = await insertHotspotRow({
              ...hrest,
              step_id: step.id,
              demo_id: demoId,
              workspace_id: demo!.workspace_id,
              ...(linked ? { action: null } : {}),
            } as never);
            if (ins.error) throw ins.error;
            spots.push(ins.data as HotspotRow);
          }
          setHotspots((l) => [...l, ...spots]);
          await signImages([step]);
          await placeSteps(anchor, [step], (next, at) => {
            recordAdded(verb, [step], spots, next);
            placed?.(at);
          });
          return step;
        }),

      /**
       * P1-2 « Depuis une autre démo » : insère après `afterIndex` les étapes choisies d'une autre démo de l'espace,
       * tout ou rien (steps-import/copySteps.ts). Rend le nombre de liens repassés à « Étape suivante » ; null en cas
       * d'échec (rien n'est ajouté).
       */
      importSteps: (
        src: { steps: StepRow[]; hotspots: HotspotRow[] },
        afterIndex: number,
        placed?: (index: number) => void,
      ) =>
        run(async () => {
          const anchor = anchorAt(afterIndex);
          await flush();
          const r = await copySteps(
            src,
            { demoId, workspaceId: demo!.workspace_id, position: afterIndex + 1 },
            {
              copy: copyFile,
              remove: removeFiles,
              insertSteps: (rows) => insertStepRows(rows as never),
              insertSpots: (rows) => insertHotspotRows(rows as never),
              deleteSteps: (ids) => deleteSteps(demoId, ids),
              uuid: () => crypto.randomUUID(),
            },
          );
          setHotspots((l) => [...l, ...r.hotspots]);
          await signImages(r.steps);
          await placeSteps(anchor, r.steps, (next, at) => {
            recordAdded('import', r.steps, r.hotspots, next);
            placed?.(at);
          });
          return { count: r.steps.length, relinked: r.relinked, inert: r.inert };
        }),

      /**
       * `shown` est appelé dès que l'étape s'affiche à sa place, avant la fin de l'écriture : la sélection la suit là, pas après
       * la réponse du serveur, où elle écraserait l'étape choisie entre-temps.
       */
      moveStep: (from: number, to: number, shown?: (index: number) => void) =>
        run(async () => {
          const next = moveItem(steps, from, to);
          if (next.every((x, i) => x.id === steps[i]?.id)) return;
          const saved = persistOrder(next);
          shown?.(to);
          await saved;
          recordStruct({
            kind: 'move',
            before: steps.map((x) => x.id),
            after: next.map((x) => x.id),
            n: from + 1,
          });
        }),

      /** SEL-M : plusieurs étapes déplacées ensemble, en une seule annulation. `order` : tous les rangs ; `moved` : elles. */
      orderSteps: (order: string[], moved: string[], shown?: () => void) =>
        run(async () => {
          const next = arrange(steps, order);
          const saved = persistOrder(next);
          shown?.();
          await saved;
          recordStruct({
            kind: 'move',
            before: steps.map((x) => x.id),
            after: next.map((x) => x.id),
            n: steps.findIndex((x) => x.id === moved[0]) + 1,
            count: moved.length,
          });
          return true;
        }),

      addHotspot: (stepId: string, x: number, y: number, title: string) =>
        run(async () => {
          const { data, error } = await insertHotspotRow({
            step_id: stepId,
            demo_id: demoId,
            workspace_id: demo!.workspace_id,
            x: Math.max(0, Math.min(0.96, x - 0.02)),
            y: Math.max(0, Math.min(0.96, y - 0.02)),
            w: 0.04,
            h: 0.04,
            title,
            position: hotspots.filter((h) => h.step_id === stepId).length,
          });
          if (error) throw error;
          setHotspots((l) => [...l, data]);
          // Bulle à placer supprimée, puis ajoutée ici : elle a sa place, l'étape perd son marqueur (même Ctrl Z)
          const changes: Change[] = [];
          const st = live.current.steps.find((x) => x.id === stepId);
          if (st && unanchored(st)) {
            batchRef.current = changes;
            edit('steps', stepId, st as Patch, { options: anchorOptions(st, null) } as Patch);
            batchRef.current = null;
          }
          recordStruct({ kind: 'hotspot', removed: false, row: data }, changes);
          return data;
        }),

      /**
       * A8 : bulle du guide du Sandbox posée sur un élément d'une page HTML (sélecteur unique, rect de
       * secours), ajoutée à la fin du guide.
       */
      addGuideBubble: (stepId: string, sel: string, rect: { x: number; y: number; w: number; h: number }) =>
        run(async () => {
          const { data, error } = await insertHotspotRow({
            step_id: stepId,
            demo_id: demoId,
            workspace_id: demo!.workspace_id,
            ...rect,
            sel,
            title: '',
            position: hotspots.filter((h) => h.step_id === stepId).length,
          });
          if (error) throw error;
          setHotspots((l) => [...l, data]);
          recordStruct({ kind: 'hotspot', removed: false, row: data });
          return data;
        }),

      deleteHotspot: (id: string) =>
        run(async () => {
          await flush();
          const row = hotspots.find((h) => h.id === id);
          const { error } = await deleteHotspotRow(id);
          if (error) throw error;
          setHotspots((l) => l.filter((h) => h.id !== id));
          if (row) recordStruct({ kind: 'hotspot', removed: true, row });
        }),

      addChapter: (title: string) =>
        run(async () => {
          const { data, error } = await insertChapterRow({
            demo_id: demoId,
            workspace_id: demo!.workspace_id,
            title,
            position: chapters.length,
          });
          if (error) throw error;
          setChapters((l) => [...l, data]);
          recordStruct({ kind: 'chapter', removed: false, row: data, steps: [] });
          return data;
        }),

      deleteChapter: (id: string) =>
        run(async () => {
          // Une étape reliée peut être en cours d'écriture : elle passe avant, sinon elle désignerait une ligne supprimée
          await flush();
          const { error } = await deleteChapterRow(id);
          if (error) throw error;
          setChapters((l) => l.filter((c) => c.id !== id));
          setSteps((l) => l.map((s) => (s.chapter_id === id ? { ...s, chapter_id: null } : s)));
          const row = chapters.find((c) => c.id === id);
          const linked = steps.filter((s) => s.chapter_id === id).map((s) => s.id);
          if (row) recordStruct({ kind: 'chapter', removed: true, row, steps: linked });
        }),

      /** PLY-03 : valeurs par défaut lisibles telles quelles dans le lecteur (libellé, description, consentement). */
      createForm: (workspaceName = '') =>
        run(async () => {
          const { data, error } = await insertFormRow({
            workspace_id: demo!.workspace_id,
            demo_id: demoId,
            description: i18n.t('editor.form.defaultDescription'),
            fields: [{ key: 'email', label: i18n.t('editor.form.emailPro'), type: 'email', required: true }],
            consent_text: workspaceName ? i18n.t('editor.form.defaultConsent', { ws: workspaceName }) : '',
          });
          if (error) throw error;
          setForms((l) => [...l, data]);
          return data;
        }),

      deleteForm: (id: string) =>
        run(async () => {
          // Une étape reliée peut être en cours d'écriture : elle passe avant, sinon elle désignerait une ligne supprimée
          await flush();
          const { error } = await deleteFormRow(id);
          if (error) throw error;
          setForms((l) => l.filter((f) => f.id !== id));
          setSteps((l) => l.map((s) => (s.gate_form_id === id ? { ...s, gate_form_id: null } : s)));
          const row = live.current.forms.find((f) => f.id === id);
          const linked = steps.filter((s) => s.gate_form_id === id).map((s) => s.id);
          return row && recordStruct({ kind: 'form', removed: true, row, steps: linked });
        }),

      addVariable: (key: string) =>
        run(async () => {
          const { data, error } = await insertVariableRow({
            workspace_id: demo!.workspace_id,
            key,
            label: key,
          });
          if (error) throw error;
          setVariables((l) => [...l, data].sort((a, b) => a.key.localeCompare(b.key)));
          return data;
        }),

      deleteVariable: (id: string) =>
        run(async () => {
          const { error } = await deleteVariableRow(id);
          if (error) throw error;
          setVariables((l) => l.filter((v) => v.id !== id));
        }),

      /** F2 : questions du quiz (après la dernière étape). */
      addQuestion: (row: Pick<QuestionRow, 'type' | 'answers'>) =>
        run(async () => {
          await flush();
          const { data, error } = await insertQuizQuestionRow({
            demo_id: demoId,
            workspace_id: demo!.workspace_id,
            position: questions.length,
            prompt: '',
            explanation: '',
            points: 1,
            step_id: null,
            ...row,
          });
          if (error) throw error;
          setQuestions((l) => [...l, data]);
          return data;
        }),

      deleteQuestion: (id: string) =>
        run(async () => {
          const { error } = await deleteQuizQuestionRow(id);
          if (error) throw error;
          setQuestions((l) => l.filter((q) => q.id !== id).map((q, i) => ({ ...q, position: i })));
        }),

      moveQuestion: (from: number, to: number, shown?: (index: number) => void) =>
        run(async () => {
          await flush();
          const next = moveItem(questions, from, to).map((q, i) => ({ ...q, position: i }));
          setQuestions(next);
          shown?.(to);
          for (const q of next) {
            if (questions.find((o) => o.id === q.id)?.position === q.position) continue;
            const { error } = await updateQuizQuestionRow(q.id, { position: q.position });
            if (error) throw error;
          }
        }),

      flush,
      reload: load,
      /**
       * L22-08 : ligne relue après l'enregistrement d'une autre personne. Fusion champ par champ,
       * sans historique ni file d'enregistrement ; les champs de `keep` (modifiés ici à l'instant) restent.
       */
      mergeRemote(table: 'steps' | 'hotspots', row: Patch & { id: string }, keep: string[] = []) {
        const patch = Object.fromEntries(Object.entries(row).filter(([k]) => !keep.includes(k)));
        if (table === 'steps')
          setSteps((list) => list.map((s) => (s.id === row.id ? { ...s, ...patch } : s)));
        else setHotspots((list) => list.map((h) => (h.id === row.id ? { ...h, ...patch } : h)));
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    demoId,
    demo,
    steps,
    hotspots,
    chapters,
    questions,
    queue,
    run,
    flush,
    load,
    refresh,
    signImages,
    history,
    touch,
  ]);

  async function persistOrder(next: StepRow[]) {
    const ordered = next.map((s, i) => ({ ...s, position: i }));
    const was = new Map(live.current.steps.map((o) => [o.id, o.position]));
    live.current.steps = ordered;
    setSteps(ordered);
    const changed = ordered.filter((s, i) => was.get(s.id) !== i);
    // Un ordre à la fois : deux écritures mêlées laisseraient l'ancien rang d'une étape gagner sur le nouveau
    const before = orderBusy.current;
    const write = (async () => {
      await before;
      for (const s of changed) {
        const { error } = await updateStepRow(s.id, { position: s.position });
        if (error) throw error;
      }
    })();
    orderBusy.current = write.catch(() => undefined);
    await write;
  }

  // L62 : voix off des étapes (bucket voices), signées pour l'Aperçu. Une voix enregistrée ou générée
  // change voice_path sans passer par signImages : les adresses manquantes sont signées ici.
  const voiceKey = steps
    .map((s) => s.voice_path)
    .filter((p): p is string => !!p && !imageUrls[p])
    .join('|');
  useEffect(() => {
    if (!voiceKey) return;
    let live = true;
    void signedUrls('voices', voiceKey.split('|'), 3600).then(({ data }) => {
      if (!live || !data) return;
      setImageUrls((prev) => {
        const next = { ...prev };
        for (const d of data) if (d.path && d.signedUrl) next[d.path] = d.signedUrl;
        return next;
      });
    });
    return () => {
      live = false;
    };
  }, [voiceKey]);
  return {
    loading,
    notFound,
    loadError,
    demo,
    steps,
    hotspots,
    chapters,
    forms,
    variables,
    questions,
    imageUrls,
    /** Une action en cours d'écriture compte aussi ; un champ refusé reste signalé, même pendant ce temps. */
    saveState: writing > 0 && saveState !== 'error' ? ('saving' as const) : saveState,
    /** Erreur à montrer en bandeau : action refusée, ou enregistrement refusé de façon définitive. */
    lastError: lastError ?? saveError,
    /** Enregistrement refusé de façon définitive : le bandeau propose « Réessayer » (`retrySave`). */
    saveGaveUp: saveError != null,
    retrySave: flush,
    ...api,
  };
}

export type DemoEditor = ReturnType<typeof useDemoEditor>;

/** Conversion utilitaire pour les colonnes JSON. */
export const json = (v: unknown) => v as Json;
