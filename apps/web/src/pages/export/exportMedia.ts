import { AUDIO_RATE } from '@flowdsiml/exports/mp4';

/** L25-11 : vidéo d'une étape, prête à être lue image par image. */
export function loadVideo(url: string, signal: AbortSignal): Promise<HTMLVideoElement> {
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

/** Position exacte dans la vidéo (attend l'image). */
export function seekVideo(v: HTMLVideoElement, s: number): Promise<void> {
  const target = Math.min(Math.max(0, s), Math.max(0, (v.duration || s) - 0.001));
  if (Math.abs(v.currentTime - target) < 0.0005 && v.readyState >= 2) return Promise.resolve();
  return new Promise((resolve) => {
    v.addEventListener('seeked', () => resolve(), { once: true });
    v.currentTime = target;
  });
}

/** Son de la vidéo décodé (48 kHz) ; vide si le fichier n'a pas de son. */
export async function decodeSound(url: string, signal: AbortSignal): Promise<Float32Array[]> {
  const buf = await (await fetch(url, { signal })).arrayBuffer();
  const ctx = new OfflineAudioContext(2, 1, AUDIO_RATE);
  try {
    const a = await ctx.decodeAudioData(buf);
    return Array.from({ length: a.numberOfChannels }, (_, c) => a.getChannelData(c));
  } catch {
    return [];
  }
}

/** 00:04 (minutage de l'aperçu vidéo). */
export const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
