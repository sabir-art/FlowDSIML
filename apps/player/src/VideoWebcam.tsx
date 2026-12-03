import { useEffect, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { syncWebcam, webcamBubble, type WebcamPos, type WebcamSize } from '@flowdsiml/player-core';

/**
 * VIDEO-ZOOM-01 §1 : bulle webcam par-dessus la vidéo de l'étape, calée sur sa lecture. Taille et place suivent la
 * vidéo affichée (le cadre parent, au rapport de la vidéo).
 */
export function VideoWebcam({
  video,
  url,
  pos,
  size,
}: {
  video: RefObject<HTMLVideoElement>;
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
      class="p-cam"
      data-pos={pos}
      data-size={size}
      aria-hidden="true"
      style={
        b
          ? { width: `${b.d}px`, height: `${b.d}px`, left: `${b.left}px`, top: `${b.top}px` }
          : { visibility: 'hidden' }
      }
    >
      <video ref={cam} src={url} muted playsInline preload="auto" />
    </div>
  );
}
