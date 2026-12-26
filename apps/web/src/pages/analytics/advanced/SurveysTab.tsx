import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import {
  abResults,
  abTestsOf,
  choiceResults,
  stepPositions,
  surveyOverview,
  surveyResults,
  surveyTexts,
} from '../api';
import {
  lastSurveyDemo,
  orderDemos,
  rememberSurveyDemo,
  surveyDemo,
  type OverviewRow,
  type SurveyDemo,
} from './surveyDemos';
import type { Source } from '../analyticsShared';
import { formatDate, formatNumber } from '../../../lib/format';
import { Loading } from '../../../components/guards';
import { abOutcome, type AbCounts } from '../../editor/ab/abResult';
import { Empty, Select, StatusBadge } from '@flowdsiml/ui';
import { ListChecks } from 'lucide-react';

export interface SurveyQuestion {
  id: string;
  type: 'single' | 'multiple' | 'truefalse' | 'nps' | 'text';
  prompt: string;
  responses: number;
  nps: { histogram: number[]; score: number | null } | null;
  choices: Array<{ id: string; label: string; n: number }> | null;
}
interface ChoiceStep {
  stepId: string;
  choices: Array<{ label: string; visitors: number; completed: number }>;
}
interface AbRow {
  id: string;
  step_id: string;
  status: string;
  goal: string;
  label_b: string;
  started_at: string;
  ended_at: string | null;
  counts: AbCounts | null;
}

/** Score de recommandation affiché seulement à partir de 20 réponses (calculé en base). */
export const NPS_MIN = 20;
const pct = (n: number, d: number) => (d ? Math.round((100 * n) / d) : 0);

/**
 * L19-03 : résultats des tests A/B, des sondages (note de 0 à 10, choix, réponses écrites) et des
 * menus de choix d'une démo. Les réponses écrites ne sont lues que par les éditeurs (survey_texts).
 */
export function SurveysTab({
  wsId,
  demo,
  onDemo,
  demos,
  days,
  source,
  segment,
  onClearFilters,
  canEdit,
}: {
  wsId: string;
  /** Démo du filtre du haut (vide : toutes). */
  demo: string;
  onDemo: (id: string) => void;
  demos: Array<{ id: string; title: string }>;
  days: number;
  /** Filtre « Source » du haut de la page (vide : toutes les sources). */
  source: Source | '';
  /** Lot 3 : filtre « Ajouter un filtre » (segment enregistré ou conditions), null sans filtre. */
  segment: object | null;
  /** Retire la source et les puces de filtre (état vide filtré). */
  onClearFilters: () => void;
  canEdit: boolean;
}) {
  const { t } = useTranslation();
  // SG-01 : démos qui ont des sondages sur la période (null : pas encore lu)
  const [overview, setOverview] = useState<OverviewRow[] | null>(null);
  useEffect(() => {
    let off = false;
    void surveyOverview({
      p_workspace: wsId,
      p_from: new Date(Date.now() - days * 86400_000).toISOString(),
      p_to: new Date().toISOString(),
    }).then(({ data }) => !off && setOverview(data ?? []));
    return () => {
      off = true;
    };
  }, [wsId, days]);
  const ordered = useMemo(() => orderDemos(demos, overview ?? []), [demos, overview]);
  const [chosen, setChosen] = useState(() => lastSurveyDemo(wsId));
  // Sans filtre ni choix, la démo attend la liste ; ouverte d'office, elle ne change plus quand la période change
  const auto = useRef('');
  const wanted = surveyDemo(demo, chosen, ordered);
  const known = !!demo || demos.some((d) => d.id === chosen);
  if (!known && overview && demos.length && !demos.some((d) => d.id === auto.current)) auto.current = wanted;
  const target = known ? wanted : auto.current;
  const choose = (id: string) => {
    if (demo) return onDemo(id);
    setChosen(id);
    rememberSurveyDemo(wsId, id);
  };
  const [res, setRes] = useState<{
    questions: SurveyQuestion[];
    choices: ChoiceStep[];
    ab: AbRow[];
    steps: Map<string, { position: number; title: string }>;
  } | null>(null);
  const [texts, setTexts] = useState<SurveyQuestion | null>(null);

  const segKey = JSON.stringify(segment);
  const isFiltered = !!source || !!segment;
  useEffect(() => {
    if (!target) return;
    setRes(null);
    const from = new Date(Date.now() - days * 86400_000).toISOString();
    // p_source toujours passé (null : toutes les sources) : il désigne la signature filtrée de la base
    const range = { p_demo: target, p_source: source || null, p_from: from, p_to: new Date().toISOString() };
    // Lot 3 : p_segment seulement avec un filtre (la signature sans p_segment reste celle de toujours)
    const filtered = segment ? { ...range, p_segment: segment as never } : range;
    void Promise.all([
      surveyResults(filtered),
      choiceResults(filtered),
      abTestsOf(target, from),
      stepPositions(target),
    ]).then(async ([q, c, a, s]) => {
      const ab = ((a.data ?? []) as Omit<AbRow, 'counts'>[]).slice(0, 6);
      const counts = await Promise.all(ab.map((x) => abResults({ p_test: x.id, p_goal: x.goal })));
      setRes({
        questions: (q.data ?? []) as unknown as SurveyQuestion[],
        choices: (c.data ?? []) as unknown as ChoiceStep[],
        ab: ab.map((x, i) => ({ ...x, counts: (counts[i]?.data as unknown as AbCounts) ?? null })),
        steps: new Map(
          ((s.data ?? []) as Array<{ id: string; position: number; title: string }>).map((x) => [x.id, x]),
        ),
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, days, source, segKey]);

  if (!target && demos.length) return <Loading />;
  if (!target) return <div className="card empty">{t('analytics.adv.tests.empty')}</div>;
  // Recette UX d8d7e8c6 (P2) : menu nommé et expliqué, la barre du haut disant « Toutes les démos »
  const picker = !demo && (
    <div className="l19-pick">
      <label className="fd-label" htmlFor="l19-pick">
        {t('analytics.adv.tests.pickLabel')}
      </label>
      <Select
        id="l19-pick"
        size="sm"
        className="l19-picker"
        aria-describedby="l19-pick-help"
        value={target}
        onChange={(e) => choose(e.target.value)}
      >
        {ordered.map((d) => (
          <option key={d.id} value={d.id}>
            {d.items ? `${d.title} · ${d.items}` : d.title}
          </option>
        ))}
      </Select>
      <p className="help l19-pick-help" id="l19-pick-help">
        {t('analytics.adv.tests.pickHelp')}
      </p>
    </div>
  );
  // Même enveloppe pendant le chargement : la liste ouverte ne se referme pas à l'arrivée des résultats
  if (!res)
    return (
      <div className="l19">
        {picker}
        <Loading />
      </div>
    );
  const stepNo = (id: string) => (res.steps.get(id)?.position ?? -1) + 1;
  const empty = !res.ab.length && !res.questions.length && !res.choices.length;

  return (
    <div className="l19">
      {picker}
      {empty &&
        (isFiltered ? (
          // Lot 3 (EMPTY-01) : vide à cause des filtres, une action pour les retirer
          <Empty
            live
            icon={<ListChecks />}
            title={t('analytics.adv.tests.emptyFilteredTitle')}
            body={t('analytics.adv.tests.emptyFiltered')}
            action={
              <button type="button" className="btn btn-secondary" onClick={onClearFilters}>
                {t('analytics.clearFilters')}
              </button>
            }
          />
        ) : (
          <Empty
            live
            icon={<ListChecks />}
            title={t('analytics.adv.tests.emptyTitle')}
            body={t('analytics.adv.tests.empty')}
          >
            <OtherDemos demos={ordered.filter((d) => d.items > 0 && d.id !== target)} onPick={choose} />
          </Empty>
        ))}
      <div className="l19-grid">
        {res.ab.map((x) => (
          <AbCard
            key={x.id}
            ab={x}
            step={stepNo(x.step_id)}
            demo={target}
            scoped={isFiltered || days !== 30}
          />
        ))}
        {res.questions.map((q) =>
          q.type === 'nps' ? (
            <NpsCard key={q.id} q={q} />
          ) : q.type === 'text' ? (
            // L19-03 : réponse écrite en pleine largeur (pas de vide à droite)
            <div key={q.id} className="card chart-card l19-wide">
              <h2 className="t-h3">{q.prompt || t('analytics.adv.tests.textQuestion')}</h2>
              <p className="t-caption muted">{t('analytics.adv.tests.textCount', { count: q.responses })}</p>
              {canEdit && q.responses > 0 ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTexts(q)}>
                  {t('analytics.adv.tests.seeTexts', { count: q.responses })}
                </button>
              ) : (
                !canEdit && <p className="help">{t('analytics.adv.tests.textsEditors')}</p>
              )}
            </div>
          ) : (
            <div key={q.id} className="card chart-card">
              <h2 className="t-h3">{q.prompt}</h2>
              <p className="t-caption muted">{t('analytics.adv.tests.responses', { count: q.responses })}</p>
              <Bars rows={(q.choices ?? []).map((c) => ({ label: c.label, value: pct(c.n, q.responses) }))} />
            </div>
          ),
        )}
        {res.choices.map((c) => {
          const total = c.choices.reduce((s, x) => s + x.visitors, 0);
          const step = res.steps.get(c.stepId);
          return (
            <div key={c.stepId} className="card chart-card l19-wide">
              <h2 className="t-h3">
                {t('analytics.adv.tests.choiceTitle', {
                  n: (step?.position ?? -1) + 1,
                  title: step?.title || '—',
                })}
              </h2>
              <p className="t-caption muted">{t('analytics.adv.tests.visitors', { count: total })}</p>
              <Bars rows={c.choices.map((x) => ({ label: x.label, value: pct(x.visitors, total) }))} />
              <p className="t-caption muted l19-after">
                {t('analytics.adv.tests.after', {
                  values: c.choices
                    .map((x) => `${x.label}\u00a0${pct(x.completed, x.visitors)}\u00a0%`)
                    .join(', '),
                })}
              </p>
            </div>
          );
        })}
      </div>
      {texts && <TextsDrawer demo={target} q={texts} onClose={() => setTexts(null)} />}
    </div>
  );
}

/** Démos nommées dans l'état vide ; au-delà, « et n autres » (le menu les liste toutes). */
const OTHERS_MAX = 5;
/** SG-01 : la démo choisie n'a rien, ces démos ont des sondages ou des tests. Un nom ouvre la sienne. */
function OtherDemos({ demos, onPick }: { demos: SurveyDemo[]; onPick: (id: string) => void }) {
  const { t } = useTranslation();
  if (!demos.length) return null;
  const more = demos.length - OTHERS_MAX;
  return (
    <p className="l19-others">
      {t('analytics.adv.tests.others', { count: demos.length })}{' '}
      {demos.slice(0, OTHERS_MAX).map((d, i) => (
        <span key={d.id}>
          {i > 0 && ', '}
          <button type="button" className="l19-link" onClick={() => onPick(d.id)}>
            {d.title}
          </button>
        </span>
      ))}
      {more > 0 && ` ${t('analytics.adv.tests.othersMore', { count: more })}`}.
    </p>
  );
}

function Bars({ rows }: { rows: Array<{ label: string; value: number }> }) {
  return (
    <div className="col l19-bars">
      {rows.map((r, i) => (
        <div key={i} className="hbar">
          <span>{r.label}</span>
          <span className="tr" aria-hidden="true">
            <span style={{ width: `${r.value}%` }} />
          </span>
          <span className="num">{r.value}&#8239;%</span>
        </div>
      ))}
    </div>
  );
}

export function NpsCard({ q }: { q: SurveyQuestion }) {
  const { t } = useTranslation();
  const h = q.nps?.histogram ?? Array(11).fill(0);
  const max = Math.max(1, ...h);
  const score = q.nps?.score ?? null;
  return (
    <div className="card chart-card">
      <h2 className="t-h3">{t('analytics.adv.tests.npsTitle')}</h2>
      <p className="t-caption muted l19-q">
        {t('analytics.adv.tests.question', { q: q.prompt })} ·{' '}
        {t('analytics.adv.tests.responses', { count: q.responses })}
      </p>
      {score === null || q.responses < NPS_MIN ? (
        <p className="muted">{t('analytics.adv.tests.npsTooFew', { count: q.responses })}</p>
      ) : (
        <div className="row l19-score">
          <span className="l19-big">{score > 0 ? `+${score}` : score}</span>
          <span className="t-caption muted">{t('analytics.adv.tests.npsDef')}</span>
        </div>
      )}
      <div
        className="nps"
        /* §18.6 : barres empilées du NPS, accolées */ data-gap-exempt=""
        role="img"
        aria-label={t('analytics.adv.tests.npsAria', {
          values: h.map((n, i) => `${i}\u00a0: ${n}`).join(', '),
        })}
      >
        {h.map((n, i) => (
          <div key={i} className={`b${i >= 7 ? ' p' : ''}`}>
            <span style={{ height: `${Math.round((100 * n) / max)}px` }} />
            {i}
          </div>
        ))}
      </div>
    </div>
  );
}

function AbCard({ ab, step, demo, scoped }: { ab: AbRow; step: number; demo: string; scoped: boolean }) {
  const { t } = useTranslation();
  const c = ab.counts;
  const out = c ? abOutcome(c) : null;
  const rate = (v: { visitors: number; reached: number }) => pct(v.reached, v.visitors);
  const day = Math.max(1, Math.ceil((Date.now() - new Date(ab.started_at).getTime()) / 86400_000));
  return (
    <div className="card chart-card">
      <div className="row between">
        <h2 className="t-h3">{t('analytics.adv.tests.abTitle', { n: step })}</h2>
        {ab.status === 'running' ? (
          <StatusBadge tone="info">{t('editor.ab.running', { n: day })}</StatusBadge>
        ) : (
          <StatusBadge tone="neutral">{t('analytics.adv.tests.abEnded')}</StatusBadge>
        )}
      </div>
      <p className="t-caption muted l19-q">
        {t('editor.ab.goal')}&#8239;: {t(`editor.ab.goal_${ab.goal}`)}
        {/* Lot 3 (arbitrage du chef) : un test A/B compte depuis son début, hors période et hors filtres */}
        {' · '}
        {t('analytics.adv.tests.abSinceStart')}
      </p>
      {/* Recette UX d8d7e8c6 (P3) : filtre ou période autre que 30 jours actif */}
      {scoped && <p className="t-caption muted">{t('analytics.adv.tests.abScoped')}</p>}
      {c && (
        <div className="l19-ab">
          {(['A', 'B'] as const).map((v) => (
            <div key={v} className={`vc${out?.leader === v ? ' best' : ''}`}>
              <span className="row">
                <span className={`abv ${v.toLowerCase()}`} aria-hidden="true">
                  {v}
                </span>
                <b>{v === 'A' ? t('editor.ab.original') : ab.label_b || t('editor.ab.defaultLabel')}</b>
              </span>
              <span className="l19-rate">{rate(c[v])}&#8239;%</span>
              <span className="t-caption muted">
                {t('editor.ab.visitors', { count: c[v].visitors, n: formatNumber(c[v].visitors) })}
              </span>
            </div>
          ))}
        </div>
      )}
      <p className="l19-ab-lead">
        <b>
          {!out || out.tooFew
            ? t('editor.ab.tooFew')
            : out.leader
              ? t('editor.ab.leads', { v: out.leader, points: out.points, n: formatNumber(out.total) })
              : t('editor.ab.tie', { n: formatNumber(out.total) })}
        </b>
      </p>
      <p className="t-caption muted">{t('editor.ab.reliable')}</p>
      <Link className="btn btn-secondary btn-sm" to={`/demos/${demo}/edit`}>
        {t('analytics.openInEditor')}
      </Link>
    </div>
  );
}

/** Réponses écrites (tiroir) : date et texte, identité d'un apprenant identifié seulement. */
function TextsDrawer({ demo, q, onClose }: { demo: string; q: SurveyQuestion; onClose: () => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<Array<{ at: string; text: string; learner: string | null }> | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    void surveyTexts({ p_demo: demo, p_question: q.id }).then(({ data }) =>
      setRows((data ?? []) as unknown as Array<{ at: string; text: string; learner: string | null }>),
    );
  }, [demo, q.id]);
  return (
    <dialog ref={ref} className="mk l19-drawer" aria-labelledby="l19-tx" onClose={onClose}>
      <div className="modal-head">
        <h2 id="l19-tx">{t('analytics.adv.tests.textsTitle')}</h2>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
          aria-label={t('common.close')}
          onClick={() => ref.current?.close()}
        >
          <X aria-hidden="true" />
        </button>
      </div>
      <div className="modal-body">
        <p className="t-caption muted">{q.prompt}</p>
        {!rows ? (
          <Loading />
        ) : (
          <ul className="l19-texts">
            {rows.map((r, i) => (
              <li key={i}>
                <p>{r.text}</p>
                <span className="t-caption muted">
                  {formatDate(r.at)}
                  {r.learner ? ` · ${r.learner}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </dialog>
  );
}
