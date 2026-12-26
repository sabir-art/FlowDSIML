import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowDown,
  ArrowUp,
  Award,
  BellRing,
  CircleHelp,
  Clock,
  Download,
  GraduationCap,
  Search,
} from 'lucide-react';
import { Button, EmptyState } from '@flowdsiml/ui';
import { NoMatch } from '../../components/empty/NoMatch';
import { formatDateTime, formatRelativeShort } from '../../lib/format';
import { Menu, type MenuItem } from '../../components/Menu';
import { ListToolbar } from '../../components/toolbar/ListToolbar';
import { ScrollX } from '../../components/ScrollX';
import {
  applyFilters,
  kpis,
  sortRows,
  type Filters,
  type LearnerRow,
  type ProgressData,
  type SortKey,
} from './progress';
import { ICON, PAGE, NNBSP, pct, LearnerBadge, ProgressBar } from './learnersParts';
import { ScopeFilters } from './ScopeFilters';

/** Colonnes triables et leur nom. */
const COLS: Record<SortKey, string> = {
  name: 'learners.col.learner',
  progress: 'learners.col.progress',
  score: 'learners.col.score',
  last: 'learners.col.last',
};

export function ListView(props: {
  data: ProgressData;
  rows: LearnerRow[];
  filtered: LearnerRow[];
  filters: Filters;
  setParam: (p: Record<string, string | null>) => void;
  page: number;
  setPage: (p: number) => void;
  sort: SortKey;
  asc: boolean;
  setSort: (k: SortKey, asc: boolean) => void;
  selected: Set<string>;
  setSelected: (s: Set<string>) => void;
  onOpen: (id: string) => void;
  onRemind: (ids: string[]) => void;
  onExport: () => void;
  actions: (r: LearnerRow) => MenuItem[];
}) {
  const { t } = useTranslation();
  const { data, rows, filtered, filters: f, setParam, selected, setSelected } = props;
  const [q, setQ] = useState(f.q);
  useEffect(() => {
    const id = setTimeout(() => q !== f.q && setParam({ q: q.trim() ? q : null }), 250);
    return () => clearTimeout(id);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  // Indicateurs : suivent la portée (formation, structure, groupe), pas le statut ni la recherche
  const k = kpis(applyFilters(rows, { ...f, status: '', q: '', module: '' }), data.paths);
  const sorted = sortRows(filtered, props.sort, props.asc);
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE));
  const page = Math.min(props.page, pages);
  const shown = sorted.slice((page - 1) * PAGE, page * PAGE);
  const stale = filtered.filter(
    (r) => r.status === 'stale' || (f.path && r.paths.find((s) => s.path.id === f.path)?.status === 'stale'),
  );
  const moduleTitle = data.paths.flatMap((p) => p.modules).find((m) => m.demoId === f.module)?.title;
  const allShown = shown.length > 0 && shown.every((r) => selected.has(r.raw.id));
  const toggle = (id: string) => {
    const n = new Set(selected);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setSelected(n);
  };
  const sortBy = (key: SortKey) =>
    props.setSort(key, props.sort === key ? !props.asc : key !== 'progress' && key !== 'score');
  const th = (key: SortKey) => {
    const on = props.sort === key;
    return (
      <th scope="col" aria-sort={on ? (props.asc ? 'ascending' : 'descending') : undefined}>
        <button type="button" onClick={() => sortBy(key)}>
          {t(COLS[key])}
          {on && (props.asc ? <ArrowUp {...ICON} /> : <ArrowDown {...ICON} />)}
        </button>
      </th>
    );
  };

  return (
    <section className="l13-pane" id="l13-panel-liste" role="tabpanel" aria-labelledby="l13-tab-liste">
      {/* L40 : recherche et menus de filtre à gauche (Formation, Statut, Structure, Groupe), Réinitialiser */}
      <ListToolbar
        activeCount={[f.path, f.module, f.status, f.structure, f.group, f.q].filter(Boolean).length}
        onReset={() => {
          setQ('');
          setParam({ formation: null, module: null, statut: null, structure: null, groupe: null, q: null });
        }}
        status={t('learners.count', { count: filtered.length })}
        lead={
          <label className="fd-toolbar__search">
            <span className="sr-only">{t('learners.searchLabel')}</span>
            <Search aria-hidden="true" />
            <input
              className="fd-input"
              type="search"
              placeholder={t('learners.searchPlaceholder')}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
        }
        filters={<ScopeFilters data={data} f={f} setParam={setParam} list moduleTitle={moduleTitle} />}
      />

      <div className="kpis">
        <article className="fd-card fd-kpi">
          <div className="fd-card__head">
            <span className="fd-icon-chip">
              <Award {...ICON} />
            </span>
            <span className="fd-kpi__label">{t('learners.status.done')}</span>
          </div>
          <span className="fd-kpi__value">{k.done}</span>
          <span className="fd-kpi__foot">
            {t('learners.kpi.doneFoot', { pct: k.total ? pct(k.done / k.total) : pct(0) })}
          </span>
        </article>
        <article className="fd-card fd-kpi">
          <div className="fd-card__head">
            <span className="fd-icon-chip">
              <Clock {...ICON} />
            </span>
            <span className="fd-kpi__label">{t('learners.status.active')}</span>
          </div>
          <span className="fd-kpi__value">{k.active}</span>
          <span className="fd-kpi__foot">{t('learners.kpi.activeFoot')}</span>
        </article>
        <article className="fd-card fd-kpi">
          <div className="fd-card__head">
            <span className="fd-icon-chip">
              <BellRing {...ICON} />
            </span>
            <span className="fd-kpi__label">{t('learners.status.stale')}</span>
          </div>
          <span className="fd-kpi__value">{k.stale}</span>
          <span className="fd-kpi__foot">{t('learners.kpi.staleFoot')}</span>
        </article>
        <article className="fd-card fd-kpi">
          <div className="fd-card__head">
            <span className="fd-icon-chip">
              <CircleHelp {...ICON} />
            </span>
            <span className="fd-kpi__label">{t('learners.kpi.score')}</span>
          </div>
          <span className="fd-kpi__value">{k.avgScore === null ? '—' : `${k.avgScore}${NNBSP}%`}</span>
          <span className="fd-kpi__foot">
            {k.avgScore === null
              ? t('learners.kpi.scoreNone')
              : k.threshold !== null
                ? t('learners.kpi.scoreFoot', { pct: `${k.threshold}${NNBSP}%` })
                : t('learners.kpi.scoreFootMixed')}
          </span>
        </article>
      </div>

      <article className="fd-card">
        <div className="fd-card__head">
          <span className="fd-icon-chip">
            <GraduationCap {...ICON} />
          </span>
          <h2 className="fd-card__title">
            {f.status === 'stale'
              ? t('learners.toRemind', { count: filtered.length })
              : t('learners.count', { count: filtered.length })}
          </h2>
          {f.status === 'stale' && stale.length > 0 && (
            <Button size="sm" icon={<BellRing />} onClick={() => props.onRemind(stale.map((r) => r.raw.id))}>
              {t('learners.remindAll', { count: stale.length })}
            </Button>
          )}
        </div>
        {selected.size > 0 && (
          <div className="l13-sel" role="status">
            <span className="grow">{t('learners.selected', { count: selected.size })}</span>
            <Button size="sm" icon={<BellRing />} onClick={() => props.onRemind([...selected])}>
              {t('learners.actions.remindShort')}
            </Button>
            <Button size="sm" icon={<Download />} onClick={props.onExport}>
              {t('learners.actions.export')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              {t('learners.actions.unselect')}
            </Button>
          </div>
        )}
        {rows.length === 0 ? (
          <EmptyState
            level={3}
            illustration={3}
            title={t('learners.empty.none')}
            body={t('learners.empty.noneHint')}
          />
        ) : filtered.length === 0 ? (
          <NoMatch
            what="learner"
            query={f.q}
            filters={[f.path, f.module, f.status, f.structure, f.group, f.q].filter(Boolean).length}
            onReset={() => {
              setQ('');
              setParam({
                formation: null,
                module: null,
                statut: null,
                structure: null,
                groupe: null,
                q: null,
              });
            }}
          />
        ) : (
          <ScrollX label={t('learners.title')}>
            {/* RE-01 : sous 640 px, une carte par apprenant ; les en-têtes qui trient deviennent un menu */}
            <div className="l13-sort">
              <Menu
                label={t('analytics.sortBy')}
                align="start"
                trigger={{ text: `${t('analytics.sortBy')} : ${t(COLS[props.sort])}`, chevron: true }}
                items={(Object.keys(COLS) as SortKey[]).map((key) => ({
                  label: t(COLS[key]),
                  current: key === props.sort,
                  onSelect: () => sortBy(key),
                }))}
              />
            </div>
            <table className="fd-table l13-table">
              <caption className="sr-only">{t('learners.caption')}</caption>
              <thead>
                <tr>
                  <th scope="col" className="l13-c-pick">
                    <label>
                      <input
                        type="checkbox"
                        aria-label={t('learners.selectAll')}
                        checked={allShown}
                        onChange={() => {
                          const n = new Set(selected);
                          for (const r of shown) {
                            if (allShown) n.delete(r.raw.id);
                            else n.add(r.raw.id);
                          }
                          setSelected(n);
                        }}
                      />
                      <span className="l13-c-lab" aria-hidden="true">
                        {t('leads.selectAll')}
                      </span>
                    </label>
                  </th>
                  {th('name')}
                  <th scope="col">{t('learners.col.paths')}</th>
                  {th('progress')}
                  {th('score')}
                  {th('last')}
                  <th scope="col">{t('learners.col.status')}</th>
                  <th scope="col">
                    <span className="sr-only">{t('learners.col.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const scope = f.path ? r.paths.find((s) => s.path.id === f.path) : null;
                  return (
                    <tr key={r.raw.id} aria-selected={selected.has(r.raw.id)} data-learner={r.raw.id}>
                      <td className="l13-c-pick">
                        <input
                          type="checkbox"
                          aria-label={t('learners.select', { name: r.label })}
                          checked={selected.has(r.raw.id)}
                          onChange={() => toggle(r.raw.id)}
                        />
                      </td>
                      <td className="l13-c-main">
                        <button type="button" className="l13-name" onClick={() => props.onOpen(r.raw.id)}>
                          <b>{r.raw.name.trim() || r.raw.email || t('learners.anonymousLink')}</b>
                        </button>
                        {r.raw.email && r.raw.name.trim() && (
                          <>
                            <br />
                            <span className="fd-help">{r.raw.email}</span>
                          </>
                        )}
                      </td>
                      <td className="l13-c-paths">
                        <span className="fm-list">
                          {r.paths.slice(0, 2).map((s) => (
                            <span className="fm" key={s.path.id}>
                              {s.path.title || t('learners.untitled')}
                            </span>
                          ))}
                          {r.paths.length > 2 && (
                            <span
                              className="fm fm--more"
                              title={r.paths
                                .slice(2)
                                .map((s) => s.path.title)
                                .join(', ')}
                            >
                              +{r.paths.length - 2}
                            </span>
                          )}
                          {r.paths.length === 0 && (
                            <span className="fd-muted">{t('learners.notStarted')}</span>
                          )}
                        </span>
                      </td>
                      <td className="l13-c-prog">
                        <ProgressBar value={scope ? scope.pct : r.pct} />
                      </td>
                      <td className={`num l13-c-score${r.best === null ? ' is-vide' : ''}`}>
                        <span className="l13-c-lab" aria-hidden="true">
                          {t('learners.col.score')}
                          {'\u00a0: '}
                        </span>
                        {r.best === null ? '—' : `${r.best}${NNBSP}%`}
                      </td>
                      <td className="l13-c-last">
                        <span title={formatDateTime(r.lastActivity)}>
                          {r.inactiveDays >= 2
                            ? t('learners.daysAgo', { count: r.inactiveDays })
                            : formatRelativeShort(r.lastActivity)}
                        </span>
                      </td>
                      <td className="l13-c-status">
                        <LearnerBadge
                          status={scope ? scope.status : r.status}
                          quiz={scope ? scope.quiz : r.quiz}
                        />
                      </td>
                      <td className="l13-c-act">
                        <Menu
                          label={t('learners.actions.menu', { name: r.label })}
                          items={props.actions(r)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollX>
        )}
        {filtered.length > 0 && (
          <div className="l13-pager">
            <span>
              {t('learners.pager', {
                from: (page - 1) * PAGE + 1,
                to: Math.min(page * PAGE, sorted.length),
                total: sorted.length,
              })}
            </span>
            <span className="row">
              <Button size="sm" disabled={page <= 1} onClick={() => props.setPage(page - 1)}>
                {t('learners.prev')}
              </Button>
              <Button size="sm" disabled={page >= pages} onClick={() => props.setPage(page + 1)}>
                {t('learners.next')}
              </Button>
            </span>
          </div>
        )}
        <p className="fd-help">{t('learners.legend')}</p>
      </article>
    </section>
  );
}
