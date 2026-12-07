/**
 * VIDEO-ZOOM-01 §1 : bulle webcam, composée par-dessus la vidéo (lecteur et canevas de l'éditeur). Cercle dont le
 * diamètre est un pourcentage du petit côté de la vidéo affichée (Petite 16 %, Moyenne 22 %, Grande 30 %), 56 px au
 * moins à l'écran ; dans un coin, à 3 % du petit côté du bord (16 px au moins).
 */
export type WebcamPos = 'tl' | 'tr' | 'bl' | 'br';
export type WebcamSize = 's' | 'm' | 'l';

export const WEBCAM_SIZES: Record<WebcamSize, number> = { s: 0.16, m: 0.22, l: 0.3 };
/** Diamètre minimal à l'écran (px). */
export const WEBCAM_MIN = 56;
/** Marge au bord : 3 % du petit côté, 16 px au moins. */
export const WEBCAM_MARGIN = 0.03;
export const WEBCAM_MARGIN_MIN = 16;

export interface WebcamBox {
  /** Diamètre (px). */
  d: number;
  left: number;
  top: number;
}

/** Place de la bulle dans une vidéo affichée de w × h px. */
export function webcamBubble(w: number, h: number, size: WebcamSize = 'm', pos: WebcamPos = 'br'): WebcamBox {
  const short = Math.max(0, Math.min(w, h));
  const d = Math.max(WEBCAM_MIN, (WEBCAM_SIZES[size] ?? WEBCAM_SIZES.m) * short);
  const m = Math.max(WEBCAM_MARGIN_MIN, WEBCAM_MARGIN * short);
  const left = pos === 'tl' || pos === 'bl' ? m : w - m - d;
  const top = pos === 'tl' || pos === 'tr' ? m : h - m - d;
  return { d, left, top };
}

/**
 * Écart toléré entre la vidéo et la webcam avant de recaler la webcam (s) : au-delà, la bulle saute à l'instant de
 * la vidéo ; en dessous, on la laisse jouer (un recalage constant la ferait saccader).
 */
export const WEBCAM_DRIFT = 0.15;

/**
 * Cale la webcam sur la vidéo : lecture, pause, déplacement, vitesse ; recalage au-delà de WEBCAM_DRIFT. La webcam
 * n'a pas de son. Rend la fonction qui détache les écouteurs.
 */
export function syncWebcam(main: HTMLVideoElement, cam: HTMLVideoElement): () => void {
  cam.muted = true;
  const align = () => {
    if (Math.abs(cam.currentTime - main.currentTime) > WEBCAM_DRIFT) cam.currentTime = main.currentTime;
  };
  const play = () => {
    align();
    if (cam.paused) void cam.play().catch(() => {});
  };
  const pause = () => {
    cam.pause();
    align();
  };
  const rate = () => {
    cam.playbackRate = main.playbackRate;
  };
  const on: Array<[string, () => void]> = [
    ['play', play],
    ['playing', play],
    ['pause', pause],
    ['waiting', pause],
    ['ended', pause],
    ['seeked', align],
    ['timeupdate', align],
    ['ratechange', rate],
  ];
  for (const [e, f] of on) main.addEventListener(e, f);
  rate();
  if (main.paused) pause();
  else play();
  return () => {
    for (const [e, f] of on) main.removeEventListener(e, f);
  };
}

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/**
 * VIDEO-ZOOM-01 §1d : bulle incrustée dans une image d'export (w × h, pixels de la vidéo). Même calcul que la bulle
 * composée (webcamBubble) ; contour blanc à 90 % et ombre de la spec, proportionnés à la bulle (3 px et 4/16 px
 * pour une bulle de 150 px, jamais moins de 3 px de contour). Image de la webcam recadrée au centre (cover).
 */
export function drawWebcamBubble(
  ctx: Ctx2D,
  cam: CanvasImageSource,
  camW: number,
  camH: number,
  w: number,
  h: number,
  size: WebcamSize = 'm',
  pos: WebcamPos = 'br',
): WebcamBox {
  const b = webcamBubble(w, h, size, pos);
  const r = b.d / 2;
  const cx = b.left + r;
  const cy = b.top + r;
  const k = b.d / 150;
  const line = Math.max(3, Math.round(3 * k));
  ctx.save();
  // Ombre : 0 4px 16px rgb(0 0 0 / 0.25)
  ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
  ctx.shadowBlur = 16 * k;
  ctx.shadowOffsetY = 4 * k;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#000';
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const side = Math.min(camW, camH);
  if (side > 0) ctx.drawImage(cam, (camW - side) / 2, (camH - side) / 2, side, side, b.left, b.top, b.d, b.d);
  ctx.restore();
  // Contour à l'intérieur du cercle (comme la bordure de .p-cam)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - line / 2, 0, Math.PI * 2);
  ctx.lineWidth = line;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.stroke();
  ctx.restore();
  return b;
}
