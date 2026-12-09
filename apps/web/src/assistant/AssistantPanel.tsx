import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { OrbState } from '@flowdsiml/orb';
import { Orb } from '../components/Orb';
import { useTranslation } from 'react-i18next';
import { FileText, History, Sparkles } from 'lucide-react';
import { Composer } from '@flowdsiml/ui';
import type { DemoEditor } from '../pages/editor/useDemoEditor';
import { asSettings } from '../pages/editor/types';
import { useToast } from '../components/Toast';
import { useAuth } from '../auth/AuthProvider';
import { AiRequestError, aiBlock, callAiWith, useAiStatus, useAssistantMenu } from '../lib/ai';
import { ModelEffortMenu } from './ModelEffortMenu';
import { AgentPanel } from './AgentPanel';
import { AGENT_ENABLED } from '../lib/env';
import { DEFAULT_CHOICE, fitChoice } from './effortChoice';
import { mentionModelLabel } from './modelMention';
import { AiWrite, markAiApplied, useBlockText } from './AiWrite';
import { AiSpellAll } from './AiSpellAll';
import { useAiQuotaGate } from './AiQuotaDialog';
import type { StepRow } from '../pages/editor/types';
import { VarText } from '../components/VarChip';
import { useVarCatalog } from '../lib/varCatalog';
import './ai.css';

type Change = { id: string; text: string; before: string; n: number; state?: 'applied' | 'ignored' };
type Msg =
  | { role: 'user'; text: string }
  | { role: 'assistant'; text: string; changes: Change[]; model?: string }
  | { role: 'error'; text: string };

/** Champs envoyés : titres d'étapes, titres et textes des bulles (règle 3), avec leur id. */
export function demoFields(editor: Pick<DemoEditor, 'steps' | 'hotspots'>) {
  const out: Array<{ id: string; text: string; n: number }> = [];
  editor.steps.forEach((s, i) => {
    if (s.title?.trim()) out.push({ id: `s:${s.id}:title`, text: s.title, n: i + 1 });
    for (const h of editor.hotspots
      .filter((x) => x.step_id === s.id)
      .sort((a, b) => a.position - b.position)) {
      if (h.title.trim()) out.push({ id: `h:${h.id}:title`, text: h.title, n: i + 1 });
      if (h.body.trim()) out.push({ id: `h:${h.id}:body`, text: h.body, n: i + 1 });
    }
  });
  return out;
}

/**
 * L30-08 : contenu du panneau « Assistant » de l'éditeur, ouvert dans l'emplacement des outils du rail
 * (ToolPanel : même largeur, même en-tête, remplace l'outil actif ; retour client P1 du 21/11).
 * Conversation gardée en mémoire tant que le panneau est ouvert, effacée à la fermeture ; aucune
 * modification sans « Appliquer ». Suggestions et champ de saisie restent collés en bas.
 */
/** AGENT-01 A2b : l'agent quand le drapeau est allumé (lib/env.ts), sinon l'assistant actuel, jusqu'à A3. */
export function AssistantPanel(props: Parameters<typeof ClassicAssistant>[0]) {
  return AGENT_ENABLED ? <AgentPanel {...props} /> : <ClassicAssistant {...props} />;
}

function ClassicAssistant({
  editor,
  ws,
  stepIndex,
  onClose,
}: {
  editor: DemoEditor;
  ws: string;
  stepIndex: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  // L46 : nom des variables (catalogue : prédéfinies et variables de l'espace) pour les pastilles
  const catalog = useVarCatalog(editor.variables);
  const labelOf = (key: string) => catalog.find((c) => c.key === key)?.label;
  const toast = useToast();
  const blockText = useBlockText();
  const { status, ready } = useAiStatus(ws);
  const quotaGate = useAiQuotaGate(status);
  const lang = asSettings(editor.demo!.settings).locale ?? 'fr';
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [spellAll, setSpellAll] = useState(false);
  // Recette INSPECTOR-01 v1.1 du 01/12 : la rédaction assistée du texte de la bulle (L30-02) vit dans l'Assistant
  const curStep = editor.steps[stepIndex];
  const bubbleHs = curStep
    ? editor.hotspots.filter((h) => h.step_id === curStep.id).sort((a, b) => a.position - b.position)[0]
    : undefined;
  // AGENT-01 §4.3 : modèle et effort (« Auto · Équilibré » par défaut), gardés par personne dans le profil
  const { prefs, savePrefs } = useAuth();
  const chosen = prefs.assistantChoice ?? DEFAULT_CHOICE;
  // L41 étape 4 : menu lu sur le serveur. Le choix est ramené à ce qui est permis : un modèle retiré revient à
  // Auto, un niveau au-dessus du plafond (ou que le modèle ne prend pas) descend au plus haut permis
  const asstMenu = useAssistantMenu(ws);
  const models = asstMenu?.models ?? [];
  const cap = asstMenu?.effort ?? { cap: 'balanced' as const, by: 'plan' as const };
  const { model, effort } = asstMenu ? fitChoice(chosen, cap, models) : chosen;
  const ctrl = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => () => ctrl.current?.abort(), []);
  // Orbe v4 (spec §4) : Réception 400 ms à l'envoi, Réflexion tant que la réponse est attendue, Parole
  // 1,2 s à l'affichage de la réponse, Erreur sur un échec ; Arrêt au repos
  const [orb, setOrb] = useState<OrbState>('stopped');
  const orbTimer = useRef(0);
  const orbTo = (s: OrbState, then?: { s: OrbState; ms: number }) => {
    clearTimeout(orbTimer.current);
    setOrb(s);
    if (then) orbTimer.current = window.setTimeout(() => setOrb(then.s), then.ms);
  };
  useEffect(() => () => clearTimeout(orbTimer.current), []);
  /**
   * État Mouvement : SEUL point de branchement de l'assistant (proposition validée par le client) :
   * il applique ses changements à la démo, jusqu'à l'enregistrement ; 0,6 s au moins, 4 s au plus.
   */
  const moveAt = useRef(0);
  const cueMoving = () => {
    moveAt.current = Date.now();
    orbTo('moving', { s: 'stopped', ms: 4000 });
  };
  const saved = editor.saveState;
  useEffect(() => {
    if (orb !== 'moving' || saved === 'saving') return;
    // Enregistré (ou échec) : retour au repos, une fois les 0,6 s minimum passées
    orbTo('moving', { s: 'stopped', ms: Math.max(0, 600 - (Date.now() - moveAt.current)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved]);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [msgs, busy]);

  const current = (key: string) => {
    const [kind, id, field] = key.split(':');
    if (kind === 's') return editor.steps.find((s) => s.id === id)?.title ?? '';
    const h = editor.hotspots.find((x) => x.id === id);
    return (field === 'title' ? h?.title : h?.body) ?? '';
  };
  const write = (key: string, text: string) => {
    const [kind, id, field] = key.split(':');
    if (kind === 's') editor.updateStep(id!, { title: text });
    else editor.updateHotspot(id!, field === 'title' ? { title: text } : { body: text });
  };
  const setChange = (mi: number, ci: number, state: Change['state']) =>
    setMsgs((ms) =>
      ms.map((m, i) =>
        i === mi && m.role === 'assistant'
          ? { ...m, changes: m.changes.map((c, j) => (j === ci ? { ...c, state } : c)) }
          : m,
      ),
    );

  const send = async (text: string) => {
    const q = text.trim();
    // Un seul envoi : un 2e Entrée pendant l'attente du statut ne relance rien (L30 §0 7 bis)
    if (!q || busy || ctrl.current) return;
    const before = msgs;
    const history = [...msgs, { role: 'user', text: q } as Msg];
    setMsgs(history);
    setDraft('');
    input.current?.focus();
    // L30 §0 7 bis : état « en cours » dès l'envoi, puis attente du statut (null : erreur, le serveur décide)
    const c = new AbortController();
    ctrl.current = c;
    setBusy(true);
    orbTo('receiving', { s: 'thinking', ms: 400 });
    const s = await ready();
    const stop = (orb: OrbState) => {
      if (ctrl.current === c) ctrl.current = null;
      setBusy(false);
      orbTo(orb);
    };
    if (c.signal.aborted) return stop('stopped');
    // L48-B §5 : quota du mois épuisé, « Limite atteinte » ; la demande revient dans le champ
    if (s && quotaGate.gate('assistant', s)) {
      setMsgs(before);
      setDraft(q);
      return stop('stopped');
    }
    const b = s && aiBlock(s, 'assistant');
    if (b) {
      stop('error');
      return setMsgs((m) => [...m, { role: 'error', text: blockText(b, s) }]);
    }
    const fields = demoFields(editor);
    const nOf = new Map(fields.map((f) => [f.id, f.n]));
    try {
      const { result: r } = await callAiWith<{
        text: string;
        changes: Array<{ id: string; text: string }>;
      }>(
        ws,
        'assistant',
        lang,
        {
          title: editor.demo!.title,
          step: stepIndex + 1,
          items: fields.slice(0, 100).map(({ id, text: tx }) => ({ id, text: tx })),
          messages: history
            .filter((m): m is Exclude<Msg, { role: 'error' }> => m.role !== 'error')
            .slice(-20)
            .map((m) => ({ role: m.role, text: m.text })),
        },
        { signal: c.signal, model, effort },
      );
      orbTo('speaking', { s: 'stopped', ms: 1200 });
      // Pied de la réponse : le réglage choisi (Auto ou le nom du modèle dans la Console), jamais le modèle
      // résolu en coulisse ni un nom de fournisseur (AGENT-01 61fbd25)
      const named = mentionModelLabel(model, models, t('ai.model.auto'));
      // AGENT-01 §4.3 : la mention dit aussi l'effort choisi (« Généré par IA · Auto · Équilibré »)
      const shown = named ? t('ai.model.summary', { model: named, effort: t(`ai.effort.${effort}`) }) : '';
      setMsgs((m) => [
        ...m,
        {
          role: 'assistant',
          text: r.text,
          model: shown,
          changes: r.changes.map((ch) => ({ ...ch, before: current(ch.id), n: nOf.get(ch.id) ?? 0 })),
        },
      ]);
    } catch (e) {
      if (e instanceof AiRequestError && e.code === 'ABORTED') return orbTo('stopped');
      if (e instanceof AiRequestError && e.code === 'AI_QUOTA_WORKSPACE') {
        orbTo('stopped');
        return quotaGate.show('assistant', e.renewsOn, undefined, s);
      }
      orbTo('error');
      const msg =
        e instanceof AiRequestError && e.code === 'AI_QUOTA_USER'
          ? blockText('userQuota', s)
          : e instanceof AiRequestError && e.code === 'UNAVAILABLE'
            ? blockText('unavailable', status)
            : // 7 ter : statut inconnu au départ, le refus du serveur décide du message
              e instanceof AiRequestError && e.code === 'AI_DISABLED'
              ? blockText('disabled', s)
              : e instanceof AiRequestError && (e.code === 'EFFORT' || e.code === 'EFFORT_MODEL')
                ? t('ai.effort.refused')
                : t('ai.error');
      setMsgs((m) => [...m, { role: 'error', text: msg }]);
    } finally {
      if (ctrl.current === c) ctrl.current = null;
      setBusy(false);
      input.current?.focus();
    }
  };

  const starters = [t('ai.assistant.s1'), t('ai.assistant.s2'), t('ai.assistant.s3')];
  // Recette UX (L41 étape 3) : coupé par TutoClick, l'assistant le dit dès l'ouverture ; suggestions
  // et envoi désactivés (aucune demande ne partirait)
  const cut = aiBlock(status, 'assistant') === 'unavailable';
  // Un seul orbe visible : 96 px à l'état vide, puis 28 px dans l'en-tête du panneau dès le 1er message
  const lead = msgs.length ? document.getElementById('ed-tool-lead') : null;
  return (
    <div className="ai-assistant">
      {quotaGate.dialog}
      {lead && createPortal(<Orb state={orb} size={24} className="ai-as-orb-sm" />, lead)}
      {/* Planche v1.1 : le contexte en pastille « Étape n » ; la démo reste lue par le lecteur d'écran */}
      <p className="ai-as-context">
        <span className="ai-as-ctx">
          <FileText aria-hidden="true" />
          {t('editor.stepN', { n: stepIndex + 1 })}
        </span>
        <span className="sr-only">
          {t('ai.assistant.context', { title: editor.demo!.title || t('demos.untitled'), n: stepIndex + 1 })}
        </span>
      </p>
      {cut && (
        <p className="ai-as-unavailable" role="status">
          {blockText('unavailable', status)}
        </p>
      )}
      <div className="ai-suggest-body ai-as-log" ref={log} role="log" aria-live="polite" aria-busy={busy}>
        {msgs.map((m, mi) => (
          <div key={mi} className={`ai-as-msg is-${m.role}`}>
            <p className="ai-as-author sr-only">
              {m.role === 'user' ? t('ai.assistant.you') : t('ai.assistant.name')}
            </p>
            <p
              className={m.role === 'error' ? 'ai-after' : 'ai-as-text'}
              role={m.role === 'error' ? 'alert' : undefined}
            >
              {m.text}
            </p>
            {m.role === 'assistant' &&
              m.changes.map((c, ci) => (
                <div key={ci} className="ai-preview" role="group" aria-label={t('ai.write.step', { n: c.n })}>
                  <h4>
                    {t('ai.write.step', { n: c.n })}
                    {/^h:.*:body$/.test(c.id) && (
                      <span className="muted"> · {t('ai.assistant.bubbleText')}</span>
                    )}
                  </h4>
                  {c.before && (
                    <p className="ai-before">
                      <span className="sr-only">{t('ai.beforeSr')} </span>
                      {/* L46 (maquette 2c1577f5) : les variables en pastilles, jamais la clé */}
                      <VarText text={c.before} labelOf={labelOf} />
                    </p>
                  )}
                  <p className="ai-after">
                    <span className="sr-only">{t('ai.afterSr')} </span>
                    <VarText text={c.text} labelOf={labelOf} />
                  </p>
                  {c.state ? (
                    <p className="t-caption muted">
                      {c.state === 'applied' ? t('ai.applied') : t('ai.assistant.ignored')}
                    </p>
                  ) : (
                    /* INSPECTOR-01 v1.1 : Ignorer à contour, Appliquer seule action primaire (Von Restorff) */
                    <div className="ai-actions">
                      <button
                        type="button"
                        className="btn btn-sm line"
                        onClick={() => setChange(mi, ci, 'ignored')}
                      >
                        {t('ai.ignore')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          const before = current(c.id);
                          markAiApplied(c.id, c.text);
                          write(c.id, c.text);
                          cueMoving();
                          setChange(mi, ci, 'applied');
                          toast(t('ai.applied'), {
                            label: t('ai.undo'),
                            durationMs: 8000,
                            onClick: () => write(c.id, before),
                          });
                        }}
                      >
                        {t('ai.apply')}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            {m.role === 'assistant' && (
              <p className="ai-mention">
                <Sparkles aria-hidden="true" />
                {m.model ? t('ai.mentionModel', { model: m.model }) : t('ai.mention')}
              </p>
            )}
          </div>
        ))}
        {busy && (
          <div className="ai-as-msg is-assistant">
            <p className="ai-as-author sr-only">{t('ai.assistant.name')}</p>
            <p className="ai-after">{t('ai.assistant.busy')}</p>
            <div className="ai-progress" aria-hidden="true" />
          </div>
        )}
      </div>
      {msgs.length === 0 && (
        <div className="ai-as-empty">
          <Orb state={orb} size={96} className="ai-as-orb" />
          <p className="ai-as-empty-t">{t('ai.assistant.emptyTitle')}</p>
        </div>
      )}
      {msgs.length === 0 && bubbleHs && curStep && (
        <div className="ai-as-write">
          <AiWrite
            ws={ws}
            lang={lang}
            fieldKey={`hs:${bubbleHs.id}:body`}
            text={bubbleHs.body}
            title={bubbleHs.title || curStep.title || ''}
            onApply={(next, _before, undo) =>
              editor.batch(() => {
                editor.updateHotspot(bubbleHs.id, { body: next });
                editor.updateStep(curStep.id, {
                  options: {
                    ...(curStep.options as Record<string, unknown>),
                    aiText: undo ? undefined : true,
                  } as unknown as StepRow['options'],
                });
              })
            }
            onAll={() => !quotaGate.gate('write') && setSpellAll(true)}
          />
          {spellAll && (
            <AiSpellAll
              editor={editor}
              ws={ws}
              lang={lang}
              onClose={() => setSpellAll(false)}
              onQuota={(r) => quotaGate.show('write', r)}
            />
          )}
        </div>
      )}
      {msgs.length === 0 && (
        <div className="ai-as-starters">
          {starters.map((s) => (
            <button
              key={s}
              type="button"
              className="btn btn-secondary btn-sm"
              aria-disabled={cut || undefined}
              onClick={() => !cut && void send(s)}
            >
              {s}
            </button>
          ))}
        </div>
      )}
      <Composer
        className="ai-as-form"
        label={t('ai.assistant.label')}
        placeholder={t('ai.assistant.placeholder')}
        maxLength={2000}
        value={draft}
        onValueChange={setDraft}
        submitLabel={t('ai.assistant.send')}
        submitKey={t('ai.assistant.enterKey')}
        describedBy="ai-as-cleared"
        disabled={cut}
        trailing={
          <ModelEffortMenu
            value={{ model, effort }}
            onChange={(c) => savePrefs({ assistantChoice: fitChoice(c, cap, models) })}
            models={models}
            cap={cap}
          />
        }
        stop={busy ? { label: t('ai.assistant.stop'), onStop: () => ctrl.current?.abort() } : undefined}
        onSubmit={() => void send(draft)}
        renderInput={(props) => (
          <textarea
            {...props}
            disabled={cut || undefined}
            ref={(el) => {
              input.current = el;
              if (typeof props.ref === 'function') props.ref(el);
            }}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              props.onKeyDown?.(e);
              // Échap ferme le panneau aussi depuis le champ (le raccourci global ignore la saisie)
              if (e.key === 'Escape' && !e.defaultPrevented) onClose();
            }}
          />
        )}
      />
      <p className="fd-composer__context ai-as-cleared" id="ai-as-cleared">
        <History aria-hidden="true" />
        {t('ai.assistant.cleared')}
      </p>
    </div>
  );
}
