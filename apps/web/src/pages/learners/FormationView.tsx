import { useTranslation } from 'react-i18next';
import { Award, BellRing, CircleHelp, Clock, Download, Layers } from 'lucide-react';
import { Button } from '@flowdsiml/ui';
import { ListToolbar } from '../../components/toolbar/ListToolbar';
import {
  applyFilters,
  pathStats,
  splitPercents,
  type Filters,
  type LearnerRow,
  type ProgressData,
} from './progress';
import { ICON, NNBSP, pct } from './learnersParts';
import { ScopeFilters } from './ScopeFilters';

// ---------------------------------------------------------------------------
// L13-03 : vue par formation
// ---------------------------------------------------------------------------
export function FormationView({
  data,
  rows: allRows,
  selectedPath,
  filters: f,
  setParam,
  onPick,
  onList,
  onExport,
}: {
  data: ProgressData;
  rows: LearnerRow[];
  selectedPath: string;
  filters: Filters;
  setParam: (p: Record<string, string | null>) => void;
  onPick: (id: string) => void;
  onList: (patch: Record<string, string | null>) => void;
  onExport: (path: string) => void;
}) {
  const { t } = useTranslation();
  const path = data.paths.find((p) => p.id === selectedPath) ?? data.paths[0]!;
  // L40 : la vue par formation suit les filtres Structure et Groupe de sa barre
  const rows = applyFilters(allRows, {
    path: '',
    status: '',
    structure: f.structure,
    group: f.group,
    q: '',
    module: '',
  });
  const s = pathStats(rows, path);
  const quizLabel = (p: (typeof data.paths)[number]) => {
    const q = p.modules.filter((m) => m.hasQuiz).length;
    return q === 0 ? t('learners.fo.noQuiz') : t('learners.fo.quiz', { count: q });
  };
  return (
    <section
      className="l13-pane"
      id="l13-panel-formation"
      role="tabpanel"
      aria-labelledby="l13-tab-formation"
    >
      <ListToolbar
        activeCount={[f.structure, f.group].filter(Boolean).length}
        onReset={() => setParam({ structure: null, groupe: null })}
        status={t('learners.count', { count: rows.length })}
        filters={<ScopeFilters data={data} f={{ ...f, path: path.id }} setParam={setParam} list={false} />}
      />
      <div className="fo-grid" role="list" aria-label={t('learners.fo.list')}>
        {data.paths.map((p) => {
          const ps = pathStats(rows, p);
          const [d = 0, a = 0, st = 0, qz = 0] = splitPercents([ps.done, ps.active, ps.stale, ps.quiz]);
          const on = p.id === path.id;
          return (
            <article
              key={p.id}
              className="fd-card fo-card"
              role="listitem"
              aria-current={on ? 'true' : undefined}
              tabIndex={0}
              onClick={() => onPick(p.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPick(p.id);
                }
              }}
            >
              <h3>{p.title || t('learners.untitled')}</h3>
              <span className="fo-meta">
                {t('learners.fo.meta', {
                  modules: t('learners.fo.modules', { count: p.modules.length }),
                  quiz: quizLabel(p),
                  learners: t('learners.count', { count: ps.learners }),
                })}
              </span>
              <div
                className="fo-split"
                role="img"
                aria-label={t('learners.fo.splitAria', { done: d, active: a, stale: st, quiz: qz })}
              >
                {ps.learners > 0 && (
                  <>
                    <span style={{ width: `${d}%` }} />
                    <span style={{ width: `${a}%` }} />
                    <span style={{ width: `${st}%` }} />
                    <span style={{ width: `${qz}%` }} />
                  </>
                )}
              </div>
              <div className="fo-legend">
                <span>
                  <i className="lg-done" />
                  {t('learners.status.done')} {d}
                  {NNBSP}%
                </span>
                <span>
                  <i className="lg-active" />
                  {t('learners.status.active')} {a}
                  {NNBSP}%
                </span>
                <span>
                  <i className="lg-stale" />
                  {t('learners.status.stale')} {st}
                  {NNBSP}%
                </span>
                {qz > 0 && (
                  <span>
                    <i className="lg-quiz" />
                    {t('learners.status.quiz')} {qz}
                    {NNBSP}%
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <div className="kpis">
        <article className="fd-card fd-kpi">
          <div className="fd-card__head">
            <span className="fd-icon-chip">
              <Award {...ICON} />
            </span>
            <span className="fd-kpi__label">
              {t('learners.status.done')} · {path.title || t('learners.untitled')}
            </span>
          </div>
          <span className="fd-kpi__value">{s.learners ? pct(s.done / s.learners) : '—'}</span>
          <span className="fd-kpi__foot">
            {t('learners.fo.ofLearners', { n: s.done, total: s.learners })}
          </span>
        </article>
        <article className="fd-card fd-kpi">
          <div className="fd-card__head">
            <span className="fd-icon-chip">
              <Clock {...ICON} />
            </span>
            <span className="fd-kpi__label">{t('learners.status.active')}</span>
          </div>
          <span className="fd-kpi__value">{s.active}</span>
          <span className="fd-kpi__foot">{t('learners.kpi.activeFoot')}</span>
        </article>
        <article className="fd-card fd-kpi">
          <div className="fd-card__head">
            <span className="fd-icon-chip">
              <CircleHelp {...ICON} />
            </span>
            <span className="fd-kpi__label">{t('learners.fo.quizSuccess')}</span>
          </div>
          <span className="fd-kpi__value">{s.quizTried ? pct(s.quizPassed / s.quizTried) : '—'}</span>
          <span className="fd-kpi__foot">
            {!s.hasQuiz
              ? t('learners.fo.noQuiz')
              : s.quizTried
                ? t('learners.fo.firstTry', { pct: pct(s.quizFirst / s.quizTried) })
                : t('learners.kpi.scoreNone')}
          </span>
        </article>
        <article className="fd-card fd-kpi">
          <div className="fd-card__head">
            <span className="fd-icon-chip">
              <BellRing {...ICON} />
            </span>
            <span className="fd-kpi__label">{t('learners.status.stale')}</span>
          </div>
          <span className="fd-kpi__value">{s.stale}</span>
          <span className="fd-kpi__foot">
            <button
              type="button"
              className="l13-link"
              onClick={() => onList({ formation: path.id, statut: 'stale' })}
            >
              {t('learners.fo.seeList')}
            </button>
          </span>
        </article>
      </div>

      <article className="fd-card">
        <div className="fd-card__head">
          <span className="fd-icon-chip">
            <Layers {...ICON} />
          </span>
          <h2 className="fd-card__title">
            {t('learners.fo.byModule', { title: path.title || t('learners.untitled') })}
          </h2>
          <Button size="sm" icon={<Download />} onClick={() => onExport(path.id)} disabled={!s.learners}>
            {t('learners.fo.export')}
          </Button>
        </div>
        {s.learners === 0 ? (
          <p className="fd-muted">{t('learners.fo.empty')}</p>
        ) : (
          <>
            <ul className="funnel" aria-label={t('learners.fo.funnelAria')}>
              {s.modules.map((m, i) => (
                <li className="row" key={m.demoId}>
                  <button
                    type="button"
                    className="funnel__label"
                    onClick={() => onList({ formation: path.id, module: m.demoId, statut: null })}
                    aria-label={t('learners.fo.moduleOpen', { title: m.title })}
                  >
                    {i + 1} · {m.title}
                  </button>
                  <span className="bar" aria-hidden="true">
                    <span className={`c${i % 4}`} style={{ width: `${(m.ok / s.learners) * 100}%` }} />
                  </span>
                  <span className="num">
                    <b>{pct(m.ok / s.learners)}</b> · {t('learners.fo.outOf', { n: m.ok, total: s.learners })}
                  </span>
                </li>
              ))}
            </ul>
            <p className="fd-help">
              {s.drop
                ? t('learners.fo.drop', { from: s.drop.from, to: s.drop.to, points: s.drop.points })
                : t('learners.fo.noDrop')}{' '}
              {t('learners.fo.clickHint')}
            </p>
          </>
        )}
      </article>
    </section>
  );
}
