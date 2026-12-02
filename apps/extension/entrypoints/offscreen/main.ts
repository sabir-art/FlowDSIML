import { browser } from 'wxt/browser';
import { AUDIO_BPS, VIDEO_BPS, pickMime, type Mark, type Zone } from '@/lib/video';
import { MAX_MASKS, addFrame, type MaskOrigin, type MaskRect, type VideoMask } from '@/lib/videoMasks';
import { videoStore, type PendingVideo } from '@/lib/videoStore';
import { asPermState, type MediaStates } from '@/lib/mediaAccess';
import { mixAudio, type AudioMix } from '@/lib/audioMix';
import type { Size } from '@/lib/captureSize';

/**
 * F7 : document hors écran (MV3) qui enregistre l'onglet. Flux de l'onglet (tabCapture), micro et
 * webcam facultatifs ; la webcam est incrustée en pastille ronde de 120 px en bas à droite (canvas).
 * VIDEO-ZOOM-01 §2 : son de l'onglet (activé par défaut) et micro mixés en une seule piste Son.
 * Seul l'onglet est filmé, jamais l'écran entier. Débit plafonné (600 kb/s au total).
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
  | { type: 'fd:media-state' };

let recorder: MediaRecorder | null = null;
let chunks: Blob[] = [];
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
/** P0 : minuterie du montage onglet + webcam (requestAnimationFrame ne tourne pas hors écran). */
let camTimer: ReturnType<typeof setInterval> | null = null;
/** Montage arrêté : à la fin, à l'annulation, ou avant un nouvel enregistrement. */
const stopCompose = () => {
  if (camTimer !== null) clearInterval(camTimer);
  camTimer = null;
};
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
function fakeTabStream(audio: boolean, size?: Size | null): MediaStream {
  const c = document.createElement('canvas');
  c.width = size?.w ?? 1280;
  c.height = size?.h ?? 720;
  const g = c.getContext('2d')!;
  let n = 0;
  const draw = () => {
    g.fillStyle = '#f6f3ee';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#a3195b';
    g.fillRect((n * 8) % c.width, 320, 120, 80);
    g.fillStyle = '#17324d';
    g.font = '32px sans-serif';
    g.fillText(`Faux flux d'onglet · image ${n++}`, 40, 80);
  };
  draw();
  setInterval(draw, 100);
  const s = c.captureStream(10);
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

async function start(m: Start) {
  chunks = [];
  marks = [];
  masks = new Map();
  frames = [];
  meta = m.meta;
  // Remis à zéro à chaque enregistrement (un refus passé ne vaut pas pour le suivant)
  micDenied = false;
  camDenied = false;
  const tab =
    import.meta.env.WXT_E2E === '1' && m.streamId === FAKE_STREAM
      ? fakeTabStream(!!m.tabAudio, m.size)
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
  let video: MediaStream = tab;
  if (m.webcam) {
    try {
      const cam = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 320 } });
      tracks.push(...cam.getTracks());
      for (const t of cam.getVideoTracks())
        t.addEventListener('ended', () => {
          if (recorder)
            void browser.runtime.sendMessage({ type: 'fd:media-lost', kind: 'camera' }).catch(() => {});
        });
      const camEl = document.createElement('video');
      camEl.muted = true;
      camEl.srcObject = cam;
      await camEl.play();
      const c = document.createElement('canvas');
      c.width = preview.videoWidth || 1280;
      c.height = preview.videoHeight || 720;
      const g = c.getContext('2d')!;
      const draw = () => {
        g.drawImage(preview!, 0, 0, c.width, c.height);
        const r = 60;
        const cx = c.width - r - 24;
        const cy = c.height - r - 24;
        g.save();
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.clip();
        g.drawImage(camEl, cx - r, cy - r, r * 2, r * 2);
        g.restore();
      };
      // Un document hors écran n'est jamais affiché : requestAnimationFrame n'y tourne pas, la vidéo
      // restait vide. Minuterie à 15 images par seconde, et une première image avant le démarrage
      stopCompose();
      video = c.captureStream(15);
      draw();
      camTimer = setInterval(draw, 1000 / 15);
    } catch {
      // Webcam refusée ou absente : vidéo de l'onglet seule, et alerte dans la barre
      camDenied = true;
    }
  }
  micTracks = mic?.getAudioTracks() ?? [];
  // §2 : une seule piste Son (son de l'onglet + micro) ; le bouton Micro coupe toujours la piste du micro
  mix?.close();
  mix = mixAudio(m.tabAudio ? tab : null, mic);
  const out = new MediaStream([...video.getVideoTracks(), ...(mix.track ? [mix.track] : [])]);
  mime = pickMime((t) => MediaRecorder.isTypeSupported(t));
  recorder = new MediaRecorder(out, {
    mimeType: mime,
    videoBitsPerSecond: VIDEO_BPS,
    audioBitsPerSecond: AUDIO_BPS,
  });
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.start(1000);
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

async function stop(durationMs: number, blurredZones: number) {
  const r = recorder;
  if (!r || !meta) return { ok: false };
  const done = new Promise<void>((res) => (r.onstop = () => res()));
  r.stop();
  await done;
  recorder = null;
  stopCompose();
  tracks.forEach((t) => t.stop());
  const heard = !!mix?.tabHeard();
  mix?.close();
  mix = null;
  const blob = new Blob(chunks, { type: mime.split(';')[0] });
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
    ...meta,
  });
  return { ok: true, bytes: blob.size };
}

browser.runtime.onMessage.addListener((msg: unknown) => {
  const m = msg as Msg;
  if (m.type === 'fd:rec-start') return start(m).catch((e: Error) => ({ error: e.message }));
  if (m.type === 'fd:media-state') return mediaStates();
  if (m.type === 'fd:rec-pause') return void recorder?.pause();
  if (m.type === 'fd:rec-mic') {
    for (const t of micTracks) t.enabled = m.on;
    // Réponse tout de suite (`true` seul annonce une réponse plus tard, jamais envoyée)
    return Promise.resolve(true);
  }
  if (m.type === 'fd:rec-tab-audio') {
    mix?.setTab(m.on);
    return Promise.resolve(true);
  }
  if (m.type === 'fd:rec-resume') return void recorder?.resume();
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
    recorder?.stop();
    recorder = null;
    stopCompose();
    tracks.forEach((t) => t.stop());
    mix?.close();
    mix = null;
    return Promise.resolve(true);
  }
  return undefined;
});
