import { DropBlock, UploadBar } from '../../../components/DropBlock';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Sparkles, Trash2, Upload } from 'lucide-react';
import { Help, Warning } from '../../../components/inspector/Inspector';
import type { OrbState } from '@flowdsiml/orb';
import { aiBlock, useAiStatus } from '../../../lib/ai';
import { VoiceGenerate } from './VoiceGenerate';
import { useRecorder } from './useRecorder';
import { VoiceRecordPanel } from './VoiceRecordPanel';
import { VoiceSourceTabs, type Source } from './VoiceSourceTabs';
import { VoicePlayerSettings } from './VoicePlayerSettings';
import { VoiceCard, VoiceMiniCard } from './VoiceCard';
import { FreshVoice } from './FreshVoice';
import { langLabel, pickVoice, useVoiceList } from './useVoiceList';
import { AiCaptions, TranscriptPreview } from '../../../components/ai/AiAudio';
import { useToast } from '../../../components/Toast';
import { useWorkspace } from '../../../workspace/WorkspaceProvider';
import { asSettings } from '../types';
import { supabase } from '../../../lib/supabase';
import { useConfirm } from '../../../components/ConfirmDialog';
import type { DemoEditor } from '../useDemoEditor';
import type { StepRow } from '../types';
import { VOICE_ACCEPT, VOICE_MAX_BYTES, VOICE_MAX_MS, bubbleText, formatClock, voiceExt } from './voice';

/**
 * EXT-02 §6.4 : « Voix off » dans le panneau de 320 px. Une piste par étape, 2 min et 5 Mo au plus.
 *  - Sans voix : segmenté « Générer », « Enregistrer », « Importer ». Un enregistrement s'écoute avant d'être
 *    gardé (« Recommencer », « Garder »).
 *  - Voix en place : carte avec son lecteur, « Remplacer… » (rouvre le segmenté) et un menu (« Télécharger »,
 *    « Supprimer la voix ») ; dessous la transcription, obligatoire pour publier.
 *  - « Pour toute la démo » : lecture automatique, sous-titres affichés, lecteur audio.
 */
export function VoiceFields({
  editor,
  step,
  readOnly,
  chain = false,
}: {
  editor: DemoEditor;
  step: StepRow;
  readOnly: boolean;
  /** L38-10 : après un enregistrement, « Étape suivante » pour enregistrer à la suite. */
  chain?: boolean;
}) {
  const { current: ws } = useWorkspace();
  const { t, i18n } = useTranslation();
  const demoVoice = asSettings(editor.demo?.settings).voice ?? {};
  const [dialog, ask] = useConfirm();
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** MEDIA-01 §18.2 : envoi d'un fichier importé (bouton « Envoi… » et barre). */
  const [sending, setSending] = useState(false);
  const [announce, setAnnounce] = useState('');
  const [source, setSource] = useState<Source | null>(null);
  const recorder = useRecorder({ stepId: step.id, setErr, setAnnounce });
  const { rec, take } = recorder;
  /**
   * L62 §6 : nouvelle voix importée alors qu'une voix est en place. Elle est envoyée, puis attend le
   * choix : « Utiliser cette voix » ou « Garder l'actuelle » (son fichier est alors retiré).
   */
  const [fresh, setFresh] = useState<{
    path: string;
    durationMs: number;
    from: 'import';
    url: string;
  } | null>(null);
  const [genPhase, setGenPhase] = useState<string>('idle');
  const [capPhase, setCapPhase] = useState<string>('idle');
  const [hearing, setHearing] = useState<'playing' | 'paused' | 'stopped'>('stopped');
  const { status: ai } = useAiStatus(ws?.id);
  const toast = useToast();
  // Les « Annuler » des toasts agissent après d'autres rendus : toujours l'éditeur courant
  const live = useRef(editor);
  live.current = editor;
  const [auto, setAuto] = useState<{ n: number; text: string; voice: string } | null>(null);
  const [heard, setHeard] = useState<{ text: string; language: string } | null>(null);
  useEffect(() => {
    setHeard(null);
    setFresh((f) => {
      if (f) {
        URL.revokeObjectURL(f.url);
        void supabase.storage.from('voices').remove([f.path]);
      }
      return null;
    });
    setSource(null);
  }, [step.id]);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    setUrl(null);
    if (step.voice_path)
      void supabase.storage
        .from('voices')
        .createSignedUrl(step.voice_path, 3600)
        .then(({ data }) => live && setUrl(data?.signedUrl ?? null));
    return () => {
      live = false;
    };
  }, [step.voice_path]);
  /**
   * L62 §6 : met une voix en place. S'il y en avait une, le toast « Voix remplacée par la voix … » porte
   * « Annuler », qui remet l'ancienne (chemin, durée, transcription, options) ; l'ancien fichier n'est
   * retiré qu'une fois l'annulation impossible.
   */
  function applyVoice(v: {
    path: string;
    durationMs: number;
    from: 'record' | 'import' | 'generate';
    transcript?: string;
    voiceName?: string;
  }) {
    const cur = live.current.steps.find((x) => x.id === step.id) ?? step;
    const curOpts = (cur.options ?? {}) as Record<string, unknown>;
    const before = {
      voice_path: cur.voice_path,
      voice_duration_ms: cur.voice_duration_ms,
      voice_transcript: cur.voice_transcript,
      // Toujours un objet : une valeur absente serait ignorée par la mise à jour, et « Annuler » garderait
      // les options de la nouvelle voix (repère IA)
      options: (cur.options ?? {}) as StepRow['options'],
    };
    live.current.updateStep(step.id, {
      voice_path: v.path,
      voice_duration_ms: Math.max(1, Math.round(v.durationMs)),
      voice_transcript:
        v.transcript ??
        (cur.voice_transcript?.trim() ? cur.voice_transcript : bubbleText(cur, editor.hotspots)),
      // Nouvelle voix : elle suit le réglage « Lecture automatique » de la démo
      voice_autoplay: demoVoice.autoplay !== false,
      options:
        v.from === 'generate'
          ? { ...curOpts, aiVoice: true, aiVoiceName: v.voiceName, voiceSource: undefined }
          : // Voix enregistrée ou importée : plus de repère « IA »
            { ...curOpts, aiVoice: undefined, aiVoiceName: undefined, voiceSource: v.from },
    });
    setSource(null);
    if (!before.voice_path) return;
    let undone = false;
    toast(t(`editor.voice.replaced.${v.from}`), {
      label: t('ai.undo'),
      durationMs: 8000,
      onClick: () => {
        undone = true;
        live.current.updateStep(step.id, before);
        void supabase.storage.from('voices').remove([v.path]);
      },
    });
    const old = before.voice_path;
    window.setTimeout(() => {
      if (!undone) void supabase.storage.from('voices').remove([old]);
    }, 9000);
  }

  /**
   * Envoie un enregistrement ou un fichier. now : la voix est mise en place tout de suite (pas de voix en
   * place, ou choix déjà fait) ; sinon un fichier importé attend « Utiliser cette voix ».
   */
  async function store(blob: Blob, durationMs: number, from: 'record' | 'import', now = !step.voice_path) {
    const ext = voiceExt(blob.type);
    if (!ext) return setErr(t('editor.voice.badType'));
    if (blob.size > VOICE_MAX_BYTES) return setErr(t('editor.voice.tooBig'));
    if (durationMs > VOICE_MAX_MS) return setErr(t('editor.voice.tooLong'));
    setBusy(true);
    setErr(null);
    try {
      const path = `${step.workspace_id}/${step.demo_id}/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from('voices').upload(path, blob, { contentType: blob.type });
      if (up.error) throw up.error;
      if (now || from === 'record') applyVoice({ path, durationMs, from });
      else setFresh({ path, durationMs, from: 'import', url: URL.createObjectURL(blob) });
    } catch {
      setErr(t('editor.voice.uploadError'));
    } finally {
      setBusy(false);
    }
  }
  const useFresh = () => {
    if (!fresh) return;
    applyVoice(fresh);
    URL.revokeObjectURL(fresh.url);
    setFresh(null);
  };
  const keepCurrent = () => {
    if (!fresh) return;
    void supabase.storage.from('voices').remove([fresh.path]);
    URL.revokeObjectURL(fresh.url);
    setFresh(null);
  };

  async function importFile(f: File) {
    const ms = await new Promise<number>((resolve) => {
      const a = new Audio();
      a.preload = 'metadata';
      a.onloadedmetadata = () => resolve(Number.isFinite(a.duration) ? a.duration * 1000 : NaN);
      a.onerror = () => resolve(NaN);
      a.src = URL.createObjectURL(f);
    });
    if (!Number.isFinite(ms)) return setErr(t('editor.voice.badType'));
    setSending(true);
    try {
      await store(f, ms, 'import');
    } finally {
      setSending(false);
    }
  }

  async function remove() {
    const ok = await ask({
      title: t('editor.voice.removeTitle'),
      body: t('editor.voice.removeBody'),
      confirmLabel: t('editor.voice.remove'),
      danger: true,
    });
    if (!ok || !step.voice_path) return;
    const old = step.voice_path;
    editor.updateStep(step.id, {
      voice_path: null,
      voice_duration_ms: null,
      options: { ...((step.options ?? {}) as Record<string, unknown>), aiVoice: undefined },
    });
    void supabase.storage.from('voices').remove([old]);
  }

  const settings = asSettings(editor.demo!.settings);
  const lang = settings.locale ?? 'fr';
  const opts = (step.options ?? {}) as Record<string, unknown>;
  const generated = !!opts.aiVoice;
  // Assistance IA coupée pour l'espace (ou rôle sans droit) : « Générer » reste visible, grisé, avec la raison
  const aiOff = aiBlock(ai, 'voice');
  const genOff = aiOff === 'disabled' || aiOff === 'role' || aiOff === 'unavailable';
  // 065 (L30-10) : voix de synthèse (ElevenLabs) à partir de la transcription, sinon du texte de la bulle
  const aiVoice =
    ws && !readOnly ? (
      <VoiceGenerate
        key={step.id}
        ws={ws.id}
        lang={lang}
        stepId={step.id}
        initialText={step.voice_transcript?.trim() || bubbleText(step, editor.hotspots)}
        variables={editor.variables.map((v) => ({
          key: v.key,
          label: v.label,
          default_value: v.default_value ?? '',
        }))}
        savedVoice={settings.aiVoice}
        hasVoice={!!step.voice_path}
        fromTranscript={!!step.voice_transcript?.trim()}
        bound={
          // L62 §6 (recette l62-source-3) : voix générée en place : un seul « Texte lu », qui est la
          // transcription de l'étape (variables gardées), et un seul bouton « Régénérer la voix »
          generated
            ? {
                text: step.voice_transcript ?? '',
                invalid: !step.voice_transcript?.trim(),
                onChange: (v) => editor.updateStep(step.id, { voice_transcript: v }),
              }
            : undefined
        }
        auto={auto ?? undefined}
        onPhase={setGenPhase}
        onRememberVoice={(v) =>
          v !== settings.aiVoice && editor.updateDemo({ settings: { ...settings, aiVoice: v } })
        }
        onApply={(r) =>
          applyVoice({
            path: r.path,
            durationMs: r.durationMs,
            from: 'generate',
            transcript: r.transcript,
            voiceName: r.voiceName,
          })
        }
      />
    ) : null;
  const has = !!step.voice_path;
  // L62 §6 (commit 3) : transcription → voix en un clic, avec la voix retenue pour la démo, sinon la
  // voix recommandée de la langue. La voix en place reste jusqu'au choix dans la carte « Nouvelle voix ».
  const quick = useVoiceList(ws?.id ?? '', lang, has && !readOnly && !genOff);
  const quickVoice = pickVoice(quick.voices, quick.aliases, settings.aiVoice);
  const fromText = () => {
    const text = step.voice_transcript?.trim();
    if (!text || !quickVoice) return;
    setSource('generate');
    setAuto((a) => ({ n: (a?.n ?? 0) + 1, text, voice: quickVoice.id }));
  };
  const missing = has && !step.voice_transcript?.trim();
  // L62 §6 : la source est toujours visible (hors lecture seule) ; changer d'onglet ne supprime rien
  const choosing = !readOnly;
  const kind: 'generated' | 'imported' | 'recorded' = generated
    ? 'generated'
    : opts.voiceSource === 'import' ||
        (opts.voiceSource !== 'record' && !/\.webm$/.test(step.voice_path ?? ''))
      ? 'imported'
      : 'recorded';
  /** Onglet de la voix en place (point vert), et onglet ouvert : celui de la voix en place par défaut. */
  const placed: Source | null = has
    ? kind === 'generated'
      ? 'generate'
      : kind === 'recorded'
        ? 'record'
        : 'import'
    : null;
  const tab: Source = source ?? placed ?? (genOff ? 'record' : 'generate');
  /** Réglage de la démo ; « Lecture automatique » s'applique aussi aux voix déjà en place. */
  const setDemoVoice = (patch: NonNullable<typeof settings.voice>) => {
    editor.updateDemo({ settings: { ...settings, voice: { ...demoVoice, ...patch } } });
    if (patch.autoplay !== undefined)
      for (const st of editor.steps)
        if (st.voice_path && (st.voice_autoplay !== false) !== patch.autoplay)
          editor.updateStep(st.id, { voice_autoplay: patch.autoplay });
  };
  const autoplay = demoVoice.autoplay ?? step.voice_autoplay !== false;

  async function download() {
    if (!url || !step.voice_path) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `voix-etape.${step.voice_path.split('.').pop()}`;
    a.rel = 'noopener';
    document.body.append(a);
    a.click();
    a.remove();
  }

  // L62 §6 : « Enregistrée · 0:12 », « Générée · Antoine · 0:11 », « Fichier · 0:20 »
  const placedLine = [
    t(`editor.voice.short.${kind}`),
    generated && typeof opts.aiVoiceName === 'string' ? opts.aiVoiceName : '',
    formatClock(step.voice_duration_ms ?? 0),
  ]
    .filter(Boolean)
    .join(' · ');
  // Carte : la voix générée par son prénom, sinon la source (« Enregistrée », « Fichier »)
  const cardWho =
    generated && typeof opts.aiVoiceName === 'string' && opts.aiVoiceName
      ? opts.aiVoiceName
      : t(`editor.voice.short.${kind}`);
  // Orbe v4 (spec §4) : un vrai événement allume chaque état ; aucun autre n'est utilisé ici
  const orbState: OrbState =
    err || genPhase === 'error' || capPhase === 'error'
      ? 'error'
      : rec
        ? rec.state === 'paused'
          ? 'paused'
          : 'listening'
        : busy
          ? 'receiving'
          : genPhase === 'busy' || capPhase === 'busy'
            ? 'thinking'
            : hearing === 'playing'
              ? 'speaking'
              : hearing === 'paused'
                ? 'paused'
                : 'stopped';
  const cardProps = {
    kind,
    who: cardWho,
    line: placedLine,
    url,
    durationMs: step.voice_duration_ms ?? 0,
  };
  const fullCard = (
    <VoiceCard
      {...cardProps}
      readOnly={readOnly}
      onDownload={() => void download()}
      onRemove={() => void remove()}
      onPlaying={setHearing}
    />
  );
  const miniCard = <VoiceMiniCard {...cardProps} />;
  return (
    // MEDIA-01 §18.2 : un fichier audio déposé n'importe où sur le bloc est importé
    <DropBlock
      className="sec voice-sec"
      disabled={readOnly || busy || !!rec || !!take}
      onFile={(f) => void importFile(f)}
    >
      {dialog}
      <div className="sec-title">{t('editor.voice.title')}</div>
      <span className="sr-only" aria-live="polite">
        {announce}
      </span>

      {has && !choosing && fullCard}
      {choosing && (
        <>
          <VoiceSourceTabs
            stepId={step.id}
            tab={tab}
            placed={placed}
            genOff={genOff}
            disabled={!!rec || busy}
            onSelect={setSource}
          />
          {/* Planche v1.1 : la voix en place a sa propre section, sous un filet */}
          {has && <div className="vo-card-sec">{tab === placed ? fullCard : miniCard}</div>}
          <div id="vo-panel" role="tabpanel" aria-labelledby={`vo-tab-${tab}`} className="vo-panel">
            {tab === 'generate' && aiVoice}
            {tab === 'record' && (
              <VoiceRecordPanel
                recorder={recorder}
                has={has}
                busy={busy}
                orbState={orbState}
                onStore={(k, replace) =>
                  replace ? store(k.blob, k.ms, 'record', true) : store(k.blob, k.ms, 'record')
                }
              />
            )}
            {tab === 'import' && fresh && (
              // L62 §6 : fichier importé, voix en place gardée jusqu'au choix
              <FreshVoice
                source="imported"
                url={fresh.url}
                durationMs={fresh.durationMs}
                redo={{
                  label: t('editor.voice.otherFile'),
                  icon: <Upload aria-hidden="true" />,
                  onClick: () => {
                    keepCurrent();
                    file.current?.click();
                  },
                }}
                onKeep={keepCurrent}
                onUse={useFresh}
              />
            )}
            {tab === 'import' && !fresh && (
              <div className="vo-import">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={busy}
                  aria-controls="voicefields-file"
                  onClick={() => file.current?.click()}
                >
                  <Upload aria-hidden="true" />
                  {sending ? t('dropzone.sendingShort') : t('dropzone.import')}
                </button>
                {sending && <UploadBar label={t('editor.voice.sending')} />}
                <span className="help">{t('editor.voice.importHelp')}</span>
              </div>
            )}
          </div>
        </>
      )}
      {err && (
        <p className="field-error" role="alert">
          {err}
        </p>
      )}

      {has && !(generated && tab === 'generate' && aiVoice) && (
        <div className="field">
          <label htmlFor={`voice-tr-${step.id}`}>
            {generated ? t('editor.voice.readText') : t('editor.voice.transcript')}
            <Help text={generated ? t('editor.voice.readTextHelp') : t('editor.voice.transcriptHelpFull')} />
          </label>
          <textarea
            id={`voice-tr-${step.id}`}
            className="textarea"
            rows={3}
            maxLength={4000}
            readOnly={readOnly}
            value={step.voice_transcript ?? ''}
            aria-describedby={`voice-tr-h-${step.id}`}
            aria-invalid={missing || undefined}
            onChange={(e) => editor.updateStep(step.id, { voice_transcript: e.target.value })}
          />
          <span className="insp-count" id={`voice-tr-h-${step.id}`}>
            {t('editor.voice.count', {
              n: (step.voice_transcript ?? '').length,
              s: Math.max(1, Math.round((step.voice_transcript ?? '').length / 15)),
            })}
          </span>
          {ws && !readOnly && !genOff && !generated && quickVoice && (
            <div className="vo-fromtext">
              <button
                type="button"
                className="btn btn-secondary vo-wide"
                disabled={!step.voice_transcript?.trim()}
                aria-describedby={`vo-ft-h-${step.id}`}
                onClick={fromText}
              >
                <Sparkles aria-hidden="true" />
                {t('editor.voice.genFromText')}
              </button>
              <p className="vo-help" id={`vo-ft-h-${step.id}`}>
                {t('editor.voice.genFromTextHelp', {
                  voice: quickVoice.name,
                  lang: langLabel(lang, i18n.language),
                })}
              </p>
            </div>
          )}
          {/* 066 (L30-11) : transcription automatique d'une voix enregistrée */}
          {ws && !readOnly && !generated && !heard && (
            <AiCaptions
              ws={ws.id}
              lang={lang}
              demoId={step.demo_id}
              stepId={step.id}
              source="voice"
              durationMs={step.voice_duration_ms ?? 0}
              label={t('ai.captions.voiceOpen')}
              onResult={(r) => setHeard({ text: r.text, language: r.language })}
              onPhase={setCapPhase}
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
      )}

      <VoicePlayerSettings
        demoVoice={demoVoice}
        autoplay={autoplay}
        readOnly={readOnly}
        onChange={setDemoVoice}
      />

      {/* Pied : l'action destructive conclut le panneau (position sérielle) */}
      {has && !readOnly && !rec && (
        <div className="sp-foot vo-foot">
          <button type="button" className="fd-btn fd-btn--ghost sp-delete" onClick={() => void remove()}>
            <Trash2 aria-hidden="true" />
            {t('editor.voice.removeFoot')}
          </button>
        </div>
      )}
      {chain && has && !rec && !readOnly && editor.steps[editor.steps.length - 1]?.id !== step.id && (
        <button
          type="button"
          className="btn btn-ghost btn-sm voice-next"
          onClick={() => window.dispatchEvent(new Event('fd:next-step'))}
        >
          {t('editor.voice.nextStep')}
          <ArrowRight aria-hidden="true" />
        </button>
      )}
      <input
        ref={file}
        type="file"
        /* COMP-01 §5 : le champ reste dans la page, masqué à l'œil et relié à son bouton */
        id="voicefields-file"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        accept={VOICE_ACCEPT}
        aria-label={t('dropzone.import')}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void importFile(f);
        }}
      />
    </DropBlock>
  );
}
