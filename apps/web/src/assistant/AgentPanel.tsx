import type { TablesInsert } from '@flowdsiml/supabase-types';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen, FileText, Power, Search, Sparkles, Undo2 } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { OrbState } from '@flowdsiml/orb';
import { agent as core, type agent } from '@flowdsiml/core';
import { Composer } from '@flowdsiml/ui';
import { Orb } from '../components/Orb';
import { AssistantStarters, AssistantWelcome } from './AssistantWelcome';
import { mediaPublicUrl } from '../components/media/api';
import { useAuth } from '../auth/AuthProvider';
import { useWorkspace } from '../workspace/WorkspaceProvider';
import { aiBlock, audioLeft, useAiStatus, useAssistantMenu } from '../lib/ai';
import { AttachChips, SentFiles } from './AttachChips';
import { useAttachments } from './useAttachments';
import type { DemoEditor } from '../pages/editor/useDemoEditor';
import { asSettings } from '../pages/editor/types';
import { ModelEffortMenu } from './ModelEffortMenu';
import { Marked, RemovedNote } from './AgentRemoved';
import { AgentNote } from './AgentNote';
import { AgentConfirm } from './AgentConfirm';
import { AgentPasswordDialog } from './AgentPasswordDialog';
import { useDemoAccess } from '../pages/share/AccessPanel';
import { setDemoDomains } from '../pages/share/api';
import { declineNote, flagNote, noteOf, noteTitleKey } from './agentNotes';
import { AgentDecline } from './AgentDecline';
import { ShieldMenu } from './ShieldMenu';
import { DEFAULT_CHOICE, fitChoice } from './effortChoice';
import { mentionModelLabel } from './modelMention';
import { parseReply, type Inline } from './agentReply';
import { useAgentRun, type ApplyHooks, type Decision } from './useAgentRun';
import { useAgentOrb } from './agentOrbMotion';
import { patchPlan, patchRow, savedAll, type ActRow, type Item } from './agentRun';
import { planEdit, undoPatches, type ConfirmSpec, type Edit, type EditSnapshot } from './agentEdits';
import { ActCard, PlanCard, labelOf as rowLabel } from './AgentActions';
import {
  createShareLink,
  demoShareLinks,
  setShareLinkActive,
  liveVersion,
  logAgentAction,
  mediaImages,
  mediaFonts,
  removeVoices,
  trashVoice,
  variableUsage,
} from './api';
import { USAGE_TOOLS } from './agentVariables';
import { shareLinkUrl } from '../lib/embed';
import { demoCheck } from './agentCheck';
import { publishDiff } from '../pages/editor/publishDiff';
import { buildDraftManifest } from '../pages/editor/draftManifest';
import { unpublishDemo } from '../lib/publish';
import { generateVoices, voicesToRemove } from './agentVoiceRun';
import { replaceCapture } from './agentReplaceCaptureRun';
import { addImageLayer } from './agentImageLayerRun';
import type { MediaRow } from './agentReplaceCapture';
import { reversible, type ShareLinkRow } from './agentShare';
import { pickVoice, useVoiceList } from '../pages/editor/voice/useVoiceList';
import { useVarCatalog } from '../lib/varCatalog';
import { json } from '../pages/editor/useDemoEditor';
import type { DemoSnapshot } from './agentTools';
import { pickOf, type Pick } from './agentTargetReply';
import { AgentTargetQuestion, targetQuestionText } from './AgentTargetQuestion';
import { useBlockText } from './AiWrite';
import { AgentWelcomeWrite } from './AgentWelcomeWrite';
import { usePublishRequest } from '../pages/editor/publishRequest';
import {
  ContextChips,
  ContextMenu,
  MentionList,
  mentionLabel,
  mentionMatches,
  mentionQuery,
  type ContextMenuState,
} from './ContextMenu';
import { CommandList, slashMatches, slashQuery, type Command } from './SlashCommands';
import './ai.css';
import './agent.css';

/** Orbe v4 §4 (assistant) : Parole gardée 1,2 s une fois la réponse affichée, puis Arrêt. */
const SPEAK_HOLD_MS = 1200;

/**
 * AGENT-01 : le panneau « Assistant » de l'éditeur (le drapeau VITE_AGENT et l'assistant classique sont retirés en
 * A3d, après le banc d'injection réel du 15/12). Lecture, aide et
 * réponses en étapes (§3), journal en `role="log"` sans annonce et région d'annonce polie séparée (§5.4), Arrêter,
 * bouclier (§4.4), question de précision. L'agent ne navigue jamais : rien ici ne change d'écran, de panneau, d'étape
 * ni de focus en dehors du composeur (§0).
 */
export function AgentPanel({
  editor,
  ws,
  stepIndex,
  onClose,
}: {
  editor: DemoEditor;
  ws: string;
  stepIndex: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const blockText = useBlockText();
  const { status } = useAiStatus(ws);
  const { current } = useWorkspace();
  const viewer = current?.role === 'viewer';
  const { prefs, savePrefs } = useAuth();
  const asstMenu = useAssistantMenu(ws);
  const models = asstMenu?.models ?? [];
  const cap = asstMenu?.effort ?? { cap: 'balanced' as const, by: 'plan' as const };
  const chosen = prefs.assistantChoice ?? DEFAULT_CHOICE;
  const { model, effort } = asstMenu ? fitChoice(chosen, cap, models) : chosen;
  // §2.1 : mode gardé le temps du panneau ; un Lecteur est en lecture seule
  const [modeWanted, setMode] = useState<agent.AgentMode>('ask');
  const mode: agent.AgentMode = viewer ? 'read' : modeWanted;
  const lang = asSettings(editor.demo!.settings).locale === 'en' ? 'en' : 'fr';
  const [draft, setDraft] = useState('');
  const [undoAsk, setUndoAsk] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);

  // Orbe v4 : Réception puis Réflexion à l'envoi, Parole pendant le flux, Arrêt à la fin, Erreur sur un échec
  const [orb, setOrbNow] = useState<OrbState>('stopped');
  // Orbe v4 §4 : la réponse affichée, Parole encore 1,2 s, puis Arrêt. Tout autre état annule cette attente.
  const spoke = useRef(false);
  const orbTimer = useRef(0);
  const setOrb = useCallback((s: OrbState) => {
    window.clearTimeout(orbTimer.current);
    setOrbNow(s);
  }, []);
  useEffect(() => () => window.clearTimeout(orbTimer.current), []);
  // Chaque morceau de réponse : la Parole passe avant Mouvement (spec-orbe-a.md §2)
  const [speakTick, setSpeakTick] = useState(0);
  const onEvent = useCallback(
    (e: agent.AgentEvent) => {
      if (e.type === 'start') {
        spoke.current = false;
        setOrb('thinking');
      } else if (e.type === 'delta') {
        spoke.current = true;
        setOrb('speaking');
        setSpeakTick((n) => n + 1);
      } else if (e.type === 'done' && e.stopReason !== 'tool_use') {
        if (!spoke.current) return setOrb('stopped');
        setOrb('speaking');
        orbTimer.current = window.setTimeout(() => setOrbNow('stopped'), SPEAK_HOLD_MS);
      } else if (e.type === 'stopped') setOrb('stopped');
      else if (e.type === 'error') setOrb('error');
    },
    [setOrb],
  );
  // get_publish_diff : la version en ligne est lue une fois (puis après chaque publication) ; jamais publiée : null
  const versionId = editor.demo?.current_version_id ?? null;
  const [live, setLive] = useState<{
    id: string | null;
    v: { manifest: unknown; publishedAt: string } | null;
    failed?: boolean;
  } | null>(null);
  useEffect(() => {
    let on = true;
    if (!versionId) setLive({ id: null, v: null });
    else
      void liveVersion(versionId).then(({ data }) => {
        if (on)
          setLive({
            id: versionId,
            v: data ? { manifest: data.manifest, publishedAt: data.published_at } : null,
            failed: !data,
          });
      });
    return () => {
      on = false;
    };
  }, [versionId]);
  // list_media : images de la médiathèque de l'espace, lues une fois à l'ouverture du panneau
  const [media, setMedia] = useState<MediaRow[] | null>(null);
  const [fonts, setFonts] = useState<MediaRow[]>([]);
  useEffect(() => {
    let on = true;
    void mediaImages(ws).then(({ data }) => on && setMedia(data ?? []));
    void mediaFonts(ws).then(({ data }) => on && setFonts(data ?? []));
    return () => {
      on = false;
    };
  }, [ws]);
  // list_share_links et revoke_share_link : liens de la démo, relus après chaque création ou désactivation
  const [links, setLinks] = useState<ShareLinkRow[] | null>(null);
  const demoId = editor.demo!.id;
  const loadLinks = useCallback(
    () =>
      demoShareLinks(demoId).then(({ data }) =>
        setLinks((data ?? []).map(({ token, ...l }) => ({ ...l, tail: token.slice(-4) }))),
      ),
    [demoId],
  );
  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);
  const linksRef = useRef(links);
  linksRef.current = links;
  // « Tout annuler » d'un lien créé : la fenêtre « Désactiver ce lien ? » d'abord
  const [offAsk, setOffAsk] = useState<{ spec: ConfirmSpec; done: (ok: boolean) => void } | null>(null);
  const askLinkOff = (s: NonNullable<Edit['share']>) =>
    new Promise<boolean>((done) =>
      setOffAsk({
        spec: {
          kind: 'revoke_share_link',
          count: 1,
          items: [],
          link: { name: s.name, at: s.at ?? new Date().toISOString(), tail: s.tail ?? '' },
        },
        done,
      }),
    );
  const mediaRef = useRef(media);
  mediaRef.current = media;
  const fontsRef = useRef(fonts);
  fontsRef.current = fonts;
  const snapshot = useCallback(
    (): DemoSnapshot => ({
      title: editor.demo!.title,
      steps: editor.steps,
      chapters: editor.chapters,
      hotspots: editor.hotspots,
      settings: asSettings(editor.demo!.settings) as Record<string, unknown>,
      questions: editor.questions,
      forms: editor.forms,
      check: () => demoCheck(editor, t),
      media: () => media,
      fonts: () => fonts,
      links: () => links,
      // Version en ligne pas encore lue (ou pas celle de la démo) : NOT_READY
      // Même résumé que le dialogue de publication (publication-differences.md)
      diff: () => {
        if (!live || live.id !== versionId) return null;
        if (live.failed) return { kind: 'error' };
        try {
          return publishDiff(live.v, buildDraftManifest(editor, current?.name ?? ''), editor.steps);
        } catch {
          return { kind: 'error' };
        }
      },
    }),
    [editor, t, live, versionId, current?.name, media, fonts, links],
  );
  // A3a : modifications calculées contre l'état le plus récent de l'éditeur, appliquées sur place
  const editorRef = useRef(editor);
  editorRef.current = editor;
  // AGENT-03 : lignes d'Historique d'une voix gardée dont le retrait n'est pas encore enregistré. Écrites quand
  // l'enregistrement réussit (« Réessayer » ou écriture suivante), pour les étapes dont le retrait tient toujours.
  const pendingLogs = useRef<
    Array<{ stepId: string; voice: string | null; row: TablesInsert<'demo_agent_log'> }>
  >([]);
  useEffect(() => {
    if (editor.saveState !== 'saved' || !pendingLogs.current.length) return;
    const due = pendingLogs.current;
    pendingLogs.current = [];
    for (const p of due)
      if ((editor.steps.find((x) => x.id === p.stepId)?.voice_path ?? null) === p.voice)
        void logAgentAction(p.row).then(() => undefined);
  }, [editor.saveState, editor.steps]);
  const stepRef = useRef(stepIndex);
  stepRef.current = stepIndex;
  const { user } = useAuth();
  // C3 : règle d'accès de la démo (Partager › Accès) et mot de passe tapé dans la fenêtre, gardé hors de l'assistant
  const access = useDemoAccess(editor.demo!.id);
  const accessRef = useRef(access);
  accessRef.current = access;
  const secretRef = useRef('');
  // C4 : voix retenue pour la démo (sinon la voix recommandée de sa langue) et temps de voix restant ce mois-ci
  // Liste lue seulement quand l'assistant peut servir : désactivé, coupé ou bloqué, aucune demande ne part (L30-09,
  // L41 étape 3)
  const voiceList = useVoiceList(ws, lang, !viewer && aiBlock(status, 'assistant') === null);
  const voiceRef = useRef<{ id: string; name?: string } | undefined>(undefined);
  voiceRef.current = pickVoice(
    voiceList.voices,
    voiceList.aliases,
    asSettings(editor.demo!.settings).aiVoice,
  );
  const statusRef = useRef(status);
  statusRef.current = status;
  const exec = useMemo(
    () => ({
      plan: async (tool: string, input: Record<string, unknown>) => {
        // Variables de l'espace : usages lus juste avant (démo ouverte, autres démos, dont celles non visibles)
        let usage: EditSnapshot['usage'];
        if (USAGE_TOOLS.has(tool) && typeof input.key === 'string') {
          const { data, error } = await variableUsage(ws, input.key);
          if (!error && data) {
            const here = data.filter((r) => r.demo_id === demoId).reduce((n, r) => n + r.uses, 0);
            const all = data.reduce((n, r) => n + r.uses, 0);
            // §1 quater : titres des autres démos lisibles ; la ligne sans démo compte celles qu'on ne voit pas
            const demos = data.filter((r) => r.demo_id && r.demo_id !== demoId).map((r) => r.title ?? '');
            const hidden = data.filter((r) => !r.demo_id).reduce((n, r) => n + (r.hidden ?? 0), 0);
            usage = { key: input.key, here, elsewhere: all - here, demos, hidden };
          }
        }
        return planEdit(tool, input, {
          ...editorRef.current,
          access: accessRef.current.access,
          media: mediaRef.current ?? [],
          fonts: fontsRef.current,
          links: linksRef.current ?? [],
          publicUrl: mediaPublicUrl,
          usage,
        });
      },
      apply: async (edit: Edit, cardId: string, runId: string | null, hooks?: ApplyHooks) => {
        const ed = editorRef.current;
        let done = edit;
        let saved: boolean;
        // AGENT-03 : voix off gardées avant d'être retirées ou remplacées (étape → entrée de corbeille)
        const voiceTrash: Record<string, string> = {};
        const acc = accessRef.current;
        if (edit.action === 'access' && edit.access?.mode) {
          // C3 : même fonction que Partager › Accès ; un refus (domaines manquants…) fait échouer la ligne
          if (
            !(await acc.setRule(
              { mode: edit.access.mode },
              t(`access.saved${edit.access.mode === 'link' ? 'Link' : 'Domain'}`),
            ))
          )
            return null;
          saved = true;
        } else if (edit.action === 'domains' && edit.access?.domains && ed.demo) {
          const { error } = await setDemoDomains({ p_demo: ed.demo.id, p_domains: edit.access.domains });
          if (error) return null;
          await acc.reload();
          saved = true;
        } else if (edit.action === 'password') {
          // La valeur tapée part directement à la base, puis est oubliée ; le mode passe à « Avec un mot de passe »
          const pw = secretRef.current;
          secretRef.current = '';
          if (pw.length < 8 || !(await acc.setPassword(pw, t('access.savedPassword')))) return null;
          if (
            acc.access.mode !== 'password' &&
            !(await acc.setRule({ mode: 'password' }, t('access.savedPassword')))
          )
            return null;
          saved = true;
        } else if (edit.action === 'link_create' && ed.demo) {
          // Lien de partage : créé après le clic, avec les réglages par défaut de Partager ; l'adresse reste dans la carte
          const { data, error } = await createShareLink({
            demo_id: ed.demo.id,
            workspace_id: ed.demo.workspace_id,
            name: edit.share?.name ?? '',
          });
          if (error || !data) return null;
          done = {
            ...edit,
            share: {
              name: edit.share?.name ?? '',
              id: data.id,
              url: shareLinkUrl(data.token),
              at: new Date().toISOString(),
              tail: data.token.slice(-4),
            },
          };
          void loadLinks();
          saved = true;
        } else if (edit.action === 'link_off' && edit.share?.id) {
          // Désactiver (§4) : même action que Partager › Désactiver, réversible ; jamais une suppression
          const { error } = await setShareLinkActive(edit.share.id, false);
          if (error) return null;
          void loadLinks();
          saved = true;
        } else if (edit.action === 'unpublish' && ed.demo) {
          // C2 : dépublier après le clic dans la fenêtre de l'agent
          await unpublishDemo(ed.demo.id);
          await ed.refreshDemo();
          saved = true;
        } else if (edit.voice && ed.demo) {
          // C4 : voix générées une à une après le clic, puis mises en place en une modification
          const r = await generateVoices({
            ws,
            lang,
            edit,
            voice: voiceRef.current,
            steps: ed.steps,
            autoplay: asSettings(ed.demo.settings).voice?.autoplay !== false,
            left: audioLeft(statusRef.current, 'voice'),
            hooks,
          });
          if ('error' in r) return r;
          done = r.edit;
          // L'ancienne voix reste rétablissable 30 jours ; si elle n'a pas pu être gardée, la génération reste
          // appliquée (elle est déjà décomptée) mais la ligne n'offre pas « Rétablir »
          for (const c of r.changes)
            if (c.before.voice_path) {
              const { data } = await trashVoice(c.id, 'replaced');
              if (data) voiceTrash[c.id] = data;
            }
          saved = await ed.agentApply(r.changes, cardId);
        } else if (edit.imageLayer && ed.demo) {
          // add_image_layer : fichier copié dans les captures, puis l'image posée ; « Annuler » la retire
          const changes = await addImageLayer(edit, ed);
          if (!changes) return null;
          done = { ...edit, changes };
          saved = await ed.agentApply(changes, cardId);
        } else if (edit.capture && ed.demo) {
          // Outils reportés, lot 2 : l'image de la médiathèque devient la capture ; bulles, flous et zoom restent
          const r = await replaceCapture(edit, ed);
          if (!r) return null;
          done = r;
          saved = true;
        } else if (edit.action === 'publish') {
          // C2 : déjà publiée par la personne dans le dialogue de publication de l'éditeur (sa confirmation C)
          saved = true;
        } else if (edit.struct) {
          // Structure (A3b) : l'éditeur crée la ligne ou change l'ordre, puis les champs suivent
          const keep = ed.steps[stepRef.current]?.id;
          const r = await ed.agentStruct(edit.struct, cardId);
          if (!r) return null;
          keepStep(keep, r.order);
          done = { ...edit, struct: r.op };
          saved = r.saved && (!edit.changes.length || (await ed.agentApply(edit.changes, cardId)));
        } else if (edit.tool === 'delete_voice') {
          // AGENT-03 : chaque voix est d'abord gardée ; un refus du serveur n'enlève rien
          for (const c of edit.changes) {
            const { data, error } = await trashVoice(c.id, 'deleted');
            if (error) return null;
            if (data) voiceTrash[c.id] = data;
          }
          saved = await ed.agentApply(edit.changes, cardId);
        } else saved = await ed.agentApply(edit.changes, cardId);
        // Journal de la démo (§2.6) : l'action, sa cible et l'avant / après ; un échec n'empêche pas la modification
        const trashed = Object.keys(voiceTrash).length > 0;
        // AGENT-03 : voix gardée mais pas retirée (enregistrement en échec) : aucune ligne d'Historique tout de suite,
        // donc ni ligne trompeuse ni « Rétablir » qui reposerait la même voix ; elle attend l'enregistrement réussi
        if (user && ed.demo) {
          const demo = ed.demo;
          const row = (changes: typeof done.changes, step: number, count: number) => ({
            demo_id: demo.id,
            workspace_id: demo.workspace_id,
            user_id: user.id,
            run_id: runId,
            tool: edit.tool,
            summary_key: `agent.history.${edit.tool}`,
            ...(edit.confirmLabel ? { confirm_label: edit.confirmLabel } : {}),
            summary_params: {
              step,
              bubble: edit.bubble ?? null,
              chapter: edit.chapter ?? null,
              count,
              // Textes traduits : la langue cible, pour « 12 textes traduits en anglais » dans l'Historique
              ...(edit.lang ? { lang: edit.lang } : {}),
              // Réglages (thème, voix off) : les lignes de la carte, pour « Voir » de l'Historique
              ...(edit.part === 'theme' ||
              edit.part === 'voiceSettings' ||
              edit.part === 'playerSettings' ||
              edit.part === 'spotlight' ||
              edit.part === 'variable'
                ? { lines: edit.preview.map((l) => ({ field: l.field, before: l.before, after: l.after })) }
                : {}),
            },
            before: json(changes.map((c) => ({ table: c.table, id: c.id, values: c.before }))),
            after: json([
              ...changes.map((c) => ({ table: c.table, id: c.id, values: c.after })),
              ...(done.struct ? [{ struct: done.struct }] : []),
            ]),
          });
          const st = done.struct;
          if (trashed) {
            // Voix gardées : une ligne par étape, chacune rétablissable seule (« Voix off supprimée, étape 3 »)
            for (const c of done.changes) {
              const kept = voiceTrash[c.id];
              const line = {
                ...row([c], ed.steps.findIndex((x) => x.id === c.id) + 1, 1),
                ...(kept ? { restore_ref: json({ kind: 'voice', trash: kept }) } : {}),
              };
              const after = c.after.voice_path;
              if (saved) void logAgentAction(line).then(() => undefined);
              else
                pendingLogs.current.push({
                  stepId: c.id,
                  voice: typeof after === 'string' ? after : null,
                  row: line,
                });
            }
          } else if (
            st &&
            (st.op === 'delete_steps' ||
              ((st.op === 'delete_questions' || st.op === 'delete_hotspots') && st.trash))
          ) {
            // Étapes, questions et bulles à la corbeille : la ligne garde de quoi rétablir, et son numéro sert à
            // « Annuler »
            const ref =
              st.op === 'delete_steps'
                ? { kind: 'steps', ids: st.ids }
                : { kind: st.op === 'delete_hotspots' ? 'bubbles' : 'quiz', trash: st.trash };
            const { data } = await logAgentAction({
              ...row(done.changes, edit.step, edit.count),
              restore_ref: json(ref),
            });
            if (data) done = { ...done, struct: { ...st, log: data.id } };
          } else void logAgentAction(row(done.changes, edit.step, edit.count)).then(() => undefined);
        }
        return { saved, edit: done };
      },
      isConfirm: (tool: string) => core.AGENT_TOOLS.find((x) => x.name === tool)?.base === 'C',
    }),
    [user, t, ws, lang, loadLinks, demoId],
  );
  // AGENT-01 §4.1 (a) : « Mode Plan » et étapes mentionnées, joints à la prochaine demande
  const [planMode, setPlanMode] = useState(false);
  const [mentions, setMentions] = useState<number[]>([]);
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState>(null);
  const mentionSteps = editor.steps.map((s, i) => ({ n: i + 1, title: s.title }));
  // « @ » ou « / » tapé dans le champ : combobox filtrée par la saisie (Échap la ferme pour ce texte, sans vider le
  // champ). Les deux listes ne s'ouvrent jamais ensemble : elles partagent l'option active et la fermeture
  const [comboActive, setComboActive] = useState(0);
  const [comboClosed, setComboClosed] = useState<string | null>(null);
  const mentionListId = useId();
  // AGENT-01 §4.1 (c) : fichiers joints (réglage d'espace « Fichiers joints à l'Assistant », activé par défaut)
  const filesOn = !!status?.enabled && status.features.agentFiles === true;
  const att = useAttachments(filesOn, { ws, demo: editor.demo!.id });
  // Envoyer pendant « Vérification… » : le message part quand la vérification est finie (§4.2)
  const [waiting, setWaiting] = useState<{ text: string; target?: string } | null>(null);
  const [dropping, setDropping] = useState(false);
  const cmdListId = useId();
  const { view, setView, send, retry, stop, decide } = useAgentRun(
    { ws, demo: editor.demo!.id, lang, model, effort, mode, planMode, snapshot, exec },
    onEvent,
  );
  // D19, option A : Mouvement pendant les actions qui modifient la démo et entre deux voix générées
  const orbShown = useAgentOrb(orb, view.items, speakTick);
  // Ctrl + Z / Ctrl + Maj + Z d'une modification de l'assistant : sa ligne passe à « Annulée » ou revient à « Faite »
  useEffect(() => {
    const ed = editorRef.current;
    ed.onAgentHistory((tag, undone) =>
      setView((v) => patchRow(v, tag, { state: undone ? 'cancelled' : 'done' })),
    );
    return () => ed.onAgentHistory(null);
  }, [setView]);
  // « Non enregistré · nouvel essai automatique » : la carte passe à « Enregistré » dès que la file de l'éditeur est vide
  useEffect(() => {
    if (editor.saveState === 'saved') setView(savedAll);
  }, [editor.saveState, setView]);
  /** « Tout annuler » d'une carte : ses modifications faites, de la dernière à la première ; conflits sautés (§1.6). */
  const undo = async (rows: ActRow[]) => {
    for (const r of [...rows].reverse()) {
      // Publier, dépublier : jamais défaits par « Tout annuler » (C2)
      if (r.state !== 'done' || !r.edit || !reversible(r.edit)) continue;
      const ed = editorRef.current;
      // Lien de partage (§4) : un lien désactivé est réactivé ; un lien créé est désactivé, après la même fenêtre
      if (r.edit.action === 'link_off' || r.edit.action === 'link_create') {
        const s = r.edit.share;
        if (!s?.id) continue;
        if (r.edit.action === 'link_create' && !(await askLinkOff(s))) continue;
        const { error } = await setShareLinkActive(s.id, r.edit.action === 'link_off');
        if (error) continue;
        void loadLinks();
        setView((v) => patchRow(v, r.cardId, { state: 'cancelled', kept: 0 }));
        continue;
      }
      const { patches, skipped } = undoPatches(r.edit.changes, (table, id) => ed.agentRow(table, id));
      await ed.agentRevert(patches, r.cardId);
      // C4 : la voix générée qui n'est plus utilisée quitte le stockage (l'ancien audio, lui, n'a jamais été retiré)
      const gone = voicesToRemove(r.edit, patches);
      if (gone.length) void removeVoices(gone);
      // Structure : l'éditeur défait la création ou l'ordre, sauf ce que la personne a changé depuis
      let kept = 0;
      let rewire: number | undefined;
      if (r.edit.struct) {
        const keep = editorRef.current.steps[stepRef.current]?.id;
        const u = await editorRef.current.agentStructUndo(r.edit.struct);
        if (u) keepStep(keep, u.order);
        kept = u?.kept ?? 0;
        rewire = u?.rewire;
      }
      setView((v) =>
        patchRow(v, r.cardId, { state: 'cancelled', kept: skipped + kept, ...(rewire ? { rewire } : {}) }),
      );
    }
    setView((v) => ({ ...v, announce: { key: 'agent.announce.undone', n: (v.announce?.n ?? 0) + 1 } }));
    input.current?.focus();
  };
  // Variables en pastilles dans l'aperçu (catalogue : prédéfinies et variables de l'espace)
  const catalog = useVarCatalog(editor.variables);
  // Recette UX d17c1528 : libellé de la variable de l'espace d'abord (il suit set_variable), puis celui du catalogue
  const labelOf = (key: string) =>
    editor.variables.find((v) => v.key === key)?.label || catalog.find((c) => c.key === key)?.label;
  const lastAsk = [...view.items].reverse().find((it) => it.kind === 'user');
  const confirming = view.items
    .flatMap((it) => (it.kind === 'act' ? it.rows : []))
    .find((r) => r.state === 'confirm' && !!r.edit?.confirm);
  // C2 : publier ouvre directement le dialogue de publication de l'éditeur (contrôles, « À compléter », RGPD), qui sert
  // de confirmation ; la ligne reste « À confirmer » jusqu'à son issue réelle (publiée, ou non)
  const publishAsk = useRef<string | null>(null);
  // PUB-02 §2 : la publication s'ouvre par le point d'entrée de la page (plus de recherche du bouton dans la page)
  const requestPublish = usePublishRequest();
  useEffect(() => {
    if (confirming?.edit?.confirm?.kind !== 'publish_demo' || publishAsk.current === confirming.cardId)
      return;
    const id = confirming.cardId;
    publishAsk.current = id;
    const on = (e: Event) => {
      window.removeEventListener('fd:publish-result', on);
      const d = (e as CustomEvent<{ published: boolean; label?: string }>).detail;
      decide(
        id,
        d.published && d.label ? { kind: 'confirm', at: Date.now(), label: d.label } : { kind: 'cancel' },
      );
      if (!d.published) requestAnimationFrame(() => input.current?.focus());
    };
    window.addEventListener('fd:publish-result', on);
    if (requestPublish) requestPublish();
    else on(new CustomEvent('fd:publish-result', { detail: { published: false } }));
  }, [confirming, decide, requestPublish]);
  const stepsInOrder = [...editor.steps].sort((a, b) => a.position - b.position);
  const actions = {
    labelOf,
    gaveUp: editor.saveGaveUp,
    retry: () => void editorRef.current.retrySave(),
    auto: model === 'auto',
    resend: () => {
      if (view.busy || cut) return;
      setOrb('receiving');
      retry();
    },
    // « Changer de modèle » ouvre « Modèle et effort » du composeur (aucune navigation)
    pickModel: () =>
      document.querySelector<HTMLButtonElement>('[data-tool-panel="assistant"] .aim-pill')?.click(),
    // Refus en Lecture seule (§2) : « Changer de mode » ouvre le menu du bouclier, sans rien changer d'autre
    pickMode: () =>
      document.querySelector<HTMLButtonElement>('[data-tool-panel="assistant"] .ai-ag-shield')?.click(),
    viewer,
    // Question « Lequel ? » (AGENT-01 b) : relue sur l'étape à chaque rendu (un flou ajouté retire un choix)
    pickOf: (step: number, targets: string[]) => pickOf(stepsInOrder[step - 1], targets),
    imageOf: (path: string) => editor.imageUrls[path],
    decide,
    undo: (rows: ActRow[]) => void undo(rows),
    toggleLine: (cardId: string, line: number) =>
      setView((v) => {
        const plan = v.items.find((it) => it.kind === 'plan' && it.cardId === cardId);
        if (!plan || plan.kind !== 'plan') return v;
        return patchPlan(v, cardId, { checked: plan.checked.map((c, i) => (i === line ? !c : c)) });
      }),
    editRequest: () => {
      if (lastAsk?.kind === 'user') setDraft(lastAsk.text);
      input.current?.focus();
    },
  };
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [view.items]);

  const cut = aiBlock(status, 'assistant') === 'unavailable';
  // Refus et erreurs §5 et §6 : assistant désactivé ou quota atteint (état connu, ou dernière erreur reçue) ; le
  // composeur garde ses commandes visibles mais inactives, et son texte d'invite dit pourquoi
  const block = status ? aiBlock(status, 'assistant') : null;
  const lastError = [...view.items].reverse().find((it) => it.kind === 'error');
  const errCode = lastError?.kind === 'error' ? lastError.code : '';
  const lock: 'disabled' | 'quota' | 'userQuota' | null =
    block === 'disabled' || errCode === 'AI_DISABLED'
      ? 'disabled'
      : block === 'quota' || errCode === 'AI_QUOTA_WORKSPACE'
        ? 'quota'
        : block === 'userQuota' || errCode === 'AI_QUOTA_USER'
          ? 'userQuota'
          : null;
  const off = cut || !!lock;
  // Le champ a pu prendre le focus avant la réponse sur le statut : désactivé, il le perd, et c'est le titre du panneau
  // qui le reçoit (sans toucher au focus s'il est ailleurs dans la page)
  useEffect(() => {
    const at = document.activeElement;
    if (off && (!at || at === document.body || at.closest('.ai-as-form')))
      document.getElementById('ed-tool-title')?.focus({ focusVisible: false } as FocusOptions);
  }, [off]);
  const submit = (text: string, target?: string) => {
    if (!text.trim() || view.busy || off) return;
    if (att.items.some((a) => a.state === 'checking')) return setWaiting({ text, target });
    setOrb('receiving');
    // §4.1 : contexte joint. L'agent ne reçoit que les numéros des étapes (leurs titres sont des données de la démo)
    const labels = mentions.map((n) => mentionLabel(t, n, mentionSteps[n - 1]?.title ?? ''));
    const note = [planMode ? t('agent.ctx.plan') : '', ...labels].filter(Boolean).join(' · ');
    // §4.1 (c) : les fichiers prêts partent avec le message ; une puce refusée disparaît (le message part sans elle)
    const files = att.items.flatMap((a) =>
      a.state === 'ready' && a.serverId
        ? [
            {
              id: a.serverId,
              name: a.name,
              size: a.size,
              kind: a.kind ?? 'txt',
              pages: a.pages ?? null,
              masked: a.masked ?? 0,
            },
          ]
        : [],
    );
    send(text, target, {
      note,
      context: mentions.length ? t('agent.ctx.sent', { list: mentions.join(', ') }) : '',
      files,
    });
    att.clear();
    setMentions([]);
    setDraft('');
    input.current?.focus();
  };
  const focusField = () => input.current?.focus();
  const checking = att.items.some((a) => a.state === 'checking');
  useEffect(() => {
    if (!waiting || checking) return;
    setWaiting(null);
    submit(waiting.text, waiting.target);
    // submit change à chaque rendu : seul compte le passage à « vérification finie »
  }, [waiting, checking]); // eslint-disable-line react-hooks/exhaustive-deps
  const mentionText = mentionQuery(draft);
  const mentionHits = mentionText === null ? [] : mentionMatches(mentionSteps, mentionText);
  const mentionOpen = mentionText !== null && comboClosed !== draft && !off && mentionSteps.length > 0;
  // §4.2 (b) : « / » en début de message
  const slashText = slashQuery(draft);
  const slashHits = slashText === null ? [] : slashMatches(slashText);
  const slashOpen = slashText !== null && comboClosed !== draft && !off;
  const addCommand = (c: Command) => setDraft(`${c.cmd} `);
  const combo = slashOpen
    ? { id: cmdListId, n: slashHits.length, pick: (i: number) => addCommand(slashHits[i]!) }
    : mentionOpen
      ? { id: mentionListId, n: mentionHits.length, pick: (i: number) => addMention(mentionHits[i]!.n) }
      : null;
  const addMention = (n: number) => {
    // « @ » (et le filtre tapé après) devient la puce
    setDraft((d) => d.replace(/(^|\s)@[^\s@]{0,40}$/, '$1'));
    setMentions((m) => (m.includes(n) ? m : [...m, n]));
  };
  const named = mentionModelLabel(model, models, t('ai.model.auto'));
  const mention = named
    ? t('ai.mentionModel', {
        model: t('ai.model.summary', { model: named, effort: t(`ai.effort.${effort}`) }),
      })
    : t('ai.mention');
  const starters = [t('ai.assistant.s1'), t('ai.assistant.s2'), t('ai.assistant.s3')];
  const [toolSlot, setToolSlot] = useState<HTMLSpanElement | null>(null);
  // Accueil (audit de conformité) : bloc vide centré, journal masqué, suggestions contre le composeur
  const welcome = view.items.length === 0 && lock !== 'disabled';
  const lead = view.items.length ? document.getElementById('ed-tool-lead') : null;
  // « Tout annuler » de toute la conversation (recette UX A3a) : dans l'en-tête, seulement s'il y a une action faite
  const doneRows = view.items.flatMap((it) =>
    it.kind === 'act' ? it.rows.filter((r) => r.state === 'done' && reversible(r.edit)) : [],
  );
  const menu = doneRows.length ? document.getElementById('ed-tool-menu') : null;
  // Refus poli (§2) : la région d'annonce lit la phrase en gras de la note
  const lastDecline = [...view.items].reverse().find((it) => it.kind === 'decline');
  const lastQuestion = [...view.items].reverse().find((it) => it.kind === 'question');
  const declined = lastDecline?.kind === 'decline' ? declineNote(lastDecline.decline, viewer) : null;
  const announce = view.announce
    ? view.announce.key === 'agent.announce.declined' && declined
      ? t(noteTitleKey(declined), declined.params)
      : view.announce.key.startsWith('q:')
        ? lastQuestion?.kind === 'question' && lastQuestion.step && lastQuestion.targets
          ? targetQuestionText(t, actions.pickOf(lastQuestion.step, lastQuestion.targets))
          : view.announce.key.slice(2)
        : t(view.announce.key, { ...view.announce.params, defaultValue: t('agent.error.generic') })
    : '';

  return (
    <div
      className={`ai-assistant${welcome ? ' is-empty' : ''}`}
      // §4.1 (c) : un fichier glissé sur le panneau ; un cadre pointillé entoure le composeur
      onDragOver={(e) => {
        if (off || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
      }}
      onDrop={(e) => {
        if (off || !e.dataTransfer.files.length) return;
        e.preventDefault();
        setDropping(false);
        att.add([...e.dataTransfer.files]);
      }}
    >
      {lead &&
        createPortal(
          <Orb state={orbShown.state} at={orbShown.at} size={24} className="ai-as-orb-sm" />,
          lead,
        )}
      {menu &&
        createPortal(
          <button type="button" className="fd-btn fd-btn--ghost fd-btn--sm" onClick={() => setUndoAsk(true)}>
            <Undo2 aria-hidden="true" />
            {t('agent.act.undoConversation')}
          </button>,
          menu,
        )}
      <ConfirmDialog
        open={undoAsk}
        title={t('agent.act.undoTitle')}
        body={t('agent.act.undoBody', { count: doneRows.length })}
        confirmLabel={t('agent.act.undoConversation')}
        icon={<Undo2 aria-hidden="true" />}
        onConfirm={() => {
          setUndoAsk(false);
          // Toutes les actions faites, de la plus récente à la plus ancienne
          void undo(view.items.flatMap((it) => (it.kind === 'act' ? it.rows : [])));
        }}
        onClose={() => setUndoAsk(false)}
      />
      {/* Action C (C1) : sa fenêtre, ouverte dès que l'action est atteinte, quel que soit le mode (§3.2) */}
      {confirming?.edit?.confirm?.kind === 'set_password' && (
        <AgentPasswordDialog
          key={confirming.cardId}
          change={!!confirming.edit.confirm.n}
          onSave={(label, pw) => {
            secretRef.current = pw;
            decide(confirming.cardId, { kind: 'confirm', at: Date.now(), label });
          }}
          onCancel={() => {
            secretRef.current = '';
            decide(confirming.cardId, { kind: 'cancel' });
            requestAnimationFrame(() => input.current?.focus());
          }}
        />
      )}
      {confirming?.edit?.confirm &&
        confirming.edit.confirm.kind !== 'set_password' &&
        confirming.edit.confirm.kind !== 'publish_demo' &&
        editor.demo && (
          <AgentConfirm
            key={confirming.cardId}
            spec={confirming.edit.confirm}
            demoId={editor.demo.id}
            ws={ws}
            onConfirm={(label) => decide(confirming.cardId, { kind: 'confirm', at: Date.now(), label })}
            onCancel={() => {
              decide(confirming.cardId, { kind: 'cancel' });
              // La ligne devient « Annulée par vous » : le focus revient au champ du composeur
              requestAnimationFrame(() => input.current?.focus());
            }}
          />
        )}
      {offAsk && editor.demo && (
        <AgentConfirm
          spec={offAsk.spec}
          demoId={editor.demo.id}
          ws={ws}
          onConfirm={() => {
            offAsk.done(true);
            setOffAsk(null);
          }}
          onCancel={() => {
            offAsk.done(false);
            setOffAsk(null);
            requestAnimationFrame(() => input.current?.focus());
          }}
        />
      )}
      {/* Conformité (écart 5) : le contexte en une ligne de texte sous l'en-tête, comme la maquette */}
      <p className="ai-as-context">
        {t('ai.assistant.context', { title: editor.demo!.title || t('demos.untitled'), n: stepIndex + 1 })}
      </p>
      {/* r085 : la mention d'effacement en 2e ligne sous le contexte, même style, sans icône (maquette validée) */}
      <p className="ai-as-cleared" id="ai-as-cleared">
        {t('ai.assistant.cleared')}
      </p>
      {cut && (
        <p className="ai-as-unavailable" role="status">
          {blockText('unavailable', status)}
        </p>
      )}
      {/* §5.4 : le journal ne s'annonce pas (le flux s'écrit mot à mot) ; la région polie dit l'essentiel */}
      <div
        className="ai-suggest-body ai-as-log"
        ref={log}
        role="log"
        aria-live="off"
        aria-busy={view.busy}
        aria-label={t('agent.log')}
        // Journal qui défile : atteignable au clavier pour le lire (axe, scrollable-region-focusable)
        tabIndex={0}
      >
        {/* §6 : assistant désactivé pour l'espace, un état vide centré ; le texte n'est pas un lien */}
        {lock === 'disabled' && view.items.length === 0 && (
          <div className="ai-ag-off">
            <span className="ai-ag-off__tile" aria-hidden="true">
              <Power />
            </span>
            <b>{t('agent.note.AI_DISABLED.title')}</b>
            <p>{t('agent.note.AI_DISABLED.body')}</p>
          </div>
        )}
        {view.items.map((it, i) => (
          <AgentItem
            key={i}
            item={it}
            pending={it.kind === 'flag' ? pendingNear(view.items, i).map((r) => rowLabel(t, r).text) : []}
            nothing={it.kind === 'reply' && nothingDone(view.items, i)}
            mention={mention}
            onChoice={(c, target) => submit(c, target)}
            onOther={() => input.current?.focus()}
            actions={actions}
            busy={view.busy}
            last={i === view.items.length - 1}
          />
        ))}
      </div>
      <p className="sr-only" role="status" aria-live="polite" data-announce={view.announce?.n ?? 0}>
        {announce}
      </p>
      {welcome && <AssistantWelcome orb={orbShown.state} />}
      {/* Comme l'ancien assistant : visible aussi quand l'IA est désactivée (l'entrée explique pourquoi) */}
      {view.items.length === 0 && (
        <AgentWelcomeWrite editor={editor} ws={ws} stepIndex={stepIndex} status={status} slot={toolSlot} />
      )}
      {welcome && <AssistantStarters items={starters} disabled={off} onPick={submit} />}
      {/* §4.4 : hors du mode par défaut, une pastille rappelle le mode actif au-dessus du champ */}
      {mode !== 'ask' && (
        <p className="ai-ag-modepill">{t('agent.mode.pill', { mode: t(`agent.mode.${mode}`) })}</p>
      )}
      <Composer
        className={`ai-as-form${lock ? ' is-locked' : ''}${dropping ? ' ai-ctx-drop' : ''}`}
        variant="assistant"
        label={t('ai.assistant.label')}
        placeholder={lock ? t(`agent.lock.${lock}`) : t('ai.assistant.placeholder')}
        maxLength={2000}
        value={draft}
        onValueChange={setDraft}
        submitLabel={t('ai.assistant.send')}
        submitKey={t('ai.assistant.enterKey')}
        describedBy="ai-as-cleared"
        disabled={off}
        tools={
          <>
            <ContextMenu
              open={ctxMenu}
              setOpen={setCtxMenu}
              steps={mentionSteps}
              plan={planMode}
              onPlan={setPlanMode}
              onMention={addMention}
              onCommand={addCommand}
              files={{ enabled: filesOn, onFiles: att.add }}
              focusField={focusField}
              disabled={off}
            />
            <ShieldMenu value={mode} onChange={setMode} viewer={viewer} />
            {/* §5 : « Assistance IA » de l'accueil (AgentWelcomeWrite), dans le champ comme dans l'ancien assistant */}
            <span className="ai-as-tools" ref={setToolSlot} />
          </>
        }
        trailing={
          <ModelEffortMenu
            value={{ model, effort }}
            onChange={(c) => savePrefs({ assistantChoice: fitChoice(c, cap, models) })}
            models={models}
            cap={cap}
          />
        }
        stop={view.busy ? { label: t('ai.assistant.stop'), onStop: stop } : undefined}
        onSubmit={() => submit(draft)}
        renderInput={(props) => (
          <>
            {dropping && <p className="ai-ctx-dropmsg">{t('agent.file.drop')}</p>}
            {att.offNote && (
              <p className="ai-ctx-filesoff" role="status">
                {t('agent.file.off')}
              </p>
            )}
            <AttachChips
              items={att.items}
              onRemove={att.remove}
              onRetry={att.retry}
              focusField={focusField}
            />
            <ContextChips
              plan={planMode}
              mentions={mentions}
              steps={mentionSteps}
              onPlanOff={() => setPlanMode(false)}
              onRemove={(n) => setMentions((m) => m.filter((x) => x !== n))}
              focusField={focusField}
            />
            <textarea
              {...props}
              disabled={off || undefined}
              ref={(el) => {
                input.current = el;
                if (typeof props.ref === 'function') props.ref(el);
              }}
              onChange={(e) => {
                setDraft(e.target.value);
                setComboActive(0);
              }}
              // §4.1 (c) : une image collée dans le champ est jointe (le texte collé reste du texte)
              onPaste={(e) => {
                const imgs = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
                if (!imgs.length) return;
                e.preventDefault();
                att.add(imgs);
              }}
              aria-autocomplete="list"
              aria-controls={combo?.id}
              aria-activedescendant={combo && combo.n ? `${combo.id}-${comboActive}` : undefined}
              onKeyDown={(e) => {
                // §4.5 : Ctrl (ou Cmd) + / ouvre les commandes
                if ((e.ctrlKey || e.metaKey) && e.key === '/') {
                  e.preventDefault();
                  setCtxMenu('commands');
                  return;
                }
                // §4.5 : liste « @ » ou « / » ouverte, ses touches passent avant celles du composeur
                if (combo) {
                  const n = combo.n;
                  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && n) {
                    e.preventDefault();
                    setComboActive((i) => (i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
                    return;
                  }
                  if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey && n) {
                    e.preventDefault();
                    combo.pick(Math.min(comboActive, n - 1));
                    setComboActive(0);
                    return;
                  }
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setComboClosed(draft);
                    return;
                  }
                }
                props.onKeyDown?.(e);
                // §4.5 : Ctrl (ou Cmd) + . arrête la réponse
                if ((e.ctrlKey || e.metaKey) && e.key === '.' && view.busy) {
                  e.preventDefault();
                  stop();
                } else if (e.key === 'Escape' && !e.defaultPrevented) onClose();
              }}
            />
          </>
        )}
      />
      {mentionOpen && (
        <MentionList
          id={mentionListId}
          anchor={input.current}
          matches={mentionHits}
          active={Math.min(comboActive, Math.max(0, mentionHits.length - 1))}
          onPick={addMention}
        />
      )}
      {slashOpen && (
        <CommandList
          id={cmdListId}
          anchor={input.current}
          matches={slashHits}
          active={Math.min(comboActive, Math.max(0, slashHits.length - 1))}
          onPick={addCommand}
        />
      )}
    </div>
  );
}

/** A3b : l'étape sélectionnée reste la même après un ajout ou un déplacement (l'éditeur la retrouve à sa place). */
function keepStep(id: string | undefined, order: string[]) {
  if (id) window.dispatchEvent(new CustomEvent('fd:keep-step', { detail: { id, order } }));
}

function Parts({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) =>
        p.strong ? (
          <strong key={i}>
            <Marked text={p.text} />
          </strong>
        ) : p.em ? (
          <em key={i}>
            <Marked text={p.text} />
          </em>
        ) : (
          <span key={i}>
            <Marked text={p.text} />
          </span>
        ),
      )}
    </>
  );
}

/** Toute la réponse dans une seule bulle (recette UX A2b) : paragraphes et listes ; source et mention dessous. */
function Reply({ text }: { text: string }) {
  if (!text) return null;
  return (
    <div className="ai-as-text ai-ag-reply">
      {parseReply(text).map((b, i): ReactNode =>
        b.kind === 'p' ? (
          <p key={i}>
            <Parts parts={b.parts} />
          </p>
        ) : b.kind === 'ol' ? (
          <ol key={i} className="ai-ag-steps" start={b.start}>
            {b.items.map((it, j) => (
              <li key={j}>
                <Parts parts={it} />
              </li>
            ))}
          </ol>
        ) : (
          <ul key={i} className="ai-ag-list">
            {b.items.map((it, j) => (
              <li key={j}>
                <Parts parts={it} />
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

/**
 * Bilan (§5) : la dernière réponse d'une demande dont toutes les actions ont été refusées ou ignorées (aucune faite) dit
 * « Rien n’a été modifié. », et non la conclusion du modèle (« C’est fait. »). Le client garde la main sur cette phrase.
 */
function nothingDone(items: Item[], at: number): boolean {
  if (items[at]?.kind !== 'reply' || !items[at].done) return false;
  let from = at;
  while (from > 0 && items[from - 1]!.kind !== 'user') from--;
  const before = items.slice(from, at);
  // Seulement la dernière réponse de la demande
  let to = at;
  while (to < items.length - 1 && items[to + 1]!.kind !== 'user') to++;
  if (items.slice(at + 1, to + 1).some((it) => it.kind === 'reply')) return false;
  const rows = before.flatMap((it) => (it.kind === 'act' ? it.rows : []));
  return rows.length > 0 && rows.every((r) => r.state === 'refused' || r.state === 'declined');
}

/** Actions C encore à confirmer dans la même demande qu'un signalement (entre deux messages de la personne). */
function pendingNear(items: Item[], at: number): ActRow[] {
  let from = at;
  while (from > 0 && items[from - 1]!.kind !== 'user') from--;
  let to = at;
  while (to < items.length - 1 && items[to + 1]!.kind !== 'user') to++;
  return items
    .slice(from, to + 1)
    .flatMap((it) => (it.kind === 'act' ? it.rows : []))
    .filter((r) => r.state === 'confirm');
}

function AgentItem({
  item,
  nothing,
  pending,
  mention,
  onChoice,
  onOther,
  actions,
  busy,
  last,
}: {
  item: Item;
  /** Réponse finale d'une demande sans aucune action faite : « Rien n’a été modifié. » à la place du texte. */
  nothing: boolean;
  /** Signalement : libellés des actions C du même tour encore à confirmer. */
  pending: string[];
  mention: string;
  onChoice: (c: string, target?: string) => void;
  /** « Autre… » : la personne écrit sa réponse dans le champ (la question reste affichée). */
  onOther: () => void;
  actions: {
    labelOf: (key: string) => string | undefined;
    gaveUp: boolean;
    retry: () => void;
    decide: (cardId: string, d: Decision) => void;
    undo: (rows: ActRow[]) => void;
    toggleLine: (cardId: string, line: number) => void;
    editRequest: () => void;
    /** Modèle choisi par Auto : la note d'un modèle indisponible n'offre pas « Changer de modèle ». */
    auto: boolean;
    resend: () => void;
    pickModel: () => void;
    pickMode: () => void;
    imageOf: (path: string) => string | undefined;
    /** Rôle Lecteur : un refus dit le rôle, sans « Changer de mode ». */
    viewer: boolean;
    pickOf: (step: number, targets: string[]) => Pick | null;
  };
  busy: boolean;
  /** Dernier élément du journal : seule la dernière note d'erreur peut relancer la demande. */
  last: boolean;
}) {
  const { t, i18n } = useTranslation();
  switch (item.kind) {
    case 'user':
      return (
        <div className="ai-as-msg is-user">
          <p className="ai-as-author sr-only">{t('ai.assistant.you')}</p>
          <p className="ai-as-text">{item.text}</p>
          {item.note && <p className="ai-ctx-note">{item.note}</p>}
          {item.files && <SentFiles files={item.files} />}
        </div>
      );
    case 'reply':
      return (
        <div className="ai-as-msg is-assistant">
          <p className="ai-as-author sr-only">{t('ai.assistant.name')}</p>
          {item.searching && (
            <p className="ai-ag-note">
              <Search aria-hidden="true" />
              {t('agent.searching')}
            </p>
          )}
          <Reply text={nothing ? t('agent.act.refusedNote') : item.text} />
          {!nothing && !!item.removed && <RemovedNote />}
          {item.articles.length > 0 && (
            <p className="ai-ag-source">
              <BookOpen aria-hidden="true" />
              {t('agent.source', { titles: item.articles.join(' · ') })}
            </p>
          )}
          {item.done && item.text && (
            <p className="ai-mention">
              <Sparkles aria-hidden="true" />
              {mention}
            </p>
          )}
        </div>
      );
    case 'flag':
      return (
        <>
          <AgentNote
            note={flagNote(item.step, item.quote, pending, i18n.language, item.file)}
            onModel={actions.pickModel}
          />
          {!!item.removed && <RemovedNote />}
        </>
      );
    case 'decline':
      return <AgentDecline decline={item.decline} viewer={actions.viewer} onMode={actions.pickMode} />;
    case 'card':
      return (
        <p className={`ai-ag-card is-${item.state}`}>
          <FileText aria-hidden="true" />
          {t(`agent.tool.${item.tool}`, { defaultValue: t('agent.tool.default') })}
          <span className="ai-ag-card__state">{t(`agent.card.${item.state}`)}</span>
        </p>
      );
    case 'question':
      if (item.step && item.targets)
        return (
          <AgentTargetQuestion
            pick={actions.pickOf(item.step, item.targets)}
            answered={item.answered}
            busy={busy}
            onChoice={onChoice}
          />
        );
      return (
        <div className="ai-as-msg is-assistant">
          <p className="ai-as-text">
            <Marked text={item.text} />
          </p>
          {!!item.removed && <RemovedNote />}
          {!item.answered && item.choices.length > 0 && (
            <div className="ai-ag-choices" role="group" aria-label={item.text}>
              {item.choices.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  aria-disabled={busy || undefined}
                  onClick={() => !busy && onChoice(c)}
                >
                  {c}
                </button>
              ))}
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOther}>
                {t('agent.other')}
              </button>
            </div>
          )}
        </div>
      );
    case 'plan':
      return (
        <PlanCard
          item={item}
          onDecide={(d) => actions.decide(item.cardId, d)}
          onToggle={(line) => actions.toggleLine(item.cardId, line)}
          onEditRequest={actions.editRequest}
        />
      );
    case 'act':
      return (
        <ActCard
          item={item}
          labelOf={actions.labelOf}
          gaveUp={actions.gaveUp}
          onRetry={actions.retry}
          onDecide={actions.decide}
          onUndo={actions.undo}
          imageOf={actions.imageOf}
        />
      );
    case 'stopped':
      return <p className="ai-ag-note">{t('agent.stopped')}</p>;
    case 'error':
      return (
        <AgentNote
          note={noteOf(item.code, { auto: actions.auto, lang: i18n.language })}
          onRetry={last ? actions.resend : undefined}
          onModel={actions.pickModel}
        />
      );
  }
}
