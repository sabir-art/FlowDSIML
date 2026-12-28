import { AlertTriangle, Rocket } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { hiddenNotes, isHidden, shownBranchIssues } from './hiddenSteps';
import { importedCount, setVerified, verification } from './importedImages';
import { useAuth } from '../../auth/AuthProvider';
import { publishedColumns, useDataset } from './data/datasetStore';
import type { StepRow } from './types';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { canPublishWith, useShareRules } from '../../lib/shareRules';
import { isOnline } from '../../lib/demoState';
import { publishDemo } from '../../lib/publish';
import {
  liveVersion,
  myMailIsPublic,
  invitesOf,
  publishAccess,
  recheckHtml,
  setPublishAccess,
  setPublishPassword,
  workspaceUsage,
} from './api';
import { errorMessage } from '../../lib/errors';
import type { DemoEditor } from './useDemoEditor';
import { GdprDialog, type PublishPlan } from './GdprDialog';
import { FullPageDialog } from './capture/FullPageDialog';
import { atDomains, glued } from '../share/domains';
import type { Audience } from './PublishAudience';
import type { ReviewFocus } from './DetectMark';
import { publishTodo } from './publishTodo';
import { missedByStep, readPages } from './missedNames';
import { altPatches } from './fileTitle';
import { publishBlocker } from './publishBlocker';
import { publishDiff, type PublishDiff } from './publishDiff';
import { deadLinks } from './html/sandboxGraph';
import { guideRows, guideStepsOf } from './html/sandboxGuide';
import { FixedPagesNote } from './html/FixedPagesNote';
import { useHeldPages } from './html/heldPages';
import { buildDraftManifest, sandboxOf } from './draftManifest';
import { asSettings } from './types';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { useToast } from '../../components/Toast';
import { BusyButton } from '../../components/BusyButton';

export function PublishButton({
  editor,
  onReviewStep,
  onPreviewStep,
  onRename,
  onPlan,
  onDeletions,
  republishLabel,
  hideButton = false,
  onPublished,
  autoOpen = false,
  register,
  variant = 'primary',
}: {
  editor: DemoEditor;
  /** « Publier » cliqué depuis une autre vue de la démo (Analytics, Leads, Visiteurs) : la fenêtre s'ouvre. */
  autoOpen?: boolean;
  /** L16 : publication depuis « Diffuser » : rester dans la modale au lieu d'ouvrir Partager. */
  onPublished?: (version: number) => void;
  /** PUB-02 §2 : la page reçoit la fonction qui ouvre la publication (`requestPublish`), null au démontage. */
  register?: (open: (() => void) | null) => void;
  /** PUB-02 §1 : « Publier les modifications » en action secondaire dans la vue étroite. */
  variant?: 'primary' | 'default';
  /** Libellé quand la démo est déjà publiée (page Partager : « Publier les modifications »). */
  republishLabel?: string;
  /**
   * Fenêtre de publication seule, sans le bouton : elle s'ouvre par `register` (bandeau « Republier la démo » sur une
   * démo à jour en vue étroite, recette 38845fc0). Les messages d'erreur restent affichés.
   */
  hideButton?: boolean;
  /** « Revoir l'étape n » depuis l'avertissement RGPD ; what : ce que l'étape doit montrer (ED-07-b). */
  onReviewStep?: (index: number, what?: ReviewFocus) => void;
  /** Sur téléphone, « Voir » montre l'étape dans l'aperçu, par-dessus la fenêtre : au retour, ses choix sont gardés. */
  onPreviewStep?: (index: number) => void;
  /** L38 : « Renommer » depuis « À compléter » (titre par défaut) : ferme la modale, focus sur le titre. */
  onRename?: () => void;
  /** L48-G §5 : « Voir le plan » depuis « À compléter » (liens sans page du Sandbox). */
  onPlan?: () => void;
  /** AG3-6 : « Voir » des étapes supprimées : l'Historique filtré. */
  onDeletions?: () => void;
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  // L22-09 : avertissements de branchement rappelés dans la modale de publication (non bloquants)
  const branchWarnings = useMemo(() => {
    const issues = shownBranchIssues({
      steps: editor.steps,
      hotspots: editor.hotspots,
      chapters: editor.chapters,
    });
    return [
      ...issues.unreachable.map((i) => t('editor.advanced.choice.unreachable', { n: i + 1 })),
      ...issues.dead.map((i) => t('editor.branch.publishDead', { n: i + 1 })),
      ...issues.loops.map((i) => t('editor.branch.publishLoop', { n: i + 1 })),
    ];
  }, [editor.steps, editor.hotspots, editor.chapters, t]);
  // L38-5 : contenu à compléter, rappelé dans la modale (non bloquant)
  const todo = useMemo(
    () =>
      publishTodo({
        title: editor.demo?.title ?? '',
        defaultTitle: t('demos.untitled'),
        steps: editor.steps,
        hotspots: editor.hotspots,
        quizOpened: !!asSettings(editor.demo?.settings).quiz,
        questions: editor.questions.length,
        deadLinks:
          editor.demo?.kind === 'sandbox' ? deadLinks(editor.steps, editor.demo.sandbox).dead.length : 0,
        guideEmpty:
          editor.demo?.kind === 'sandbox' &&
          sandboxOf(editor.demo.sandbox, editor.steps).guide &&
          !guideRows(editor.steps, editor.hotspots, guideStepsOf(editor.demo.sandbox)).some((r) => !r.orphan),
      }),
    [
      editor.demo?.title,
      editor.demo?.settings,
      editor.demo?.kind,
      editor.demo?.sandbox,
      editor.steps,
      editor.hotspots,
      editor.questions.length,
      t,
    ],
  );
  // P2-3 : étapes masquées et ce qui en dépend (information, ne bloque pas)
  const hidden = useMemo(
    () =>
      hiddenNotes(
        { steps: editor.steps, hotspots: editor.hotspots, chapters: editor.chapters },
        editor.demo?.cover_path,
      ),
    [editor.steps, editor.hotspots, editor.chapters, editor.demo?.cover_path],
  );
  // Noms que la capture n'avait pas repérés : pages HTML relues à l'ouverture de la fenêtre
  const [pages, setPages] = useState<ReadonlyMap<string, string>>(new Map());
  const navigate = useNavigate();
  // L25-09 : le bilan RGPD compte le jeu de données publié
  const { dataset } = useDataset(editor.demo?.id);
  const [progress, setProgress] = useState<string | null>(null);
  // REV-09 : le message bloquant s'affiche en infobulle sous le bouton, avec « Aller à l'étape n »
  const [error, setErrorState] = useState<{ text: string; step?: number } | null>(null);
  const setError = (text: string | null, step?: number) => setErrorState(text ? { text, step } : null);
  // Le message d'une tentative précédente disparaît dès que les étapes changent (corrigées), sauf celui
  // posé avec le rechargement qui les change (L49 : liens bloqués à la publication)
  const pendingError = useRef<{ text: string; step?: number } | null>(null);
  const shownError = useRef(error);
  shownError.current = error;
  useEffect(() => {
    // Rien à montrer ni à retirer : pas de rendu de plus. Une touche maintenue sur une zone en demandait un à chaque appui,
    // et React finissait par refuser (« Maximum update depth »)
    if (pendingError.current || shownError.current) setErrorState(pendingError.current);
    pendingError.current = null;
  }, [editor.steps]);
  const demo = editor.demo!;
  const { current } = useWorkspace();
  const rules = useShareRules(demo.workspace_id);
  const restricted = !canPublishWith(rules, current?.role);
  const [gdprOpen, setGdprOpen] = useState(false);
  /** Étape dont on regarde la page entière, depuis les vérifications. */
  const [pageOf, setPageOf] = useState<number | null>(null);
  const missed = useMemo(
    () => (gdprOpen ? missedByStep(editor.steps, editor.hotspots, pages) : []),
    [gdprOpen, editor.steps, editor.hotspots, pages],
  );
  const [diff, setDiff] = useState<PublishDiff | 'loading' | null>(null);
  // PLAN-01 §2 : limite de démos publiées lue à l'ouverture (le refus du serveur reste le filet de sécurité)
  const [limit, setLimit] = useState<number | null>(null);
  // D20 : accès de la démo (mode domaine : fenêtre sans la case) et messagerie grand public (première démo)
  const [access, setAccess] = useState<{
    mode: string;
    domains: string[] | null;
    ask_email: boolean;
    expires_at: string | null;
    password_changed_at: string | null;
  } | null>(null);
  const [mailPublic, setMailPublic] = useState(false);
  // Aucune démo publiée dans l'espace (lu avec la limite) : la ligne « messagerie grand public » ne vaut que là
  const [firstPub, setFirstPub] = useState(false);
  const [invites, setInvites] = useState<number | null>(null);
  const domains = access?.mode === 'domain' ? (access.domains ?? []) : [];
  const toast = useToast();
  // AGENT-01 C2 : issue réelle du parcours, pour l'assistant qui l'a ouvert (publiée, ou non : contrôle bloquant,
  // dialogue fermé, échec). Sans écouteur, l'événement est sans effet.
  const publishing = useRef(false);
  const heldState = useHeldPages(editor);
  const report = (published: boolean) =>
    window.dispatchEvent(
      new CustomEvent('fd:publish-result', {
        detail: published ? { published, label: t('publish.publish') } : { published },
      }),
    );
  const { current: ws } = useWorkspace();

  const auto = useRef(autoOpen);
  useEffect(() => {
    if (!auto.current || restricted) return;
    auto.current = false;
    void publish();
    // Une seule fois, à l'ouverture de l'éditeur
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // PUB-02 §2 : Partager, Diffuser et l'agent ouvrent la publication par la page, sans chercher ce bouton
  useEffect(() => {
    if (!register) return;
    register(() => !restricted && void publish());
    return () => register(null);
  });

  async function publish() {
    // Contrôle bloquant : message sous le bouton, et rien n'est publié
    const stop = (text: string, step?: number) => {
      setError(text, step);
      report(false);
    };
    // Contrôles bloquants (quiz, Avant / Après, à capturer, transcription, vidéo, page HTML, règles de suite)
    const blocker = publishBlocker(editor);
    if (blocker) {
      stop(t(blocker.key, blocker.params), blocker.step);
      return;
    }
    // F1 : avertissement RGPD à chaque publication publique ; D20 : en accès par domaine, fenêtre sans la case.
    // L'accès est lu avant l'ouverture (pas de bascule visible d'une fenêtre à l'autre) ; une lecture en échec
    // garde la fenêtre publique, le serveur restant juge.
    setLimit(null);
    setFirstPub(false);
    // Pages lentes : la fenêtre s'ouvre au bout de 2 s, son bilan se complète ensuite
    const read = readPages(editor).then(setPages);
    const [acc, mail] = await Promise.all([
      publishAccess(demo.id),
      myMailIsPublic(),
      Promise.race([read, new Promise((r) => setTimeout(r, 2000))]),
    ]);
    setAccess(acc.error ? null : acc.data);
    setInvites(acc.data?.mode === 'invite' ? await invitesOf(demo.id) : null);
    // La ligne « messagerie grand public » ne concerne qu'une démo encore sans accès choisi ni publication
    setMailPublic(!mail.error && mail.data === true && !acc.data && demo.status !== 'published');
    setGdprOpen(true);
    void compare();
    void checkLimit();
  }

  /** Une démo déjà publiée occupe déjà sa place : seule une première publication est concernée. */
  async function checkLimit() {
    if (demo.status === 'published') return;
    const { data } = await workspaceUsage(demo.workspace_id);
    const u = data as { published_demos?: number; limits?: { published_demos?: number | null } } | null;
    const max = u?.limits?.published_demos;
    setFirstPub((u?.published_demos ?? 0) === 0);
    if (max != null && (u?.published_demos ?? 0) >= max) setLimit(max);
  }

  /** Résumé des différences avec la version en ligne : calculé à l'ouverture du dialogue, qui reste utilisable. */
  async function compare() {
    setDiff('loading');
    try {
      const draft = buildDraftManifest(editor, ws?.name ?? '');
      const order = editor.steps;
      const vid = demo.current_version_id;
      if (!vid) return setDiff(publishDiff(null, draft));
      const { data, error } = await liveVersion(vid);
      if (error || !data) return setDiff({ kind: 'error' });
      setDiff(publishDiff({ manifest: data.manifest, publishedAt: data.published_at }, draft, order));
    } catch {
      setDiff({ kind: 'error' });
    }
  }

  /** PB-01 : l'accès choisi est posé AVANT la mise en ligne ; s'il est refusé, rien n'est publié. */
  async function applyAccess({ audience, password }: PublishPlan) {
    const now = access?.mode ?? 'link';
    const { error: e } = password
      ? await setPublishPassword(demo.id, password)
      : audience !== now
        ? await setPublishAccess(demo.id, audience, access)
        : { error: null };
    if (e) throw e;
  }

  async function doPublish(plan: PublishPlan) {
    const { ack } = plan;
    publishing.current = true;
    setGdprOpen(false);
    setProgress('…');
    setError(null);
    try {
      // Étapes au nom de leur fichier : texte alternatif d'office, au bon numéro (fileTitle.ts)
      for (const { id, alt_text } of altPatches(editor.steps)) editor.updateStep(id, { alt_text });
      // N-02 : la case « J'ai vérifié les images importées » vaut la vérification de chaque étape publiée (CR-02)
      if (plan.importedChecked)
        editor.batch(() => {
          for (const s of editor.steps)
            if (!isHidden(s) && importedCount(s) && !verification(s))
              editor.updateStep(s.id, { element_meta: setVerified(s, user?.id ?? null) });
        });
      await editor.flush();
      // L49 §4.1 : nouvelle vérification Google Safe Browsing des pages HTML. Un lien autorisé devenu
      // dangereux est bloqué par le serveur : l'auteur le voit avant de publier à nouveau. Vérification
      // indisponible : la publication continue (les liens restent désactivés par défaut).
      if (editor.steps.some((s) => s.kind === 'html' && s.html_path && !isHidden(s))) {
        const { data } = await recheckHtml<{
          blocked?: Array<{ stepId: string; text: string }>;
          steps?: Array<Pick<StepRow, 'id' | 'html_meta' | 'html_ops'>>;
        }>(demo.id).catch(() => ({ data: null }));
        const blocked = (data?.blocked ?? []).filter(
          (b) => !editor.steps.some((s) => s.id === b.stepId && isHidden(s)),
        );
        if (blocked.length) {
          const msg = {
            text: [...new Set(blocked.map((b) => t('extLinks.blockedLater', { text: b.text })))].join(' '),
            step: editor.steps.findIndex((s) => s.id === blocked[0]!.stepId),
          };
          pendingError.current = msg;
          // Étapes à jour (lien bloqué, autorisation retirée) reprises sur place : l'éditeur reste ouvert
          editor.batch(() => {
            for (const s of data?.steps ?? [])
              editor.updateStep(s.id, { html_meta: s.html_meta, html_ops: s.html_ops });
          });
          setErrorState(msg);
          report(false);
          return;
        }
      }
      await applyAccess(plan);
      const res = await publishDemo(
        demo.id,
        ack,
        (d, total) => setProgress(`${Math.round((d / total) * 100)}\u00a0%`),
        plan.pendingSteps,
      );
      // Seule la ligne de la démo change (statut, version en ligne) : pas de rechargement de l'éditeur, qui
      // remonterait les panneaux (conversation de l'assistant comprise)
      await editor.refreshDemo();
      report(true);
      // D20 : qui peut ouvrir la démo ; Partager le dit dans sa boîte de réussite, le toast sert ailleurs (Diffuser)
      if (onPublished && !ack && domains.length)
        toast(t('publish.doneDomain', { domain: glued(atDomains(domains)) }));
      // SH-01 : Partager s'ouvre sur « Démo publiée ! », à toutes les largeurs
      if (onPublished) onPublished(res.number);
      else navigate(`/demos/${demo.id}/edit?share=lien&published=1`);
    } catch (e) {
      setError(errorMessage(t, e));
      report(false);
    } finally {
      setProgress(null);
      publishing.current = false;
    }
  }

  return (
    <>
      <FullPageDialog
        editor={editor}
        step={pageOf === null ? null : (editor.steps[pageOf] ?? null)}
        n={(pageOf ?? 0) + 1}
        readOnly={false}
        onClose={() => setPageOf(null)}
      />
      <GdprDialog
        open={gdprOpen}
        title={demo.title}
        steps={editor.steps}
        branchWarnings={branchWarnings}
        hidden={hidden}
        todo={todo}
        missed={missed}
        diff={diff ?? undefined}
        limit={limit}
        onPublished={() => navigate('/?statut=publiees')}
        onFullPage={setPageOf}
        onDeletions={
          onDeletions &&
          (() => {
            setGdprOpen(false);
            onDeletions();
          })
        }
        fixedPages={
          gdprOpen &&
          demo.kind === 'sandbox' && (
            <FixedPagesNote
              steps={editor.steps}
              {...heldState}
              onOpen={(i) => {
                if (onPreviewStep) return onPreviewStep(i);
                setGdprOpen(false);
                onReviewStep?.(i);
              }}
            />
          )
        }
        access={(access?.mode as Audience | undefined) ?? null}
        domains={domains}
        passwordSet={!!access?.password_changed_at}
        invites={invites}
        first={demo.status !== 'published' && !demo.current_version_id}
        allowed={rules.modes}
        mailPublic={mailPublic && firstPub}
        onQuiz={() => {
          setGdprOpen(false);
          navigate(`/demos/${demo.id}/quiz`);
        }}
        onPlan={
          onPlan &&
          (() => {
            setGdprOpen(false);
            onPlan();
          })
        }
        onRename={
          onRename &&
          (() => {
            setGdprOpen(false);
            onRename();
          })
        }
        dataset={dataset ? { rows: dataset.rows.length, columns: publishedColumns(dataset).length } : null}
        publicEnabled={ws?.public_links_enabled !== false}
        onConfirm={(plan) => void doPublish(plan)}
        onReview={(i, what) => {
          if (onPreviewStep) return onPreviewStep(i);
          setGdprOpen(false);
          onReviewStep?.(i, what);
        }}
        onSettings={() => navigate('/settings/workspace')}
        onRestrict={() => navigate(`/demos/${demo.id}/edit?share=acces`)}
        onClose={() => {
          setGdprOpen(false);
          // Fermé sans publier (Annuler, Échap) ; la fermeture qui suit « Publier » ne compte pas
          if (!publishing.current) report(false);
        }}
      />
      {/* L27-08 : publication réservée aux administrateurs par les règles de l'espace */}
      {restricted && (
        <span id="publish-restricted" className="sr-only">
          {t('rules.errPublish')}
        </span>
      )}
      <span className="publish-wrap">
        {!hideButton && (
          <BusyButton
            variant={variant === 'primary' ? 'primary' : undefined}
            icon={<Rocket />}
            busy={progress !== null}
            busyLabel={t('publish.publishing')}
            onClick={() => !restricted && void publish()}
            disabled={!editor.steps.length}
            aria-disabled={restricted || undefined}
            aria-describedby={restricted ? 'publish-restricted' : undefined}
            title={restricted ? t('rules.errPublish') : undefined}
          >
            {isOnline(demo) ? (republishLabel ?? t('publish.republish')) : t('publish.publish')}
          </BusyButton>
        )}
        {error && (
          <span role="alert" className="publish-error">
            <AlertTriangle size={16} aria-hidden="true" />
            <span className="publish-error__text">{error.text}</span>
            {error.step !== undefined && error.step >= 0 && onReviewStep && (
              <button
                type="button"
                className="mk-link-inline publish-error__go"
                onClick={() => {
                  const i = error.step!;
                  setErrorState(null);
                  onReviewStep(i);
                }}
              >
                {t('publish.goStep', { n: error.step + 1 })}
              </button>
            )}
          </span>
        )}
      </span>
    </>
  );
}
