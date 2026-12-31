import { Calendar, Check, ChevronDown, Download, Link2, Monitor, Search, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toCsv, type ContentType } from '@flowdsiml/core';
import { EmptyState } from '@flowdsiml/ui';
import { MeasureDialog, type Returning } from './returning';
import { KPI_KEYS, kpiFromParam, type Series } from '../../components/kpi/KpiTabs';
import {
  analyticsSeries,
  firstPublication,
  foldersOf,
  liveDemosOf,
  segmentsOf,
  workspaceAnalytics,
  workspaceReturning,
} from './api';
import { loadDemoTypes } from '../../lib/demoTypes';
import { TypeBadge } from '../../components/TypeBadge';
import { downloadText } from '../../lib/download';
import { exportLeads, exportSessions } from './analyticsExports';
import { useAction } from '../../lib/useAction';
import { useToast } from '../../components/Toast';
import { formatRelativeShort } from '../../lib/format';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { Loading } from '../../components/guards';
import { LoadError } from '../../components/Skeleton';
import { Menu } from '../../components/Menu';
import { LeadsMkTable } from './LeadsMkTable';
import { FilterMenu, ListToolbar } from '../../components/toolbar/ListToolbar';
import { AppPage } from '../../components/AppPage';
import { LiveTab } from './advanced/LiveTab';
import { SurveysTab } from './advanced/SurveysTab';
import { SegmentsTab, type Segment } from './advanced/SegmentsTab';
import { AlertsTab } from './advanced/AlertsTab';
import { FilterBar } from './advanced/FilterBar';
import { decodeDef, encodeDef, type SegmentDef } from './advanced/segmentModel';
import { DemosTab } from './DemosTab';
import './advanced/advanced.css';
import './analytics.css';
import { useScrollFade } from '../../components/useScrollFade';
import {
  type Source,
  type WsAnalytics,
  type Tab,
  MORE,
  FILTERED,
  PERIODS,
  SEARCH_MIN,
} from './analyticsShared';
import { Sessions } from './AnalyticsSessions';
import { emptyAnalytics, Overview } from './AnalyticsOverview';
import { SHOW_SOON } from '../../lib/bientot';
import { ChoiceList } from '../../components/ChoiceList';

// Réexport : la vue « Visiteurs » d'une démo (pages/demo) importe Sessions depuis ce fichier
export { Sessions } from './AnalyticsSessions';

/** Analytics de l'espace (ANA-01, L48-D) : 4 onglets et « Plus », 4 indicateurs, grille de widgets. */
export function AnalyticsPage() {
  // Petit écran : fondu au bord droit tant que des onglets restent à faire défiler
  const tabRow = useScrollFade<HTMLDivElement>();
  const { t } = useTranslation();
  const { current, can } = useWorkspace();
  const ws = current!;
  // Données personnelles des leads : rôles editor et plus (comme la RLS leads_select)
  const canLeads = can('leads.view');
  const canEdit = can('demo.edit');
  const primary: Tab[] = canLeads
    ? ['overview', 'demos', 'sessions', 'leads']
    : ['overview', 'demos', 'sessions'];
  const tabs: Tab[] = [...primary, ...MORE];
  const [days, setDays] = useState<number>(30);
  const [demo, setDemo] = useState<string>('');
  const [source, setSource] = useState<Source | ''>('');
  const [params, setParams] = useSearchParams();
  // ANA-10 : l'entrée « Leads » de la navigation ouvre cet écran sur l'onglet Leads
  const parseTab = (p: string | null): Tab => (p && tabs.includes(p as Tab) ? (p as Tab) : 'overview');
  const [tab, setTab] = useState<Tab>(parseTab(params.get('tab')));
  useEffect(() => {
    setTab(parseTab(params.get('tab')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, canLeads]);
  /** Met à jour l'URL (onglet, filtres ?f=, segment ?seg=) en gardant le reste. */
  const patchParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || (k === 'tab' && v === 'overview')) next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  };
  const selectTab = (k: Tab) => {
    setTab(k);
    patchParams({ tab: k });
  };
  // L19-04 : filtres de la barre (définition dans ?f=) ou segment enregistré (?seg=)
  const filters = useMemo(() => decodeDef(params.get('f')), [params]);
  const segId = params.get('seg');
  const [segments, setSegments] = useState<Segment[]>([]);
  const [segmentsReady, setSegmentsReady] = useState(false);
  const reloadSegments = useCallback(async () => {
    const { data: s } = await segmentsOf(ws.id);
    setSegments((s ?? []) as Segment[]);
    setSegmentsReady(true);
  }, [ws.id]);
  useEffect(() => {
    void reloadSegments();
  }, [reloadSegments]);
  const segment = segments.find((x) => x.id === segId) ?? null;
  const pSegment = useMemo(
    () => (segId ? { id: segId } : filters ? { match: filters.match, conditions: filters.conditions } : null),
    [segId, filters],
  );
  const segKey = JSON.stringify(pSegment);
  // Lot 3 (L19 §1) : « Retirer les filtres » d'un résultat vide : source et puces retirées, démo et période gardées
  const clearFilters = () => {
    setSource('');
    patchParams({ f: null, seg: null });
  };
  const [segInitial, setSegInitial] = useState<SegmentDef | null>(null);
  const [demos, setDemos] = useState<
    Array<{ id: string; title: string; folder: string | null; sandbox: boolean }>
  >([]);
  /** Espace sans aucune démo : la vue d'ensemble montre un seul état vide. */
  const [demoState, setDemoState] = useState<'loading' | 'none' | 'some'>('loading');
  /** Des visites existent avant la période, dans les 90 jours : « Élargir à 90 jours » est proposé. */
  const [older, setOlder] = useState(false);
  /** L48-G : type de contenu de chaque démo, en badge dans le filtre Démo. */
  const [types, setTypes] = useState<Record<string, ContentType>>({});
  const [data, setData] = useState<WsAnalytics | null>(null);
  // ERR-01 §1.6 : indicateurs non lus ; jamais « 0 » ni « Pas encore de données » (les filtres restent)
  const [failed, setFailed] = useState(false);
  // Nouvelle tentative après un échec : la page reste en place (LoadError jusqu'à la réponse, puis le contenu
  // au même endroit), sans repasser par l'écran de chargement
  const failedRef = useRef(false);
  failedRef.current = failed;
  const [prev, setPrev] = useState<WsAnalytics | null>(null);
  const [firstPub, setFirstPub] = useState<string | null>(null);
  // L47 : séries quotidiennes et détail par démo de chaque indicateur (période et précédente)
  const [series, setSeries] = useState<{ cur: Series | null; prev: Series | null; end: number } | null>(null);
  const [loadedAt, setLoadedAt] = useState<string>('');
  // L26-06 : visiteurs récurrents ; L26-08 : modale « Mesure des visites »
  const [ret, setRet] = useState<Returning | null>(null);
  const [measureOpen, setMeasureOpen] = useState(false);
  const [measureTick, setMeasureTick] = useState(0);
  const exporting = useAction();
  const toast = useToast();
  // RE-04 : adresse cherchée dans l'onglet Leads, appliquée 250 ms après la dernière lettre
  const [leadQ, setLeadQ] = useState('');
  const [leadSearch, setLeadSearch] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setLeadSearch(leadQ), 250);
    return () => clearTimeout(id);
  }, [leadQ]);

  useEffect(() => {
    setDemoState('loading');
    void Promise.all([liveDemosOf(ws.id), foldersOf(ws.id)]).then(([d, f]) => {
      // Liste non lue : on ne dit pas « aucune démo »
      setDemoState(d.data && !d.data.length ? 'none' : 'some');
      const names = new Map((f.data ?? []).map((x) => [x.id, x.name]));
      void loadDemoTypes(ws.id, d.data ?? []).then(setTypes);
      setDemos(
        (d.data ?? []).map((x) => ({
          id: x.id,
          title: x.title,
          folder: x.folder_id ? (names.get(x.folder_id) ?? null) : null,
          sandbox: x.kind === 'sandbox',
        })),
      );
    });
  }, [ws.id]);

  useEffect(() => {
    let stale = false;
    if (!failedRef.current) setData(null);
    setOlder(false);
    const now = Date.now();
    const iso = (d: number) => new Date(now - d * 86400_000).toISOString();
    const args = {
      p_workspace: ws.id,
      p_demo: demo || null,
      p_source: source || null,
      p_segment: pSegment as never,
    };
    setRet(null);
    setSeries(null);
    void workspaceReturning({ ...args, p_from: iso(days), p_to: new Date(now).toISOString() }).then(
      ({ data: r }) => setRet((r as unknown as Returning) ?? null),
    );
    void Promise.all([
      workspaceAnalytics({ ...args, p_from: iso(days), p_to: new Date(now).toISOString() }),
      workspaceAnalytics({ ...args, p_from: iso(2 * days), p_to: iso(days) }),
      analyticsSeries({ ...args, p_from: iso(days), p_to: new Date(now).toISOString() }),
      analyticsSeries({ ...args, p_from: iso(2 * days), p_to: iso(days) }),
      demo ? firstPublication(demo) : null,
    ]).then(([c, p, sc, sp, first]) => {
      setSeries({
        cur: sc.error ? null : ((sc.data as unknown as Series) ?? null),
        prev: sp.error ? null : ((sp.data as unknown as Series) ?? null),
        end: now,
      });
      // Indicateurs ou graphiques non lus : ni « 0 » ni graphique vide
      setFailed(!!c.error || !!sc.error);
      setData((c.data as unknown as WsAnalytics) ?? emptyAnalytics());
      setPrev((p.data as unknown as WsAnalytics) ?? null);
      setFirstPub(first?.data?.published_at ?? null);
      setLoadedAt(new Date().toISOString());
      if (stale || days >= 90 || c.error) return;
      const views = (r: { data: unknown }) => (r.data as WsAnalytics | null)?.views ?? 0;
      if (views(p) > 0) return setOlder(true);
      // Rien juste avant la période : on regarde jusqu'à 90 jours
      void workspaceAnalytics({ ...args, p_from: iso(90), p_to: new Date(now).toISOString() }).then((r) => {
        if (!stale) setOlder(views(r) > views(c));
      });
    });
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.id, days, demo, source, segKey, measureTick]);

  // Sondages et Segments lisent leurs propres données : ils restent montés pendant que la page se relit après un
  // changement de filtre (démo choisie, segment en cours de construction gardés)
  const ownData = tab === 'tests' || tab === 'segments';
  if (!data && !ownData) return <Loading />;
  if (tab === 'overview' && demoState === 'loading') return <Loading />;
  const noDemo = tab === 'overview' && demoState === 'none' && !failed && !data?.views;
  const title = (id: string) => demos.find((d) => d.id === id)?.title ?? '—';
  const byDemo = series?.cur?.byDemo ?? [];

  /** RE-05 : rend la confirmation à montrer, avec le nombre de lignes du fichier. */
  const exportCsv = async () => {
    const scope = { wsId: ws.id, days, demo, source, segment: pSegment, title };
    if (tab === 'leads' && canLeads)
      return t('analytics.exported.leads', { count: await exportLeads({ ...scope, search: leadQ }) });
    if (tab === 'sessions') return t('analytics.exported.sessions', { count: await exportSessions(scope) });
    // Onglet Démos : une ligne par démo de la période
    if (tab === 'demos') {
      downloadText(
        `demos-${days}j.csv`,
        toCsv(
          ['demo', 'views', 'visitors', 'completions', ...(canLeads ? ['leads'] : [])],
          byDemo.map((r) => [
            title(r.demo_id),
            r.views,
            r.visitors,
            r.completions,
            ...(canLeads ? [r.leads] : []),
          ]),
        ),
      );
      return t('analytics.exported.demos', { count: byDemo.length });
    }
    downloadText(
      `analytics-${days}j.csv`,
      toCsv(
        ['day', 'views', 'completions'],
        (data?.daily ?? []).map((d) => [d.day, d.views, d.completions]),
      ),
    );
    return t('analytics.exported.file');
  };

  const inMore = MORE.includes(tab);
  // « Exporter » seulement là où il exporte ce qu'on voit (Temps réel a le sien)
  const canExport = tab === 'overview' || tab === 'demos' || tab === 'sessions' || tab === 'leads';
  return (
    // PAGE-01 (COMP-01 §16.1) : barre « Analytics » avec la date de mise à jour ; les onglets sont la
    // première ligne du contenu
    <AppPage
      className="mk an"
      title={t('analytics.title')}
      after={
        <span className="an-sub">{t('analytics.updated', { when: formatRelativeShort(loadedAt) })}</span>
      }
    >
      {/* L48-D §1 : 4 onglets au premier niveau, puis « Plus » (menu), qui prend le nom de l'onglet ouvert */}
      {/* §18.7 : les onglets défilent sur mobile (voulu) ; « Plus » reste à l'écran, à leur droite (revue L4-02) */}
      <div className="an-tabrow">
        <div
          className="an-tabs2 fd-scroll-x"
          data-scroll-x=""
          ref={tabRow}
          role="tablist"
          aria-label={t('analytics.views_label')}
        >
          {primary.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              id={`an-tab-${k}`}
              aria-selected={tab === k}
              aria-controls={tab === k ? `an-panel-${k}` : undefined}
              tabIndex={tab === k || (inMore && k === 'overview') ? 0 : -1}
              onClick={() => selectTab(k)}
              onKeyDown={(e) => {
                const i = primary.indexOf(k);
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                  const n =
                    primary[(i + (e.key === 'ArrowRight' ? 1 : primary.length - 1)) % primary.length]!;
                  selectTab(n);
                  document.getElementById(`an-tab-${n}`)?.focus();
                }
              }}
            >
              {t(`analytics.tab.${k}`)}
            </button>
          ))}
        </div>
        <Menu
          label={t('analytics.more')}
          align="end"
          custom={{
            className: `an-more${inMore ? ' is-active' : ''}`,
            content: (
              <>
                {inMore ? t(`analytics.tab.${tab}`) : t('analytics.more')}
                <ChevronDown aria-hidden="true" />
              </>
            ),
          }}
          items={[
            ...MORE.map((k) => ({
              label: t(`analytics.tab.${k}`),
              current: tab === k,
              end: tab === k ? <Check aria-hidden="true" /> : undefined,
              onSelect: () => selectTab(k),
            })),
            'separator' as const,
            {
              label: t('analytics.ret.measure'),
              icon: <ShieldCheck />,
              onSelect: () => setMeasureOpen(true),
            },
            // r113 : fuseau et format des dates pas encore réglables, l'entrée n'est pas rendue
            ...(SHOW_SOON
              ? [
                  {
                    label: t('analytics.dates'),
                    icon: <Calendar />,
                    disabled: true,
                    hint: t('shell.soon'),
                    end: <span className="soon-text">{t('shell.soon')}</span>,
                    onSelect: () => undefined,
                  },
                ]
              : []),
          ]}
        />
      </div>

      {/* L48-D §2 : Démo, Source | période, Exporter. Temps réel (§5) : sa propre barre (filtre Démo avec
          recherche, état du direct, pause, export), le direct ne dépend ni de la source ni de la période.
          Alertes : pas de barre, aucun filtre ne s'y applique */}
      {tab !== 'live' && tab !== 'alerts' && !noDemo && (
        <ListToolbar
          className="an-toolbar"
          activeCount={(demo ? 1 : 0) + (source ? 1 : 0) + (tab === 'leads' && leadQ ? 1 : 0)}
          onReset={() => {
            setLeadQ('');
            setDemo('');
            setSource('');
          }}
          status={t('analytics.filteredOn', {
            demo: demo ? title(demo) : t('analytics.allDemos'),
            source: source ? t(`analytics.src.${source}`) : t('analytics.allSources'),
          })}
          lead={
            tab === 'leads' && canLeads ? (
              <label className="fd-toolbar__search">
                <span className="sr-only">{t('leads.search')}</span>
                <Search aria-hidden="true" />
                <input
                  className="fd-input"
                  type="search"
                  placeholder={t('leads.search')}
                  value={leadQ}
                  onChange={(e) => setLeadQ(e.target.value)}
                />
              </label>
            ) : undefined
          }
          filters={
            <>
              <FilterMenu
                icon={<Monitor />}
                label={t('analytics.demoLabel')}
                value={demo ? title(demo) : t('analytics.allDemos')}
                active={!!demo}
                search={
                  demos.length > SEARCH_MIN
                    ? { label: t('analytics.searchDemo'), empty: t('analytics.noDemoMatch'), keep: 1 }
                    : undefined
                }
                items={[
                  {
                    label: t('analytics.allDemos'),
                    icon: demo ? <span /> : <Check />,
                    onSelect: () => setDemo(''),
                  },
                  ...demos.map((d) => ({
                    label: d.title,
                    icon: demo === d.id ? <Check /> : <span />,
                    // Pastille colorée par type, aux jetons --fd-type-* (comme les cartes Démos)
                    end: types[d.id] ? <TypeBadge type={types[d.id]!} tone /> : undefined,
                    onSelect: () => setDemo(d.id),
                  })),
                ]}
              />
              {
                <FilterMenu
                  icon={<Link2 />}
                  label={t('analytics.sourceLabel')}
                  value={source ? t(`analytics.src.${source}`) : t('analytics.allSources')}
                  active={!!source}
                  items={[
                    {
                      label: t('analytics.allSources'),
                      icon: source ? <span /> : <Check />,
                      onSelect: () => setSource(''),
                    },
                    ...(['direct', 'embed', 'link', 'page'] as Source[]).map((k) => ({
                      label: t(`analytics.src.${k}`),
                      icon: source === k ? <Check /> : <span />,
                      onSelect: () => setSource(k),
                    })),
                  ]}
                />
              }
              {FILTERED.includes(tab) && (
                <FilterBar
                  def={segId ? null : filters}
                  segment={segment}
                  segments={segments}
                  demos={demos}
                  canEdit={canEdit}
                  onChange={(d) => patchParams({ f: d ? encodeDef(d) : null, seg: null })}
                  onSegment={(x) => patchParams({ seg: x?.id ?? null, f: null })}
                  onSave={() => {
                    setSegInitial(filters);
                    selectTab('segments');
                  }}
                />
              )}
            </>
          }
          end={
            <div className="an-toolbar__end">
              {
                <ChoiceList
                  label={t('analytics.period')}
                  value={days}
                  onChange={setDays}
                  options={PERIODS.map((x) => ({ value: x, label: t('analytics.lastDays', { count: x }) }))}
                >
                  <div className="fd-segmented" role="radiogroup" aria-label={t('analytics.period')}>
                    {PERIODS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        role="radio"
                        aria-checked={days === p}
                        onClick={() => setDays(p)}
                      >
                        {t('analytics.daysShort', { count: p })}
                      </button>
                    ))}
                  </div>
                </ChoiceList>
              }
              {canExport && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  aria-label={exporting.busy ? undefined : t(`analytics.exportOf.${tab}`)}
                  aria-disabled={exporting.busy || undefined}
                  onClick={() =>
                    !exporting.busy && void exporting.run(exportCsv).then((done) => done && toast(done))
                  }
                >
                  <Download aria-hidden="true" />
                  {/* Beaucoup de lignes : la page reste utilisable pendant la lecture */}
                  {t(exporting.busy ? 'analytics.exporting' : 'analytics.export')}
                </button>
              )}
            </div>
          }
        />
      )}

      {exporting.error && (
        <div className="alert alert-danger" role="alert">
          {exporting.error}
        </div>
      )}
      {FILTERED.includes(tab) && data?.segmentVisitors != null && data.segmentVisitors < 5 && (
        <p className="help l19-small" role="status">
          {t('analytics.adv.seg.tooSmall')}
        </p>
      )}
      {tab === 'overview' && data && failed && (
        <section role="tabpanel" id="an-panel-overview" aria-labelledby="an-tab-overview">
          <LoadError
            title={t('loading.pageError')}
            body={t('loading.errorBody')}
            onRetry={() => setMeasureTick((n) => n + 1)}
          />
        </section>
      )}
      {noDemo && (
        <section role="tabpanel" id="an-panel-overview" aria-labelledby="an-tab-overview">
          <EmptyState
            illustration={2}
            title={t('analytics.noDemoTitle')}
            body={t('analytics.noDemoBody')}
            action={
              <>
                <Link className="fd-btn fd-btn--primary" to="/">
                  {t('analytics.noDemoAction')}
                </Link>
                {older && (
                  <button type="button" className="fd-btn" onClick={() => setDays(90)}>
                    {t('analytics.widen')}
                  </button>
                )}
              </>
            }
          />
        </section>
      )}
      {tab === 'overview' && data && !failed && !noDemo && (
        <section role="tabpanel" id="an-panel-overview" aria-labelledby="an-tab-overview">
          <Overview
            data={data}
            prev={prev}
            firstPub={demo ? firstPub : null}
            series={series}
            keys={canLeads ? KPI_KEYS : KPI_KEYS.filter((k) => k !== 'leads')}
            metric={kpiFromParam(
              params.get('indicateur'),
              canLeads ? KPI_KEYS : KPI_KEYS.filter((k) => k !== 'leads'),
            )}
            onMetric={(k) => patchParams({ indicateur: k === 'views' ? null : k })}
            days={days}
            onWiden={older ? () => setDays(90) : undefined}
            demo={demo}
            demos={demos}
            ret={ret}
            onHow={() => setMeasureOpen(true)}
          />
        </section>
      )}
      {tab === 'demos' && (
        <section role="tabpanel" id="an-panel-demos" aria-labelledby="an-tab-demos">
          {series ? (
            <DemosTab
              demos={demo ? demos.filter((d) => d.id === demo) : demos}
              rows={byDemo}
              canLeads={canLeads}
            />
          ) : (
            <Loading />
          )}
        </section>
      )}
      {measureOpen && (
        <MeasureDialog onClose={() => setMeasureOpen(false)} onSaved={() => setMeasureTick((n) => n + 1)} />
      )}
      {tab === 'sessions' && (
        <section role="tabpanel" id="an-panel-sessions" aria-labelledby="an-tab-sessions">
          <Sessions
            wsId={ws.id}
            days={days}
            onDays={setDays}
            demo={demo}
            source={source}
            title={title}
            segment={pSegment}
            onClearFilters={clearFilters}
          />
        </section>
      )}
      {tab === 'leads' && canLeads && (
        <section role="tabpanel" id="an-panel-leads" aria-labelledby="an-tab-leads">
          <LeadsMkTable
            wsId={ws.id}
            days={days}
            demo={demo}
            title={title}
            formDemo={demo || demos[0]?.id}
            segment={pSegment}
            search={leadSearch}
          />
        </section>
      )}
      {tab === 'live' && (
        <section role="tabpanel" id="an-panel-live" aria-label={t('analytics.tab.live')}>
          <LiveTab wsId={ws.id} demo={demo} onDemo={setDemo} demos={demos} types={types} />
        </section>
      )}
      {tab === 'tests' && (
        <section role="tabpanel" id="an-panel-tests" aria-label={t('analytics.tab.tests')}>
          <SurveysTab
            wsId={ws.id}
            demo={demo}
            onDemo={setDemo}
            demos={demos}
            days={days}
            source={source}
            segment={pSegment}
            canEdit={canEdit}
            onClearFilters={clearFilters}
          />
        </section>
      )}
      {tab === 'segments' && (
        <section role="tabpanel" id="an-panel-segments" aria-label={t('analytics.tab.segments')}>
          <SegmentsTab
            wsId={ws.id}
            days={days}
            demo={demo}
            source={source}
            demos={demos}
            canEdit={canEdit}
            onClearFilters={clearFilters}
            initial={segInitial}
            segments={segments}
            ready={segmentsReady}
            reload={reloadSegments}
            onApply={(x) => {
              setTab('overview');
              patchParams({ tab: 'overview', seg: x.id, f: null });
            }}
          />
        </section>
      )}
      {tab === 'alerts' && (
        <section role="tabpanel" id="an-panel-alerts" aria-label={t('analytics.tab.alerts')}>
          <AlertsTab
            wsId={ws.id}
            demos={demos}
            segments={segments}
            canEdit={canEdit}
            isAdmin={can('integrations.manage')}
          />
        </section>
      )}
    </AppPage>
  );
}
