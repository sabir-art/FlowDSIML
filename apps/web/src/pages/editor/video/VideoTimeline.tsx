import type { KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Pause, Play, Scissors, Target } from 'lucide-react';
import { MAX_PAUSES, mmss, setVideoEdit, type VideoConfig, type useVideoEdit } from './videoModel';

/**
 * F7 (L21-03) : carte Montage de l'étape vidéo, sous le canevas. Lire, temps, « Couper ici » C,
 * « Ajouter une pause-étape » P, pistes vidéo et sous-titres, échelle de temps.
 */
export function VideoTimeline({
  v,
  dur,
  cuts,
  after,
  ed,
  hasVideo,
  readOnly,
  notice,
  onPlay,
  onCut,
  onAddPause,
  onSeek,
  onKey,
}: {
  v: VideoConfig;
  dur: number;
  cuts: Array<{ from: number; to: number }>;
  after: number;
  ed: ReturnType<typeof useVideoEdit>;
  hasVideo: boolean;
  readOnly: boolean;
  notice: string;
  onPlay: () => void;
  onCut: () => void;
  onAddPause: () => void;
  onSeek: (ms: number) => void;
  onKey: (e: KeyboardEvent) => void;
}) {
  const { t } = useTranslation();
  const pct = (ms: number) => `${(Math.max(0, Math.min(dur, ms)) / Math.max(1, dur)) * 100}%`;
  // Segments conservés (entre les coupes), titrés par la pause qui y tombe
  const segs: Array<{ from: number; to: number }> = [];
  let at = 0;
  for (const c of cuts) {
    if (c.from > at) segs.push({ from: at, to: c.from });
    at = c.to;
  }
  if (at < dur) segs.push({ from: at, to: dur });
  const ticks = Array.from({ length: 5 }, (_, i) => (dur * i) / 4);

  return (
    <div className="vd-tl card" aria-label={t('editor.video.montage')}>
      <div className="vd-bar">
        <button type="button" className="btn btn-secondary btn-sm" onClick={onPlay} disabled={!hasVideo}>
          {ed.playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          {ed.playing ? t('editor.video.pause') : t('editor.video.play')}
        </button>
        <span className="vd-time">
          {t('editor.video.time', { now: mmss(ed.t), total: mmss(dur), after: mmss(after) })}
        </span>
        <span className="grow" />
        {!readOnly && (
          <>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onCut}
              aria-pressed={ed.cutStart !== null}
            >
              <Scissors aria-hidden="true" />
              {ed.cutStart !== null ? t('editor.video.cutEnd') : t('editor.video.cut')}{' '}
              <span className="kbd">C</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onAddPause}
              disabled={v.pauses.length >= MAX_PAUSES}
            >
              <Target aria-hidden="true" />
              {t('editor.video.addPause')} <span className="kbd">P</span>
            </button>
          </>
        )}
      </div>
      <div
        className="vd-tracks"
        tabIndex={0}
        role="group"
        aria-label={t('editor.video.tracksLabel')}
        aria-describedby="vd-keys"
        onKeyDown={onKey}
      >
        <div
          className="vd-track"
          role="img"
          aria-label={t('editor.video.trackSummary', {
            total: mmss(dur),
            segs: segs.length,
            cuts: cuts.length
              ? cuts.map((c) => `${mmss(c.from)}–${mmss(c.to)}`).join(', ')
              : t('editor.video.none'),
            pauses: v.pauses.length ? v.pauses.map((p) => mmss(p.t)).join(', ') : t('editor.video.none'),
          })}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            onSeek(((e.clientX - r.left) / r.width) * dur);
          }}
        >
          {segs.map((s, i) => {
            const inSeg = v.pauses.find((p) => p.t >= s.from && p.t < s.to);
            return (
              <span
                key={i}
                className="vd-seg"
                style={{ left: pct(s.from), width: `calc(${pct(s.to)} - ${pct(s.from)})` }}
              >
                {inSeg?.title}
              </span>
            );
          })}
          {cuts.map((c, i) => (
            <span
              key={`c${i}`}
              className="vd-cut"
              style={{ left: pct(c.from), width: `calc(${pct(c.to)} - ${pct(c.from)})` }}
            />
          ))}
          {ed.cutStart !== null && <span className="vd-cutmark" style={{ left: pct(ed.cutStart) }} />}
          {v.pauses.map((p, i) => (
            <button
              key={p.id}
              type="button"
              tabIndex={-1}
              // L21-03 : une pause placée dans une coupe est ignorée à la lecture (contour warning)
              className={`vd-pin${p.id === ed.pause ? ' sel' : ''}${(v.cuts ?? []).some((c) => p.t >= c.from && p.t < c.to) ? ' in-cut' : ''}`}
              style={{ left: pct(p.t) }}
              aria-hidden="true"
              onClick={(e) => {
                e.stopPropagation();
                setVideoEdit({ pause: p.id });
                onSeek(p.t);
              }}
            >
              {i + 1}
            </button>
          ))}
          <span className="vd-head" style={{ left: pct(ed.t) }} />
        </div>
        <div
          className="vd-subtrack"
          role="img"
          aria-label={t('editor.video.subSummary', { count: v.captions.length })}
        >
          {v.captions.map((c, i) => (
            <span
              key={i}
              className="vd-subblock"
              style={{ left: pct(c.from), width: `calc(${pct(c.to)} - ${pct(c.from)})` }}
            >
              {c.text}
            </span>
          ))}
        </div>
        <div className="vd-scale" aria-hidden="true">
          {ticks.map((x, i) => (
            <span key={i}>{mmss(x)}</span>
          ))}
        </div>
      </div>
      <p className="help" id="vd-keys">
        {t('editor.video.keys')}
      </p>
      <span className="sr-only" role="status">
        {notice}
      </span>
    </div>
  );
}
