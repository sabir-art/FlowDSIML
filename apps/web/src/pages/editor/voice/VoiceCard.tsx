import { Download, Mic, Sparkles, Trash2, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AudioLine } from './AudioLine';

type CardProps = {
  kind: 'generated' | 'imported' | 'recorded';
  /** La voix générée par son prénom, sinon la source (« Enregistrée », « Fichier »). */
  who: string;
  /** L62 §6 : « Enregistrée · 0:12 », « Générée · Antoine · 0:11 », « Fichier · 0:20 ». */
  line: string;
  url: string | null;
  durationMs: number;
};

/**
 * Carte « Voix en place » (INSPECTOR-01 v1.1 ; r092) : icône de la source, « Voix en place · Antoine », Télécharger et
 * Retirer la voix, lecteur. Pleine largeur du panneau.
 */
export function VoiceCard({
  kind,
  who,
  url,
  durationMs,
  readOnly,
  onDownload,
  onRemove,
  onPlaying,
}: CardProps & {
  readOnly: boolean;
  onDownload: () => void;
  onRemove: () => void;
  onPlaying: (s: 'playing' | 'paused' | 'stopped') => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="vo-card">
      {/* INSPECTOR-01 v1.1 (planche) : ligne de l'en-tête, icône de la source, « Voix en place · Antoine », actions */}
      <div className="vo-card__head">
        <span className="vo-card__icon" aria-hidden="true">
          {kind === 'imported' ? <Upload /> : kind === 'recorded' ? <Mic /> : <Sparkles />}
        </span>
        <span className="vo-card__txt">
          <b>{t('editor.voice.inPlace')}</b>
          <span className="muted"> · {who}</span>
        </span>
        {/* r092 : les actions sur la voix sont sur la voix, visibles en un clic (plus de menu ⋯) */}
        {!readOnly && (
          <span className="vo-card__acts">
            <button
              type="button"
              className="fd-btn fd-btn--ghost fd-btn--icon vo-card__act"
              aria-label={t('editor.voice.downloadVoice')}
              data-tip={t('editor.voice.downloadVoice')}
              onClick={onDownload}
            >
              <Download aria-hidden="true" />
            </button>
            <button
              type="button"
              className="fd-btn fd-btn--ghost fd-btn--icon vo-card__act vo-card__act--danger"
              aria-label={t('editor.voice.removeVoice')}
              data-tip={t('editor.voice.removeVoice')}
              onClick={onRemove}
            >
              <Trash2 aria-hidden="true" />
            </button>
          </span>
        )}
      </div>
      <AudioLine
        src={url}
        durationMs={durationMs}
        label={t('editor.voice.listen')}
        pauseLabel={t('editor.voice.pause')}
        onPlaying={onPlaying}
      />
    </div>
  );
}

/**
 * Dans un autre onglet : une ligne de 44 px, Lecture en tête, « Voix en place » et sa source sur deux
 * lignes, durée à droite (le point vert reste sur l'onglet).
 */
export function VoiceMiniCard({ line, url, durationMs }: CardProps) {
  const { t } = useTranslation();
  return (
    <div className="vo-mini" aria-label={t('editor.voice.inPlace')} role="group">
      <AudioLine
        src={url}
        durationMs={durationMs}
        label={t('editor.voice.listen')}
        pauseLabel={t('editor.voice.pause')}
        middle={
          <span className="vo-mini__txt">
            <b>{t('editor.voice.inPlace')}</b>
            <span>{line.replace(/ · \d+:\d{2}$/, '')}</span>
          </span>
        }
      />
    </div>
  );
}
