import { COVER_VEIL, blockSize } from './burn';
import { AUDIO_BPS, type RecorderOptions, keyframeOption, pickMime } from './video';
import { knownDurationBps } from './videoRate';
import { maskBox, rectsAt, type MaskRect, type VideoMask } from './videoMasks';

/**
 * EXT-02 §4 : incrustation des masques dans la vidéo, à l'envoi. La vidéo brute est rejouée dans un
 * canvas, chaque image reçoit ses masques, et le tout est réenregistré (WebM ; VIDEO-ZOOM-01 §4 : débit de la
 * règle à durée connue, la base tant qu'elle tient sous 50 Mo, sinon budget / durée − son). Cela prend à
 * peu près la durée de la vidéo, onglet visible (cachée, la préparation attend). Rien ne part avant la
 * fin : la vidéo envoyée porte ses masques.
 */

/**
 * Couvre une zone de l'image déjà dessinée dans `ctx` : fond gris opaque, mosaïque de pavés nets proportionnels à
 * la zone (comme les captures d'écran, lib/burn.ts), puis voile gris neutre (aucune couleur de marque). Le fond
 * opaque vient en premier : la zone est couverte en entier, quoi qu'il arrive au dessin des pavés. Les pavés
 * suivent la taille de la zone : un grand texte n'y reste pas plus lisible qu'un petit (contrôlé par
 * e2e/masque-trace.e2e.cjs et e2e/masque-lisibilite.e2e.cjs).
 */
export function coverRect(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  r: MaskRect,
  width: number,
  height: number,
) {
  const b = maskBox(r, width, height);
  if (!b.w || !b.h) return;
  const size = blockSize(b.w, b.h);
  const sw = Math.max(1, Math.round(b.w / size));
  const sh = Math.max(1, Math.round(b.h / size));
  const small = new OffscreenCanvas(sw, sh);
  const sctx = small.getContext('2d');
  if (!sctx) return;
  // Chaque pavé prend la moyenne de sa part de l'image, et non la couleur de quelques points
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(ctx.canvas, b.x, b.y, b.w, b.h, 0, 0, sw, sh);
  ctx.save();
  ctx.beginPath();
  ctx.rect(b.x, b.y, b.w, b.h);
  ctx.clip();
  ctx.fillStyle = 'rgb(143,143,143)';
  ctx.fillRect(b.x, b.y, b.w, b.h);
  // Pavés nets, sans flou pour les adoucir : mesuré, ce flou redonnait la forme d'un très grand texte
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, sw, sh, b.x, b.y, b.w, b.h);
  ctx.fillStyle = COVER_VEIL;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.restore();
}

/** Dessine l'image courante et ses masques (instant t en ms). */
export function drawMasked(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  masks: VideoMask[],
  t: number,
  width: number,
  height: number,
) {
  ctx.drawImage(video, 0, 0, width, height);
  for (const m of masks) for (const r of rectsAt(m, t)) coverRect(ctx, r, width, height);
}

/** Graphe audio démarré (état « running »), ou null s'il ne démarre pas en `waitMs`. */
export async function startAudio(waitMs = 1000): Promise<AudioContext | null> {
  let ctx: AudioContext;
  try {
    ctx = new AudioContext();
  } catch {
    return null;
  }
  if (ctx.state !== 'running')
    await Promise.race([ctx.resume().catch(() => undefined), new Promise((r) => setTimeout(r, waitMs))]);
  if (ctx.state === 'running') return ctx;
  void ctx.close().catch(() => undefined);
  return null;
}

export async function burnVideo(
  blob: Blob,
  masks: VideoMask[],
  durationMs: number,
  onProgress: (ratio: number) => void,
): Promise<Blob> {
  const video = document.createElement('video');
  video.playsInline = true;
  video.src = URL.createObjectURL(blob);
  try {
    await new Promise<void>((resolve, reject) => {
      video.addEventListener('loadeddata', () => resolve(), { once: true });
      video.addEventListener('error', () => reject(new Error('VIDEO_UNREADABLE')), { once: true });
    });
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponible');
    drawMasked(ctx, video, masks, 0, width, height);
    const tracks = [...canvas.captureStream(30).getVideoTracks()];
    // Le son passe par un graphe audio non relié aux haut-parleurs : rien n'est joué pendant la préparation.
    // Sans geste de la personne, le navigateur crée ce graphe « suspendu » : la vidéo branchée dessus ne joue
    // pas, la gravure ne finit jamais et le son est muet. On le démarre AVANT d'y brancher la vidéo ; s'il ne
    // démarre pas, la vidéo est gravée sans son plutôt que de bloquer la préparation.
    const audio = await startAudio();
    if (audio) {
      const dest = audio.createMediaStreamDestination();
      audio.createMediaElementSource(video).connect(dest);
      tracks.push(...dest.stream.getAudioTracks());
    } else {
      video.muted = true;
    }
    const mime = pickMime((t) => MediaRecorder.isTypeSupported(t));
    const options: RecorderOptions = {
      mimeType: mime,
      videoBitsPerSecond: knownDurationBps(durationMs, height),
      audioBitsPerSecond: AUDIO_BPS,
      ...keyframeOption(),
    };
    const recorder = new MediaRecorder(new MediaStream(tracks), options);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));
    let done = false;
    const frame = () => {
      if (done) return;
      const t = video.currentTime * 1000;
      drawMasked(ctx, video, masks, t, width, height);
      onProgress(Math.min(0.99, durationMs > 0 ? t / durationMs : 0));
      schedule();
    };
    // Image par image quand le navigateur le permet (pas de retard entre l'image et son masque)
    const schedule = () =>
      'requestVideoFrameCallback' in video
        ? (video as HTMLVideoElement).requestVideoFrameCallback(frame)
        : requestAnimationFrame(frame);
    const ended = new Promise<void>((resolve, reject) => {
      video.addEventListener('ended', () => resolve(), { once: true });
      video.addEventListener('error', () => reject(new Error('VIDEO_UNREADABLE')), { once: true });
    });
    // Un onglet caché est ralenti par le navigateur : la préparation se met en pause, puis reprend
    const onVisibility = () => {
      if (done) return;
      if (document.hidden) {
        video.pause();
        if (recorder.state === 'recording') recorder.pause();
      } else {
        if (recorder.state === 'paused') recorder.resume();
        void video.play().catch(() => undefined);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    recorder.start(1000);
    schedule();
    try {
      if (document.hidden) onVisibility();
      else await video.play();
      await ended;
    } finally {
      document.removeEventListener('visibilitychange', onVisibility);
    }
    done = true;
    drawMasked(ctx, video, masks, durationMs, width, height);
    recorder.stop();
    await stopped;
    tracks.forEach((t) => t.stop());
    void audio?.close();
    onProgress(1);
    return new Blob(chunks, { type: mime.split(';')[0] });
  } finally {
    URL.revokeObjectURL(video.src);
  }
}
