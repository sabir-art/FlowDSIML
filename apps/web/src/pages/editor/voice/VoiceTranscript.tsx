import { Sparkles } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AiCaptions, TranscriptPreview } from '../../../assistant/AiAudio';
import { Help, Warning } from '../../../components/inspector/Inspector';
import { useToast } from '../../../components/Toast';
import type { DemoEditor } from '../useDemoEditor';
import type { StepRow } from '../types';
import { langLabel } from './useVoiceList';
import { VarTextField } from '../vars/VarTextField';
import { useVarCatalog } from '../../../lib/varCatalog';

/**
 * Transcription de la voix en place (« Texte lu » pour une voix générée), obligatoire pour publier. Dessous :
 * « Générer la voix depuis ce texte » (L62 §6) et la transcription automatique d'une voix enregistrée (066).
 */
export function VoiceTranscript({
  editor,
  step,
  readOnly,
  generated,
  missing,
  ws,
  lang,
  quickVoice,
  onFromText,
  onCapPhase,
}: {
  editor: DemoEditor;
  step: StepRow;
  readOnly: boolean;
  generated: boolean;
  missing: boolean;
  ws: string | null;
  lang: string;
  /** Voix de « Générer la voix depuis ce texte », null si l'action n'est pas proposée. */
  quickVoice: string | null;
  onFromText: () => void;
  onCapPhase: (p: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  // Les « Annuler » des toasts agissent après d'autres rendus : toujours l'éditeur courant
  const live = useRef(editor);
  live.current = editor;
  // L62 §1 : catalogue des variables de la démo, pour les pastilles du texte lu
  const catalog = useVarCatalog(
    editor.variables.map((v) => ({ key: v.key, label: v.label, default_value: v.default_value ?? '' })),
  );
  const [heard, setHeard] = useState<{ text: string; language: string } | null>(null);
  return (
    // Texte lu (voix générée) ou transcription : même bloc simple, libellé au-dessus du champ (un champ à variables
    // est lui-même une ligne de champ ; l'imbriquer dans une autre l'écrasait à 2 px de large, r091)
    <div className="vo-readtext">
      {generated ? (
        // L62 §1 : « Texte lu » d'une voix générée, variables en pastille (champ à variables commun)
        <VarTextField
          id={`voice-tr-${step.id}`}
          plain
          stacked
          addable={false}
          hideCount
          rows={3}
          label={t('editor.voice.readText')}
          labelContent={
            <>
              {t('editor.voice.readText')}
              <Help text={t('editor.voice.readTextHelp')} />
            </>
          }
          catalog={catalog}
          maxLength={4000}
          value={step.voice_transcript ?? ''}
          disabled={readOnly}
          describedBy={`voice-tr-h-${step.id}`}
          invalid={missing}
          onChange={(v) => editor.updateStep(step.id, { voice_transcript: v })}
        />
      ) : (
        // r091 : la transcription d'une voix en place montre aussi les variables en pastille (« Prénom du
        // visiteur »), jamais {{first_name}} ; elle reste du texte simple (sous-titres), sans mise en forme
        <VarTextField
          id={`voice-tr-${step.id}`}
          plain
          stacked
          addable={false}
          hideCount
          rows={3}
          label={t('editor.voice.transcript')}
          labelContent={
            <>
              {t('editor.voice.transcript')}
              <Help text={t('editor.voice.transcriptHelpFull')} />
            </>
          }
          catalog={catalog}
          maxLength={4000}
          value={step.voice_transcript ?? ''}
          disabled={readOnly}
          describedBy={`voice-tr-h-${step.id}`}
          invalid={missing}
          onChange={(v) => editor.updateStep(step.id, { voice_transcript: v })}
        />
      )}
      {/* Recette r091 (25745e5d) : compteur aligné à droite, comme pour le texte lu */}
      <span className="insp-count vo-count" id={`voice-tr-h-${step.id}`}>
        {t('editor.voice.count', {
          n: (step.voice_transcript ?? '').length,
          s: Math.max(1, Math.round((step.voice_transcript ?? '').length / 15)),
        })}
      </span>
      {ws && !readOnly && !generated && quickVoice && (
        <div className="vo-fromtext">
          <button
            type="button"
            className="btn btn-secondary vo-wide"
            disabled={!step.voice_transcript?.trim()}
            aria-describedby={`vo-ft-h-${step.id}`}
            onClick={onFromText}
          >
            <Sparkles aria-hidden="true" />
            {t('editor.voice.genFromText')}
          </button>
          <p className="vo-help" id={`vo-ft-h-${step.id}`}>
            {t('editor.voice.genFromTextHelp', {
              voice: quickVoice,
              lang: langLabel(lang, i18n.language),
            })}
          </p>
        </div>
      )}
      {/* 066 (L30-11) : transcription automatique d'une voix enregistrée */}
      {ws && !readOnly && !generated && !heard && (
        <AiCaptions
          ws={ws}
          lang={lang}
          demoId={step.demo_id}
          stepId={step.id}
          source="voice"
          durationMs={step.voice_duration_ms ?? 0}
          label={t('ai.captions.voiceOpen')}
          onResult={(r) => setHeard({ text: r.text, language: r.language })}
          onPhase={onCapPhase}
        />
      )}
      {heard && (
        <TranscriptPreview
          text={heard.text}
          language={heard.language}
          onIgnore={() => setHeard(null)}
          onApply={() => {
            const before = step.voice_transcript;
            editor.updateStep(step.id, { voice_transcript: heard.text.slice(0, 4000) });
            setHeard(null);
            toast(t('ai.captions.transcriptApplied'), {
              label: t('ai.undo'),
              durationMs: 8000,
              onClick: () => live.current.updateStep(step.id, { voice_transcript: before }),
            });
          }}
        />
      )}
      {missing && (
        <span role="alert">
          <Warning>{t('editor.voice.transcriptMissing')}</Warning>
        </span>
      )}
    </div>
  );
}
