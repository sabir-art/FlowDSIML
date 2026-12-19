import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw, Sparkles } from 'lucide-react';
import { removeFiles, signedUrl } from '../api';
import { AiRequestError, audioLeft, callAi, useAiStatus } from '../../../lib/ai';
import { TTS_MAX_CHARS, estimateSeconds, useAudioText, withDefaults } from '../../../assistant/AiAudio';
import { AudioLine } from './AudioLine';
import { VoicePicker } from './VoicePicker';
import { Help } from '../../../components/inspector/Inspector';
import { Flag } from '../../../components/inspector/Flag';
import { Select } from '@flowdsiml/ui';
import { VarTextField } from '../vars/VarTextField';
import { useVarCatalog } from '../../../lib/varCatalog';
import { FreshVoice } from './FreshVoice';
import { ONE_LANGUAGE } from '../../../lib/uneLangue';
import { VoicePreview } from './VoicePreview';
import { useAiQuotaGate } from '../../../assistant/AiQuotaDialog';
import { usePhaseFocus } from '../../../assistant/usePhaseFocus';
import { langLabel, pickVoice, useVoiceList } from './useVoiceList';

/**
 * EXT-02 §6.4, « Générer » : voix de synthèse dans le panneau de 320 px. Texte lu (il sert aussi de
 * transcription, variables lues avec leur valeur par défaut), voix (la langue est celle de la démo),
 * aperçu, puis « Régénérer » ou « Utiliser ». Rien n'est appliqué à l'étape avant « Utiliser ».
 */
/** Langues de la synthèse proposées (celles des copies traduites de la démo). */
const TTS_LANGS = ['fr', 'en', 'es', 'de', 'it', 'pt', 'ar'];

/** Refus du serveur pour quota du mois (requêtes ou voix de synthèse). */
const isQuotaError = (e: AiRequestError) => e.code === 'AI_QUOTA_WORKSPACE' || e.code === 'AI_QUOTA_AUDIO';

export function VoiceGenerate({
  ws,
  lang,
  stepId,
  initialText,
  variables,
  savedVoice,
  hasVoice,
  fromTranscript,
  bound,
  auto,
  onRememberVoice,
  onApply,
  onPhase,
}: {
  ws: string;
  lang: string;
  stepId: string;
  /** Transcription de l'étape, sinon texte de la bulle. */
  initialText: string;
  variables: Array<{ key: string; label: string; default_value: string }>;
  /** Voix mémorisée pour la démo (demo.settings). */
  savedVoice?: string;
  /** L62 §6 : une voix est en place ; la nouvelle attend « Utiliser cette voix » ou « Garder l'actuelle ». */
  hasVoice: boolean;
  /** Le texte lu est repris de la transcription de l'étape (sinon du texte de la bulle). */
  fromTranscript?: boolean;
  /**
   * Recette l62-source-3 : voix générée en place. Le texte lu EST la transcription de l'étape (un seul
   * champ, variables gardées) et le seul bouton est « Régénérer la voix ».
   */
  bound?: { text: string; invalid: boolean; onChange: (v: string) => void };
  /**
   * L62 §6 (commit 3) : « Générer la voix depuis ce texte », sous la transcription. Chaque nouveau `n`
   * lance la génération avec ce texte et cette voix, sans autre clic.
   */
  auto?: { n: number; text: string; voice: string };
  onRememberVoice: (v: string) => void;
  onApply: (r: { path: string; durationMs: number; transcript: string; voiceName?: string }) => void;
  /** Orbe v4 : génération en cours (Réflexion) ou échouée (Erreur). */
  onPhase?: (p: 'idle' | 'busy' | 'ready' | 'error') => void;
}) {
  const { t, i18n } = useTranslation();
  const at = useAudioText();
  const { status, ready: statusReady } = useAiStatus(ws);
  // Décision UX du 02/12 (L48-B §5) : quota du mois épuisé, « Générer » et l'aperçu restent actifs et
  // ouvrent « Limite atteinte »
  const quotaGate = useAiQuotaGate(status);
  // L62 §1 : catalogue des variables du texte lu (pastilles)
  const catalog = useVarCatalog(variables);
  const [text, setText] = useState(initialText);
  // L62 §8 : toutes les voix du compte ; une démo qui garde un ancien emplacement (« claire »…) retrouve
  // sa voix par la correspondance renvoyée par le serveur
  const [voice, setVoice] = useState<string>(auto?.voice || savedVoice || 'claire');
  const [phase, setPhase] = useState<'idle' | 'busy' | 'ready' | 'error'>('idle');
  const [message, setMessage] = useState('');
  // raw : texte avec ses variables ({{company}}), gardé tel quel comme transcription (sous-titres du visiteur)
  const [res, setRes] = useState<{ path: string; durationMs: number; url: string; raw: string } | null>(null);
  // L62 §1 / INSPECTOR-01 : langue de la synthèse, celle de la démo par défaut
  // D23 (r105) : une seule langue, la synthèse est en français (plus de menu Langue)
  const [ttsLang, setTtsLang] = useState(ONE_LANGUAGE ? 'fr' : lang);
  useEffect(() => setTtsLang(ONE_LANGUAGE ? 'fr' : lang), [lang]);
  const { voices, aliases, ready } = useVoiceList(ws, ttsLang);
  useEffect(() => {
    if (ready) setVoice((cur) => pickVoice(voices, aliases, cur)?.id ?? cur);
  }, [ready, voices, aliases]);
  const ctrl = useRef<AbortController | null>(null);
  // Aperçu non utilisé : le fichier est retiré en quittant « Générer »
  const pending = useRef<string | null>(null);
  /**
   * L62 §1.4 : aperçu écouté avant de générer, gardé pour le texte, la langue et la voix qui l'ont produit
   * (`key`). Son fichier est retiré quand il ne sert plus ; « Générer » le reprend s'il vaut toujours.
   */
  const [pv, setPv] = useState<{ key: string; path: string; url: string; durationMs: number } | null>(null);
  const [pvBusy, setPvBusy] = useState(false);
  const pvPath = useRef<string | null>(null);
  pvPath.current = pv?.path ?? null;
  useEffect(
    () => () => {
      ctrl.current?.abort();
      if (pending.current) void removeFiles('voices', [pending.current]);
      if (pvPath.current) void removeFiles('voices', [pvPath.current]);
    },
    [],
  );

  const txt = bound ? bound.text : text;
  const spoken = withDefaults(txt, variables);
  const est = estimateSeconds(spoken);
  const pvKey = JSON.stringify([spoken, ttsLang, voice]);
  const pvNow = pv && pv.key === pvKey ? pv : null;
  const left = audioLeft(status, 'voice');
  const tooMuch = left != null && left > 0 && est > left;
  const firstVar = variables.find((v) => txt.includes(`{{${v.key}`));
  const busy = phase === 'busy';
  useEffect(() => onPhase?.(phase), [phase, onPhase]);
  // L30 §0 7 bis : Arrêter pendant l'état « en cours », puis « Utiliser cette voix », ou le bouton principal.
  // Le composant n'a pas de racine : sa zone est le parent de sa région d'annonce.
  const anchor = useRef<HTMLSpanElement>(null);
  const scope = {
    get current() {
      return anchor.current?.parentElement ?? null;
    },
  };
  usePhaseFocus(phase, scope, { busy: 'stop', ready: 'result', idle: 'main', error: 'main' });
  const langName = (code: string) => {
    const n = langLabel(code, i18n.language);
    return n.charAt(0).toUpperCase() + n.slice(1);
  };

  const run = async (req?: { text: string; voice: string }) => {
    const raw = req?.text ?? txt;
    const said = withDefaults(raw, variables);
    const who = req?.voice ?? voice;
    // L30 §0 7 bis : état « en cours » dès le clic, puis attente du statut (null : erreur, le serveur décide)
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setPhase('busy');
    const s = await statusReady();
    if (c.signal.aborted) return setPhase('idle');
    if (s && quotaGate.gate('voice', s)) return setPhase('idle');
    const blocked = s && at.block('voice', s);
    if (blocked) {
      setMessage(blocked);
      return setPhase('error');
    }
    if (res) void removeFiles('voices', [res.path]);
    pending.current = null;
    setRes(null);
    onRememberVoice(who);
    // L62 §1.4 : l'aperçu écouté vaut pour ce texte, cette langue et cette voix : il devient la voix générée
    if (pv && pv.key === JSON.stringify([said, ttsLang, who])) {
      pending.current = pv.path;
      setRes({ path: pv.path, durationMs: pv.durationMs, url: pv.url, raw });
      setPv(null);
      return setPhase('ready');
    }
    try {
      const r = await callAi<{ path: string; durationMs: number }>(
        ws,
        'voice',
        ttsLang,
        { stepId, text: said, voice: who, speed: 'normal' },
        c.signal,
      );
      pending.current = r.path;
      const { data } = await signedUrl('voices', r.path, 3600);
      setRes({ ...r, url: data?.signedUrl ?? '', raw });
      setPhase('ready');
    } catch (e) {
      if (e instanceof AiRequestError && e.code === 'ABORTED') return setPhase('idle');
      if (e instanceof AiRequestError && isQuotaError(e)) {
        setPhase('idle');
        return quotaGate.show('voice', e.renewsOn, e.code === 'AI_QUOTA_AUDIO');
      }
      setMessage(at.error(e, 'voice', status));
      setPhase('error');
    }
  };
  /** L62 §1.4 : aperçu au clic ; un nouvel appel seulement si le texte, la langue ou la voix ont changé. */
  const preview = async (): Promise<string | null> => {
    if (pvNow) return pvNow.url;
    // 7 bis : l'aperçu est « en cours » pendant l'attente du statut
    const key = pvKey;
    setPvBusy(true);
    const s = await statusReady();
    if (s && quotaGate.gate('voice', s)) {
      setPvBusy(false);
      return null;
    }
    const blocked = s && at.block('voice', s);
    if (blocked) {
      setPvBusy(false);
      setMessage(blocked);
      setPhase('error');
      return null;
    }
    try {
      const r = await callAi<{ path: string; durationMs: number }>(ws, 'voice', ttsLang, {
        stepId,
        text: spoken,
        voice,
        speed: 'normal',
      });
      const { data } = await signedUrl('voices', r.path, 3600);
      if (pvPath.current) void removeFiles('voices', [pvPath.current]);
      const url = data?.signedUrl ?? '';
      setPv({ key, path: r.path, url, durationMs: r.durationMs });
      return url || null;
    } catch (e) {
      if (e instanceof AiRequestError && isQuotaError(e)) {
        quotaGate.show('voice', e.renewsOn, e.code === 'AI_QUOTA_AUDIO');
        return null;
      }
      setMessage(at.error(e, 'voice', status));
      setPhase('error');
      return null;
    } finally {
      setPvBusy(false);
    }
  };
  // Demande venue de la transcription : texte et voix repris, génération lancée tout de suite (run attend
  // le statut de l'assistance, L30 §0 7 bis)
  const autoN = auto?.n;
  const autoDone = useRef(0);
  useEffect(() => {
    if (!autoN || !auto || autoDone.current === autoN) return;
    autoDone.current = autoN;
    setText(auto.text);
    setVoice(auto.voice);
    void run({ text: auto.text, voice: auto.voice });
    // Démontage (répété en développement) : la demande est annulée à la sortie, elle sera relancée au retour
    return () => {
      autoDone.current = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une génération par demande
  }, [autoN]);
  const apply = () => {
    if (!res) return;
    pending.current = null;
    onApply({
      path: res.path,
      durationMs: res.durationMs,
      transcript: res.raw,
      voiceName: voices.find((v) => v.id === voice)?.name,
    });
    setRes(null);
    setPhase('idle');
  };

  return (
    <>
      {quotaGate.dialog}
      <span ref={anchor} className="sr-only" role="status">
        {phase === 'ready' ? t('ai.ready') : ''}
      </span>
      {/* r098 : « Synthèse » est une section du panneau (plus de cadre) : Voix, puis Aperçu */}
      <div className="vo-synth" role="group" aria-labelledby={`vo-sy-${stepId}`}>
        <div className="vo-synth__title" id={`vo-sy-${stepId}`}>
          {t('editor.voice.synthesis')}
        </div>
        {/* Planche v1.1 : liste compacte, drapeau (SVG) et nom de la langue ; D23 (r105) : cachée */}
        {!ONE_LANGUAGE && (
          <div className="field">
            <label htmlFor={`vo-gl-${stepId}`}>{t('editor.voice.language')}</label>
            <span className="insp-flagsel">
              <Flag lang={ttsLang} />
              <Select
                id={`vo-gl-${stepId}`}
                size="sm"
                disabled={busy}
                value={ttsLang}
                onChange={(e) => setTtsLang(e.target.value)}
              >
                {Array.from(new Set([lang, ...TTS_LANGS])).map((c) => (
                  <option key={c} value={c}>
                    {langName(c)}
                  </option>
                ))}
              </Select>
            </span>
          </div>
        )}
        <div className="field">
          <span className="t-label" id={`vo-gv-${stepId}`}>
            {t('ai.voice.voice')}
          </span>
          <VoicePicker
            ws={ws}
            lang={ttsLang}
            voices={voices}
            value={voice}
            disabled={busy}
            labelledBy={`vo-gv-${stepId}`}
            onChange={setVoice}
          />
        </div>
        <VoicePreview
          id={`vo-pv-${stepId}`}
          src={pvNow?.url ?? null}
          durationMs={pvNow?.durationMs ?? est * 1000}
          busy={pvBusy}
          disabled={busy || !spoken.trim() || tooMuch}
          onRequest={preview}
        />
      </div>
      {/* r098 : « Texte lu » sous la Synthèse, en section ; « Générer » juste dessous, puis la note */}
      <div className="vo-read">
        {/* L62 §1 : les variables du texte lu s'affichent en pastille (champ à variables commun) */}
        <VarTextField
          id={`vo-gt-${stepId}`}
          plain
          stacked
          addable={false}
          hideCount
          rows={3}
          label={t('editor.voice.readText')}
          labelContent={
            <>
              {t('editor.voice.readText')}
              <Help
                text={[
                  hasVoice && fromTranscript && !bound
                    ? t('editor.voice.fromTranscript')
                    : t('editor.voice.readTextHelp'),
                  firstVar
                    ? t('ai.voice.varsHelp', {
                        key: `{{${firstVar.key}}}`,
                        value: firstVar.default_value || t('ai.voice.varsExample'),
                      })
                    : '',
                  // INSPECTOR-01 §3.4 : la mention de confidentialité est dans l'aide, sans nom de fournisseur
                  t('ai.voice.notice'),
                ]
                  .filter(Boolean)
                  .join(' ')}
              />
            </>
          }
          catalog={catalog}
          maxLength={TTS_MAX_CHARS}
          value={txt}
          disabled={busy}
          describedBy={`vo-gt-h-${stepId}`}
          invalid={!!bound?.invalid}
          onChange={(v) => (bound ? bound.onChange(v) : setText(v))}
        />
        <p className="insp-count vo-count" id={`vo-gt-h-${stepId}`}>
          {t('editor.voice.genCount', { count: txt.length })}
          {spoken.trim() ? ` · ${t('editor.voice.genAbout', { n: est })}` : ''}
        </p>
        {bound?.invalid && (
          <p className="field-error" role="alert">
            {t('editor.voice.transcriptMissing')}
          </p>
        )}
      </div>
      {phase === 'ready' && res && hasVoice && (
        // L62 §6 : une voix est en place ; la voix générée attend le choix (carte commune aux 3 sources)
        <FreshVoice
          source="generated"
          voiceName={voices.find((v) => v.id === voice)?.name}
          url={res.url}
          durationMs={res.durationMs}
          redo={{
            label: t('editor.voice.regenerate'),
            icon: <RefreshCw aria-hidden="true" />,
            onClick: () => void run(),
          }}
          onKeep={() => {
            // Garder l'actuelle : la voix générée est retirée, la voix en place ne bouge pas
            void removeFiles('voices', [res.path]);
            pending.current = null;
            setRes(null);
            setPhase('idle');
          }}
          onUse={apply}
        />
      )}
      {phase === 'ready' && res && !hasVoice && (
        <div>
          <span className="vo-label">{t('editor.voice.preview')}</span>
          <AudioLine
            src={res.url}
            durationMs={res.durationMs}
            label={t('editor.voice.listen')}
            pauseLabel={t('editor.voice.pause')}
          />
        </div>
      )}
      {busy && (
        <div className="vo-busy" aria-busy="true">
          <p className="vo-help" role="status">
            {t('ai.voice.busy')}
          </p>
          <div className="vo-indet" aria-hidden="true" />
        </div>
      )}
      {tooMuch && (
        <p className="vo-alert" role="alert">
          {at.over(left!, est)}
        </p>
      )}
      {phase === 'error' && (
        <p className="vo-alert" role="alert">
          {message}
        </p>
      )}
      {phase === 'ready' && res && hasVoice ? null : phase === 'ready' && res ? (
        <div className="vo-two">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!spoken.trim() || tooMuch}
            onClick={() => void run()}
          >
            <RefreshCw aria-hidden="true" />
            {t('editor.voice.regenerate')}
          </button>
          <button type="button" className="btn btn-primary btn-sm" data-focus="result" onClick={apply}>
            {t('editor.voice.use')}
          </button>
        </div>
      ) : busy ? (
        <button
          type="button"
          className="btn btn-secondary btn-sm vo-wide"
          data-focus="stop"
          onClick={() => ctrl.current?.abort()}
        >
          {t('ai.stop')}
        </button>
      ) : bound && phase !== 'error' ? (
        <button
          type="button"
          className="btn btn-secondary vo-wide insp-act"
          disabled={!spoken.trim() || tooMuch}
          data-tip={t('editor.voice.regenVoiceHelp')}
          onClick={() => void run()}
        >
          <Sparkles aria-hidden="true" />
          {t('editor.voice.regenVoice')}
        </button>
      ) : (
        <button
          type="button"
          className="btn btn-primary btn-sm vo-wide insp-act"
          data-focus="main"
          disabled={!spoken.trim() || tooMuch}
          onClick={() => void run()}
        >
          {phase === 'error' ? t('ai.retry') : t('ai.voice.go')}
        </button>
      )}
      {hasVoice && !bound && phase !== 'ready' && <p className="vo-help">{t('editor.voice.keepsVoice')}</p>}
    </>
  );
}
