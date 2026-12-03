import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { captionAt, editedDuration, normalizeCuts } from '@flowdsiml/core';
import { supabase } from '../../../lib/supabase';
import type { DemoEditor } from '../useDemoEditor';
import type { StepRow } from '../types';
import {
  MAX_CUTS,
  MAX_PAUSES,
  asVideo,
  mmss,
  newPauseId,
  setVideoEdit,
  useVideoEdit,
  videoEl,
  type VideoConfig,
} from './videoModel';
import { VideoTimeline } from './VideoTimeline';
import { VideoWebcam } from './VideoWebcam';
import { useWaveform } from './useWaveform';
import { useVideoSound } from './videoSound';
import { useAuth } from '../../../auth/AuthProvider';
import './video.css';

/** Image de la vidéo au temps courant (WebP), pour une pause ajoutée au montage. */
async function grabFrame(v: HTMLVideoElement): Promise<Blob | null> {
  try {
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    return await new Promise((res) => c.toBlob((b) => res(b), 'image/webp', 0.85));
  } catch {
    return null; // image protégée (CORS) : la pause reste sans image
  }
}

/**
 * F7 (L21-03) : étape vidéo dans l'éditeur. Canevas (image au temps courant, pause sélectionnée et
 * sa bulle, sous-titre courant) et montage (Lire, temps, « Couper ici » C, « Ajouter une
 * pause-étape » P, pistes vidéo et sous-titres, échelle de temps ; flèches ±1 s, Maj ±5 s, Suppr).
 */
export function VideoCanvas({
  editor,
  step,
  readOnly,
}: {
  editor: DemoEditor;
  step: StepRow;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const v = asVideo(step.video);
  const dur = step.video_duration_ms ?? 0;
  const ed = useVideoEdit(step.id);
  const ref = useRef<HTMLVideoElement>(null);
  const [notice, setNotice] = useState('');
  const url = step.video_path ? editor.imageUrls[step.video_path] : undefined;
  // VIDEO-ZOOM-01 §1 : webcam à part, bulle composée sur le canevas (réglages par défaut de la spec)
  const camUrl = step.webcam_path ? editor.imageUrls[step.webcam_path] : undefined;
  const cam = v.webcam ?? { show: true, pos: 'br' as const, size: 'm' as const };
  const cuts = useMemo(() => normalizeCuts(v.cuts, dur || 1), [v.cuts, dur]);
  const [tlSlot, setTlSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setTlSlot(document.getElementById('video-tl-slot')), [step.id]);
  const after = editedDuration(cuts, dur || 1);
  const pauseIdx = v.pauses.findIndex((p) => p.id === ed.pause);
  const pause = pauseIdx >= 0 ? v.pauses[pauseIdx] : null;
  const caption = captionAt(ed.t, v.captions);
  // VIDEO-ZOOM-01 §3 : forme d'onde de la ligne Son (fichier repéré par son chemin, stable)
  const wave = useWaveform(step.video_path, url);
  // VIDEO-ZOOM-01 §4 : le cadre prend le rapport réel de la vidéo (16:9 seulement en attendant ses dimensions)
  const [ratio, setRatio] = useState<string | null>(null);
  useEffect(() => setRatio(null), [url]);
  // §2 : son activé par défaut (la lecture part d'un clic), choix gardé par personne
  const { user } = useAuth();
  const [soundOn, toggleSound] = useVideoSound(user?.id);
  useEffect(() => {
    if (ref.current) ref.current.muted = !soundOn;
  }, [soundOn, url]);

  useEffect(() => {
    const el = ref.current;
    videoEl.current = el;
    return () => {
      if (videoEl.current === el) videoEl.current = null;
    };
  }, [url]);

  const save = (patch: Partial<VideoConfig>) =>
    editor.updateStep(step.id, { video: { ...v, ...patch } as unknown as StepRow['video'] });

  function seek(ms: number) {
    const x = Math.max(0, Math.min(dur, ms));
    if (ref.current) ref.current.currentTime = x / 1000;
    setVideoEdit({ t: x });
  }

  async function addPause() {
    if (readOnly || v.pauses.length >= MAX_PAUSES) return;
    const id = newPauseId();
    const pauses = [...v.pauses, { id, t: Math.round(ed.t), title: '', body: '' }].sort((a, b) => a.t - b.t);
    let frames = v.frames;
    const el = ref.current;
    if (el && editor.demo) {
      const blob = await grabFrame(el);
      if (blob) {
        const path = `${editor.demo.workspace_id}/${editor.demo.id}/${crypto.randomUUID()}.webp`;
        const up = await supabase.storage.from('captures').upload(path, blob, { contentType: 'image/webp' });
        if (!up.error) frames = { ...frames, [id]: path };
      }
    }
    save({ pauses, frames });
    setVideoEdit({ pause: id });
    setNotice(t('editor.video.pauseAdded', { time: mmss(ed.t) }));
  }

  function cut() {
    if (readOnly) return;
    if (ed.cutStart === null) {
      setVideoEdit({ cutStart: ed.t });
      setNotice(t('editor.video.cutStarted', { time: mmss(ed.t) }));
      return;
    }
    const from = Math.min(ed.cutStart, ed.t);
    const to = Math.max(ed.cutStart, ed.t);
    setVideoEdit({ cutStart: null });
    if (to - from < 200 || v.cuts.length >= MAX_CUTS) return setNotice(t('editor.video.cutTooShort'));
    save({ cuts: [...v.cuts, { from: Math.round(from), to: Math.round(to) }] });
    setNotice(t('editor.video.cutDone', { from: mmss(from), to: mmss(to) }));
  }

  function removeSelectedPause() {
    if (readOnly || !pause) return;
    const frames = { ...v.frames };
    delete frames[pause.id];
    save({ pauses: v.pauses.filter((p) => p.id !== pause.id), frames });
    setVideoEdit({ pause: null });
    setNotice(t('editor.video.pauseRemoved', { n: pauseIdx + 1 }));
  }

  function onKey(e: KeyboardEvent) {
    // Les raccourcis du montage ne remontent pas à l'éditeur (flèches = changement d'étape)
    if (['ArrowRight', 'ArrowLeft', 'c', 'C', 'p', 'P', 'Delete', 'Backspace', ' '].includes(e.key))
      e.stopPropagation();
    const step = e.shiftKey ? 5000 : 1000;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      seek(ed.t + (e.key === 'ArrowRight' ? step : -step));
    } else if (e.key === 'c' || e.key === 'C') {
      e.preventDefault();
      cut();
    } else if (e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      void addPause();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      removeSelectedPause();
    } else if (e.key === ' ') {
      e.preventDefault();
      togglePlay();
    }
  }

  function togglePlay() {
    const el = ref.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => undefined);
    else el.pause();
  }

  const timeline = (
    <VideoTimeline
      v={v}
      dur={dur}
      cuts={cuts}
      after={after}
      ed={ed}
      hasVideo={!!url}
      wave={wave}
      readOnly={readOnly}
      notice={notice}
      onPlay={togglePlay}
      soundOn={soundOn}
      onToggleSound={toggleSound}
      onCut={cut}
      onAddPause={() => void addPause()}
      onSeek={seek}
      onKey={onKey}
      cam={step.webcam_path ? cam : null}
    />
  );
  return (
    <div className="vd">
      <div
        className={`vd-stage${ratio ? ' is-sized' : ''}`}
        style={ratio ? { aspectRatio: ratio } : undefined}
      >
        {url ? (
          <video
            ref={ref}
            src={url}
            crossOrigin="anonymous"
            preload="auto"
            playsInline
            muted={!soundOn}
            aria-label={t('editor.video.frameAt', {
              time: mmss(ed.t),
              pause: pause ? t('editor.video.pauseN', { n: pauseIdx + 1 }) : '',
            })}
            onTimeUpdate={(e) => setVideoEdit({ t: e.currentTarget.currentTime * 1000 })}
            onPlay={() => setVideoEdit({ playing: true })}
            onPause={() => setVideoEdit({ playing: false })}
            onLoadedMetadata={(e) => {
              const { videoWidth: w, videoHeight: h } = e.currentTarget;
              if (w && h) setRatio(`${w} / ${h}`);
            }}
          />
        ) : (
          <p className="vd-missing">{t('editor.video.missing')}</p>
        )}
        {url && camUrl && cam.show && <VideoWebcam video={ref} url={camUrl} pos={cam.pos} size={cam.size} />}
        {pause && (
          <>
            <span className="vd-pause">
              {t('editor.video.pauseLabel', { n: pauseIdx + 1, time: mmss(pause.t) })}
            </span>
            <div className="vd-bubble">
              <span className="vd-cnt">
                {t('editor.video.pauseOf', { n: pauseIdx + 1, total: v.pauses.length })}
              </span>
              {pause.title && <b>{pause.title}</b>}
              <p>{pause.body || t('editor.video.bubbleEmpty')}</p>
            </div>
          </>
        )}
        {caption && <span className="vd-sub">{caption}</span>}
      </div>

      {/* L21-03 : carte Montage sous le canevas, hors du cadre navigateur (thème de l'app) */}
      {tlSlot ? createPortal(timeline, tlSlot) : timeline}
    </div>
  );
}
