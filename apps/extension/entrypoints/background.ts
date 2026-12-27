import { recoverVideo, videoDraft } from '@/lib/videoDraft';
import { isLive } from '@/lib/live';
import { receiveLive } from '@/lib/liveFlow';
import { clearHtmlPlan, clearPlan, clearVideoPlan } from '@/lib/sendPlan';
import {
  DRAFT_KEY,
  OWNER_KEY,
  discardUnsent,
  findUnsent,
  otherUnsent,
  resumeUnsent,
  type Draft,
} from '@/lib/unsent';
import { externalOrigin, fromExtensionPage } from '@/lib/sender';
import { TIMING_BUFFER } from '@/lib/liveChunks';
import { coverCss } from '@/lib/liveCover';
import { prefChanges, servePref } from '@/lib/pagePrefs';
import { isConnect } from '@/lib/appConnect';
import { receiveConnect } from '@/lib/appConnectFlow';
import { resetCaptureFlags } from '@/lib/captureFlags';
import { siteSummary } from '@/lib/linkedPages';
import { tabCaptureSize } from '@/lib/captureSize';
import {
  currentPage,
  nextPass,
  pageCaptured,
  pageFailed,
  resumeSeries,
  retrySeries,
  startSeries,
  stopSeries,
  type Series,
} from '@/lib/linkedSeries';
import { defineBackground } from 'wxt/utils/define-background';
import { clearSent } from '@/lib/lastSent';
import { browser, type Browser } from 'wxt/browser';
import { supabase } from '@/lib/supabase';
import { pending } from '@/lib/pending';
import type {
  ClickPayload,
  HtmlBarRequest,
  PopupRequest,
  RecordingStatus,
  VideoBarRequest,
} from '@/lib/messages';
import { htmlStore } from '@/lib/htmlStore';
import { elapsed } from '@/lib/video';
import { videoStore } from '@/lib/videoStore';
import {
  APP_URL,
  DEBUGGER,
  LIVE_CHUNKS,
  LIVE_EMBEDS,
  LIVE_FRAMES,
  WELCOME_ON_INSTALL,
  WELCOME_URL,
} from '@/lib/config';
import { liveRecorder } from '@/lib/liveRecorder';
import { asFrameMode } from '@/lib/frame';
import { strings } from '@/lib/i18n';
import { PAGE_NOT_CAPTURABLE, canCapture } from '@/lib/capturable';
import { waitForAnswer } from '@/lib/barAnswer';
import { PENDING_MEDIA_KEY, accessPlan, missing, type MediaStates } from '@/lib/mediaAccess';
import { PENDING_START_KEY, PENDING_START_TTL } from '@/lib/permissions';
import { fetchAsset } from '@/lib/assetFetch';
import { EMPTY, getState, setState } from '@/lib/recordingState';
import { sameAddress, samePage, shortAddress } from '@/lib/pageAddress';
import { handleClick } from '@/lib/clickCapture';
import { enqueue } from '@/lib/captureQueue';
import { openAccessPage, unblockMedia } from '@/lib/accessPage';
import { ensureOffscreen, closeOffscreen } from '@/lib/offscreen';
import { emulate } from '@/lib/devtools';
import { prepareTab, releaseTabs, tracked } from '@/lib/trackedTabs';
import {
  ADD_KEY,
  ATTACH_TTL_MS,
  liveTarget,
  originOf,
  parseAdd,
  parseAttach,
  type AddRequest,
  type AddTarget,
  type PendingAttach,
} from '@/lib/external';

/**
 * Service worker MV3. L'état d'enregistrement vit dans storage.session (le worker peut être arrêté).
 * Chaque clic → capture PNG gardée dans IndexedDB avec les détections (spec f1-formation §1).
 * Rien n'est envoyé pendant la capture : à la fin, l'écran de vérification (review.html) floute les
 * pixels puis envoie. Un arrêt du worker ne perd pas les captures déjà prises.
 */

/** Pose la barre dans l'onglet. Faux si Chrome refuse (page interne, accès non donné) : rien n'est affiché. */
async function inject(tabId: number, mode: RecordingStatus['mode'] = 'clicks'): Promise<boolean> {
  try {
    if (mode === 'video') {
      // EXT-02 §4.2 : le choix « Masquer en direct » est posé avant la barre (même monde isolé)
      const live = !!(await getState()).liveMask;
      await browser.scripting.executeScript({
        target: { tabId },
        func: (v: boolean) => {
          (window as unknown as { __fdLiveMask?: boolean }).__fdLiveMask = v;
        },
        args: [live],
      });
      // Aplat des données masquées en direct, comme feuille de l'utilisateur : une règle « !important » de la
      // page ne peut pas l'emporter (lib/liveCover.ts). Échec ignoré : la barre pose la même règle en secours.
      if (live)
        await browser.scripting
          .insertCSS({ target: { tabId }, css: coverCss(), origin: 'USER' })
          .catch(() => undefined);
    }
    if (mode === 'html') {
      // D16 : toute capture HTML est vivante (guidée comprise). L'enregistreur des réponses GET va dans le monde de la page, la barre l'écoute
      // sous un nom d'évènement tiré au hasard (la page ne peut pas le deviner pour s'y faire passer)
      const eventName = `fd-live-${crypto.randomUUID()}`;
      const chunks = await liveChunksOn();
      const frames = await liveFramesOn();
      const embeds = await liveEmbedsOn();
      const inTurn = await liveInTurnOn();
      const waitTimes = await e2eWaitTimes();
      const liveMax = await e2eLiveMax();
      await browser.scripting.executeScript({
        target: { tabId },
        func: (n: string) => {
          (window as unknown as { __fdLiveEvent?: string }).__fdLiveEvent ??= n;
        },
        args: [eventName],
      });
      const [named] = await browser.scripting.executeScript({
        target: { tabId },
        func: () => (window as unknown as { __fdLiveEvent?: string }).__fdLiveEvent ?? '',
      });
      await browser.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: liveRecorder,
        args: [String(named?.result ?? eventName), chunks],
      });
      // La barre saura qu'elle doit relever les scripts à la demande (elle n'a pas accès aux réglages)
      if (liveMax !== null)
        await browser.scripting.executeScript({
          target: { tabId },
          func: (n: number) => {
            (window as unknown as { __fdLiveMax?: number }).__fdLiveMax = n;
          },
          args: [liveMax],
        });
      if (waitTimes)
        await browser.scripting.executeScript({
          target: { tabId },
          func: (t: { count: number; long: number; max: number }) => {
            (window as unknown as { __fdWaitTimes?: typeof t }).__fdWaitTimes = t;
          },
          args: [waitTimes],
        });
      if (chunks || frames || embeds || inTurn)
        await browser.scripting.executeScript({
          target: { tabId },
          func: (c: boolean, f: boolean, e: boolean, t: boolean) => {
            const w = window as unknown as {
              __fdLiveChunks?: boolean;
              __fdLiveFrames?: boolean;
              __fdLiveEmbeds?: boolean;
              __fdLiveInTurn?: boolean;
            };
            if (c) w.__fdLiveChunks = true;
            if (f) w.__fdLiveFrames = true;
            if (e) w.__fdLiveEmbeds = true;
            if (t) w.__fdLiveInTurn = true;
          },
          args: [chunks, frames, embeds, inTurn],
        });
    }
    await browser.scripting.executeScript({
      target: { tabId },
      // F7 : la vidéo a sa barre d'enregistrement (et le flou des données pendant l'enregistrement)
      files: [
        mode === 'video'
          ? '/content-scripts/videobar.js'
          : mode === 'html'
            ? '/content-scripts/htmlbar.js'
            : '/content-scripts/recorder.js',
      ],
    });
    return true;
  } catch {
    /* pages internes (chrome://, Web Store) : capture impossible */
    return false;
  }
}

/**
 * Barre posée ET qui répond. Faux si Chrome refuse de la poser, ou si elle ne répond pas en 5 s (script bloqué,
 * page figée). `fake` : e2e seulement, pour simuler ces deux pannes sur une page ordinaire.
 */
async function barReady(
  tabId: number,
  mode: RecordingStatus['mode'],
  fake?: 'refused' | 'silent',
): Promise<boolean> {
  const simulated = import.meta.env.WXT_E2E === '1' ? fake : undefined;
  if (simulated === 'refused') return false;
  if (!(await inject(tabId, mode))) return false;
  return waitForAnswer(() =>
    simulated === 'silent'
      ? Promise.resolve(undefined)
      : browser.tabs.sendMessage(tabId, { type: 'fd:bar-ping' }),
  );
}

/** Instants (ms après le début du chargement) où l'on vérifie que la barre est revenue. */
const BAR_BACK_MS = [0, 300, 800, 1500, 2500, 4000];
const barBackRuns = new Map<number, number>();
/**
 * Changement de page pendant une capture d'écran ou une vidéo : la barre est reposée dès que la nouvelle
 * page est lisible, sans attendre la fin de son chargement. Sur un vrai site (publicités, images lentes),
 * cette fin arrive plusieurs secondes après l'affichage : la page restait sans barre et les clics faits
 * entre-temps étaient perdus sans rien dire. Le début du chargement est signalé avant que la nouvelle page
 * ne remplace l'ancienne : on redemande donc à la barre si elle est là, plusieurs fois, et on la pose dès
 * qu'elle ne répond plus (Chrome l'exécute alors quand la page est lisible). La fin du chargement reste
 * le dernier filet. La copie HTML, elle, attend toujours la page complète.
 */
async function barBackEarly(tabId: number) {
  const run = (barBackRuns.get(tabId) ?? 0) + 1;
  barBackRuns.set(tabId, run);
  let at = 0;
  for (const ms of BAR_BACK_MS) {
    if (ms > at) await new Promise((r) => setTimeout(r, ms - at));
    at = ms;
    // Un chargement plus récent du même onglet a pris le relais
    if (barBackRuns.get(tabId) !== run) return;
    const s = await getState();
    if (!s.recording || s.mode === 'html') break;
    const there = await browser.tabs.sendMessage(tabId, { type: 'fd:bar-ping' }).then(
      (r) => r === true,
      () => false,
    );
    if (!there) await inject(tabId, s.mode);
  }
  if (barBackRuns.get(tabId) === run) barBackRuns.delete(tabId);
}

/**
 * Démarrage sans barre : la capture ne reste jamais « en cours » sans rien dire. Tout est annulé, l'état
 * revient au choix du mode et le popup affiche « La capture n'a pas démarré… » (r109, constat 9).
 */
async function abortStart(): Promise<never> {
  await cancel();
  await setState({ lastError: strings.errStart });
  throw new Error(strings.errStart);
}

/** L60, banc : faux flux d'onglet des e2e (voir offscreen/main.ts). */
const FAKE_TAB_STREAM = 'fd-e2e-faux-flux';

/**
 * P0 : la page d'autorisation a obtenu l'accès (ou la personne continue sans) : la capture attendue
 * repart, avec un nouveau flux de l'onglet obtenu ici (comme l'exemple d'enregistrement hors écran de
 * Chrome : le service y a droit tant que l'extension a été ouverte sur cet onglet).
 */
async function resumeMedia(
  drop: { mic?: boolean; webcam?: boolean; refused?: boolean } | null,
  pageTab?: number,
): Promise<{ ok: boolean; error?: string }> {
  const req = (await browser.storage.local.get(PENDING_MEDIA_KEY))[PENDING_MEDIA_KEY] as
    Extract<PopupRequest, { type: 'fd:start' }> | undefined;
  await browser.storage.local.remove(PENDING_MEDIA_KEY);
  if (!req) return { ok: false, error: 'NO_PENDING' };
  let streamId = req.streamId;
  try {
    if (!streamId)
      streamId = await (
        browser as unknown as {
          tabCapture: { getMediaStreamId(o: { targetTabId: number }): Promise<string> };
        }
      ).tabCapture.getMediaStreamId({ targetTabId: req.tabId });
    await browser.tabs.update(req.tabId, { active: true });
    // « Continuer sans… » : seulement le périphérique refusé ou absent ; le popup le dit ensuite
    const mic = !!req.mic && !drop?.mic;
    const webcam = !!req.webcam && !drop?.webcam;
    // Refus de Chrome (0.4.25) : le réglage reste celui de la personne ; « Continuer sans… » : il est coupé
    if (drop?.mic && !drop.refused) await browser.storage.local.set({ 'fd.mic': false });
    if (drop?.webcam) await browser.storage.local.set({ 'fd.webcam': false });
    const st = await start({
      ...req,
      streamId,
      mic,
      webcam,
      micRefused: req.micRefused || (!!req.mic && !!drop?.mic && !!drop.refused),
    });
    if (!st.recording) return { ok: false, error: st.lastError ?? 'NOT_STARTED' };
  } catch (e) {
    return { ok: false, error: (e as Error).message ?? 'STREAM' };
  }
  if (pageTab !== undefined) void browser.tabs.remove(pageTab).catch(() => undefined);
  return { ok: true };
}

/**
 * r078 : capture attendue pendant la fenêtre d'autorisation de Chrome (posée par le popup). La première des deux
 * voies (permissions.onAdded ou message du popup encore ouvert) la prend et la démarre ; l'autre ne trouve rien.
 */
let pendingStartLock: Promise<unknown> = Promise.resolve();
function startPending(): Promise<RecordingStatus> {
  const run = pendingStartLock.then(async () => {
    const got = (await browser.storage.local.get(PENDING_START_KEY))[PENDING_START_KEY] as
      { req: Extract<PopupRequest, { type: 'fd:start' }>; at: number } | undefined;
    if (!got) return getState();
    await browser.storage.local.remove(PENDING_START_KEY);
    if (Date.now() - got.at > PENDING_START_TTL) return getState();
    const s = await getState();
    if (s.recording) return s;
    // L'accès accordé, la taille d'onglet suit le choix fait au démarrage (debugger demandé avec)
    return start(got.req).catch((e: unknown) => setState({ lastError: (e as Error).message ?? String(e) }));
  });
  pendingStartLock = run.catch(() => undefined);
  return run;
}

async function start(req: Extract<PopupRequest, { type: 'fd:start' }>): Promise<RecordingStatus> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error('Non connecté');
  // Une capture gardée et pas encore envoyée n'est jamais effacée sans prévenir : la personne choisit
  // d'abord, dans le popup, de reprendre son envoi ou de la supprimer (lib/unsent.ts)
  if (await findUnsent()) throw new Error(strings.unsentBlocks);
  // Celle d'un autre compte non plus : ce compte la supprime d'abord, en le sachant (popup)
  if (await otherUnsent()) throw new Error(strings.unsentOtherBlocks);
  // La capture appartient au compte qui la démarre : un autre compte, sur le même navigateur, ne la verra pas
  await browser.storage.local.set({ [OWNER_KEY]: auth.user.id });
  // Plus rien n'attend : un plan d'envoi resté d'une capture abandonnée ne doit pas servir à la suivante
  await Promise.all([clearPlan(), clearHtmlPlan(), clearVideoPlan()]);
  // r013 : l'état « envoyé » de la capture précédente ne vaut plus dès qu'une autre commence
  await browser.storage.session.remove('fd.sendState');
  // 0.4.25 (P3-7) : l'encart « Démo envoyée » du popup disparaît à la capture suivante
  await clearSent();
  await pending.clear();
  const mode = req.mode ?? 'clicks';
  // EXT-02 §5 : la capture part du cadre par défaut de la personne (Réglages de l'extension), sans zone
  const saved = (await browser.storage.local.get('fd.frame'))['fd.frame'];
  await browser.storage.local.set({ 'fd.frameState': { mode: asFrameMode(saved), zone: null } });
  const first = await browser.tabs.get(req.tabId);
  // Adresse connue d'avance comme impossible à capturer : la capture n'est pas tentée (décision UX)
  if (!canCapture(first.url)) throw new Error(PAGE_NOT_CAPTURABLE);
  await setState({
    debugged: [],
    restoreWindow: null,
    tabs: [{ id: req.tabId, n: 1, title: (first.title ?? '').slice(0, 120) }],
    followTabs: mode !== 'video' && !!req.followTabs,
    size: mode === 'clicks' || mode === 'html' ? (req.size ?? null) : null,
  });
  if (mode === 'mobile' && !DEBUGGER)
    throw new Error('Format mobile : pas encore disponible dans cette version.');
  if (mode === 'mobile' && req.viewport) {
    await emulate(req.tabId, req.viewport);
    await setState({ debugged: [req.tabId] });
  }
  if (mode === 'video') {
    if (!req.streamId) throw new Error("Flux de l'onglet indisponible.");
    await ensureOffscreen();
    // P0 : le document hors écran ne peut pas demander le micro ni la caméra. Accès à demander : une page
    // de l'extension s'ouvre dans un onglet et relancera la capture ; refusé : message clair
    if (req.mic || req.webcam) {
      const st = (await browser.runtime.sendMessage({ type: 'fd:media-state' })) as MediaStates;
      // 0.4.25 (P1-1) : Chrome bloque le micro : la vidéo part sans voix (dit dans le popup, la barre et la
      // vérification), sans page d'autorisation ; le réglage « Micro » de la personne ne change pas
      if (req.mic && st.mic === 'denied') req = { ...req, mic: false, micRefused: true };
      const plan = accessPlan({ mic: !!req.mic, webcam: !!req.webcam }, st);
      if (plan.action !== 'start') {
        // Le flux de l'onglet expire vite : il est redemandé à la relance (sauf le faux flux des e2e)
        const keep = import.meta.env.WXT_E2E === '1' && req.streamId === FAKE_TAB_STREAM;
        await browser.storage.local.set({
          [PENDING_MEDIA_KEY]: { ...req, streamId: keep ? req.streamId : undefined },
        });
        // La page demande ce qui manque ; refusé, elle dit comment l'autoriser ou continuer sans
        await openAccessPage(missing({ mic: !!req.mic, webcam: !!req.webcam }, st));
        if (plan.action === 'blocked')
          throw new Error(
            plan.mic && plan.camera
              ? strings.bothBlocked
              : plan.mic
                ? strings.micBlocked
                : strings.camBlocked,
          );
        return { ...(await getState()), accessAsked: true };
      }
    }
    await videoStore.clear();
    const tab = await browser.tabs.get(req.tabId);
    const r = (await browser.runtime.sendMessage({
      type: 'fd:rec-start',
      streamId: req.streamId,
      mic: !!req.mic,
      tabAudio: !!req.tabAudio,
      webcam: !!req.webcam,
      // VIDEO-ZOOM-01 §4 : taille réelle de l'onglet, plafonnée à 1 080 px de haut
      size: await tabCaptureSize(req.tabId),
      // Banc seulement : débit adaptatif en accéléré (ignoré hors du build des e2e)
      ...(import.meta.env.WXT_E2E === '1' && req.rateScale ? { rateScale: req.rateScale } : {}),
      ...(import.meta.env.WXT_E2E === '1' && req.fakeContent ? { fakeContent: req.fakeContent } : {}),
      ...(import.meta.env.WXT_E2E === '1' && req.slowClear ? { slowClear: req.slowClear } : {}),
      ...(import.meta.env.WXT_E2E === '1' && req.keyframeMs !== undefined
        ? { keyframeMs: req.keyframeMs }
        : {}),
      meta: {
        workspaceId: req.workspaceId,
        title: req.title,
        device: 'desktop',
        viewport: null,
        url: (tab.url ?? '').slice(0, 2000),
      },
    })) as { micDenied?: boolean; camDenied?: boolean; error?: string };
    if (r?.error) throw new Error(r.error);
    await resetCaptureFlags();
    const state = await setState({
      recording: true,
      mode,
      demoId: null,
      workspaceId: req.workspaceId,
      title: req.title,
      tabId: req.tabId,
      steps: 0,
      lastError: null,
      missed: null,
      // L60 §2 : compte à rebours de 3 s dans la page, enregistrement en pause d'ici là (temps exclu)
      startedAt: Date.now(),
      pausedAt: Date.now(),
      pausedMs: 0,
      countdown: true,
      micDenied: !!r?.micDenied || !!req.micRefused,
      camDenied: !!req.webcam && !!r?.camDenied,
      micOn: !!req.mic && !r?.micDenied,
      micMuted: false,
      tabAudioOn: !!req.tabAudio,
      tabAudioMuted: false,
      blurredZones: 0,
      liveMask: !!req.liveMask,
      viewport: null,
    });
    await browser.runtime.sendMessage({ type: 'fd:rec-pause' }).catch(() => undefined);
    if (!(await barReady(req.tabId, 'video', req.fakeBar))) return abortStart();
    return state;
  }
  // Rien ne reste d'une capture HTML précédente (clic en attente de sa page, page attendue)
  htmlEarlyClick = null;
  htmlDoc = null;
  htmlSkippedBefore = null;
  if (mode === 'html') {
    await htmlStore.clear();
    await browser.storage.local.remove('fd.linkedSeries');
  }
  if (mode === 'clicks' || mode === 'html') await prepareTab(req.tabId, { ...(await getState()), mode });
  // EXT-02 §8 : une cible posée par l'éditeur vaut pour cette capture (captures d'écran, même espace)
  const wanted = await addTarget();
  const adding =
    wanted &&
    wanted.state === 'pending' &&
    mode === (wanted.mode ?? 'clicks') &&
    !req.fill &&
    wanted.workspaceId === req.workspaceId
      ? wanted
      : null;
  if (adding) await saveTarget({ ...adding, state: 'recording', captureTabId: req.tabId });
  // Lot 15 : barre réduite et bulle « Même écran » repartent de zéro à chaque capture
  await resetCaptureFlags();
  const state = await setState({
    addTo: adding ? { demoId: adding.demoId, title: adding.title, after: adding.after } : null,
    recording: true,
    mode,
    demoId: null,
    workspaceId: req.workspaceId,
    title: req.title,
    tabId: req.tabId,
    steps: 0,
    lastError: null,
    missed: null,
    guideDoneSeen: false,
    // L26-04 : capture guidée (captures à chaque clic seulement)
    fill: mode === 'clicks' ? (req.fill ?? null) : null,
    // L64 §2 : destination (dossier d'une nouvelle démo, ou démo existante : étapes à la fin)
    folderId: req.appendDemo || req.fill ? null : (req.folderId ?? null),
    appendDemo: req.fill ? null : (req.appendDemo ?? null),
    autoDraft: (mode === 'clicks' || mode === 'mobile') && !!req.autoDraft,
    viewport: mode === 'mobile' ? (req.viewport ?? null) : null,
    // A8 : la page de départ est capturée dès l'injection de la barre
    htmlAwait: mode === 'html',
    series: null,
    // r013 : la démo que cette capture créera a son identifiant dès maintenant
    newDemoId: req.fill || req.appendDemo || adding ? null : crypto.randomUUID(),
  });
  if (!(await barReady(req.tabId, mode, req.fakeBar))) return abortStart();
  await saveDraft(state);
  return state;
}

/** F7 : fin de l'enregistrement vidéo → écran de vérification des images clés. */
async function stopVideo(): Promise<RecordingStatus> {
  const state = await getState();
  if (state.tabId !== null)
    await browser.tabs.sendMessage(state.tabId, { type: 'fd:recorder-stop' }).catch(() => undefined);
  const durationMs = elapsed(
    {
      startedAt: state.startedAt ?? Date.now(),
      pausedAt: state.pausedAt ?? null,
      pausedMs: state.pausedMs ?? 0,
    },
    Date.now(),
  );
  await browser.runtime
    .sendMessage({ type: 'fd:rec-stop', durationMs, blurredZones: state.blurredZones ?? 0 })
    .catch(() => undefined);
  await closeOffscreen();
  await browser.tabs.create({ url: browser.runtime.getURL('/video-review.html') });
  return setState({ ...EMPTY });
}

/**
 * L60 §2 : pause des captures (clics, HTML), depuis la barre, le popup ou Alt + Maj + P. Les barres des
 * onglets suivis sont prévenues. Le raccourci peut arriver deux fois (raccourci de Chrome et de la page) :
 * une seule bascule clavier par 400 ms. Un clic (barre, popup) bascule toujours : Pause puis Reprendre en
 * moins de 400 ms ne doit pas laisser la capture en pause (e2e ajout, masqué jusqu'au pipefail de la CI).
 */
let lastKeyToggle = 0;
async function togglePaused(key = false) {
  const s = await getState();
  if (!s.recording) return s;
  if (key) {
    if (Date.now() - lastKeyToggle < 400) return s;
    lastKeyToggle = Date.now();
  }
  const next = await setState({ paused: !s.paused });
  const ids = new Set([s.tabId, ...(s.tabs ?? []).map((t) => t.id)]);
  for (const id of ids)
    if (typeof id === 'number')
      void browser.tabs.sendMessage(id, { type: 'fd:paused', paused: next.paused }).catch(() => undefined);
  return next;
}

async function onVideoBar(m: VideoBarRequest): Promise<unknown> {
  const s = await getState();
  if (!s.recording || s.mode !== 'video') return null;
  if (m.type === 'fd:video-stop') return stopVideo();
  if (m.type === 'fd:video-allow') return openAccessPage({ mic: !!s.micDenied, camera: !!s.camDenied }, true);
  if (m.type === 'fd:video-blurs') return setState({ blurredZones: Math.max(s.blurredZones ?? 0, m.count) });
  if (m.type === 'fd:video-track') {
    // Positions relevées dans la page : horodatées en temps d'enregistrement (pauses exclues)
    if (s.pausedAt) return null;
    const clock = { startedAt: s.startedAt ?? Date.now(), pausedAt: null, pausedMs: s.pausedMs ?? 0 };
    return browser.runtime
      .sendMessage({
        type: 'fd:rec-track',
        live: m.live,
        metas: m.metas.slice(0, 200),
        samples: m.samples
          .slice(0, 2000)
          .map((x) => ({ id: x.id, t: elapsed(clock, x.at), rects: x.rects.slice(0, 8) })),
      })
      .catch(() => null);
  }
  if (m.type === 'fd:video-go') {
    // Fin du compte à rebours : l'enregistrement commence vraiment
    if (!s.countdown) return s;
    await browser.runtime.sendMessage({ type: 'fd:rec-resume' }).catch(() => undefined);
    return setState({
      countdown: false,
      pausedMs: (s.pausedMs ?? 0) + Date.now() - (s.pausedAt ?? Date.now()),
      pausedAt: null,
    });
  }
  if (m.type === 'fd:video-mic') {
    if (!s.micOn) return s;
    // L'état d'abord : la barre le relit aussitôt ; le document hors écran suit (comme « Son de l'onglet »)
    const next = await setState({ micMuted: !s.micMuted });
    void browser.runtime.sendMessage({ type: 'fd:rec-mic', on: !next.micMuted }).catch(() => undefined);
    return next;
  }
  if (m.type === 'fd:video-tab-audio') {
    if (!s.tabAudioOn) return s;
    // L'état d'abord : la barre le relit aussitôt ; le document hors écran suit
    const next = await setState({ tabAudioMuted: !s.tabAudioMuted });
    void browser.runtime
      .sendMessage({ type: 'fd:rec-tab-audio', on: !next.tabAudioMuted })
      .catch(() => undefined);
    return next;
  }
  if (m.type === 'fd:video-pause') {
    if (s.countdown) return s;
    if (s.pausedAt) {
      await browser.runtime.sendMessage({ type: 'fd:rec-resume' }).catch(() => undefined);
      return setState({ pausedMs: (s.pausedMs ?? 0) + Date.now() - s.pausedAt, pausedAt: null });
    }
    await browser.runtime.sendMessage({ type: 'fd:rec-pause' }).catch(() => undefined);
    return setState({ pausedAt: Date.now() });
  }
  if (m.type === 'fd:video-mark') {
    if (s.pausedAt) return s;
    const t = elapsed(
      { startedAt: s.startedAt ?? Date.now(), pausedAt: null, pausedMs: s.pausedMs ?? 0 },
      Date.now(),
    );
    await browser.runtime
      .sendMessage({
        type: 'fd:rec-mark',
        t,
        label: m.label.slice(0, 200),
        manual: m.manual,
        zones: (m.zones ?? []).slice(0, 40),
      })
      .catch(() => undefined);
    return setState({ steps: s.steps + 1 });
  }
  return null;
}

/** 0.4.5 : garde-t-on les cadres écrits vers une vidéo ou une carte admise ? Même règle. */
async function liveEmbedsOn(): Promise<boolean> {
  if (LIVE_EMBEDS) return true;
  if (import.meta.env.WXT_E2E !== '1') return false;
  return (await browser.storage.session.get('fd.e2e.liveEmbeds'))['fd.e2e.liveEmbeds'] === true;
}

/** Essais seulement (0.4.28) : copie fixe puis enregistrement vivant l'un après l'autre, pour comparer les deux ordres. */
async function liveInTurnOn(): Promise<boolean> {
  if (import.meta.env.WXT_E2E !== '1') return false;
  return (await browser.storage.session.get('fd.e2e.liveInTurn'))['fd.e2e.liveInTurn'] === true;
}

/** Essais seulement (0.4.31) : poids au-delà duquel l'enregistrement vivant d'une page est abandonné. */
async function e2eLiveMax(): Promise<number | null> {
  if (import.meta.env.WXT_E2E !== '1') return null;
  const n = (await browser.storage.session.get('fd.e2e.liveMax'))['fd.e2e.liveMax'];
  return typeof n === 'number' && n > 0 ? n : null;
}

/** Essais seulement (0.4.29) : durées raccourcies de la bulle d'attente d'une copie (lib/htmlWait.ts). */
async function e2eWaitTimes(): Promise<{ count: number; long: number; max: number } | null> {
  if (import.meta.env.WXT_E2E !== '1') return null;
  const t = (await browser.storage.session.get('fd.e2e.waitTimes'))['fd.e2e.waitTimes'] as
    { count?: unknown; long?: unknown; max?: unknown } | undefined;
  return t && typeof t.count === 'number' && typeof t.long === 'number' && typeof t.max === 'number'
    ? { count: t.count, long: t.long, max: t.max }
    : null;
}

/** L20 : garde-t-on les cadres du même site ? Même règle que les scripts à la demande. */
async function liveFramesOn(): Promise<boolean> {
  if (LIVE_FRAMES) return true;
  if (import.meta.env.WXT_E2E !== '1') return false;
  return (await browser.storage.session.get('fd.e2e.liveFrames'))['fd.e2e.liveFrames'] === true;
}

/** L23 : agrandit, dans la page qui se charge, la liste des ressources que garde le navigateur. */
function growTiming(tabId: number): Promise<unknown> {
  return browser.scripting
    .executeScript({
      target: { tabId },
      injectImmediately: true,
      func: (n: number) => {
        try {
          performance.setResourceTimingBufferSize(n);
        } catch {
          /* jamais d'erreur visible de la page */
        }
      },
      args: [TIMING_BUFFER],
    })
    .catch(() => undefined);
}

/** L23 : relève-t-on les scripts chargés à la demande ? Réglage du build ; un essai l'allume pour lui seul. */
async function liveChunksOn(): Promise<boolean> {
  if (LIVE_CHUNKS) return true;
  if (import.meta.env.WXT_E2E !== '1') return false;
  return (await browser.storage.session.get('fd.e2e.liveChunks'))['fd.e2e.liveChunks'] === true;
}

/** Fin de capture : ouvre l'écran de vérification (rien n'a encore été envoyé). */
// ===== A8 : capture HTML =====
/** Document en cours dans l'onglet capturé en HTML : son adresse, si sa copie est attendue, si elle est arrivée. */
let htmlDoc: { url: string; awaited: boolean; stored: boolean } | null = null;
/** Page arrivée juste après une page jamais copiée (`at`), et l'adresse courte de la page manquante. */
let htmlSkippedBefore: { at: string; missing: string } | null = null;
/**
 * Nouveau document dans l'onglet capturé (début de chargement). Si le précédent était attendu et n'a jamais été
 * copié, il manque au parcours : on ne retient pas le clic de l'auteur (décision du chef), mais on le saura à la
 * page suivante. `awaited` : un clic a précédé cette arrivée, la page sera copiée.
 */
function htmlNav(url: string, awaited: boolean): void {
  if (!url || (htmlDoc && htmlDoc.url === url)) return;
  if (htmlDoc && htmlDoc.awaited && !htmlDoc.stored && !sameAddress(htmlDoc.url, url))
    htmlSkippedBefore = { at: url, missing: shortAddress(htmlDoc.url) };
  htmlDoc = { url, awaited: awaited || htmlSkippedBefore?.at === url, stored: false };
}
/** Arrivées de documents traitées une par une, dans l'ordre. */
let htmlNavWork: Promise<unknown> = Promise.resolve();
type HtmlClick = Extract<HtmlBarRequest, { type: 'fd:html-click' }>;
/** Clic de la capture HTML fait sur une page pas encore copiée : gardé jusqu'à la copie de cette page. */
let htmlEarlyClick: {
  url: string;
  clickSel: string;
  clickLabel: string;
  clickKind?: HtmlClick['kind'];
  clickTyped?: string;
  clickTypedKind?: HtmlClick['typedKind'];
  clickRect?: HtmlClick['rect'];
} | null = null;
/**
 * e2e seulement (build WXT_E2E=1) : retarde l'enregistrement d'un clic de la capture HTML, pour jouer le cas
 * d'un service lent face à une page suivante qui se charge vite (e2e/html-clic-page-rapide.e2e.cjs).
 */
async function e2eClickDelay(): Promise<void> {
  if (import.meta.env.WXT_E2E !== '1') return;
  const ms = (await browser.storage.session.get('fd.e2e.clickDelay'))['fd.e2e.clickDelay'];
  if (typeof ms === 'number' && ms > 0) await new Promise((r) => setTimeout(r, Math.min(ms, 5000)));
}

/**
 * Clic de la capture HTML en cours d'enregistrement. La page qui suit attend qu'il soit fini avant de
 * demander si elle doit être copiée : sinon, chargée très vite, elle s'entendait répondre non et n'était pas
 * copiée, sans rien dire (test instable de html.e2e, CI 51573585640).
 */
let htmlClickWork: Promise<unknown> = Promise.resolve();

async function onHtmlBar(
  m: HtmlBarRequest,
  sender?: { tab?: { id?: number; url?: string }; frameId?: number; url?: string },
): Promise<unknown> {
  // Page chargée ou page copiée : après le clic en cours d'enregistrement, et sur l'état qu'il laisse
  if (m.type === 'fd:html-ready' || m.type === 'fd:html-page') {
    await htmlClickWork;
    await htmlNavWork;
  }
  const s = await getState();
  if (!s.recording || s.mode !== 'html') return null;
  // Ressources : seulement pour l'onglet en cours de capture, depuis son cadre principal
  if (m.type === 'fd:fetch-asset') {
    if (sender?.tab?.id === undefined || sender.tab.id !== s.tabId || (sender.frameId ?? 0) !== 0)
      return null;
    // Adresse du cadre principal qui demande (toujours connue), sinon celle de l'onglet
    return fetchAsset(m.url, m.kind, sender.url ?? sender.tab.url);
  }
  if (m.type === 'fd:html-ready') {
    // L60 §2 : en pause, la page chargée n'est pas ajoutée (la capture attendue reste en attente)
    if (s.paused) return { capture: false, pages: s.steps, target: targetChip(s) };
    // Pages liées : la page attendue de la série est introuvable (404…) : en échec, on passe à la suivante
    const cur = currentPage(s.series);
    if (cur && (m.status ?? 0) >= 400 && samePage(sender?.tab?.url ?? '', cur.url)) {
      await seriesGo(pageFailed(s.series!, '404'));
      return { capture: false, pages: s.steps, target: targetChip(s) };
    }
    if (s.htmlAwait) await setState({ htmlAwait: false });
    // La page d'avant était attendue mais n'a jamais été copiée (quittée avant la fin de sa copie, voir htmlNav) :
    // cette page-ci est copiée dans tous les cas, et portera le trou du parcours
    const here = sender?.tab?.url ?? '';
    const skipped =
      htmlSkippedBefore && here && sameAddress(htmlSkippedBefore.at, here) ? htmlSkippedBefore.missing : null;
    const capture = !!s.htmlAwait || skipped !== null;
    // EXT-02 §8 : la barre de capture HTML porte la même pastille de cible que celle des captures
    return { capture, pages: s.steps, target: targetChip(s), ...(skipped !== null ? { skipped } : {}) };
  }
  if (m.type === 'fd:html-page') {
    if (s.paused) return { steps: s.steps };
    const order = s.steps + 1;
    // L60 §2 : la carte « Étape n capturée » rappelle le clic qui a mené à cette page
    const prev = order > 1 ? await htmlStore.last() : undefined;
    // Gêne lot B : copie faite menu ouvert (survol) juste après la même page menu fermé, sans clic
    // entre les deux : la page précédente est reliée d'office à cet état par l'élément qui l'ouvre
    const menu = m.capture.menu;
    if (prev && menu && !prev.clickSel && sameAddress(prev.url, m.capture.url))
      await htmlStore.put({ ...prev, clickSel: menu.sel, clickLabel: menu.label, clickRect: menu.rect });
    const label = prev ? (menu && !prev.clickSel ? menu.label : (prev.clickLabel ?? '')) : '';
    // r080 : la dernière action de la page précédente était une saisie (carte « Saisissez « … » »)
    const typed = prev && !(menu && !prev.clickSel) ? prev.clickTyped : undefined;
    const typedKind = typed !== undefined ? prev?.clickTypedKind : undefined;
    // Identifiant de l'étape fixé à la capture (envoi rejouable, étapes montrées en direct)
    // Clic fait sur cette page avant la fin de sa copie : il lui revient
    const early = htmlEarlyClick && sameAddress(htmlEarlyClick.url, m.capture.url) ? htmlEarlyClick : null;
    htmlEarlyClick = null;
    const { url: _url, ...earlyClick } = early ?? { url: '' };
    // Une copie de ce document est arrivée : plus rien n'est attendu de lui
    if (htmlDoc) htmlDoc.stored = true;
    const skippedBefore =
      htmlSkippedBefore && sameAddress(htmlSkippedBefore.at, m.capture.url)
        ? htmlSkippedBefore.missing
        : null;
    htmlSkippedBefore = null;
    await htmlStore.put({
      ...m.capture,
      ...earlyClick,
      ...(skippedBefore !== null ? { skippedBefore } : {}),
      order,
      stepId: crypto.randomUUID(),
    });
    // Un clic a déjà été fait sur cette page pendant sa copie : la page suivante reste attendue
    const done = await setState({ steps: order, htmlAwait: !!early });
    // Pages liées : la page attendue de la série est ajoutée ; la suivante s'ouvre
    const cur = currentPage(s.series);
    if (cur && samePage(m.capture.url, cur.url)) void seriesGo(pageCaptured(s.series!));
    return { ...done, label, typed, typedKind };
  }
  if (m.type === 'fd:html-click') {
    if (s.paused) return null;
    const work = (async () => {
      await e2eClickDelay();
      const last = await htmlStore.last();
      const click = {
        clickSel: m.sel,
        clickLabel: m.label,
        clickKind: m.kind,
        clickTyped: m.typed,
        clickTypedKind: m.typedKind,
        clickRect: m.rect,
        // 0.4.30 : cible cachée sur l'écran copié (absent : la bulle garde sa position)
        clickAnchor: m.anchorWhy,
      };
      // Clic fait sur une page qui n'est pas encore copiée (elle charge encore) : il ne se rattache jamais à la
      // dernière page copiée, d'une autre adresse. Il attend la copie de sa page (fd:html-page).
      if (last && m.url && !sameAddress(last.url, m.url)) htmlEarlyClick = { url: m.url, ...click };
      // Le dernier clic avant la page suivante est le lien proposé. Une entrée de menu apparue après la
      // copie n'existe pas dans la page copiée : le lien reste sur l'élément qui a ouvert le menu.
      else if (last && !(m.transient && last.clickSel)) {
        htmlEarlyClick = null;
        await htmlStore.put({ ...last, ...click });
      }
      // Une navigation suit peut-être : la page suivante sera capturée à son chargement
      return setState({ htmlAwait: true });
    })();
    // Une erreur d'enregistrement ne doit pas bloquer les pages suivantes
    const before = htmlClickWork;
    htmlClickWork = work.catch(() => undefined).then(() => before);
    return work;
  }
  if (m.type === 'fd:html-stop') return stop();
  if (m.type === 'fd:html-shot') {
    // Seulement l'onglet capturé (comme fd:fetch-asset), et pas en pause
    if (s.paused || s.tabId == null || sender?.tab?.id !== s.tabId) return null;
    const tabId = s.tabId;
    return enqueue(async () =>
      browser.tabs.captureVisibleTab((await browser.tabs.get(tabId)).windowId, { format: 'png' }),
    ).catch(() => null);
  }
  if (m.type === 'fd:linked-info') {
    const all = (await htmlStore.all()).sort((a, b) => a.order - b.order);
    return {
      summary: siteSummary(all.map((p) => ({ url: p.url, links: p.links ?? [] }))),
      series: s.series ?? null,
      pages: s.steps,
      titles: all.map((p) => p.title ?? ''),
      captured: all.map((p) => (p.heading || p.title || p.url).slice(0, 80)),
    };
  }
  if (m.type === 'fd:linked-start') return seriesGo(startSeries(m.checked, m.unchecked, s.series));
  if (m.type === 'fd:linked-stop' && s.series) return seriesGo(stopSeries(s.series));
  if (m.type === 'fd:linked-resume' && s.series) return seriesGo(resumeSeries(s.series));
  if (m.type === 'fd:linked-retry' && s.series) return seriesGo(retrySeries(s.series));
  if (m.type === 'fd:linked-next' && s.series) return seriesGo(nextPass(s.series));
  return null;
}

/**
 * Pages liées, variante B : applique l'état de la série et ouvre la page suivante dans l'onglet capturé
 * (la barre la capture à son chargement). Une page qui ne se charge pas dans le délai est en échec.
 * Un lien ignoré par sécurité n'est jamais dans la série (résumé : pages « à capturer » seulement).
 */
const LINKED_KEY = 'fd.linkedSeries';
const SERIES_TIMEOUT_MS = import.meta.env.WXT_E2E === '1' ? 8000 : 20000;
let seriesTimer: ReturnType<typeof setTimeout> | undefined;
async function seriesGo(series: Series): Promise<RecordingStatus> {
  clearTimeout(seriesTimer);
  const cur = currentPage(series);
  const st = await setState({ series, ...(cur ? { htmlAwait: true } : {}) });
  // Bilan gardé pour « Vérifier avant l'envoi » (pages ajoutées, décochées, en échec)
  await browser.storage.local.set({ [LINKED_KEY]: series });
  if (cur && st.tabId !== null) {
    const at = series.i;
    seriesTimer = setTimeout(() => {
      void getState().then((x) => {
        if (x.series && currentPage(x.series)?.url === cur.url && x.series.i === at)
          void seriesGo(pageFailed(x.series, 'timeout'));
      });
    }, SERIES_TIMEOUT_MS);
    await browser.tabs.update(st.tabId, { url: cur.url }).catch(() => undefined);
  }
  return st;
}

/** Attend qu'un onglet ait fini de charger (30 s au plus). */
function tabLoaded(tabId: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      browser.tabs.onUpdated.removeListener(on);
      clearTimeout(timer);
      resolve();
    };
    const on = (id: number, info: { status?: string }) => {
      if (id === tabId && info.status === 'complete') done();
    };
    const timer = setTimeout(done, 30_000);
    browser.tabs.onUpdated.addListener(on);
  });
}

/**
 * EXT-CONNECT : « Capturer cette page » d'un Sandbox. Ouvre l'adresse et rattache la capture HTML à ce
 * Sandbox. Avec l'accès au site déjà accordé, la capture démarre aussitôt ; sinon l'utilisateur clique sur
 * l'extension dans le nouvel onglet (« Démarrer » demande l'accès, comme d'habitude) : aucune permission de plus.
 */
// ===== EXT-02 §8 : capturer de nouvelles étapes pour une démo ouverte dans l'éditeur =====
async function addTarget(): Promise<AddTarget | null> {
  const t = liveTarget(
    (await browser.storage.local.get(ADD_KEY))[ADD_KEY] as AddTarget | undefined,
    Date.now(),
  );
  if (!t) await browser.storage.local.remove(ADD_KEY);
  return t;
}
const saveTarget = (t: AddTarget) => browser.storage.local.set({ [ADD_KEY]: t });
async function onAdd(
  req: AddRequest,
  sender: Browser.runtime.MessageSender,
): Promise<Record<string, unknown>> {
  if (req.type === 'fd:ping') return { ok: true, version: browser.runtime.getManifest().version };
  const current = await addTarget();
  const mine = current && current.demoId === req.demoId ? current : null;
  if (req.type === 'fd:add-status') {
    if (!mine) return { ok: true, state: 'none', steps: 0, stepIds: [] };
    const steps = mine.state === 'recording' ? (await getState()).steps : mine.stepIds.length;
    // « pending » (accès au site à accorder dans le popup) se lit comme une capture en cours
    return {
      ok: true,
      state: mine.state === 'pending' ? 'recording' : mine.state,
      steps,
      stepIds: mine.stepIds,
    };
  }
  if (req.type === 'fd:add-focus') {
    if (!mine) return { ok: false, error: 'none' };
    const review = (
      await browser.tabs.query({
        url: [browser.runtime.getURL('/review.html'), browser.runtime.getURL('/html-review.html')],
      })
    )[0];
    const id = mine.state === 'review' ? review?.id : mine.captureTabId;
    if (id === undefined || id === null) return { ok: false, error: 'tab' };
    const tab = await browser.tabs.update(id, { active: true }).catch(() => null);
    if (tab?.windowId !== undefined)
      await browser.windows.update(tab.windowId, { focused: true }).catch(() => undefined);
    return { ok: !!tab };
  }
  if (req.type === 'fd:add-clear') {
    if (!mine) return { ok: true };
    const s = await getState();
    if (s.recording && s.addTo?.demoId === req.demoId) await cancel();
    if (mine.state === 'review') {
      await pending.clear();
      await htmlStore.clear();
    }
    await browser.storage.local.remove([ADD_KEY, 'fd.review', 'fd.htmlReview']);
    return { ok: true };
  }
  if (req.type !== 'fd:add-steps') return { ok: false, error: 'schema' };
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, error: 'signed-out' };
  if ((await getState()).recording) return { ok: false, error: 'busy' };
  // Titre de la démo et étape d'insertion : lus avec la session de l'extension (RLS)
  const demo = await supabase
    .from('demos')
    .select('id, title, workspace_id')
    .eq('id', req.demoId)
    .maybeSingle();
  if (!demo.data || demo.data.workspace_id !== req.workspaceId) return { ok: false, error: 'demo' };
  let after: AddTarget['after'] = null;
  if (req.afterStepId) {
    const rows = await supabase.from('steps').select('id, title').eq('demo_id', req.demoId).order('position');
    const i = (rows.data ?? []).findIndex((r) => r.id === req.afterStepId);
    if (i < 0) return { ok: false, error: 'demo' };
    after = { n: i + 1, title: (rows.data![i]!.title ?? '').slice(0, 120) };
  }
  const tab = await browser.tabs.create({ url: req.url, active: true });
  if (tab.id === undefined) return { ok: false, error: 'tab' };
  const target: AddTarget = {
    demoId: req.demoId,
    workspaceId: req.workspaceId,
    afterStepId: req.afterStepId,
    title: (demo.data.title ?? '').slice(0, 160),
    after,
    at: Date.now(),
    state: 'pending',
    editorTabId: sender.tab?.id ?? null,
    captureTabId: tab.id,
    stepIds: [],
    mode: req.mode,
  };
  await saveTarget(target);
  const origin = originOf(req.url)!;
  const granted = await browser.permissions.contains({ origins: [`${origin}/*`] }).catch(() => false);
  // Sans accès au site : l'onglet est ouvert, le popup demande l'autorisation puis démarre
  if (!granted) return { ok: true, started: false };
  await tabLoaded(tab.id);
  await start({
    type: 'fd:start',
    workspaceId: req.workspaceId,
    title: '',
    tabId: tab.id,
    mode: req.mode,
    followTabs: req.mode === 'html',
  });
  return { ok: true, started: true };
}

async function onExternal(
  msg: unknown,
  sender: Browser.runtime.MessageSender,
): Promise<Record<string, unknown>> {
  // « Se connecter avec TutoClick » : origine donnée par Chrome seulement, jamais déduite d'une adresse
  if (isConnect(msg)) return receiveConnect(msg, sender.origin);
  // r013 : l'app montre les étapes de la capture en cours (rien n'est envoyé au serveur)
  if (isLive(msg)) return receiveLive(msg, sender.origin);
  // Origine donnée par Chrome seulement, pour ces messages aussi (lot 23) : l'adresse de l'onglet n'en tient pas lieu
  const from = externalOrigin(sender);
  // EXT-02 §8 : messages de l'ajout d'étapes depuis l'éditeur
  const add = parseAdd(msg, from, originOf(APP_URL));
  if (add) return add.ok ? onAdd(add.req, sender) : add;
  const parsed = parseAttach(msg, from, originOf(APP_URL));
  if (!parsed.ok) return parsed;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, error: 'signed-out' };
  if ((await getState()).recording) return { ok: false, error: 'busy' };
  const { req } = parsed;
  const attach: PendingAttach = { ...req, origin: originOf(req.url)!, at: Date.now() };
  await browser.storage.local.set({ 'fd.attach': attach });
  const tab = await browser.tabs.create({ url: req.url, active: true });
  if (tab.id === undefined) return { ok: false, error: 'tab' };
  const granted = await browser.permissions.contains({ origins: [`${attach.origin}/*`] }).catch(() => false);
  if (!granted) return { ok: true, started: false };
  await tabLoaded(tab.id);
  await start({
    type: 'fd:start',
    workspaceId: req.workspaceId,
    title: '',
    tabId: tab.id,
    mode: 'html',
    followTabs: true,
  });
  return { ok: true, started: true };
}

/** Destination de l'écran de vérification des captures d'écran, d'après l'état de la capture. */
function clicksTarget(state: RecordingStatus): Record<string, unknown> {
  return {
    workspaceId: state.workspaceId,
    title: state.title || 'Nouvelle démo',
    // F7 : démo mobile (cadre téléphone dans le lecteur)
    device: state.mode === 'mobile' ? 'mobile' : 'desktop',
    viewport: state.mode === 'mobile' ? (state.viewport ?? null) : null,
    fill: state.fill ?? null,
    // L64 §2 : dossier de la nouvelle démo, ou démo existante (étapes à la fin)
    folderId: state.folderId ?? null,
    appendTo: state.addTo ? null : (state.appendDemo?.id ?? null),
    // Titre de la démo visée, rappelé à la vérification (« Destination : ajout à « … », à la fin »)
    appendTitle: state.addTo ? null : (state.appendDemo?.title ?? null),
    // EXT-02 §8 : ajout à la démo ouverte dans l'éditeur
    addTo: state.addTo ?? null,
    // Nouvelle démo : son identifiant, fixé au démarrage
    demoId: state.newDemoId ?? null,
  };
}

/** Destination de l'écran de vérification des copies HTML, d'après l'état de la capture. */
async function htmlTarget(state: RecordingStatus): Promise<Record<string, unknown>> {
  // EXT-CONNECT : capture rattachée à un Sandbox du même espace (posée par l'app)
  const attach = (await browser.storage.local.get('fd.attach'))['fd.attach'] as PendingAttach | undefined;
  const appendTo = state.addTo
    ? state.addTo.demoId
    : state.appendDemo
      ? state.appendDemo.id
      : attach && attach.workspaceId === state.workspaceId && Date.now() - attach.at < ATTACH_TTL_MS
        ? attach.demoId
        : undefined;
  return {
    workspaceId: state.workspaceId,
    title: state.title || 'Nouvelle démo',
    appendTo,
    // Démo choisie dans le popup (« Ajouter à une démo ») : son titre est rappelé à la vérification
    appendTitle: appendTo && appendTo === state.appendDemo?.id ? (state.appendDemo?.title ?? null) : null,
    // Rattachement posé par l'app : il vise toujours un Sandbox (EXT-CONNECT)
    toSandbox: !state.addTo && !state.appendDemo && !!appendTo,
    folderId: state.folderId ?? null,
    // EXT-02 §8 : ajout à la démo ouverte dans l'éditeur (étapes HTML)
    addTo: state.addTo ?? null,
    // Nouvelle démo : son identifiant, fixé au démarrage
    demoId: appendTo ? null : (state.newDemoId ?? null),
  };
}

/**
 * Destination rangée dès le démarrage (lib/unsent.ts) : si le navigateur se ferme avant « Terminer », les
 * étapes déjà prises gardent leur destination et peuvent être reprises.
 */
async function saveDraft(state: RecordingStatus): Promise<void> {
  if (!state.workspaceId || state.mode === 'video') return;
  const draft: Draft =
    state.mode === 'html'
      ? { kind: 'html', target: await htmlTarget(state), at: Date.now() }
      : { kind: 'clicks', target: clicksTarget(state), at: Date.now() };
  await browser.storage.local.set({ [DRAFT_KEY]: draft });
}

/** Messages qui démarrent une capture ou touchent aux captures gardées : pages de l'extension seulement. */
const PAGE_ONLY = new Set<string>([
  'fd:start',
  'fd:start-pending',
  'fd:unsent',
  'fd:unsent-resume',
  'fd:unsent-discard',
]);

async function stop(): Promise<RecordingStatus> {
  const state = await getState();
  if (state.mode === 'video') return stopVideo();
  if (state.mode === 'html') {
    await releaseTabs(state);
    for (const t of state.tabs ?? [{ id: state.tabId ?? -1 }])
      if (t.id >= 0)
        await browser.tabs.sendMessage(t.id, { type: 'fd:recorder-stop' }).catch(() => undefined);
    if (state.workspaceId && (await htmlStore.count()) > 0) {
      await browser.storage.local.set({ 'fd.htmlReview': await htmlTarget(state) });
      if (state.addTo) {
        const t = await addTarget();
        if (t && t.demoId === state.addTo.demoId) await saveTarget({ ...t, state: 'review' });
      }
      await browser.tabs.create({ url: browser.runtime.getURL('/html-review.html') });
    }
    return setState({ ...EMPTY });
  }
  await releaseTabs(state);
  // 0.4.25 (spec extension-0425-nouvel-utilisateur, P2-1) : rien ne part sans un clic. Même sans donnée repérée,
  // la vérification s'ouvre au premier plan et attend « Envoyer », comme la vidéo et le HTML
  const caps = state.workspaceId ? await pending.all() : [];
  for (const t of state.tabs ?? [{ id: state.tabId ?? -1 }])
    if (t.id >= 0) await browser.tabs.sendMessage(t.id, { type: 'fd:recorder-stop' }).catch(() => undefined);
  if (state.workspaceId && caps.length > 0) {
    await browser.storage.local.set({ 'fd.review': clicksTarget(state) });
    if (state.addTo) {
      const t = await addTarget();
      if (t && t.demoId === state.addTo.demoId) await saveTarget({ ...t, state: 'review' });
    }
    await browser.tabs.create({ url: browser.runtime.getURL('/review.html') });
  } else if (state.addTo) await browser.storage.local.remove(ADD_KEY);
  return setState({ ...EMPTY });
}

/** Annule : arrête la capture et efface les captures gardées dans le navigateur. */
async function cancel(): Promise<RecordingStatus> {
  const state = await getState();
  for (const t of state.tabs ?? [{ id: state.tabId ?? -1 }])
    if (t.id >= 0) await browser.tabs.sendMessage(t.id, { type: 'fd:recorder-stop' }).catch(() => undefined);
  await releaseTabs(state);
  if (state.mode === 'html') await htmlStore.clear();
  if (state.mode === 'video') {
    await browser.runtime.sendMessage({ type: 'fd:rec-cancel' }).catch(() => undefined);
    await closeOffscreen();
    await videoStore.clear();
    // Abandon : les morceaux gardés au fil de l'eau sont effacés ici aussi, au cas où l'enregistreur n'a pas
    // répondu (sinon le popup proposerait de reprendre une vidéo abandonnée)
    await videoDraft.clear().catch(() => undefined);
  }
  await pending.clear();
  // EXT-02 §8 : la cible ne vaut que pour une capture, elle est effacée à l'annulation
  if (state.addTo) await browser.storage.local.remove(ADD_KEY);
  return setState({ ...EMPTY });
}

/** EXT-02 §8 : pastille de cible d'un ajout (« Démo CRM · après l'étape 3 »), null hors ajout. */
function targetChip(s: { addTo?: RecordingStatus['addTo'] }): string | null {
  return s.addTo
    ? (s.addTo.after ? strings.addChipAfter : strings.addChipStart)
        .replace('{{demo}}', s.addTo.title)
        .replace('{{n}}', String(s.addTo.after?.n ?? ''))
    : null;
}

/** La page de bienvenue a déjà été ouverte sur ce profil. */
const WELCOMED_KEY = 'fd.welcomed';

export default defineBackground(() => {
  // 0.4.25 : première installation seulement (ni mise à jour ni redémarrage) : la page de l'app qui présente
  // l'extension s'ouvre, pour que la personne sache quoi faire ensuite. Aucune autorisation de plus.
  browser.runtime.onInstalled.addListener((d) => {
    if (d.reason !== 'install' || !WELCOME_ON_INSTALL) return;
    // Une seule fois par profil : une extension chargée « non empaquetée » est réinstallée à chaque lancement
    void browser.storage.local.get(WELCOMED_KEY).then((r) => {
      if (r[WELCOMED_KEY]) return;
      void browser.storage.local.set({ [WELCOMED_KEY]: true });
      void browser.tabs.create({ url: WELCOME_URL }).catch(() => undefined);
    });
  });
  // F7 : raccourcis (Alt + Maj + P, M, S) de la barre d'enregistrement
  browser.commands?.onCommand.addListener((cmd: string) => {
    void getState().then((s) => {
      if (s.mode === 'html') {
        // A8 : Alt + Maj + M capture la page, Alt + Maj + S termine
        if (cmd === 'rec-mark' && s.tabId !== null)
          void browser.tabs.sendMessage(s.tabId, { type: 'fd:html-capture' }).catch(() => undefined);
        if (cmd === 'rec-stop') void stop();
        if (cmd === 'rec-pause') void togglePaused(true);
        return;
      }
      if (cmd === 'rec-pause')
        void (s.mode === 'video' ? onVideoBar({ type: 'fd:video-pause' }) : togglePaused(true));
      if (cmd === 'rec-mark') void onVideoBar({ type: 'fd:video-mark', label: '', manual: true });
      if (cmd === 'rec-stop') void onVideoBar({ type: 'fd:video-stop' });
    });
  });
  // EXT-CONNECT : seul message accepté depuis l'app (origine contrôlée, schéma strict)
  // S7 : le stockage local (session du compte, captures en attente) est fermé aux scripts placés dans les
  // pages. C'est le réglage par défaut de storage.session ; pour storage.local il faut le demander.
  void (browser.storage.local as unknown as { setAccessLevel(o: { accessLevel: string }): Promise<void> })
    .setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
    .catch(() => undefined);
  // Les barres ne reçoivent plus les changements du stockage : le service leur annonce ceux de la liste
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    const told = prefChanges(changes);
    if (!told.length) return;
    void browser.tabs.query({}).then((tabs) => {
      for (const t of tabs)
        if (t.id !== undefined)
          for (const c of told)
            void browser.tabs.sendMessage(t.id, { type: 'fd:pref-changed', ...c }).catch(() => undefined);
    });
  });
  browser.runtime.onMessageExternal.addListener((msg: unknown, sender) =>
    onExternal(msg, sender).catch(() => ({ ok: false as const, error: 'internal' })),
  );
  browser.runtime.onMessage.addListener((msg: unknown, sender) => {
    const m = msg as ClickPayload | PopupRequest | VideoBarRequest | { type: string };
    if (m.type.startsWith('fd:rec-')) return undefined; // messages destinés au document hors écran
    // S7 : préférences de la barre dans la page (liste fermée, lib/pagePrefs.ts)
    if (m.type === 'fd:pref-get' || m.type === 'fd:pref-set') return servePref(msg);
    if (m.type.startsWith('fd:video-')) return onVideoBar(m as VideoBarRequest);
    if (m.type.startsWith('fd:html-') || m.type.startsWith('fd:linked-') || m.type === 'fd:fetch-asset')
      return onHtmlBar(m as HtmlBarRequest, sender);
    // Clic annoncé dès l'appui : si la page part avant la capture, l'étape manquée sera signalée
    if (m.type === 'fd:click-intent') {
      const id = (m as { id?: unknown }).id;
      // Adresse de la page du clic : si la page change avant l'image, la barre dira où revenir (A1)
      const from = (m as { url?: unknown }).url;
      return getState().then((s) =>
        s.recording &&
        !s.paused &&
        typeof id === 'string' &&
        (s.mode ?? 'clicks') !== 'video' &&
        s.mode !== 'html'
          ? setState({
              missed: {
                id: id.slice(0, 64),
                at: Date.now(),
                ...(typeof from === 'string' ? { url: from.slice(0, 2000) } : {}),
              },
            })
          : s,
      );
    }
    // La barre a dit que l'étape n'a pas été capturée : le signalement est effacé
    if (m.type === 'fd:click-missed-seen') return setState({ missed: null });
    // La carte « Toutes les étapes sont capturées » a été montrée
    if (m.type === 'fd:guide-done-seen') return setState({ guideDoneSeen: true });
    if (m.type === 'fd:click') {
      // On répond après la capture : le badge REC reste masqué jusque-là (il n'apparaît pas à l'image)
      if (sender.tab?.windowId !== undefined)
        return handleClick(m as ClickPayload, sender.tab.windowId, sender.tab.id).then((r) => r ?? true);
      return undefined;
    }
    if (m.type === 'fd:undo-step')
      // L60 §2 : « Annuler » de la carte « Étape n capturée » : l'étape est retirée
      return getState().then(async (s) => {
        const { id, n } = m as { id?: string; n?: number };
        // Seule la dernière étape se retire : la numérotation reste continue
        if (!s.recording || s.steps < 1 || n !== s.steps) return s;
        if (s.mode === 'html') await htmlStore.remove(s.steps);
        else if (id) await pending.remove(id);
        else return s;
        return setState({ steps: s.steps - 1 });
      });
    if (m.type === 'fd:tab-info')
      // L25-01 : numéro de l'onglet suivi, pour la puce « Onglet 2 · Aide » de la barre
      return getState().then((s) => {
        const t = tracked(s, sender.tab?.id);
        // L26-04 : prochaine étape à capturer (n / N), affichée dans la barre
        const next = s.fill?.steps[s.steps];
        const guide =
          s.fill && next ? { title: next.title, n: s.steps + 1, total: s.fill.steps.length } : null;
        // Toutes les étapes à capturer sont prises : la barre le dit une fois
        const guideDone =
          !!s.fill && s.fill.steps.length > 0 && s.steps >= s.fill.steps.length && !s.guideDoneSeen;
        // EXT-02 §8 : pastille de cible « Démo CRM · après l'étape 3 »
        const target = targetChip(s);
        // EXT-02 §5 : la barre affiche « Capture · n »
        if (t)
          return { n: t.n, title: sender.tab?.title ?? t.title, guide, guideDone, steps: s.steps, target };
        return { n: 1, title: '', guide, guideDone, steps: s.steps, target };
      });
    const p = m as PopupRequest;
    if (p.type === 'fd:status') return getState();
    // Réservés aux pages de l'extension (popup, vérification) : jamais acceptés d'un script de contenu, seul
    // contexte qu'une page web compromise pourrait faire parler (lib/sender.ts)
    if (PAGE_ONLY.has(p.type) && !fromExtensionPage(sender, browser.runtime.id)) return undefined;
    if (p.type === 'fd:media-ready') return resumeMedia(null, sender.tab?.id);
    if (p.type === 'fd:media-skip')
      return resumeMedia({ mic: p.mic, webcam: p.webcam, refused: p.refused }, sender.tab?.id);
    if (p.type === 'fd:media-unblock') return unblockMedia();
    if (p.type === 'fd:start-pending') return startPending();
    // P0 : micro ou webcam perdu en cours d'enregistrement (autorisation retirée, appareil débranché)
    if ((m as { type: string }).type === 'fd:media-lost') {
      const kind = (m as { kind?: string }).kind;
      return setState(kind === 'mic' ? { micDenied: true, micOn: false } : { camDenied: true });
    }
    if (p.type === 'fd:start')
      return start(p).catch((e: unknown) => setState({ lastError: (e as Error).message ?? String(e) }));
    if (m.type === 'fd:stop') return stop();
    if (m.type === 'fd:pause')
      return getState().then((s) =>
        s.mode === 'video'
          ? onVideoBar({ type: 'fd:video-pause' })
          : togglePaused(!!(m as { key?: boolean }).key),
      );
    if (m.type === 'fd:cancel') return cancel();
    // Capture gardée, pas encore envoyée : la retrouver, rouvrir sa vérification, la supprimer
    if (p.type === 'fd:unsent')
      return getState().then(async (s) => {
        if (s.recording) return null;
        // Vidéo interrompue avant « Terminer » (navigateur fermé, extension mise à jour) : retrouvée ici
        await recoverVideo().catch(() => undefined);
        return (await findUnsent()) ?? ((await otherUnsent()) ? { other: true } : null);
      });
    if (p.type === 'fd:unsent-resume') return resumeUnsent();
    if (p.type === 'fd:unsent-discard') return discardUnsent().then(() => true);
    return undefined;
  });

  // r078 : Chrome a accordé l'accès alors que le popup s'est peut-être fermé : la capture attendue démarre
  browser.permissions.onAdded.addListener(() => void startPending());

  // L25-01 : un onglet ouvert PAR un onglet suivi est suivi à son tour (jamais un onglet ouvert à la main)
  browser.tabs.onCreated.addListener((tab) => {
    void getState().then(async (s) => {
      if (!s.recording || !s.followTabs || tab.id === undefined || s.mode === 'video') return;
      if (!tracked(s, tab.openerTabId)) return;
      // Un nouvel onglet du navigateur (Ctrl + T : chrome://newtab) a été ouvert à la main : jamais suivi
      if (/^(chrome|edge|brave|about:newtab)/.test(tab.pendingUrl ?? tab.url ?? '')) return;
      const tabs = s.tabs ?? [];
      const n = Math.max(0, ...tabs.map((t) => t.n)) + 1;
      await setState({ tabs: [...tabs, { id: tab.id, n, title: (tab.title ?? '').slice(0, 120) }] });
    });
  });
  // Réinjection après navigation dans un onglet suivi.
  browser.tabs.onUpdated.addListener((tabId, info, tab) => {
    if (info.status !== 'complete' && info.status !== 'loading') return;
    void getState().then(async (s) => {
      if (!s.recording) return;
      const t = tracked(s, tabId) ?? (s.tabId === tabId ? { id: tabId, n: 1, title: '' } : null);
      if (!t) return;
      // Page en cours de chargement : la barre revient dès que la page est lisible (lot 14)
      // (un onglet suivi qui vient de s'ouvrir est d'abord préparé, à la fin de son premier chargement)
      if (info.status === 'loading') {
        if (t.n === 1 || s.debugged?.includes(tabId)) void barBackEarly(tabId);
        // Copie HTML : suivi des documents de l'onglet, pour savoir si une page attendue a été quittée sans copie
        // (le clic qui mène ici est peut-être encore en cours d'enregistrement : on l'attend avant de lire l'état)
        if (s.mode === 'html' && t.n === 1 && tab.url) {
          const url = tab.url;
          htmlNavWork = htmlNavWork
            .then(() => htmlClickWork)
            .then(() => getState())
            .then((now) => htmlNav(url, !!now.htmlAwait))
            .catch(() => undefined);
        }
        // L23 : la copie HTML n'arrive qu'à la fin du chargement ; la liste des scripts chargés, elle, doit
        // être agrandie dès le début (250 entrées par défaut), sinon ceux d'une grosse application manquent
        if (s.mode === 'html' && (await liveChunksOn())) void growTiming(tabId);
        return;
      }
      if (t.n > 1) {
        await setState({
          tabs: (s.tabs ?? []).map((x) =>
            x.id === tabId ? { ...x, title: (tab.title ?? '').slice(0, 120) } : x,
          ),
        });
        if (!s.debugged?.includes(tabId)) await prepareTab(tabId, s);
      }
      void inject(tabId, s.mode);
    });
  });
  browser.tabs.onRemoved.addListener((tabId) => {
    void getState().then((s) => {
      if (!s.recording) return;
      if (s.tabId === tabId) return void stop();
      if (tracked(s, tabId))
        void setState({
          tabs: (s.tabs ?? []).filter((t) => t.id !== tabId),
          debugged: (s.debugged ?? []).filter((x) => x !== tabId),
        });
    });
  });
});
