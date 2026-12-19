import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Wave } from './AudioLine';
import { useWaveform } from './waveform';
import { formatClock } from './voice';

/**
 * L62 §1.4 (arbitrage UX du 02/12) : ligne « Aperçu », la dernière de la région Synthèse. Bouton rond de
 * 28 px (celui de la carte « Voix en place »), onde, durée. Le clic demande l'aperçu (`onRequest`), qui
 * sert celui déjà produit tant que le texte, la langue et la voix n'ont pas changé ; jamais pendant la frappe.
 */
export function VoicePreview({
  id,
  src,
  durationMs,
  busy,
  disabled,
  onRequest,
}: {
  id: string;
  /** Aperçu déjà produit pour le texte, la langue et la voix actuels, sinon null. */
  src: string | null;
  durationMs: number;
  busy: boolean;
  disabled: boolean;
  onRequest: () => Promise<string | null>;
}) {
  const { t } = useTranslation();
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const wave = useWaveform(src, id);
  // Texte, langue ou voix changés : l'aperçu écouté ne vaut plus, la lecture s'arrête
  useEffect(() => {
    if (src) return;
    audio.current?.pause();
    setPlaying(false);
    setAt(0);
  }, [src]);
  const total = Math.max(1, durationMs);
  const play = async () => {
    const a = audio.current;
    if (!a) return;
    if (!a.paused) return a.pause();
    const url = await onRequest();
    if (!url) return;
    if (a.src !== url) a.src = url;
    void a.play().catch(() => undefined);
  };
  return (
    <div className="field vo-pv-row">
      <span className="t-label" id={`${id}-l`}>
        {t('editor.voice.preview')}
      </span>
      <span className="pv" aria-busy={busy || undefined}>
        <button
          type="button"
          className="vo-play"
          disabled={disabled || busy}
          aria-describedby={`${id}-l`}
          aria-label={
            busy
              ? t('editor.voice.previewBusy')
              : playing
                ? t('editor.voice.pause')
                : t('editor.voice.previewListen')
          }
          data-tip={t('editor.voice.previewListen')}
          onClick={() => void play()}
        >
          {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        </button>
        <span className={busy ? 'vo-pv-wait' : undefined}>
          <Wave levels={wave.levels} state={wave.state} played={Math.min(1, at / total)} />
        </span>
        <span className="vo-time">
          {!playing && at === 0 ? formatClock(durationMs) : `${formatClock(at)} / ${formatClock(durationMs)}`}
        </span>
        <audio
          ref={audio}
          preload="none"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setAt(0);
          }}
          onTimeUpdate={(e) => setAt(e.currentTarget.currentTime * 1000)}
        />
      </span>
    </div>
  );
}
