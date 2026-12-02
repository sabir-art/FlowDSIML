import { Mic, Sparkles, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export type Source = 'generate' | 'record' | 'import';
export const SOURCES: Source[] = ['generate', 'record', 'import'];

/**
 * L62 §6 : « Source de la voix », toujours visible (IA · Micro · Fichier). La source de la voix en place
 * porte le point vert ; changer d'onglet ne supprime rien. « IA » reste visible, grisé, si l'espace l'a coupée.
 */
export function VoiceSourceTabs({
  stepId,
  tab,
  placed,
  genOff,
  disabled,
  onSelect,
}: {
  stepId: string;
  tab: Source;
  placed: Source | null;
  genOff: boolean;
  disabled: boolean;
  onSelect: (s: Source) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <span className="vo-label vo-src-label" id={`vo-src-${stepId}`}>
        {t('editor.voice.sourceShort')}
      </span>
      <div className="fd-segmented vo-tabs insp-seg" role="tablist" aria-label={t('editor.voice.source')}>
        {SOURCES.map((k) => {
          const off = k === 'generate' && genOff;
          return (
            <button
              key={k}
              type="button"
              role="tab"
              id={`vo-tab-${k}`}
              aria-selected={tab === k}
              aria-controls="vo-panel"
              aria-disabled={off || undefined}
              aria-describedby={off ? 'vo-gen-off' : undefined}
              // Recette UX : la raison en infobulle de l'onglet grisé, plus une ligne sous le segmenté
              data-tip={off ? t('editor.voice.generateOff') : undefined}
              tabIndex={tab === k ? 0 : -1}
              disabled={disabled}
              onClick={() => !off && onSelect(k)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
                e.preventDefault();
                // Les flèches changent d'onglet, pas d'étape (raccourci de l'éditeur)
                e.stopPropagation();
                const list = SOURCES.filter((x) => !(x === 'generate' && genOff));
                const n =
                  list[(list.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : list.length - 1)) % list.length]!;
                onSelect(n);
                document.getElementById(`vo-tab-${n}`)?.focus();
              }}
            >
              {k === 'generate' ? (
                <Sparkles aria-hidden="true" />
              ) : k === 'record' ? (
                <Mic aria-hidden="true" />
              ) : (
                <Upload aria-hidden="true" />
              )}
              {t(`editor.voice.tabShort.${k}`)}
              {placed === k && (
                <span className="vo-dot" title={t('editor.voice.inPlace')}>
                  <span className="sr-only">{` (${t('editor.voice.inPlace')})`}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
      {genOff && (
        <p className="sr-only" id="vo-gen-off">
          {t('editor.voice.generateOff')}
        </p>
      )}
    </>
  );
}
