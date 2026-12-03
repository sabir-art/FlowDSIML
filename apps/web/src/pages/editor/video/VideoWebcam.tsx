import { useEffect, useRef, useState, type RefObject } from 'react';
import { syncWebcam, webcamBubble, type WebcamPos, type WebcamSize } from '@flowdsiml/player-core';

/**
 * VIDEO-ZOOM-01 §1 : bulle webcam sur le canevas de l'éditeur, comme dans le lecteur (player-core : calcul, calage
 * et style .p-cam). Taille et place suivent la vidéo affichée (le cadre parent, au rapport de la vidéo).
 */
export function VideoWebcam({
  video,
  url,
  pos,
  size,
}: {
  video: RefObject<HTMLVideoElement | null>;
  url: string;
  pos: WebcamPos;
  size: WebcamSize;
}) {
  const root = useRef<HTMLDivElement>(null);
  const cam = useRef<HTMLVideoElement>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const stage = root.current?.parentElement;
    if (!stage) return;
    const measure = () => setBox({ w: stage.clientWidth, h: stage.clientHeight });
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    measure();
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!video.current || !cam.current) return;
    return syncWebcam(video.current, cam.current);
  }, [video, url]);
  const b = box && box.w && box.h ? webcamBubble(box.w, box.h, size, pos) : null;
  return (
    <div
      ref={root}
      className="p-cam"
      data-pos={pos}
      data-size={size}
      aria-hidden="true"
      style={b ? { width: b.d, height: b.d, left: b.left, top: b.top } : { visibility: 'hidden' }}
    >
      <video ref={cam} src={url} crossOrigin="anonymous" muted playsInline preload="auto" />
    </div>
  );
}
