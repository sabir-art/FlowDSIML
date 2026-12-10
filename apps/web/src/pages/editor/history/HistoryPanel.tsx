import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { VarText } from '../../../components/VarChip';
import { Detail } from '../../../assistant/AgentActions';
import type { PreviewLine } from '../../../assistant/agentEdits';
import { useVarCatalog } from '../../../lib/varCatalog';
import {
  groupLog,
  iconOf,
  stepIdOf,
  linesOf,
  targetOf,
  timeFr,
  valuesOf,
  type LogRow,
  type RunGroup,
} from './historyModel';
import './history.css';
import { intlLocale } from '@flowdsiml/core';

/**
 * AGENT-01 · Historique de la démo (spec docs/ux/specs/agent-01-historique.md, maquette historique.html) : panneau
 * d'outil qui lit `demo_agent_log`. Par jour, une carte par demande, une ligne par action ; « Voir » montre l'avant /
 * l'après (variables en pastille), « Aller à l'étape » sélectionne l'étape sans fermer le panneau. Lecture seule : on
 * n'annule pas d'ici.
 */
const PAGE = 50;
const ICONS = { bubble: MessageSquare, step: FileText, cta: MousePointerClick, texts: Type, delete: Trash2 };

export function HistoryPanel({
  editor,
  onGoToStep,
}: {
  editor: DemoEditor;
  onGoToStep: (index: number) => void;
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

  const load = useCallback(
    async (from: number) => {
      setError(false);
      const { data, error: e } = await agentLogOf(demoId, from, PAGE);
      if (e) return setError(true);
      const page = (data ?? []) as LogRow[];
      setRows((prev) => (from === 0 ? page : [...(prev ?? []), ...page]));
      setMore(page.length === PAGE);
    },
    [demoId],
  );
  useEffect(() => {
    void load(0);
    // Noms des membres : « Alice », « Vous », « Ancien membre »
    void listMembers({ p_workspace: editor.demo!.workspace_id }).then(({ data }) =>
      setNames(Object.fromEntries((data ?? []).map((m) => [m.user_id, m.full_name || m.email]))),
    );
  }, [load, editor.demo]);

  const now = useMemo(() => new Date(), []);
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
      {error && !rows ? (
        empty(t('history.errorTitle'), t('history.errorBody'), true)
      ) : !rows ? (
        <div className="hi-body" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="hi-skel" />
          ))}
        </div>
      ) : !rows.length ? (
        empty(t('history.emptyTitle'), t('history.emptyBody'))
      ) : (
        <div className="hi-body">
          {days.map((d) => (
            <div key={d.day}>
              <h3 className="hi-day">{dayTitle(d.day)}</h3>
              {d.runs.map((r) => (
                <Run
                  key={r.key}
                  run={r}
                  open={d.day === 'today'}
                  who={who(r.user)}
                  editor={editor}
                  labelOf={labelOf}
                  onGoToStep={onGoToStep}
                />
              ))}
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
}: {
  run: RunGroup;
  open: boolean;
  who: string;
  editor: DemoEditor;
  labelOf: (key: string) => string | undefined;
  onGoToStep: (index: number) => void;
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
            <Item key={row.id} row={row} editor={editor} labelOf={labelOf} onGoToStep={onGoToStep} />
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
}: {
  row: LogRow;
  editor: DemoEditor;
  labelOf: (key: string) => string | undefined;
  onGoToStep: (index: number) => void;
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
  return (
    <>
      <li className="hi-it">
        <span className="hi-iti">
          <Icon aria-hidden="true" />
        </span>
        <span className="hi-itx">
          <b>
            {t(row.summary_key, {
              count: tg.count ?? 1,
              lang: tg.lang ? t(`agent.act.langIn.${tg.lang}`) : '',
              defaultValue: t('agent.act.tool.default'),
            }).trim()}
          </b>
          {target && <small>{target}</small>}
          {row.confirm_label && (
            <span className="hi-conf">
              <ShieldCheck aria-hidden="true" />
              {t('history.confirmed', { label: row.confirm_label })}
            </span>
          )}
        </span>
        {hasDiff && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            aria-expanded={open}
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
