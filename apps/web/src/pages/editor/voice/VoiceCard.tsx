import { Download, Ellipsis, Mic, Sparkles, Trash2, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Menu } from '../../../components/Menu';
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

/** Carte « Voix en place » (INSPECTOR-01 v1.1, planche) : icône de la source, « Voix en place · Antoine », ⋯, lecteur. */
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
      {/* INSPECTOR-01 v1.1 (planche) : ligne de 24 px, icône de la source, « Voix en place · Antoine », ⋯ */}
      <div className="vo-card__head">
        <span className="vo-card__icon" aria-hidden="true">
          {kind === 'imported' ? <Upload /> : kind === 'recorded' ? <Mic /> : <Sparkles />}
        </span>
        <span className="vo-card__txt">
          <b>{t('editor.voice.inPlace')}</b>
          <span className="muted"> · {who}</span>
        </span>
        {!readOnly && (
          <Menu
            label={t('editor.voice.more')}
            icon={<Ellipsis />}
            items={[
              { label: t('editor.voice.download'), icon: <Download />, onSelect: onDownload },
              'separator',
              {
                label: t('editor.voice.removeLabel'),
                icon: <Trash2 />,
                danger: true,
                onSelect: onRemove,
              },
            ]}
          />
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
