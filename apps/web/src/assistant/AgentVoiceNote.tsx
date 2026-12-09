/**
 * AGENT-01 C4 · Note d'une ligne « Voix off » (spec agent-01-confirmations.md §3 et §3.2) : pendant la génération, la
 * jauge et « 2 sur 5 · environ 40 s » ; une fois faite, « Écouter l’étape 1 », lu dans le panneau sans ouvrir l'outil
 * Voix off, et la durée réellement générée ; en échec, la raison et « Rien n’a été décompté. ».
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleAlert, Pause, Play } from 'lucide-react';
import type { ActRow } from './agentRun';
import { voiceTime } from './agentVoice';
import { voiceUrl } from './api';

export function AgentVoiceNote({ row }: { row: ActRow }) {
  const { t } = useTranslation();
  const v = row.edit?.voice;
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => audio.current?.pause(), []);
  if (!v) return null;
  const total = v.steps.length;

  if (row.state === 'running') {
    const n = row.progress ?? 0;
    return (
      <>
        <div
          className="ai-vo-prog"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={n}
          aria-label={t('agent.voice.progressLabel')}
        >
          <span style={{ transform: `scaleX(${n / total})` }} />
        </div>
        <p className="ai-vo-note">{t('agent.voice.progress', { n, total, d: voiceTime(v.seconds) })}</p>
      </>
    );
  }
  if (row.state === 'failed') {
    return (
      <p className="ai-vo-note is-failed">
        <CircleAlert aria-hidden="true" />
        <span>
          {t(`agent.act.error.${row.error ?? 'generic'}`, {
            ...row.errorParams,
            defaultValue: t('agent.act.error.generic'),
          })}
        </span>
      </p>
    );
  }
  const r = v.result;
  if (row.state !== 'done' || !r) return null;
  const listen = async () => {
    if (playing) {
      audio.current?.pause();
      return;
    }
    const { data } = await voiceUrl(r.first.path);
    if (!data?.signedUrl) return;
    audio.current?.pause();
    const a = new Audio(data.signedUrl);
    audio.current = a;
    a.onended = a.onpause = () => setPlaying(false);
    setPlaying(true);
    void a.play().catch(() => setPlaying(false));
  };
  return (
    <p className="ai-vo-note">
      <button type="button" className="ai-vo-listen" aria-pressed={playing} onClick={() => void listen()}>
        {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        {t('agent.voice.listen', { n: r.first.n })}
      </button>
      <span aria-hidden="true">·</span>
      <span>{t('agent.voice.done', { d: voiceTime(r.seconds) })}</span>
      {r.missed > 0 && (
        <>
          <span aria-hidden="true">·</span>
          <span>{t('agent.voice.missed', { count: r.missed })}</span>
        </>
      )}
    </p>
  );
}
