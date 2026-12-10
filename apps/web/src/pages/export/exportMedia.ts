import { AUDIO_RATE } from '@flowdsiml/exports/mp4';
import type { ExportStep } from '@flowdsiml/exports/model';
import { drawWebcamBubble } from '@flowdsiml/player-core';
import { fetchBitmap } from './exportData';

/** Lecture d'un fichier vidéo, prêt à être lu image par image. */
function openVideo(url: string, signal: AbortSignal): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous';
    v.muted = true;
    v.preload = 'auto';
    v.playsInline = true;
    const done = () => resolve(v);
    v.addEventListener('loadeddata', done, { once: true });
    v.addEventListener('error', () => reject(new Error('VIDEO_LOAD')), { once: true });
    signal.addEventListener('abort', () => reject(new DOMException('Export annulé', 'AbortError')), {
      once: true,
    });
    v.src = url;
  });
}

/** Position exacte dans un fichier vidéo (attend l'image). */
function seekEl(v: HTMLVideoElement, s: number): Promise<void> {
  const target = Math.min(Math.max(0, s), Math.max(0, (v.duration || s) - 0.001));
  if (Math.abs(v.currentTime - target) < 0.0005 && v.readyState >= 2) return Promise.resolve();
  return new Promise((resolve) => {
    v.addEventListener('seeked', () => resolve(), { once: true });
    v.currentTime = target;
  });
}

type WebcamLook = NonNullable<NonNullable<ExportStep['video']>['webcam']>;

/**
 * L25-11 : vidéo d'une étape, lue image par image. VIDEO-ZOOM-01 §1d : avec sa webcam à part, chaque image est
 * composée (bulle incrustée, même calcul que le lecteur) ; `frame` est l'image à dessiner.
 */
export interface ExportVideo {
  el: HTMLVideoElement;
  frame: CanvasImageSource;
  videoWidth: number;
  videoHeight: number;
  /** Webcam à part, son réglage et l'image composée ; absents sans webcam affichée (ou illisible). */
  cam: { el: HTMLVideoElement; look: WebcamLook; canvas: OffscreenCanvas } | null;
}

export async function loadVideo(
  video: NonNullable<ExportStep['video']>,
  signal: AbortSignal,
): Promise<ExportVideo> {
  const el = await openVideo(video.url, signal);
  const camEl = video.webcam ? await openVideo(video.webcam.url, signal).catch(() => null) : null;
  const cam =
    camEl && video.webcam
      ? {
          el: camEl,
          look: video.webcam,
          canvas: new OffscreenCanvas(el.videoWidth || 1280, el.videoHeight || 720),
        }
      : null;
  return { el, frame: cam?.canvas ?? el, videoWidth: el.videoWidth, videoHeight: el.videoHeight, cam };
}

/** Même instant dans la vidéo et dans la webcam, puis image composée. */
export async function seekVideo(v: ExportVideo, s: number): Promise<void> {
  await seekEl(v.el, s);
  if (!v.cam) return;
  await seekEl(v.cam.el, s);
  const { canvas, el, look } = v.cam;
  const g = canvas.getContext('2d')!;
  g.drawImage(v.el, 0, 0, canvas.width, canvas.height);
  drawWebcamBubble(g, el, el.videoWidth, el.videoHeight, canvas.width, canvas.height, look.size, look.pos);
}

/**
 * VIDEO-ZOOM-01 §1d : image fixe d'une étape pour le GIF. Capture : l'image (recadrée) ; vidéo : sa première image,
 * bulle webcam incrustée, contenue dans le cadre de l'étape sans déformation. Vidéo illisible : null (le GIF garde
 * alors la carte de titre).
 */
export async function stepStill(st: ExportStep, signal: AbortSignal): Promise<ImageBitmap | null> {
  if (st.imageUrl) return fetchBitmap(st.imageUrl, signal, st.crop);
  if (!st.video) return null;
  try {
    const v = await loadVideo(st.video, signal);
    await seekVideo(v, 0.05);
    const c = new OffscreenCanvas(st.width, st.height);
    const g = c.getContext('2d')!;
    g.fillStyle = '#F1F3F6';
    g.fillRect(0, 0, c.width, c.height);
    const k = Math.min(c.width / (v.videoWidth || 1), c.height / (v.videoHeight || 1));
    const w = Math.round((v.videoWidth || c.width) * k);
    const h = Math.round((v.videoHeight || c.height) * k);
    g.drawImage(v.frame, (c.width - w) / 2, (c.height - h) / 2, w, h);
    return await createImageBitmap(c);
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    return null;
  }
}

/** Un essai : le fichier relu puis décodé (48 kHz) ; null s'il n'a pas pu être lu ou décodé. */
async function decodeOnce(url: string, signal: AbortSignal): Promise<Float32Array[] | null> {
  try {
    const buf = await (await fetch(url, { signal })).arrayBuffer();
    const a = await new OfflineAudioContext(2, 1, AUDIO_RATE).decodeAudioData(buf);
    return Array.from({ length: a.numberOfChannels }, (_, c) => a.getChannelData(c));
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    return null;
  }
}

/**
 * Son de la vidéo décodé (48 kHz), avec un nouvel essai si la lecture ou le décodage échoue (nuit du 09/12 : une
 * vidéo sortie muette une fois, sans message). `expected` : l'étape doit avoir du son. S'il reste illisible après
 * le nouvel essai, `unreadable` le dit et l'export le signale ; sans son attendu, l'échec veut dire « pas de son ».
 */
export async function decodeSound(
  url: string,
  signal: AbortSignal,
  expected = false,
): Promise<{ channels: Float32Array[]; unreadable: boolean }> {
  const channels = (await decodeOnce(url, signal)) ?? (await decodeOnce(url, signal));
  return { channels: channels ?? [], unreadable: channels === null && expected };
}

/** 00:04 (minutage de l'aperçu vidéo). */
export const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
