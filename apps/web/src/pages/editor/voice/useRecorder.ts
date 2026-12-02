import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { VOICE_MAX_MS, formatClock } from './voice';

export type Rec = { state: 'recording' | 'paused'; ms: number };
export type Take = { blob: Blob; ms: number; url: string };

const FLAT = Array.from({ length: 22 }, () => 4);

/**
 * Enregistrement au micro de la voix off d'une étape (EXT-02 §6.4) : état, onde en direct, niveau du micro
 * pour l'orbe, prise à écouter avant de la garder. Tout s'arrête et se vide quand l'étape change.
 */
export function useRecorder({
  stepId,
  setErr,
  setAnnounce,
}: {
  stepId: string;
  setErr: (e: string | null) => void;
  setAnnounce: (a: string) => void;
}) {
  const { t } = useTranslation();
  const [rec, setRec] = useState<Rec | null>(null);
  /** Enregistrement terminé, à écouter avant de le garder */
  const [take, setTake] = useState<Take | null>(null);
  /** Onde de l'enregistrement en cours (niveaux du micro) */
  const [levels, setLevels] = useState<number[]>(FLAT);
  const meter = useRef<{ ctx: AudioContext; raf: number } | null>(null);
  // Orbe v4 : niveau du micro (0 à 1) pendant l'enregistrement
  const [micLevel, setMicLevel] = useState<(() => number) | null>(null);
  const media = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const clock = useRef<{ started: number; acc: number; timer: number | null }>({
    started: 0,
    acc: 0,
    timer: null,
  });

  useEffect(() => {
    setTake((k) => {
      if (k) URL.revokeObjectURL(k.url);
      return null;
    });
  }, [stepId]);
  // Arrêt propre si l'étape change pendant un enregistrement
  useEffect(() => () => stopTracks(), [stepId]);

  function stopTracks() {
    if (clock.current.timer) window.clearInterval(clock.current.timer);
    clock.current.timer = null;
    media.current?.stream.getTracks().forEach((tr) => tr.stop());
    if (meter.current) {
      cancelAnimationFrame(meter.current.raf);
      void meter.current.ctx.close().catch(() => undefined);
      meter.current = null;
    }
    setMicLevel(null);
    setLevels(FLAT);
  }

  /** Onde en direct : niveau du micro, une barre toutes les 120 ms (figée si l'animation est réduite). */
  function watch(stream: MediaStream) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try {
      const ctx = new AudioContext();
      const an = ctx.createAnalyser();
      an.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      const fbuf = new Float32Array(an.fftSize);
      // Même échelle que la v4 : RMS de -52 dB à -12 dB
      setMicLevel(() => () => {
        an.getFloatTimeDomainData(fbuf);
        let sum = 0;
        for (const v of fbuf) sum += v * v;
        const db = 10 * Math.log10(sum / fbuf.length + 1e-10);
        return Math.min(1, Math.max(0, (db + 52) / 40));
      });
      let last = 0;
      const loop = (now: number) => {
        if (!meter.current) return;
        if (now - last > 120 && media.current?.state === 'recording') {
          last = now;
          an.getByteTimeDomainData(buf);
          let peak = 0;
          for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
          setLevels((l) => [...l.slice(1), 4 + Math.min(16, Math.round((peak / 128) * 40))]);
        }
        meter.current.raf = requestAnimationFrame(loop);
      };
      meter.current = { ctx, raf: requestAnimationFrame(loop) };
    } catch {
      /* pas d'analyse du son : l'onde reste plate */
    }
  }

  async function start() {
    setErr(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setErr(t('editor.voice.micBlocked'));
    }
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';
    const mr = new MediaRecorder(stream, { mimeType: mime });
    media.current = mr;
    chunks.current = [];
    mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    mr.onstop = () => {
      const ms = elapsed();
      stopTracks();
      setRec(null);
      // EXT-02 §6.4 : on écoute avant de garder
      const blob = new Blob(chunks.current, { type: 'audio/webm' });
      setTake({ blob, ms: Math.min(ms, VOICE_MAX_MS), url: URL.createObjectURL(blob) });
    };
    clock.current = { started: Date.now(), acc: 0, timer: null };
    mr.start(250);
    watch(stream);
    setRec({ state: 'recording', ms: 0 });
    clock.current.timer = window.setInterval(tick, 250);
  }
  const elapsed = () =>
    clock.current.acc + (media.current?.state === 'recording' ? Date.now() - clock.current.started : 0);
  function tick() {
    const ms = elapsed();
    setRec((r) => (r ? { ...r, ms } : r));
    // Minuteur annoncé toutes les 30 s, sans plus
    const s = Math.floor(ms / 1000);
    if (s > 0 && s % 30 === 0) setAnnounce(t('editor.voice.elapsed', { time: formatClock(s * 1000) }));
    if (ms >= VOICE_MAX_MS) finish();
  }
  function pause() {
    const mr = media.current;
    if (!mr) return;
    if (mr.state === 'recording') {
      clock.current.acc += Date.now() - clock.current.started;
      mr.pause();
      setRec((r) => (r ? { ...r, state: 'paused' } : r));
    } else if (mr.state === 'paused') {
      clock.current.started = Date.now();
      mr.resume();
      setRec((r) => (r ? { ...r, state: 'recording' } : r));
    }
  }
  function finish() {
    const mr = media.current;
    if (mr && mr.state !== 'inactive') {
      if (mr.state === 'recording') clock.current.acc += Date.now() - clock.current.started;
      clock.current.started = Date.now();
      mr.stop();
    }
  }
  const discardTake = () =>
    setTake((k) => {
      if (k) URL.revokeObjectURL(k.url);
      return null;
    });

  return { rec, take, levels, micLevel, start, pause, finish, discardTake };
}
export type Recorder = ReturnType<typeof useRecorder>;
