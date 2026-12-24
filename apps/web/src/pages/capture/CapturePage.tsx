/**
 * Vue de la capture d'une nouvelle démo (r013, spec capture-en-direct §3) : même forme que l'éditeur, en lecture seule.
 * Les étapes viennent de l'extension, dans ce navigateur. Après l'envoi, le véritable éditeur prend la place.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, MousePointerClick } from 'lucide-react';
import { EmptyState } from '@flowdsiml/ui';
import {
  LiveAnnounce,
  LiveBand,
  LiveHere,
  LivePill,
  LiveRows,
  LiveStage,
  LiveStateBand,
} from '../../components/capture/LiveParts';
import { useLivePlan } from '../../components/capture/useLivePlan';
import { Loading } from '../../components/guards';
import { useToast } from '../../components/Toast';
import { focusLive } from '../../lib/extensionLink';
import { liveBannerKind, useLiveCapture } from '../../lib/liveCapture';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { demoById } from '../demo/api';
import './capture-vue.css';

export function CapturePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const { current: ws } = useWorkspace();
  const plan = useLivePlan();
  const { live, thumbs, end, known } = useLiveCapture(null, ws?.id);
  /** Étape choisie ; null : l'aperçu suit la dernière. */
  const [picked, setPicked] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState(false);

  // Fin de la capture : envoyée → éditeur ; annulée → état vide ; doute → la base dit si la démo est arrivée
  useEffect(() => {
    if (!end) return;
    let alive = true;
    const open = () => {
      navigate(`/demos/${end.last.demoId}/edit`, { replace: true, state: { focus: 'ed-page-title' } });
      toast(t('live.done'));
    };
    if (end.how === 'sent') open();
    else if (end.how === 'cancelled') setCancelled(true);
    else
      void demoById(end.last.demoId).then(({ data }) => {
        if (alive && data) open();
      });
    return () => {
      alive = false;
    };
  }, [end, navigate, toast, t]);

  // Ajout d'étapes à une démo qui existe : sa vue est l'éditeur de cette démo
  const existing = live && !live.newDemo ? live.demoId : null;
  useEffect(() => {
    if (existing) navigate(`/demos/${existing}/edit`, { replace: true });
  }, [existing, navigate]);

  if (!known || existing) return <Loading />;
  const back = (
    <Link to="/" className="lcv-back" aria-label={t('live.view.home')}>
      <ChevronLeft aria-hidden="true" />
    </Link>
  );
  if (!live)
    return (
      <main className="lcv" id="main">
        <header className="lcv-bar">
          {back}
          <h1 tabIndex={-1}>{t('live.title')}</h1>
        </header>
        {cancelled && (
          <LiveBand
            kind="cancelled"
            title={t('live.band.cancelled.title')}
            body={t('live.band.cancelled.body')}
          />
        )}
        <EmptyState
          icon={<MousePointerClick />}
          title={t('live.view.emptyTitle')}
          body={t('live.view.emptyBody')}
          action={
            <Link className="fd-btn fd-btn--primary" to="/">
              {t('live.view.home')}
            </Link>
          }
        />
      </main>
    );

  const kind = liveBannerKind(live, 0, plan.limit);
  const at = live.steps.findIndex((s) => s.id === picked);
  const shown = at >= 0 ? at : live.steps.length - 1;
  const step = live.steps[shown];
  const page = live.mode === 'html' || live.mode === 'sandbox';
  return (
    <main className="lcv" id="main">
      <header className="lcv-bar">
        {back}
        <h1 tabIndex={-1}>{t('live.title')}</h1>
        <LivePill live={live} />
        <span className="lcv-grow" />
        <button type="button" className="fd-btn fd-btn--sm lcv-focus" onClick={() => void focusLive()}>
          {t('live.back')}
        </button>
      </header>
      {kind === 'recording' || kind === null ? (
        <LiveBand kind="info" title={t('live.view.infoTitle')} body={t('live.view.infoBody')} />
      ) : (
        <LiveStateBand kind={kind} live={live} existing={0} plan={plan} onFocus={() => void focusLive()} />
      )}
      <LiveAnnounce live={live} />
      <div className="lcv-body">
        <ol className="lcv-list" aria-label={t('live.view.steps')}>
          <LiveRows
            live={live}
            thumbs={thumbs}
            from={1}
            selected={step?.id ?? null}
            // La dernière étape choisie : l'aperçu recommence à suivre
            onSelect={(id) => setPicked(id === live.steps.at(-1)?.id ? null : id)}
          />
          {(live.state === 'recording' || live.state === 'paused') && <LiveHere>{t('live.next')}</LiveHere>}
        </ol>
        <section className="lcv-stage" aria-label={t('editor.canvas')}>
          {step ? (
            <LiveStage
              live={live}
              step={step}
              n={shown + 1}
              thumb={thumbs[step.id]}
              note={
                at >= 0 ? t(page ? 'live.stagePage' : 'live.stageNote', { n: shown + 1 }) : t('live.follow')
              }
            />
          ) : (
            <p className="lcv-wait">{t('live.view.waiting')}</p>
          )}
        </section>
      </div>
    </main>
  );
}
