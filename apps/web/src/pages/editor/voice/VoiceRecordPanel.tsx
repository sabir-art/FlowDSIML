import { Mic, Pause, Play, RotateCcw, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { OrbState } from '@flowdsiml/orb';
import { Orb } from '../../../components/Orb';
import { AudioLine, Wave } from './AudioLine';
import { FreshVoice } from './FreshVoice';
import { formatClock } from './voice';
import type { Recorder, Take } from './useRecorder';

/**
 * Onglet « Micro » de la voix off : enregistrer, puis écouter la prise avant de la garder. S'il y a déjà une
 * voix en place, la prise arrive dans la carte « Nouvelle voix » (L62 §6) et la voix en place reste jusqu'au choix.
 */
export function VoiceRecordPanel({
  recorder,
  has,
  busy,
  orbState,
  onStore,
}: {
  recorder: Recorder;
  has: boolean;
  busy: boolean;
  orbState: OrbState;
  /** Garde la prise ; replace : choix fait dans la carte « Nouvelle voix ». */
  onStore: (take: Take, replace: boolean) => Promise<void>;
}) {
  const { t } = useTranslation();
  const { rec, take, levels, micLevel, start, pause, finish, discardTake } = recorder;
  if (take)
    return has ? (
      // L62 §6 : nouvelle voix enregistrée, voix en place gardée jusqu'au choix
      <FreshVoice
        source="recorded"
        url={take.url}
        durationMs={take.ms}
        busy={busy}
        redo={{
          label: t('editor.voice.again'),
          icon: <RotateCcw aria-hidden="true" />,
          onClick: () => {
            discardTake();
            void start();
          },
        }}
        onKeep={discardTake}
        onUse={() => {
          const k = take;
          void onStore(k, true).then(discardTake);
        }}
      />
    ) : (
      <>
        <div>
          <span className="vo-label" id="vo-take">
            {t('editor.voice.listenFirst')}
          </span>
          <AudioLine
            src={take.url}
            durationMs={take.ms}
            label={t('editor.voice.listen')}
            pauseLabel={t('editor.voice.pause')}
          />
        </div>
        <div className="vo-two">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={busy}
            onClick={() => {
              discardTake();
              void start();
            }}
          >
            <RotateCcw aria-hidden="true" />
            {t('editor.voice.again')}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busy}
            onClick={() => {
              const k = take;
              void onStore(k, false).then(discardTake);
            }}
          >
            {t('editor.voice.keep')}
          </button>
        </div>
      </>
    );
  return (
    <>
      <div
        className="vo-aud vo-aud--rec"
        role="group"
        aria-label={rec ? t('editor.voice.recording') : t('editor.voice.tab.record')}
      >
        {rec ? (
          <button
            type="button"
            className="vo-play is-stop"
            aria-label={t('editor.voice.stop')}
            onClick={finish}
          >
            <Square aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            className="vo-play"
            aria-label={t('editor.voice.startRec')}
            disabled={busy}
            onClick={() => void start()}
          >
            <Mic aria-hidden="true" />
          </button>
        )}
        {/* Orbe v4 : 36 px juste après Arrêter, en Écoute (niveau du micro) ou en Pause */}
        {rec && <Orb state={orbState} size={36} listen={micLevel} className="vo-rec-orb" />}
        <Wave levels={levels} played={rec ? 1 : 0} />
        <span className="vo-time">{formatClock(rec?.ms ?? 0)}</span>
        {rec && (
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-icon"
            aria-label={rec.state === 'paused' ? t('editor.voice.resume') : t('editor.voice.pause')}
            onClick={pause}
          >
            {rec.state === 'paused' ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          </button>
        )}
      </div>
      <p className="help">{t('editor.voice.recHelp')}</p>
    </>
  );
}
