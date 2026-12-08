import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen, FileText, History, Search, Sparkles, TriangleAlert } from 'lucide-react';
import type { OrbState } from '@flowdsiml/orb';
import type { agent } from '@flowdsiml/core';
import { Composer } from '@flowdsiml/ui';
import { Orb } from '../components/Orb';
import { useAuth } from '../auth/AuthProvider';
import { useWorkspace } from '../workspace/WorkspaceProvider';
import { aiBlock, useAiStatus, useAssistantMenu } from '../lib/ai';
import type { DemoEditor } from '../pages/editor/useDemoEditor';
import { asSettings } from '../pages/editor/types';
import { ModelEffortMenu } from './ModelEffortMenu';
import { ShieldMenu } from './ShieldMenu';
import { DEFAULT_CHOICE, fitChoice } from './effortChoice';
import { mentionModelLabel } from './modelMention';
import { parseReply, type Inline } from './agentReply';
import { useAgentRun } from './useAgentRun';
import type { Item } from './agentRun';
import type { DemoSnapshot } from './agentTools';
import { useBlockText } from './AiWrite';
import './agent.css';

/**
 * AGENT-01 A2b : l'assistant de l'éditeur parle à l'agent (drapeau AGENT_ENABLED, lib/env.ts). Lecture, aide et
 * réponses en étapes (§3), journal en `role="log"` sans annonce et région d'annonce polie séparée (§5.4), Arrêter,
 * bouclier (§4.4), question de précision. L'agent ne navigue jamais : rien ici ne change d'écran, de panneau, d'étape
 * ni de focus en dehors du composeur (§0).
 */
export function AgentPanel({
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
  const blockText = useBlockText();
  const { status } = useAiStatus(ws);
  const { current } = useWorkspace();
  const viewer = current?.role === 'viewer';
  const { prefs, savePrefs } = useAuth();
  const asstMenu = useAssistantMenu(ws);
  const models = asstMenu?.models ?? [];
  const cap = asstMenu?.effort ?? { cap: 'balanced' as const, by: 'plan' as const };
  const chosen = prefs.assistantChoice ?? DEFAULT_CHOICE;
  const { model, effort } = asstMenu ? fitChoice(chosen, cap, models) : chosen;
  // §2.1 : mode gardé le temps du panneau ; un Lecteur est en lecture seule
  const [modeWanted, setMode] = useState<agent.AgentMode>('ask');
  const mode: agent.AgentMode = viewer ? 'read' : modeWanted;
  const lang = asSettings(editor.demo!.settings).locale === 'en' ? 'en' : 'fr';
  const [draft, setDraft] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);

  // Orbe v4 : Réception puis Réflexion à l'envoi, Parole pendant le flux, Arrêt à la fin, Erreur sur un échec
  const [orb, setOrb] = useState<OrbState>('stopped');
  const onEvent = useCallback((e: agent.AgentEvent) => {
    if (e.type === 'start') setOrb('thinking');
    else if (e.type === 'delta') setOrb('speaking');
    else if (e.type === 'done' && e.stopReason !== 'tool_use') setOrb('stopped');
    else if (e.type === 'stopped') setOrb('stopped');
    else if (e.type === 'error') setOrb('error');
  }, []);
  const snapshot = useCallback(
    (): DemoSnapshot => ({
      title: editor.demo!.title,
      steps: editor.steps,
      chapters: editor.chapters,
      hotspots: editor.hotspots,
      settings: asSettings(editor.demo!.settings) as Record<string, unknown>,
    }),
    [editor],
  );
  const { view, send, stop } = useAgentRun(
    { ws, demo: editor.demo!.id, lang, model, effort, mode, snapshot },
    onEvent,
  );
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [view.items]);

  const cut = aiBlock(status, 'assistant') === 'unavailable';
  const submit = (text: string) => {
    if (!text.trim() || view.busy || cut) return;
    setOrb('receiving');
    send(text);
    setDraft('');
    input.current?.focus();
  };
  const named = mentionModelLabel(model, models, t('ai.model.auto'));
  const mention = named
    ? t('ai.mentionModel', {
        model: t('ai.model.summary', { model: named, effort: t(`ai.effort.${effort}`) }),
      })
    : t('ai.mention');
  const starters = [t('ai.assistant.s1'), t('ai.assistant.s2'), t('ai.assistant.s3')];
  const lead = view.items.length ? document.getElementById('ed-tool-lead') : null;
  const announce = view.announce
    ? view.announce.key.startsWith('q:')
      ? view.announce.key.slice(2)
      : t(view.announce.key, { defaultValue: t('agent.error.generic') })
    : '';

  return (
    <div className="ai-assistant">
      {lead && createPortal(<Orb state={orb} size={24} className="ai-as-orb-sm" />, lead)}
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
      {/* §5.4 : le journal ne s'annonce pas (le flux s'écrit mot à mot) ; la région polie dit l'essentiel */}
      <div
        className="ai-suggest-body ai-as-log"
        ref={log}
        role="log"
        aria-live="off"
        aria-busy={view.busy}
        aria-label={t('agent.log')}
        // Journal qui défile : atteignable au clavier pour le lire (axe, scrollable-region-focusable)
        tabIndex={0}
      >
        {view.items.map((it, i) => (
          <AgentItem
            key={i}
            item={it}
            mention={mention}
            onChoice={(c) => submit(c)}
            onOther={() => input.current?.focus()}
            busy={view.busy}
          />
        ))}
      </div>
      <p className="sr-only" role="status" aria-live="polite" data-announce={view.announce?.n ?? 0}>
        {announce}
      </p>
      {view.items.length === 0 && (
        <div className="ai-as-empty">
          <Orb state={orb} size={96} className="ai-as-orb" />
          <p className="ai-as-empty-t">{t('ai.assistant.emptyTitle')}</p>
        </div>
      )}
      {view.items.length === 0 && (
        <div className="ai-as-starters">
          {starters.map((s) => (
            <button
              key={s}
              type="button"
              className="btn btn-secondary btn-sm"
              aria-disabled={cut || undefined}
              onClick={() => submit(s)}
            >
              {s}
            </button>
          ))}
        </div>
      )}
      {/* §4.4 : hors du mode par défaut, une pastille rappelle le mode actif au-dessus du champ */}
      {mode !== 'ask' && (
        <p className="ai-ag-modepill">{t('agent.mode.pill', { mode: t(`agent.mode.${mode}`) })}</p>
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
        tools={<ShieldMenu value={mode} onChange={setMode} viewer={viewer} />}
        trailing={
          <ModelEffortMenu
            value={{ model, effort }}
            onChange={(c) => savePrefs({ assistantChoice: fitChoice(c, cap, models) })}
            models={models}
            cap={cap}
          />
        }
        stop={view.busy ? { label: t('ai.assistant.stop'), onStop: stop } : undefined}
        onSubmit={() => submit(draft)}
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
              // §4.5 : Ctrl (ou Cmd) + . arrête la réponse
              if ((e.ctrlKey || e.metaKey) && e.key === '.' && view.busy) {
                e.preventDefault();
                stop();
              } else if (e.key === 'Escape' && !e.defaultPrevented) onClose();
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

function Parts({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) =>
        p.strong ? (
          <strong key={i}>{p.text}</strong>
        ) : p.em ? (
          <em key={i}>{p.text}</em>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

/** Toute la réponse dans une seule bulle (recette UX A2b) : paragraphes et listes ; source et mention dessous. */
function Reply({ text }: { text: string }) {
  if (!text) return null;
  return (
    <div className="ai-as-text ai-ag-reply">
      {parseReply(text).map((b, i): ReactNode =>
        b.kind === 'p' ? (
          <p key={i}>
            <Parts parts={b.parts} />
          </p>
        ) : b.kind === 'ol' ? (
          <ol key={i} className="ai-ag-steps" start={b.start}>
            {b.items.map((it, j) => (
              <li key={j}>
                <Parts parts={it} />
              </li>
            ))}
          </ol>
        ) : (
          <ul key={i} className="ai-ag-list">
            {b.items.map((it, j) => (
              <li key={j}>
                <Parts parts={it} />
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

function AgentItem({
  item,
  mention,
  onChoice,
  onOther,
  busy,
}: {
  item: Item;
  mention: string;
  onChoice: (c: string) => void;
  /** « Autre… » : la personne écrit sa réponse dans le champ (la question reste affichée). */
  onOther: () => void;
  busy: boolean;
}) {
  const { t } = useTranslation();
  switch (item.kind) {
    case 'user':
      return (
        <div className="ai-as-msg is-user">
          <p className="ai-as-author sr-only">{t('ai.assistant.you')}</p>
          <p className="ai-as-text">{item.text}</p>
        </div>
      );
    case 'reply':
      return (
        <div className="ai-as-msg is-assistant">
          <p className="ai-as-author sr-only">{t('ai.assistant.name')}</p>
          {item.searching && (
            <p className="ai-ag-note">
              <Search aria-hidden="true" />
              {t('agent.searching')}
            </p>
          )}
          <Reply text={item.text} />
          {item.articles.length > 0 && (
            <p className="ai-ag-source">
              <BookOpen aria-hidden="true" />
              {t('agent.source', { titles: item.articles.join(' · ') })}
            </p>
          )}
          {item.done && item.text && (
            <p className="ai-mention">
              <Sparkles aria-hidden="true" />
              {mention}
            </p>
          )}
        </div>
      );
    case 'card':
      return (
        <p className={`ai-ag-card is-${item.state}`}>
          <FileText aria-hidden="true" />
          {t(`agent.tool.${item.tool}`, { defaultValue: t('agent.tool.default') })}
          <span className="ai-ag-card__state">{t(`agent.card.${item.state}`)}</span>
        </p>
      );
    case 'question':
      return (
        <div className="ai-as-msg is-assistant">
          <p className="ai-as-text">{item.text}</p>
          {!item.answered && item.choices.length > 0 && (
            <div className="ai-ag-choices" role="group" aria-label={item.text}>
              {item.choices.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  aria-disabled={busy || undefined}
                  onClick={() => !busy && onChoice(c)}
                >
                  {c}
                </button>
              ))}
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOther}>
                {t('agent.other')}
              </button>
            </div>
          )}
        </div>
      );
    case 'stopped':
      return <p className="ai-ag-note">{t('agent.stopped')}</p>;
    case 'error':
      return (
        <p className="ai-ag-error">
          <TriangleAlert aria-hidden="true" />
          {t(`agent.error.${item.code}`, { defaultValue: t('agent.error.generic') })}
        </p>
      );
  }
}
