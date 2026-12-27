import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ChevronDown,
  ChevronRight,
  FileText,
  History,
  LocateFixed,
  MessageSquare,
  MousePointerClick,
  ShieldCheck,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import type { DemoEditor } from '../useDemoEditor';
import { agentLogOf, listMembers } from '../api';
import { useAuth } from '../../../auth/AuthProvider';
import { isOnline } from '../../../lib/demoState';
import { useWorkspace } from '../../../workspace/WorkspaceProvider';
import { useAgentRestore } from './useAgentRestore';
import { VarText } from '../../../components/VarChip';
import { Detail } from '../../../assistant/AgentActions';
import type { PreviewLine } from '../../../assistant/agentEdits';
import { useVarCatalog } from '../../../lib/varCatalog';
import {
  groupLog,
  iconOf,
  restoreStateOf,
  stepIdOf,
  linesOf,
  manualOf,
  stillOnline,
  DELETE_TOOLS,
  targetOf,
  timeFr,
  valuesOf,
  type LogRow,
  type RunGroup,
} from './historyModel';
import { ManualDeletion } from './ManualDeletion';
import { RestoreButton, RestoreNotes, type RestoreProps } from './RestoreParts';
import './history.css';
import { intlLocale } from '@flowdsiml/core';

/**
 * AGENT-01 · Historique de la démo (spec docs/ux/specs/agent-01-historique.md, maquette historique.html) : panneau
 * d'outil qui lit `demo_agent_log`. Par jour, une carte par demande, une ligne par action ; « Voir » montre l'avant /
 * l'après (variables en pastille), « Aller à l'étape » sélectionne l'étape sans fermer le panneau. On n'annule pas
 * d'ici ; AGENT-03 : les suppressions de l'assistant s'y rétablissent pendant 30 jours (« Rétablir »). AG3-6 : les
 * étapes supprimées à la main aussi, avec un filtre « Suppressions ».
 */
const PAGE = 50;
const ICONS = { bubble: MessageSquare, step: FileText, cta: MousePointerClick, texts: Type, delete: Trash2 };

export function HistoryPanel({
  editor,
  onGoToStep,
  deletions,
  onDeletions,
}: {
  editor: DemoEditor;
  onGoToStep: (index: number) => void;
  /** Filtre « Suppressions » (AG3-6). */
  deletions: boolean;
  onDeletions: (on: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const demoId = editor.demo!.id;
  const [rows, setRows] = useState<LogRow[] | null>(null);
  const [error, setError] = useState(false);
  const [more, setMore] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const catalog = useVarCatalog(editor.variables);
  const labelOf = (key: string) => catalog.find((c) => c.key === key)?.label;
  const { can } = useWorkspace();

  const asked = useRef(0);
  const load = useCallback(
    async (from: number) => {
      // Filtre changé entre-temps : la réponse d'avant est ignorée
      const turn = ++asked.current;
      setError(false);
      const { data, error: e } = await agentLogOf(demoId, from, PAGE, deletions ? DELETE_TOOLS : undefined);
      if (turn !== asked.current) return;
      if (e) return setError(true);
      const page = (data ?? []) as LogRow[];
      setRows((prev) => (from === 0 ? page : [...(prev ?? []), ...page]));
      setMore(page.length === PAGE);
    },
    [demoId, deletions],
  );
  const reload = useCallback(() => void load(0), [load]);
  const restorer = useAgentRestore(editor, onGoToStep, reload);
  const now = useMemo(() => new Date(), []);
  const rs: RestoreProps = {
    can: can('demo.edit'),
    stateOf: (row: LogRow) => restoreStateOf(row, now, restorer.ctx),
    onlineOf: (row: LogRow) =>
      stillOnline(row, isOnline(editor.demo!) ? editor.demo!.current_version_id : null),
    onRestore: (row: LogRow) => void restorer.restore(row),
    busy: restorer.busy,
  };
  // Une étape supprimée ou revenue pendant que le panneau est ouvert : la liste suit
  const present = editor.steps.map((s) => s.id).join();
  useEffect(() => {
    void load(0);
  }, [load, present]);
  useEffect(() => {
    // Noms des membres : « Alice », « Vous », « Ancien membre »
    void listMembers({ p_workspace: editor.demo!.workspace_id }).then(({ data }) =>
      setNames(Object.fromEntries((data ?? []).map((m) => [m.user_id, m.full_name || m.email]))),
    );
  }, [editor.demo]);

  const days = useMemo(() => (rows ? groupLog(rows, now) : []), [rows, now]);
  const who = (id: string) =>
    id === user?.id ? t('history.you') : t('history.with', { name: names[id] ?? t('history.former') });
  const dayTitle = (day: string) =>
    day === 'today' || day === 'yesterday'
      ? t(`history.${day}`)
      : new Date(`${day}T12:00:00`).toLocaleDateString(intlLocale(i18n.language), {
          day: 'numeric',
          month: 'short',
          ...(day.startsWith(String(now.getFullYear())) ? {} : { year: 'numeric' }),
        });

  const empty = (title: string, body: string, retry?: boolean) => (
    <div className="hi-body hi-empty">
      <span className="hi-et">
        <History aria-hidden="true" />
      </span>
      <b>{title}</b>
      <p>{body}</p>
      {retry && (
        <button type="button" className="btn btn-secondary" onClick={() => void load(0)}>
          {t('history.retry')}
        </button>
      )}
    </div>
  );

  return (
    <section className="hi-panel" aria-label={t('history.title')}>
      <p className="hi-intro">{t('history.intro')}</p>
      <div className="segmented hi-filter" role="radiogroup" aria-label={t('history.filter')}>
        {([false, true] as const).map((only) => (
          <button
            key={String(only)}
            type="button"
            role="radio"
            aria-checked={deletions === only}
            onClick={() => onDeletions(only)}
          >
            {t(only ? 'history.filterDeletions' : 'history.filterAll')}
          </button>
        ))}
      </div>
      {error && !rows ? (
        empty(t('history.errorTitle'), t('history.errorBody'), true)
      ) : !rows ? (
        <div className="hi-body" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="hi-skel" />
          ))}
        </div>
      ) : !rows.length ? (
        empty(
          t(deletions ? 'history.emptyDeletionsTitle' : 'history.emptyTitle'),
          t(deletions ? 'history.emptyDeletionsBody' : 'history.emptyBody'),
        )
      ) : (
        <div className="hi-body">
          {days.map((d) => (
            <div key={d.day}>
              <h3 className="hi-day">{dayTitle(d.day)}</h3>
              {d.runs.map((r) =>
                manualOf(r.rows[0]!) ? (
                  <ManualDeletion
                    key={r.key}
                    row={r.rows[0]!}
                    mine={r.user === user?.id}
                    name={names[r.user] ?? t('history.former')}
                    rs={rs}
                  />
                ) : (
                  <Run
                    key={r.key}
                    run={r}
                    open={d.day === 'today'}
                    who={who(r.user)}
                    editor={editor}
                    labelOf={labelOf}
                    onGoToStep={onGoToStep}
                    rs={rs}
                  />
                ),
              )}
            </div>
          ))}
          {more && (
            <button
              type="button"
              className="btn btn-secondary hi-more"
              onClick={() => void load(rows.length)}
            >
              {t('history.more')}
            </button>
          )}
        </div>
      )}
      {restorer.dialog}
    </section>
  );
}

function Run({
  run,
  open: initial,
  who,
  editor,
  labelOf,
  onGoToStep,
  rs,
}: {
  run: RunGroup;
  open: boolean;
  who: string;
  editor: DemoEditor;
  labelOf: (key: string) => string | undefined;
  onGoToStep: (index: number) => void;
  rs: RestoreProps;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(initial);
  const sub = t('history.runMeta', { time: timeFr(run.at), count: run.rows.length });
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <section className="hi-run">
      <header className="hi-rh">
        <span className="hi-ava">
          <Sparkles aria-hidden="true" />
        </span>
        <span className="hi-rtx">
          <b>{who}</b>
          <small>{sub}</small>
        </span>
        <button
          type="button"
          className="hi-ib"
          aria-expanded={open}
          aria-label={t(open ? 'history.collapse' : 'history.expand', { what: `${who}, ${sub}` })}
          onClick={() => setOpen((o) => !o)}
        >
          <Chevron aria-hidden="true" />
        </button>
      </header>
      {open && (
        <ul className="hi-its">
          {run.rows.map((row) => (
            <Item key={row.id} row={row} editor={editor} labelOf={labelOf} onGoToStep={onGoToStep} rs={rs} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Item({
  row,
  editor,
  labelOf,
  onGoToStep,
  rs,
}: {
  row: LogRow;
  editor: DemoEditor;
  labelOf: (key: string) => string | undefined;
  onGoToStep: (index: number) => void;
  rs: RestoreProps;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const Icon = ICONS[iconOf(row.tool)];
  const tg = targetOf(row.summary_params);
  const quiz = row.tool === 'set_question' || row.tool === 'add_questions';
  const target =
    row.tool === 'set_theme'
      ? t('agent.act.where.theme')
      : row.tool === 'set_voice_settings'
        ? t('agent.act.where.voiceSettings')
        : row.tool === 'set_player_settings'
          ? t('agent.act.where.playerSettings')
          : row.tool === 'set_spotlight'
            ? t('agent.act.where.spotlight')
            : row.tool === 'add_variable' || row.tool === 'set_variable' || row.tool === 'delete_variable'
              ? t('agent.act.where.variables')
              : quiz
                ? tg.count && tg.count > 1
                  ? t('agent.act.where.quiz', { count: tg.count })
                  : tg.bubble
                    ? t('agent.act.where.question', { n: tg.bubble })
                    : ''
                : tg.chapter
                  ? t('agent.act.where.chapter', { title: tg.chapter })
                  : tg.step
                    ? [
                        t('editor.stepN', { n: tg.step }),
                        tg.bubble ? t('agent.act.where.bubble', { n: tg.bubble }) : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : '';
  const before = valuesOf(row.before);
  const after = valuesOf(row.after);
  const lines = linesOf(row.summary_params);
  const hasDiff = lines.length > 0 || before.length > 0 || after.length > 0;
  const stepId = stepIdOf(row, (id) => editor.hotspots.find((h) => h.id === id)?.step_id);
  const stepIndex = stepId ? editor.steps.findIndex((s) => s.id === stepId) : -1;
  const diffId = `hi-diff-${row.id}`;
  // AGENT-03 : rétablir pendant 30 jours ; les lecteurs voient l'état, sans bouton
  const rst = rs.stateOf(row);
  const summary = t(row.summary_key, {
    count: tg.count ?? 1,
    lang: tg.lang ? t(`agent.act.langIn.${tg.lang}`) : '',
    defaultValue: t('agent.act.tool.default'),
  }).trim();
  const show = (xs: string[]) =>
    xs.length ? (
      xs.map((x, i) => (
        <span key={i} className="hi-val">
          <VarText text={x} labelOf={labelOf} />
        </span>
      ))
    ) : (
      <span className="hi-muted">{t('history.emptyValue')}</span>
    );
  /** Ligne nommée en entier : plusieurs boutons « Voir » et « Rétablir » se suivent. */
  const what = target ? `${summary}, ${target}` : summary;
  return (
    <>
      <li className={`hi-it${rst.kind === 'purged' ? ' is-purged' : ''}`}>
        <span className="hi-iti">
          <Icon aria-hidden="true" />
        </span>
        <span className="hi-itx">
          <b>{summary}</b>
          {target && <small>{target}</small>}
          <RestoreNotes row={row} rs={rs} />
          {row.confirm_label && (
            <span className="hi-conf">
              <ShieldCheck aria-hidden="true" />
              {t('history.confirmed', { label: row.confirm_label })}
            </span>
          )}
        </span>
        <RestoreButton row={row} rs={rs} what={what} />
        {hasDiff && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            aria-expanded={open}
            aria-label={t(open ? 'history.hideOf' : 'history.viewOf', { what })}
            aria-controls={diffId}
            onClick={() => setOpen((o) => !o)}
          >
            {t(open ? 'history.hide' : 'history.view')}
          </button>
        )}
      </li>
      {open && (
        <li className="hi-diff" id={diffId}>
          {/* Réglages : mêmes lignes que la carte d'actions (pastille de couleur, mini-bulle, valeurs en mots) */}
          {lines.map((l, i) => (
            <p key={i} className="hi-set">
              <Detail line={{ ...l, kind: 'setting', step: 0 } as PreviewLine} labelOf={labelOf} />
            </p>
          ))}
          {!lines.length && !row.tool.startsWith('add_') && (
            <>
              <p className="hi-dl">{t('history.before')}</p>
              <p className="hi-old">{show(before)}</p>
            </>
          )}
          {!lines.length && !row.tool.startsWith('delete_') && (
            <>
              <p className="hi-dl">{t('history.after')}</p>
              <p className="hi-new">{show(after)}</p>
            </>
          )}
          {stepId &&
            (stepIndex >= 0 ? (
              <button type="button" className="hi-lk" onClick={() => onGoToStep(stepIndex)}>
                <LocateFixed aria-hidden="true" />
                {t('history.goTo', { n: stepIndex + 1 })}
              </button>
            ) : (
              <span className="hi-gone">{t('history.gone')}</span>
            ))}
        </li>
      )}
    </>
  );
}
