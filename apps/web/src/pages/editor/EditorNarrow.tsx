import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, Monitor, Play, Share2 } from 'lucide-react';
import { Select } from '@flowdsiml/ui';
import type { Manifest } from '@flowdsiml/manifest';
import { ImportNotice } from './ImportNotice';
import { unverifiedCount } from './importedImages';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { RepublishCropBanner, useDemoReview } from './RepublishCropBanner';
import { canPublishWith, useShareRules } from '../../lib/shareRules';
import { useAuth } from '../../auth/AuthProvider';
import { useDemoEditor, type DemoEditor } from './useDemoEditor';
import { CommentsPanel } from './comments/CommentsPanel';
import { useStepComments } from './comments/useStepComments';
import { PreviewDialog } from './PreviewDialog';
import { LoadError } from '../../components/Skeleton';
import './editor.css';
import { ShareDialog, useShareWindow } from '../share/ShareDialog';
import { PublishButton } from './PublishButton';
import { PublishRequestContext } from './publishRequest';
import { useUnpublished } from './useUnpublished';
import { useVarText } from './vars/varPreview';
import { CaptureMoreBanner, type CaptureMore } from './capture/CaptureMore';
import { LiveRows } from '../../components/capture/LiveParts';

/**
 * Écran étroit : l'éditeur reste indisponible, mais on lit et on répond aux commentaires (commentaires.md §5).
 * Le manifeste d'aperçu est construit à la demande. ERR-01 n° 7 (remplace L33) : l'avis attend la démo chargée.
 */
export function EditorNarrowView({
  editor,
  comments,
  index,
  setIndex,
  onShare,
  registerPublish,
  autoPublish = false,
  capture,
}: {
  /** r013 : ajout d'étapes en cours dans l'extension (éditeur ouvert, fenêtre réduite ensuite). */
  capture?: CaptureMore;
  editor: DemoEditor;
  comments: ReturnType<typeof useStepComments>;
  index: number;
  setIndex: (i: number) => void;
  /** §1 : ouvre la fenêtre Partager. */
  onShare: () => void;
  /** PUB-02 §2 : la page reçoit la fonction qui ouvre la publication (`requestPublish`). */
  registerPublish?: (open: (() => void) | null) => void;
  /** PUB-02 §2 : `?publier=1` ou « Publier » demandé depuis une autre vue : la fenêtre s'ouvre à l'arrivée. */
  autoPublish?: boolean;
}) {
  const { t } = useTranslation();
  const { current: ws, can } = useWorkspace();
  // Recette UX d17c1528 : titres d'étapes avec leurs variables remplacées (jamais « {{company}} »)
  const varText = useVarText(editor.variables);
  // PUB-02 §1 : la rangée d'actions suit l'état de la démo (brouillon, modifiée après publication, à jour)
  const unpublished = useUnpublished(editor.demo);
  // Recadrage ou masquage à republier : Publier reste proposé pour la republier
  const review = useDemoReview(
    ws?.id,
    editor.demo?.id,
    editor.demo?.status === 'published' ? editor.demo.current_version_id : null,
  );
  const shareRules = useShareRules(ws?.id);
  const publishRef = useRef<(() => void) | null>(null);
  const [params] = useSearchParams();
  const focusComment = params.get('comment');
  const [previewManifest, setPreviewManifest] = useState<Manifest | null>(null);
  const safeIndex = Math.min(index, editor.steps.length - 1);
  const step = editor.steps[safeIndex];
  /** Étape montrée à l'ouverture de l'aperçu, à son rang parmi les étapes publiées ; sans étape, la première. */
  const [previewAt, setPreviewAt] = useState(0);
  const preview = (i?: number) =>
    void import('./draftManifest').then((m) => {
      const manifest = m.buildDraftManifest(editor, ws?.name ?? '');
      const id = i === undefined ? undefined : editor.steps[i]?.id;
      setPreviewAt(
        Math.max(
          0,
          manifest.steps.findIndex((s) => s.id === id),
        ),
      );
      setPreviewManifest(manifest);
    });
  // ERR-01 n° 7 : l'avis « sur ordinateur » ne s'affiche que pour une démo chargée ; en échec, LoadError d'abord
  const backToDemos = (primary = false) => (
    <Link to="/" className={`fd-btn${primary ? ' fd-btn--primary' : ''}`}>
      {t('loading.backToDemos')}
    </Link>
  );
  if (editor.loadError)
    return (
      <main className="editor-narrow on-content" id="main">
        <LoadError
          title={t('loading.editorError')}
          body={t('loading.errorBody')}
          onRetry={() => void editor.reload()}
          extra={backToDemos()}
        />
      </main>
    );
  if (editor.loading)
    return (
      <main className="editor-narrow on-content" id="main" aria-busy="true">
        <div className="editor-narrow__notice">
          <p className="fd-muted" role="status">
            {t('loading.editor')}
          </p>
        </div>
      </main>
    );
  // Démo introuvable ou accès retiré : même message que l'éditeur (ne jamais révéler si elle existe)
  if (editor.notFound || !editor.demo)
    return (
      <main className="editor-narrow on-content" id="main">
        <LoadError
          title={t('loading.unavailableTitle')}
          body={t('loading.unavailableBody')}
          extra={backToDemos(true)}
        />
      </main>
    );
  const draft = editor.demo.status !== 'published';
  const publishBtn =
    can('demo.publish') && (unpublished || review.crops || review.masks || review.data) ? (
      <span className="ed-publish">
        <PublishButton
          editor={editor}
          autoOpen={autoPublish}
          onPreviewStep={preview}
          register={(open) => {
            publishRef.current = open;
            registerPublish?.(open);
          }}
          variant={draft ? 'primary' : 'default'}
          // Démo à jour, bandeau du recadrage : la fenêtre seule (« Publier les modifications » serait faux)
          hideButton={!unpublished}
          republishLabel={t('share.publishChanges')}
        />
      </span>
    ) : null;
  return (
    <main className="editor-narrow editor-narrow--bar on-content" id="main" aria-busy="false">
      {/* LOT3-01 (maquette lot3-editeur edition-390) : barre retour « Démos », titre de la démo, Partager */}
      <header className="editor-narrow__bar">
        <Link to="/" className="editor-narrow__back" aria-label={t('editor.narrow.back')}>
          <ChevronLeft aria-hidden="true" />
        </Link>
        <h1 id="ed-page-title" tabIndex={-1} className="editor-narrow__title">
          {editor.demo.title || t('editor.untitled')}
        </h1>
        <button type="button" className="fd-btn fd-btn--sm" data-share-open="" onClick={onShare}>
          <Share2 aria-hidden="true" />
          {t('editor.share')}
        </button>
      </header>
      <RepublishCropBanner
        review={review}
        canPublish={can('demo.publish') && canPublishWith(shareRules, ws?.role)}
        onRepublish={() => publishRef.current?.()}
      />
      {/* r013 : fenêtre réduite pendant une capture : l'état et les étapes reçues, à la suite */}
      {capture && <CaptureMoreBanner capture={capture} existing={editor.steps.length} />}
      <div className="editor-narrow__body">
        {capture?.live && capture.live.steps.length > 0 && (
          <ol className="editor-narrow__live" aria-label={t('live.view.steps')}>
            <LiveRows live={capture.live} thumbs={capture.thumbs} from={capture.at + 2} />
          </ol>
        )}
        <ImportNotice demoId={editor.demo.id} left={unverifiedCount(editor.steps)} />
        {/* LOT3-01 : l'avis devient un encart sous la barre */}
        <div className="editor-narrow__notice" role="note">
          <Monitor className="editor-narrow__icon" aria-hidden="true" />
          <div>
            <h2>{t('editor.comments.mobileNoticeTitle')}</h2>
            <p>{t('editor.comments.mobileNoticeBody')}</p>
          </div>
        </div>
        <div className="row editor-narrow__acts">
          {/* Brouillon : Publier est l'action principale ; publiée et modifiée : « Publier les modifications » en
              secondaire ; à jour, ou sans le droit de publier : pas de Publier (PUB-02 §1) */}
          {draft && publishBtn}
          <button
            type="button"
            className={draft && publishBtn ? 'fd-btn' : 'fd-btn fd-btn--primary'}
            disabled={!editor.steps.length}
            onClick={() => preview()}
          >
            <Play aria-hidden="true" />
            {t('editor.comments.viewDemo')}
          </button>
          {!draft && unpublished && publishBtn}
        </div>
        {/* Démo à jour, bandeau du recadrage : la fenêtre de publication seule, hors de la rangée d'actions */}
        {!draft && !unpublished && publishBtn}
        {step && (
          <CommentsPanel
            variant="mobile"
            focusComment={focusComment}
            stepId={step.id}
            stepIndex={safeIndex}
            api={comments}
            header={
              <Select
                className="editor-narrow__steps"
                aria-label={t('editor.comments.step')}
                value={String(safeIndex)}
                onChange={(e) => setIndex(Number(e.target.value))}
              >
                {editor.steps.map((s, i) => (
                  <option key={s.id} value={i}>
                    {`${t('editor.comments.step')} ${i + 1} · ${varText(s.title) || t('editor.untitled')}`}
                    {comments.openByStep[s.id]
                      ? ` — ${t('editor.comments.openCount', { count: comments.openByStep[s.id] })}`
                      : ''}
                  </option>
                ))}
              </Select>
            }
          />
        )}
      </div>
      <PreviewDialog
        manifest={previewManifest}
        startStep={previewAt}
        allSaved={editor.saveState === 'saved' || editor.saveState === 'idle'}
        variables={editor.variables}
        onClose={() => setPreviewManifest(null)}
      />
    </main>
  );
}

/** Page chargée à la place de l'éditeur sur écran étroit (sans le code ni les textes de l'éditeur complet). */
export function EditorNarrowPage() {
  const { demoId = '' } = useParams();
  const { current: ws } = useWorkspace();
  const { user } = useAuth();
  const editor = useDemoEditor(demoId);
  const share = useShareWindow();
  const comments = useStepComments(demoId, ws?.id, user?.id);
  const [params, setParams] = useSearchParams();
  // PUB-02 §2 : point d'entrée de la publication ; ?publier=1 ouvre la fenêtre, puis quitte l'adresse
  const publishRef = useRef<(() => void) | null>(null);
  const registerPublish = useCallback((open: (() => void) | null) => {
    publishRef.current = open;
  }, []);
  const requestPublish = useCallback(() => publishRef.current?.(), []);
  const autoPublish = useRef(params.get('publier') === '1').current;
  useEffect(() => {
    if (params.get('publier') !== '1' || !publishRef.current) return;
    const next = new URLSearchParams(params);
    next.delete('publier');
    setParams(next, { replace: true });
  });
  const focusStep = params.get('step');
  const [index, setIndex] = useState(0);
  const [applied, setApplied] = useState(false);
  // L22-05 : lien d'une notification (?step=…&comment=…) → étape choisie une fois chargée
  useEffect(() => {
    if (applied || !focusStep || !editor.steps.length) return;
    const i = editor.steps.findIndex((st) => st.id === focusStep);
    if (i >= 0) setIndex(i);
    setApplied(true);
  }, [applied, focusStep, editor.steps]);
  return (
    <PublishRequestContext.Provider value={requestPublish}>
      <EditorNarrowView
        editor={editor}
        comments={comments}
        index={index}
        setIndex={setIndex}
        onShare={share.open}
        registerPublish={registerPublish}
        autoPublish={autoPublish}
      />
      {/* ERR-01 n° 7 : Partager s'ouvre sur une démo chargée, jamais par-dessus LoadError */}
      {share.view && editor.demo && !editor.loadError && (
        <ShareDialog
          demoId={demoId}
          view={share.view}
          onView={share.setView}
          onClose={share.close}
          justPublished={share.justPublished}
        />
      )}
    </PublishRequestContext.Provider>
  );
}
