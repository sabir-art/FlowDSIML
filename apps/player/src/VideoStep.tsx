import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Step } from '@flowdsiml/manifest';
import { Captions, Maximize, Pause, Play, RotateCw, Volume2, VolumeX, VideoOff } from 'lucide-preact';
import { fmt, type Dict } from './i18n';
import { Slider } from './Slider';
import { useMedia } from './useMedia';
import { VideoWebcam } from './VideoWebcam';
import {
  captionAt,
  clock,
  editedDuration,
  normalizeCuts,
  skipCut,
  toEdited,
  toSource,
} from '@flowdsiml/core';

const ICON = { size: 18, strokeWidth: 2, 'aria-hidden': true } as const;

/**
 * F7 (L21-04) : étape vidéo. Contrôles habillés (lecture, temps, barre de position avec les
 * pauses-étapes, sous-titres, plein écran), coupes sautées, arrêt et bulle à chaque pause, départ
 * sans son avec « Activer le son », sous-titres activés par défaut s'il y a une voix.
 */
/** VIDEO-ZOOM-01 §4 : largeur de la vidéo à sa hauteur limite (--p-video-h, voir player.css). */
const videoW = (ratio: number) => `calc(var(--p-video-h) * ${ratio})`;

export function VideoStep({
  step,
  t,
  sub,
  nextLabel,
  onNext,
  onPause,
}: {
  step: Step;
  t: Dict;
  sub: (s: string) => string;
  nextLabel: string;
  onNext: () => void;
  /** Pause-étape affichée (statistiques). */
  onPause?: (n: number) => void;
}) {
  const v = step.video!;
  const vt = t.video as unknown as Record<string, string>;
  const ref = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const cuts = useMemo(() => normalizeCuts(v.cuts, v.durationMs), [v]);
  // Pauses hors des coupes, dans l'ordre
  const pauses = useMemo(
    () => v.pauses.filter((p) => skipCut(p.t, cuts) === null).sort((a, b) => a.t - b.t),
    [v, cuts],
  );
  const total = editedDuration(cuts, v.durationMs);
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(v.autoplayMuted);
  const [cc, setCc] = useState(v.captionsDefault || v.hasVoice);
  // VIDEO-ZOOM-01 §2 : la vidéo a une piste son (son de l'onglet ou micro), pas seulement une voix
  const sound = v.hasSound || v.hasVoice;
  const [paused, setPaused] = useState<number | null>(null);
  const [ended, setEnded] = useState(false);
  // L36 : vidéo absente (supprimée, réseau coupé) : message, nouvel essai, et l'étape suivante reste accessible
  const [failed, setFailed] = useState(false);
  // VIDEO-ZOOM-01 §4 : le cadre prend le rapport réel de la vidéo, sans bande (largeur réduite si la hauteur manque)
  const [ratio, setRatio] = useState<number | null>(null);
  const shown = useRef(new Set<string>());
  const reload = () => {
    setFailed(false);
    ref.current?.load();
  };
  const narrow = useMedia('(max-width: 767px)');
  /** Hauteur de la feuille basse : la vidéo prend ce qui reste au-dessus. */
  const [below, setBelow] = useState(0);
  useLayoutEffect(() => {
    const el = bubble.current;
    if (!narrow || paused === null || !el) return;
    const ro = new ResizeObserver(() => setBelow(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [narrow, paused]);
  useEffect(() => {
    if (!failed) return;
    addEventListener('online', reload);
    return () => removeEventListener('online', reload);
  }, [failed]);

  useEffect(() => {
    if (paused !== null) bubble.current?.focus();
  }, [paused]);

  function onTime() {
    const el = ref.current;
    if (!el) return;
    const ms = el.currentTime * 1000;
    const jump = skipCut(ms, cuts);
    if (jump !== null) {
      el.currentTime = jump / 1000;
      return;
    }
    // Pause-étape franchie : arrêt et bulle (une fois par passage)
    const i = pauses.findIndex((p) => !shown.current.has(p.id) && ms >= p.t && ms - p.t < 1500);
    if (i >= 0) {
      shown.current.add(pauses[i]!.id);
      el.pause();
      el.currentTime = pauses[i]!.t / 1000;
      setPaused(i);
      onPause?.(i + 1);
    }
    setNow(ms);
  }

  function play() {
    const el = ref.current;
    if (!el) return;
    setPaused(null);
    if (ended) {
      shown.current.clear();
      el.currentTime = 0;
      setEnded(false);
    }
    void el.play().catch(() => setPlaying(false));
  }
  function seek(edited: number) {
    const el = ref.current;
    if (!el) return;
    const src = toSource(Math.max(0, Math.min(total, edited)), cuts);
    // Les pauses déjà dépassées ne se rejouent pas ; celles d'après, oui
    shown.current = new Set(pauses.filter((p) => p.t < src).map((p) => p.id));
    el.currentTime = src / 1000;
    setNow(src);
    setPaused(null);
  }
  function fullscreen() {
    const el = box.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.().catch(() => undefined);
  }
  function onKey(e: KeyboardEvent) {
    const tag = (e.target as HTMLElement).tagName;
    if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'INPUT') {
      e.preventDefault();
      e.stopPropagation();
      if (playing) ref.current?.pause();
      else play();
    } else if ((e.key === 'c' || e.key === 'C') && tag !== 'INPUT') {
      e.stopPropagation();
      setCc((x) => !x);
    }
  }

  const edited = toEdited(now, cuts);
  const caption = cc ? captionAt(now, v.captions) : null;
  const p = paused !== null ? pauses[paused] : null;
  /** VT-07 : sur la vidéo ; sur téléphone, sous elle, en feuille basse. */
  const card = p && (
    <div
      class={`p-video__bubble${narrow ? ' is-below' : ''}`}
      role="dialog"
      aria-labelledby={`pv-b-${p.id}`}
      tabIndex={-1}
      ref={bubble}
    >
      <span class="p-video__count">{fmt(vt, 'pauseOf', { n: (paused ?? 0) + 1, total: pauses.length })}</span>
      {p.title && <h2 id={`pv-b-${p.id}`}>{sub(p.title)}</h2>}
      {!p.title && (
        <h2 id={`pv-b-${p.id}`} class="sr-only">
          {fmt(vt, 'pauseOf', { n: (paused ?? 0) + 1, total: pauses.length })}
        </h2>
      )}
      {p.body && <p>{sub(p.body)}</p>}
      <button type="button" class="p-btn p-btn-primary" onClick={play}>
        {vt.continue}
      </button>
    </div>
  );
  return (
    <div
      class={`p-video${sound ? '' : ' is-nosound'}${narrow && p ? ' has-below' : ''}`}
      ref={box}
      onKeyDown={onKey}
      // §4 (retouche UX) : la barre prend la largeur de la vidéo, 480 px au moins
      style={{
        ...(ratio ? { width: `min(1100px, 100%, max(480px, ${videoW(ratio)}))` } : {}),
        ...(narrow && p ? { '--p-video-below': `${below}px` } : {}),
      }}
    >
      <div
        class={`p-video__stage${ratio ? ' is-sized' : ''}`}
        style={ratio ? { aspectRatio: String(ratio), width: `min(100%, ${videoW(ratio)})` } : undefined}
      >
        <video
          ref={ref}
          src={v.url}
          // L28 035 : une voix off remplace la piste son de la vidéo
          muted={muted || !!step.voice}
          autoPlay={v.autoplayMuted}
          playsInline
          preload="metadata"
          aria-label={sub(step.title) || vt.label}
          onTimeUpdate={onTime}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onLoadedMetadata={(e) => {
            const { videoWidth: w, videoHeight: h } = e.currentTarget;
            if (w && h) setRatio(w / h);
          }}
          onError={() => {
            setPlaying(false);
            setFailed(true);
          }}
          onEnded={() => {
            setPlaying(false);
            setEnded(true);
          }}
        />
        {/* VIDEO-ZOOM-01 §1 : bulle webcam (fichier à part), masquable dans l'éditeur */}
        {v.webcam && v.webcam.show && (
          <VideoWebcam video={ref} url={v.webcam.url} pos={v.webcam.pos} size={v.webcam.size} />
        )}
        {muted && sound && (
          <button type="button" class="p-video__sound" onClick={() => setMuted(false)}>
            <Volume2 {...ICON} />
            {vt.unmute}
          </button>
        )}
        {caption && (
          <p class="p-video__cc" aria-live="off">
            {sub(caption)}
          </p>
        )}
        {!narrow && card}
        {failed && (
          <div class="p-video__end p-video__error" role="alert">
            <VideoOff {...ICON} />
            <p>{vt.error}</p>
            <div class="p-video__error-act">
              <button type="button" class="p-btn p-btn-secondary" onClick={reload}>
                <RotateCw size={16} aria-hidden="true" />
                {t.retry}
              </button>
              <button type="button" class="p-btn p-btn-primary" onClick={onNext}>
                {nextLabel}
              </button>
            </div>
          </div>
        )}
        {ended && !failed && (
          <div class="p-video__end">
            <button type="button" class="p-btn p-btn-primary" onClick={onNext} autoFocus>
              {nextLabel}
            </button>
          </div>
        )}
      </div>
      <div class="p-video__bar">
        <button
          type="button"
          class="p-video__btn"
          aria-label={playing ? vt.pause : vt.play}
          onClick={() => (playing ? ref.current?.pause() : play())}
        >
          {playing ? <Pause {...ICON} /> : <Play {...ICON} />}
        </button>
        <span class="p-video__time">
          {clock(edited)} / {clock(total)}
        </span>
        <span class="p-video__track">
          <Slider
            min={0}
            max={total}
            step={1000}
            value={Math.min(total, Math.max(0, edited))}
            label={vt.position ?? ''}
            valueText={fmt(vt, 'valueText', { now: clock(edited), total: clock(total) })}
            onChange={seek}
            stopKeys
          />
          {pauses.map((x) => (
            <i
              key={x.id}
              class="p-video__mark"
              style={{ left: `${(toEdited(x.t, cuts) / Math.max(1, total)) * 100}%` }}
              aria-hidden="true"
            />
          ))}
        </span>
        {v.captions.length > 0 && (
          <button
            type="button"
            class="p-video__btn"
            aria-pressed={cc}
            aria-label={vt.captions}
            onClick={() => setCc((x) => !x)}
          >
            <Captions {...ICON} />
          </button>
        )}
        <button
          type="button"
          class="p-video__btn"
          aria-label={muted ? vt.unmute : vt.mute}
          onClick={() => setMuted((m) => !m)}
          disabled={!sound}
        >
          {muted ? <VolumeX {...ICON} /> : <Volume2 {...ICON} />}
        </button>
        <button type="button" class="p-video__btn" aria-label={vt.fullscreen} onClick={fullscreen}>
          <Maximize {...ICON} />
        </button>
      </div>
      {!sound && (
        // Aligné sur le bord gauche de la vidéo (même largeur, centrée)
        <p class="p-video__nosound" style={ratio ? { width: `min(100%, ${videoW(ratio)})` } : undefined}>
          {vt.noSound}
        </p>
      )}
      {narrow && card}
    </div>
  );
}
