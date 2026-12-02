import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mmss } from './videoModel';
import { BAR_GAP, BAR_WIDTH, barCount, resample } from './waveform';
import type { Waveform } from './useWaveform';

const HEIGHT = 40;
const PAD = 6;

/**
 * VIDEO-ZOOM-01 §3 : ligne Son de la frise. Forme d'onde (barres de 2 px, écart de 1 px), partie jouée en couleur
 * principale ; « Aucun son enregistré » quand la vidéo n'a pas de son. Un clic place la tête de lecture.
 */
export function SoundLane({
  wave,
  dur,
  now,
  muted,
  onSeek,
}: {
  wave: Waveform;
  dur: number;
  now: number;
  /** §2 : son coupé dans l'éditeur : onde à 40 % d'opacité et mention « Muet ». */
  muted: boolean;
  onSeek: (ms: number) => void;
}) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  if (wave.state !== 'ready')
    return (
      <div ref={box} className="vd-lane vd-wave is-empty">
        <span className="vd-empty">
          {wave.state === 'loading' ? t('editor.video.soundLoading') : t('editor.video.noSound')}
        </span>
      </div>
    );

  const bars = resample(wave.peaks, barCount(width));
  const played = dur > 0 ? (Math.max(0, Math.min(dur, now)) / dur) * width : 0;
  const step = BAR_WIDTH + BAR_GAP;
  const inner = HEIGHT - PAD * 2;
  return (
    <div
      ref={box}
      className={`vd-lane vd-wave${muted ? ' is-muted' : ''}`}
      role="img"
      aria-label={t(muted ? 'editor.video.soundSummaryMuted' : 'editor.video.soundSummary', {
        total: mmss(dur),
      })}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        onSeek(((e.clientX - r.left) / r.width) * dur);
      }}
    >
      <svg width={width} height={HEIGHT} aria-hidden="true" focusable="false">
        {bars.map((p, i) => {
          const h = Math.max(2, Math.round(p * inner));
          return (
            <rect
              key={i}
              className={i * step < played ? 'is-played' : undefined}
              x={i * step}
              y={(HEIGHT - h) / 2}
              width={BAR_WIDTH}
              height={h}
              rx={1}
            />
          );
        })}
      </svg>
      {muted && (
        <span className="vd-muted" aria-hidden="true">
          {t('editor.video.muted')}
        </span>
      )}
    </div>
  );
}
