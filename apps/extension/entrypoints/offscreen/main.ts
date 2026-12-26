import { browser } from 'wxt/browser';
import { AUDIO_BPS, WEBCAM_BPS, pickCamMime, pickMime, type Mark, type Zone } from '@/lib/video';
import {
  RATE_CHECK_MS,
  applyImage,
  rateCheck,
  ratePlan,
  type ImageState,
  type RatePlan,
} from '@/lib/videoRate';
import { joinWebm } from '@/lib/webmJoin';
import { MAX_MASKS, addFrame, type MaskOrigin, type MaskRect, type VideoMask } from '@/lib/videoMasks';
import { type DraftState, videoDraft } from '@/lib/videoDraft';
import { videoStore, type PendingVideo } from '@/lib/videoStore';
import { asPermState, type MediaStates } from '@/lib/mediaAccess';
import { mixAudio, type AudioMix } from '@/lib/audioMix';
import type { Size } from '@/lib/captureSize';

/**
 * F7 : document hors écran (MV3) qui enregistre l'onglet. Flux de l'onglet (tabCapture), micro et
 * webcam facultatifs. VIDEO-ZOOM-01 §1 : la webcam est enregistrée à part (second fichier, mêmes départ,
 * pauses et fin que la vidéo), jamais incrustée : la bulle est composée à la lecture.
 * VIDEO-ZOOM-01 §2 : son de l'onglet (activé par défaut) et micro mixés en une seule piste Son.
 * Seul l'onglet est filmé, jamais l'écran entier. VIDEO-ZOOM-01 §4 (option B) : débit adaptatif. La vidéo part
 * à la base (1,5 Mb/s en 1 080 p, 1 Mb/s sinon) ; toutes les 10 s, `nextTier` choisit le palier, d'après les
 * octets déjà produits, pour que 10 min tiennent sous 50 Mo. Un MediaRecorder ne change pas de débit : chaque
 * palier est un nouvel enregistreur sur le même flux (un morceau), et les morceaux sont assemblés à l'arrêt
 * (`joinWebm`). La webcam, fichier à part, garde son débit.
 */
type Start = {
  type: 'fd:rec-start';
  streamId: string;
  mic: boolean;
  /** VIDEO-ZOOM-01 §2 : son de l'onglet. */
  tabAudio?: boolean;
  /** VIDEO-ZOOM-01 §4 : taille de la vidéo (celle de l'onglet, plafonnée à 1 080 px de haut). */
  size?: Size | null;
  webcam: boolean;
  /** Banc seulement (build WXT_E2E=1) : temps et budget du débit adaptatif divisés d'autant. */
  rateScale?: number;
  /** Banc seulement : image du faux flux accéléré (bruit par défaut). */
  fakeContent?: 'noise' | 'motion';
  /** e2e seulement (build WXT_E2E=1) : effacement des morceaux gardés retardé d'autant (ms). */
  slowClear?: number;
  meta: Omit<
    PendingVideo,
    | 'id'
    | 'blob'
    | 'mime'
    | 'durationMs'
    | 'marks'
    | 'frames'
    | 'hasVoice'
    | 'hasSound'
    | 'micDenied'
    | 'blurredZones'
    | 'masks'
    | 'webcam'
    | 'rates'
  >;
};
type Msg =
  | Start
  | { type: 'fd:rec-pause' }
  | { type: 'fd:rec-resume' }
  | { type: 'fd:rec-mark'; t: number; label: string; manual: boolean; zones?: Zone[] }
  | { type: 'fd:rec-stop'; durationMs: number; blurredZones: number }
  | {
      type: 'fd:rec-track';
      live: boolean;
      metas: Array<{ id: string; type: string; excerpt: string; by: string; label?: string }>;
      samples: Array<{ id: string; t: number; rects: MaskRect[] }>;
    }
  | { type: 'fd:rec-cancel' }
  /** L60 §2 : bouton Micro de la barre (piste coupée, l'enregistrement continue). */
  | { type: 'fd:rec-mic'; on: boolean }
  /** VIDEO-ZOOM-01 §2 : bouton « Son de l'onglet » de la barre (l'onglet reste audible). */
  | { type: 'fd:rec-tab-audio'; on: boolean }
  /** P0 : état des autorisations micro et caméra de l'extension (même origine que ce document). */
  | { type: 'fd:media-state' }
  /** VIDEO-ZOOM-01 §1b : vignette de 32 px de la barre (image de la webcam déjà ouverte, aucune autorisation). */
  | { type: 'fd:rec-cam-thumb' };

let recorder: MediaRecorder | null = null;
/** Morceaux de l'enregistrement (un par palier de débit) : données et départ en temps enregistré. */
let segments: Array<{ chunks: Blob[]; startMs: number; bps: number }> = [];
let outStream: MediaStream | null = null;
let plan: RatePlan | null = null;
let bps = 0;
let rateTimer: ReturnType<typeof setInterval> | undefined;
/** Lot 5 : image de la piste de l'onglet (i/s, échelle), sa taille d'origine, et la dernière mesure du débit. */
let img: ImageState | null = null;
let imgSize = { w: 0, h: 0 };
let imageSteps: string[] = [];
let imageStepsAt: number[] = [];
let measure = { bytes: 0, at: 0 };
/** Banc (build e2e) : le faux flux suit l'état d'image, une toile ne réagissant pas à applyConstraints. */
let fakeImage: ((i: ImageState) => void) | null = null;
/** Changement de palier en cours (l'ancien enregistreur s'arrête). */
let switching: Promise<void> | null = null;
/** Temps enregistré, pauses exclues (même base que les horodatages de MediaRecorder). */
let clockAcc = 0;
let clockSince: number | null = null;
const recClock = () => clockAcc + (clockSince === null ? 0 : performance.now() - clockSince);

// ===== Morceaux gardés au fil de l'eau (lib/videoDraft.ts) : navigateur fermé ou extension mise à jour =====
/** Écritures à la suite ; une écriture refusée (place) n'arrête pas l'enregistrement, qui reste en mémoire. */
let draftWork: Promise<unknown> = Promise.resolve();
/** Faux dès « Terminer » ou l'abandon : les derniers morceaux de l'enregistreur ne sont plus rangés. */
let draftOn = false;
/** Numéro de l'enregistrement en cours : l'état en attente d'un enregistrement précédent n'est pas rangé. */
let draftRun = 0;
/** e2e seulement : retard de l'effacement des morceaux gardés (un disque lent), posé au démarrage. */
let clearDelay = 0;
/** Efface les morceaux gardés et leur état. */
async function clearDraft() {
  if (clearDelay) await new Promise((r) => setTimeout(r, clearDelay));
  await videoDraft.clear();
}
/** Délai avant de ranger l'état d'un morceau : les données à flouter de la page arrivent toutes les 400 ms. */
const DRAFT_STATE_DELAY_MS = 600;
/** Range un morceau, puis, un peu après, l'état qui le couvre (repères, données à flouter, durée). */
function keepChunk(seg: number, cam: boolean, blob: Blob) {
  if (!draftOn) return;
  const run = draftRun;
  const durationMs = Math.round(recClock());
  draftWork = draftWork
    .then(() => videoDraft.addChunk({ seg, cam, blob }))
    .then((seq) => {
      if (cam) return;
      setTimeout(() => {
        if (!draftOn || run !== draftRun || !meta) return;
        const state: DraftState = {
          id: 'current',
          mime,
          camMime,
          durationMs,
          marks,
          frames,
          hasVoice,
          hasSound: hasVoice || !!mix?.tabHeard(),
          micDenied,
          // Compté par la page à « Terminer » : inconnu d'un enregistrement interrompu
          blurredZones: 0,
          masks: [...masks.values()].filter((x) => x.frames.length),
          rates: segments.map((x) => x.bps),
          imageSteps,
          imageStepsAt,
          ...meta,
          segments: segments.map((x) => ({ startMs: x.startMs, bps: x.bps })),
          upTo: seq,
        };
        draftWork = draftWork.then(() => videoDraft.saveState(state)).catch(() => undefined);
      }, DRAFT_STATE_DELAY_MS);
    })
    .catch(() => undefined);
}
let tracks: MediaStreamTrack[] = [];
let preview: HTMLVideoElement | null = null;
let marks: Mark[] = [];
/** EXT-02 §4 : données repérées pendant l'enregistrement, avec leurs positions dans le temps. */
let masks = new Map<string, VideoMask>();
let frames: Blob[] = [];
let hasVoice = false;
/** Son de l'onglet et micro mixés (VIDEO-ZOOM-01 §2). */
let mix: AudioMix | null = null;
let micDenied = false;
let camDenied = false;
/** Pistes du micro de l'enregistrement en cours (coupées par la barre). */
let micTracks: MediaStreamTrack[] = [];
/** VIDEO-ZOOM-01 §1 : enregistrement de la webcam, à part (image seule). */
let camRecorder: MediaRecorder | null = null;
let camChunks: Blob[] = [];
let camMime = 'video/webm';
/** Webcam demandée pour cet enregistrement, et son image (vignette de la barre). */
let camAsked = false;
let camView: HTMLVideoElement | null = null;

/** Vignette carrée de 64 px (JPEG), prise au centre de l'image de la webcam ; null sans image. */
function camThumb(): { on: boolean; img: string | null } {
  const v = camView;
  if (!camAsked || !recorder) return { on: false, img: null };
  if (!v || !v.videoWidth || v.srcObject === null) return { on: true, img: null };
  const live = (v.srcObject as MediaStream).getVideoTracks().some((t) => t.readyState === 'live');
  if (!live) return { on: true, img: null };
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const side = Math.min(v.videoWidth, v.videoHeight);
  c.getContext('2d')!.drawImage(
    v,
    (v.videoWidth - side) / 2,
    (v.videoHeight - side) / 2,
    side,
    side,
    0,
    0,
    64,
    64,
  );
  return { on: true, img: c.toDataURL('image/jpeg', 0.7) };
}
let mime = 'video/webm';
let meta: Start['meta'] | null = null;

async function frame(): Promise<Blob> {
  const v = preview!;
  const c = document.createElement('canvas');
  c.width = v.videoWidth || 1280;
  c.height = v.videoHeight || 720;
  c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b ?? new Blob()), 'image/webp', 0.85));
}

/**
 * L60, banc : faux flux d'onglet (build des e2e seulement, WXT_E2E=1). Un Chromium sans écran n'a pas
 * de flux d'onglet (tabCapture) : une image animée le remplace, pour que l'enregistrement, les repères
 * et l'envoi soient testés de bout en bout. Absent du build de la boutique (branche retirée au build).
 */
const FAKE_STREAM = 'fd-e2e-faux-flux';
function fakeTabStream(
  audio: boolean,
  size?: Size | null,
  /** Banc du débit : bruit incompressible, ou contenu animé réaliste (vidéo plein écran, page qui défile). */
  content: 'noise' | 'motion' | null = null,
): MediaStream {
  const c = document.createElement('canvas');
  c.width = size?.w ?? 1280;
  c.height = size?.h ?? 720;
  const g = c.getContext('2d')!;
  const noisy = content === 'noise';
  // Images par seconde du faux flux : 30 pour le contenu animé (comme un onglet), 10 sinon
  const maxFps = content === 'motion' ? 30 : 10;
  let n = 0;
  const draw = () => {
    if (content === 'motion') return drawMotion(g, c.width, c.height, n++);
    g.fillStyle = '#f6f3ee';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#a3195b';
    g.fillRect((n * 8) % c.width, 320, 120, 80);
    g.fillStyle = '#17324d';
    g.font = '32px sans-serif';
    g.fillText(`Faux flux d'onglet · image ${n++}`, 40, 80);
    // Banc du débit : une image bruitée que l'encodeur ne sait pas comprimer (il produit le débit visé)
    if (noisy) {
      const img = g.createImageData(c.width, 240);
      const px = new Uint32Array(img.data.buffer);
      for (let i = 0; i < px.length; i++) px[i] = (Math.random() * 0xffffffff) | 0xff000000;
      g.putImageData(img, 0, 120);
    }
  };
  draw();
  let tick = setInterval(draw, 1000 / maxFps);
  const w0 = c.width;
  const h0 = c.height;
  fakeImage = (i) => {
    clearInterval(tick);
    tick = setInterval(draw, 1000 / Math.min(maxFps, i.fps));
    c.width = Math.round(w0 * i.scale);
    c.height = Math.round(h0 * i.scale);
  };
  const s = c.captureStream(maxFps);
  // Son de l'onglet du banc : une note qui sonne par moments
  if (audio) {
    const a = new AudioContext();
    const o = a.createOscillator();
    const g = a.createGain();
    o.frequency.value = 330;
    g.gain.value = 0.3;
    const d = a.createMediaStreamDestination();
    o.connect(g).connect(d);
    o.start();
    s.addTrack(d.stream.getAudioTracks()[0]!);
  }
  return s;
}

/**
 * Banc du débit : image animée réaliste et très chargée, à la façon d'une vidéo plein écran sous une page qui
 * défile. Dégradé qui tourne, grands disques en mouvement, texte qui monte vite. Déterministe (image n).
 */
function drawMotion(g: CanvasRenderingContext2D, w: number, h: number, n: number) {
  const t = n / 30;
  const bg = g.createLinearGradient(0, 0, w * Math.cos(t / 3), h);
  bg.addColorStop(0, `hsl(${(n * 2) % 360} 70% 55%)`);
  bg.addColorStop(1, `hsl(${(n * 2 + 160) % 360} 60% 35%)`);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  for (let k = 0; k < 7; k++) {
    const x = w * (0.5 + 0.45 * Math.sin(t * (0.7 + k * 0.23) + k));
    const y = h * (0.5 + 0.45 * Math.cos(t * (0.9 + k * 0.17) + k * 2));
    const r = h * (0.12 + 0.05 * k);
    const d = g.createRadialGradient(x, y, r * 0.1, x, y, r);
    d.addColorStop(0, `hsl(${(k * 50 + n * 3) % 360} 90% 70% / 0.9)`);
    d.addColorStop(1, `hsl(${(k * 50 + n * 3 + 90) % 360} 80% 30% / 0)`);
    g.fillStyle = d;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Colonne de texte qui défile vite (12 px par image), sur toute la hauteur
  g.fillStyle = 'rgb(255 255 255 / 0.85)';
  g.fillRect(w * 0.06, 0, w * 0.38, h);
  g.fillStyle = '#17324d';
  g.font = `${Math.round(h / 40)}px sans-serif`;
  const line = Math.round(h / 30);
  const off = (n * 12) % line;
  for (let y = -off, i = Math.floor((n * 12) / line); y < h + line; y += line, i++)
    g.fillText(`Ligne ${i} · dossier ${(i * 7919) % 10007} · ${'mot '.repeat(3 + (i % 5))}`, w * 0.08, y);
}

/** Nouveau morceau : un enregistreur au débit `rate` sur le flux de sortie. */
function startSegment(rate: number) {
  const list: Blob[] = [];
  const r = new MediaRecorder(outStream!, {
    mimeType: mime,
    videoBitsPerSecond: rate,
    audioBitsPerSecond: AUDIO_BPS,
  });
  const seg = segments.length;
  r.ondataavailable = (e) => {
    if (!e.data.size) return;
    list.push(e.data);
    keepChunk(seg, false, e.data);
  };
  segments.push({ chunks: list, startMs: recClock(), bps: rate });
  r.start(1000);
  recorder = r;
  bps = rate;
}

/** Palier suivant si les octets produits l'imposent : le nouvel enregistreur part avant l'arrêt de l'ancien. */
function checkRate() {
  const r = recorder;
  if (!r || r.state !== 'recording' || !plan || switching) return;
  const used = segments.reduce((n, s) => n + s.chunks.reduce((k, c) => k + c.size, 0), 0);
  if (!img) return;
  // Palier de débit et marche d'image (lot 5) : une seule décision, la même que celle des tests
  const d = rateCheck(plan, { bps, img, mark: measure }, used, recClock());
  measure = d.state.mark;
  img = d.state.img;
  const step = d.step;
  const applyStep = () => {
    if (!step || !img) return;
    imageSteps.push('fps' in step ? `${step.fps} i/s` : `×${step.scale}`);
    imageStepsAt.push(Math.round(recClock()));
    const track = outStream?.getVideoTracks()[0];
    // Banc (build e2e) : la piste d'une toile ne supporte pas applyConstraints (suivi d'un nouvel enregistreur,
    // le document tombait) ; le faux flux suit l'état d'image. Le vrai appel est vérifié par un test unitaire
    if (fakeImage) fakeImage(img);
    else if (track) void applyImage(track, img, imgSize).catch(() => undefined);
  };
  if (d.bps === undefined) return applyStep();
  startSegment(d.bps);
  // Marche d'image au même contrôle : appliquée une fois l'ancien enregistreur arrêté (changer l'image pendant
  // qu'un enregistreur démarre et que l'autre s'arrête bloquait l'arrêt, constaté sur le banc)
  switching = new Promise<void>((res) => {
    r.onstop = () => res();
    r.stop();
  }).then(() => {
    switching = null;
    applyStep();
  });
}

async function start(m: Start) {
  // Un nouvel enregistrement repart de rien (les morceaux d'un enregistrement interrompu ont déjà été repris)
  draftWork = draftWork.then(() => videoDraft.clear()).catch(() => undefined);
  draftOn = true;
  draftRun++;
  clearDelay = import.meta.env.WXT_E2E === '1' ? (m.slowClear ?? 0) : 0;
  segments = [];
  switching = null;
  clearInterval(rateTimer);
  marks = [];
  masks = new Map();
  frames = [];
  camChunks = [];
  camRecorder = null;
  camAsked = !!m.webcam;
  camView = null;
  meta = m.meta;
  // Remis à zéro à chaque enregistrement (un refus passé ne vaut pas pour le suivant)
  micDenied = false;
  camDenied = false;
  const tab =
    import.meta.env.WXT_E2E === '1' && m.streamId === FAKE_STREAM
      ? fakeTabStream(!!m.tabAudio, m.size, m.rateScale ? (m.fakeContent ?? 'noise') : null)
      : await navigator.mediaDevices.getUserMedia({
          // §2 : son de l'onglet, du même flux tabCapture (aucune autorisation de plus)
          audio: m.tabAudio
            ? ({
                mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: m.streamId },
              } as unknown as MediaTrackConstraints)
            : false,
          video: {
            // §4 : à la taille de l'onglet (même rapport : Chrome n'ajoute pas de bande)
            mandatory: {
              chromeMediaSource: 'tab',
              chromeMediaSourceId: m.streamId,
              ...(m.size
                ? { minWidth: m.size.w, maxWidth: m.size.w, minHeight: m.size.h, maxHeight: m.size.h }
                : {}),
            },
          } as unknown as MediaTrackConstraints,
        });
  tracks = [...tab.getTracks()];
  let mic: MediaStream | null = null;
  if (m.mic) {
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      tracks.push(...mic.getTracks());
      // Autorisation retirée ou micro débranché en cours de route : la barre le dit (sans s'arrêter)
      for (const t of mic.getAudioTracks())
        t.addEventListener('ended', () => {
          if (recorder)
            void browser.runtime.sendMessage({ type: 'fd:media-lost', kind: 'mic' }).catch(() => {});
        });
    } catch {
      // Refus du micro : l'enregistrement continue sans son (alerte dans la barre)
      micDenied = true;
    }
  }
  hasVoice = !!mic;
  preview = document.createElement('video');
  preview.muted = true;
  preview.srcObject = tab;
  await preview.play();
  if (m.webcam) {
    try {
      const cam = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 320 } });
      tracks.push(...cam.getTracks());
      for (const t of cam.getVideoTracks())
        t.addEventListener('ended', () => {
          if (recorder)
            void browser.runtime.sendMessage({ type: 'fd:media-lost', kind: 'camera' }).catch(() => {});
        });
      // Image de la webcam pour la vignette de la barre (le flux est déjà ouvert)
      camView = document.createElement('video');
      camView.muted = true;
      camView.srcObject = cam;
      await camView.play().catch(() => {});
      camMime = pickCamMime((t) => MediaRecorder.isTypeSupported(t));
      camRecorder = new MediaRecorder(new MediaStream(cam.getVideoTracks()), {
        mimeType: camMime,
        videoBitsPerSecond: WEBCAM_BPS,
      });
      camRecorder.ondataavailable = (e) => {
        if (!e.data.size) return;
        camChunks.push(e.data);
        keepChunk(0, true, e.data);
      };
    } catch {
      // Webcam refusée ou absente : vidéo de l'onglet seule, et alerte dans la barre
      camDenied = true;
    }
  }
  micTracks = mic?.getAudioTracks() ?? [];
  // §2 : une seule piste Son (son de l'onglet + micro) ; le bouton Micro coupe toujours la piste du micro
  mix?.close();
  mix = mixAudio(m.tabAudio ? tab : null, mic);
  outStream = new MediaStream([...tab.getVideoTracks(), ...(mix.track ? [mix.track] : [])]);
  mime = pickMime((t) => MediaRecorder.isTypeSupported(t));
  // §4 : base selon la hauteur réelle de l'image de l'onglet
  const scale = import.meta.env.WXT_E2E === '1' ? (m.rateScale ?? 1) : 1;
  const set = tab.getVideoTracks()[0]?.getSettings() ?? {};
  plan = ratePlan(set.height ?? m.size?.h ?? null, scale);
  imgSize = { w: set.width ?? m.size?.w ?? 0, h: set.height ?? m.size?.h ?? 0 };
  img = { fps: Math.min(30, Math.round(set.frameRate ?? 30)), scale: 1, height: imgSize.h };
  imageSteps = [];
  imageStepsAt = [];
  measure = { bytes: 0, at: 0 };
  clockAcc = 0;
  clockSince = performance.now();
  // Même départ pour la vidéo et la webcam : la bulle suit la vidéo à la lecture
  startSegment(plan.tiers[0]!);
  camRecorder?.start(1000);
  rateTimer = setInterval(checkRate, RATE_CHECK_MS / scale);
  return { micDenied, camDenied };
}

/** État des autorisations ; API absente ou nom refusé : « à demander ». */
async function mediaStates(): Promise<MediaStates> {
  const q = async (name: string) => {
    try {
      return asPermState((await navigator.permissions.query({ name: name as PermissionName })).state);
    } catch {
      return asPermState(null);
    }
  };
  return { mic: await q('microphone'), camera: await q('camera') };
}

/** Vidéo finale : le morceau seul, ou les morceaux assemblés (départs en temps enregistré). */
async function finalVideo(): Promise<Blob> {
  const type = mime.split(';')[0];
  if (segments.length === 1) return new Blob(segments[0]!.chunks, { type });
  const parts = await Promise.all(
    segments.map(async (s) => new Uint8Array(await new Blob(s.chunks).arrayBuffer())),
  );
  const joined = joinWebm(
    parts,
    segments.map((s) => Math.round(s.startMs - segments[0]!.startMs)),
  );
  return new Blob([joined], { type });
}

async function stop(durationMs: number, blurredZones: number) {
  draftOn = false;
  clearInterval(rateTimer);
  await switching;
  const r = recorder;
  if (!r || !meta) return { ok: false };
  const cr = camRecorder;
  const done = new Promise<void>((res) => (r.onstop = () => res()));
  const camDone = cr ? new Promise<void>((res) => (cr.onstop = () => res())) : Promise.resolve();
  r.stop();
  if (cr && cr.state !== 'inactive') cr.stop();
  await Promise.all([done, camDone]);
  recorder = null;
  camRecorder = null;
  camView = null;
  tracks.forEach((t) => t.stop());
  const heard = !!mix?.tabHeard();
  mix?.close();
  mix = null;
  let blob: Blob;
  try {
    blob = await finalVideo();
  } catch {
    // Morceaux impossibles à assembler (ne devrait pas arriver : même flux, mêmes pistes) : aucune vidéo
    // tronquée en silence ; la revue montre son état « pas de vidéo »
    return { ok: false };
  }
  const segs = segments.length;
  const rates = segments.map((s) => s.bps);
  const steps = imageSteps;
  const stepsAt = imageStepsAt;
  segments = [];
  img = null;
  fakeImage = null;
  const webcam = camChunks.length ? new Blob(camChunks, { type: camMime.split(';')[0] }) : null;
  await videoStore.put({
    id: 'current',
    blob,
    mime,
    durationMs,
    marks,
    frames,
    hasVoice,
    // §2 : un onglet qui n'a jamais sonné n'apporte pas de son
    hasSound: hasVoice || heard,
    micDenied,
    blurredZones,
    // Une donnée jamais vue à l'écran n'a pas de ligne à la revue
    masks: [...masks.values()].filter((x) => x.frames.length),
    webcam,
    rates,
    imageSteps: steps,
    imageStepsAt: stepsAt,
    ...meta,
  });
  // La vidéo entière est rangée : les morceaux gardés au fil de l'eau ne servent plus
  await draftWork;
  await videoDraft.clear().catch(() => undefined);
  return { ok: true, bytes: blob.size + (webcam?.size ?? 0), segments: segs };
}

browser.runtime.onMessage.addListener((msg: unknown) => {
  const m = msg as Msg;
  if (m.type === 'fd:rec-start') return start(m).catch((e: Error) => ({ error: e.message }));
  if (m.type === 'fd:media-state') return mediaStates();
  if (m.type === 'fd:rec-cam-thumb') return Promise.resolve(camThumb());
  if (m.type === 'fd:rec-pause') {
    if (clockSince !== null) clockAcc += performance.now() - clockSince;
    clockSince = null;
    recorder?.pause();
    if (camRecorder?.state === 'recording') camRecorder.pause();
    return undefined;
  }
  if (m.type === 'fd:rec-mic') {
    for (const t of micTracks) t.enabled = m.on;
    // Réponse tout de suite (`true` seul annonce une réponse plus tard, jamais envoyée)
    return Promise.resolve(true);
  }
  if (m.type === 'fd:rec-tab-audio') {
    mix?.setTab(m.on);
    return Promise.resolve(true);
  }
  if (m.type === 'fd:rec-resume') {
    if (clockSince === null) clockSince = performance.now();
    recorder?.resume();
    if (camRecorder?.state === 'paused') camRecorder.resume();
    return undefined;
  }
  if (m.type === 'fd:rec-mark')
    return frame().then((b) => {
      marks.push({ t: m.t, label: m.label, manual: m.manual, zones: m.zones ?? [] });
      frames.push(b);
      return true;
    });
  if (m.type === 'fd:rec-track') {
    for (const x of m.metas) {
      if (masks.has(x.id) || masks.size >= MAX_MASKS) continue;
      masks.set(x.id, {
        id: x.id,
        type: x.type as VideoMask['type'],
        excerpt: x.excerpt.slice(0, 80),
        by: x.by as MaskOrigin,
        label: x.label?.slice(0, 80),
        live: m.live,
        // Proposée masquée : à la revue, « Démasquer » retire le masque d'une donnée non masquée en direct
        on: true,
        frames: [],
      });
    }
    for (const x of m.samples) {
      const k = masks.get(x.id);
      if (k) addFrame(k.frames, { t: x.t, rects: x.rects });
    }
    return Promise.resolve(true);
  }
  if (m.type === 'fd:rec-stop') return stop(m.durationMs, m.blurredZones);
  if (m.type === 'fd:rec-cancel') {
    clearInterval(rateTimer);
    // Abandon : rien n'est gardé
    draftOn = false;
    draftWork = draftWork.then(clearDraft).catch(() => undefined);
    segments = [];
    recorder?.stop();
    recorder = null;
    if (camRecorder && camRecorder.state !== 'inactive') camRecorder.stop();
    camRecorder = null;
    camView = null;
    tracks.forEach((t) => t.stop());
    mix?.close();
    mix = null;
    // La réponse attend la fin de l'effacement : le service ferme ce document juste après, et un effacement
    // coupé laisserait des morceaux que le popup prendrait pour une vidéo interrompue à reprendre
    return draftWork.then(() => true);
  }
  return undefined;
});
