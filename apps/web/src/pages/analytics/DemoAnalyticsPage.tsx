import { Download, Route } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { completionRate, computeFunnel, countTrend, rateTrend, toCsv } from '@flowdsiml/core';
import type { Tables } from '@flowdsiml/supabase-types';
import { Alert, Button, Card, EmptyState } from '@flowdsiml/ui';
import {
  analyticsSeries,
  demoAnalytics,
  demoById,
  firstPublication,
  stepTitles,
  versionManifest,
} from './api';
import { publicationDay, tooNewToCompare } from './firstPub';
import { errorMessage } from '../../lib/errors';
import { downloadText } from '../../lib/download';
import { hiddenStep } from '../../lib/hiddenStep';
import { Funnel } from '../../components/charts';
import {
  KPI_KEYS,
  KpiTabs,
  MetricTable,
  TrendChart,
  alignDays,
  dayValue,
  kpiFromParam,
  metricValues,
  type KpiItem,
  type Series,
} from '../../components/kpi/KpiTabs';
import { formatDate, formatNumber } from '../../lib/format';
import { Loading } from '../../components/guards';
import { ChoiceList } from '../../components/ChoiceList';

interface Analytics {
  views: number;
  visitors: number;
  completions: number;
  ctaClicks: number;
  leads: number;
  steps: Array<{ stepIndex: number; visitors: number }>;
  daily: Array<{ day: string; views: number; visitors?: number }>;
  /** Origine des vues (migration 130800) ; absent avant son application. */
  sources?: { direct: number; embed: number; link: number };
}

export const PERIODS = [7, 30, 90] as const;

export function DemoAnalyticsPage() {
  const { t } = useTranslation();
  const { demoId = '' } = useParams();
  const [days, setDays] = useState<number>(30);
  const [demo, setDemo] = useState<Tables<'demos'> | null>(null);
  const [steps, setSteps] = useState<Pick<Tables<'steps'>, 'id' | 'title'>[]>([]);
  const [data, setData] = useState<Analytics | null>(null);
  const [prev, setPrev] = useState<Analytics | null>(null);
  // CR-03 : première publication (date ISO) ; null : jamais publiée, ou inconnue
  const [firstPub, setFirstPub] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // L47 : l'indicateur actif est gardé dans l'adresse (?indicateur=)
  const [params, setParams] = useSearchParams();
  const metric = kpiFromParam(params.get('indicateur'), KPI_KEYS);
  const setMetric = (k: string) => {
    const next = new URLSearchParams(params);
    if (k === 'views') next.delete('indicateur');
    else next.set('indicateur', k);
    setParams(next, { replace: true });
  };
  const [series, setSeries] = useState<{ cur: Series | null; prev: Series | null; end: number } | null>(null);

  useEffect(() => {
    void (async () => {
      const d = await demoById(demoId);
      setDemo(d.data);
      // Les libellés de l'entonnoir suivent la version en ligne (ordre publié), sinon le brouillon.
      if (d.data?.current_version_id) {
        const v = await versionManifest(d.data.current_version_id);
        const m = v.data?.manifest as { steps?: Array<{ id: string; title: string }> } | undefined;
        if (m?.steps) return setSteps(m.steps.map((s) => ({ id: s.id, title: s.title })));
      }
      const s = await stepTitles(demoId);
      setSteps((s.data ?? []).filter((x) => !hiddenStep(x.options)));
    })();
  }, [demoId]);

  // Séries quotidiennes et détail par source (espace de la démo, filtre démo)
  useEffect(() => {
    if (!demo) return;
    setSeries(null);
    const now = Date.now();
    const iso = (d: number) => new Date(now - d * 86400_000).toISOString();
    const args = { p_workspace: demo.workspace_id, p_demo: demoId };
    void Promise.all([
      analyticsSeries({ ...args, p_from: iso(days), p_to: new Date(now).toISOString() }),
      analyticsSeries({ ...args, p_from: iso(2 * days), p_to: iso(days) }),
    ]).then(([c, p]) =>
      setSeries({
        cur: c.error ? null : ((c.data as unknown as Series) ?? null),
        prev: p.error ? null : ((p.data as unknown as Series) ?? null),
        end: now,
      }),
    );
  }, [demo, demoId, days]);

  useEffect(() => {
    setData(null);
    setPrev(null);
    const from = new Date(Date.now() - days * 86400_000).toISOString();
    // A1 : même durée, période précédente, pour les variations
    const prevFrom = new Date(Date.now() - 2 * days * 86400_000).toISOString();
    // Les trois réponses arrivent ensemble à l'écran : un écart ne se montre pas pour disparaître ensuite (CR-03)
    let live = true;
    void Promise.all([
      demoAnalytics({ p_demo: demoId, p_from: from, p_to: new Date().toISOString() }),
      demoAnalytics({ p_demo: demoId, p_from: prevFrom, p_to: from }),
      firstPublication(demoId),
    ]).then(([cur, before, first]) => {
      if (!live) return;
      setPrev((before.data as unknown as Analytics) ?? null);
      setFirstPub(first.data?.published_at ?? null);
      if (cur.error) setError(errorMessage(t, cur.error));
      else setData(cur.data as unknown as Analytics);
    });
    return () => {
      live = false;
    };
  }, [demoId, days, t]);

  if (!demo) return <Loading />;
  // Nombre d'étapes : version publiée, ou au minimum la plus haute étape vue (versions antérieures).
  const totalSteps = data ? Math.max(steps.length, ...data.steps.map((x) => x.stepIndex + 1)) : 0;
  const funnel = data ? computeFunnel(data.steps, totalSteps, data.visitors) : [];
  const labels = Array.from(
    { length: Math.max(totalSteps, steps.length) },
    (_, i) => steps[i]?.title || t('editor.stepN', { n: i + 1 }),
  );
  const none = { kind: 'none' } as const;
  const rate = data ? completionRate(data.visitors, data.completions) : 0;
  // CR-03 : pas de comparaison avec une période où la démo n'était pas encore en ligne du premier au dernier jour
  const tooNew = tooNewToCompare(firstPub, days);
  const note = tooNew
    ? t('kpi.publishedOn', { date: formatDate(firstPub, { day: 'numeric', month: 'short' }) })
    : undefined;
  // Aucune vue, ni avant : l'état vide remplace quatre zéros et une courbe plate
  const empty = !!data && data.views === 0 && data.leads === 0 && (tooNew || !prev?.views);
  const raw: KpiItem[] = data
    ? [
        {
          key: 'views',
          label: t('kpi.views'),
          value: formatNumber(data.views),
          trend: prev ? countTrend(data.views, prev.views) : none,
        },
        {
          key: 'visitors',
          label: t('kpi.visitors'),
          value: formatNumber(data.visitors),
          trend: prev ? countTrend(data.visitors, prev.visitors) : none,
        },
        {
          key: 'completion',
          label: t('kpi.completion'),
          value: `${Math.round(rate * 100)}\u00a0%`,
          trend: prev
            ? rateTrend(rate, completionRate(prev.visitors, prev.completions), prev.visitors)
            : none,
        },
        {
          key: 'leads',
          label: t('kpi.leads'),
          value: formatNumber(data.leads),
          trend: prev ? countTrend(data.leads, prev.leads) : none,
        },
      ]
    : [];
  const items = raw.map((i) => ({ ...i, note }));
  const pick = (d: Parameters<typeof dayValue>[0]) => dayValue(d, metric);
  // Moyens de partage, dans l'ordre et sous les noms de la fenêtre Partager (« direct » est le lien
  // public, « link » les liens personnalisés)
  const SOURCES = ['direct', 'embed', 'link', 'page'] as const;

  function exportFunnel() {
    downloadText(
      `funnel-${demo!.title}.csv`,
      toCsv(
        [t('analytics.step'), t('analytics.visitors'), t('analytics.reach'), t('analytics.dropOff')],
        funnel.map((r) => [
          `${r.stepIndex + 1} · ${labels[r.stepIndex] ?? ''}`,
          r.visitors,
          r.reach.toFixed(3),
          r.dropOff.toFixed(3),
        ]),
      ),
    );
  }

  function exportDaily() {
    if (!data) return;
    downloadText(
      `analytics-${demo!.title}-${days}j.csv`,
      toCsv(
        ['day', 'views', 'visitors'],
        data.daily.map((d) => [d.day, d.views, d.visitors ?? '']),
      ),
    );
  }

  return (
    // §9 : vue « Analytics » de la démo, sous la barre commune (période, export en bouton icône)
    <>
      <div className="dv-tools">
        <PeriodPicker days={days} setDays={setDays} />
        <button
          type="button"
          className="fd-btn fd-btn--icon"
          aria-label={t('analytics.exportOf.overview')}
          title={t('analytics.exportOf.overview')}
          onClick={exportDaily}
          disabled={!data?.daily.length}
        >
          <Download size={16} aria-hidden="true" />
        </button>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {!data ? (
        <Loading />
      ) : empty ? (
        <Card>
          <EmptyState
            level={2}
            illustration={2}
            title={t('empty.analyticsTitle')}
            body={t('empty.analyticsBody')}
          />
        </Card>
      ) : (
        <>
          <KpiTabs items={items} active={metric} onSelect={setMetric} days={days}>
            <TrendChart
              title={t(`kpi.perDay.${metric}`)}
              days={days}
              rate={metric === 'completion'}
              // r109 B4 : valeur du jour avec son unité (« 26 vues »)
              unitLabel={(v) => t(`kpi.unit.${metric}`, { count: v, value: formatNumber(v) })}
              loading={!series}
              cur={series?.cur ? alignDays(series.cur.daily, days, series.end, pick) : null}
              prev={
                series?.prev && !tooNew
                  ? alignDays(series.prev.daily, days, series.end - days * 86400_000, pick)
                  : null
              }
              published={publicationDay(firstPub)}
            />
          </KpiTabs>
          <MetricTable
            title={t('demoViews.byChannel')}
            nameLabel={t('demoViews.channel')}
            active={metric}
            columns={KPI_KEYS.map((k) => ({ key: k, label: t(`kpi.col.${k}`), rate: k === 'completion' }))}
            rows={SOURCES.map((src) => {
              const r = series?.cur?.bySource.find((x) => x.source === src);
              return {
                id: src,
                name: t(`demoViews.channelName.${src}`),
                values: metricValues(r ?? { views: 0, visitors: 0, completions: 0, cta: 0, leads: 0 }),
              };
            })}
          />
          <Card>
            <div className="fd-card__head">
              <span className="fd-icon-chip" aria-hidden="true">
                <Route />
              </span>
              <h2 className="fd-card__title">{t('analytics.funnel')}</h2>
              <Button
                icon={<Download />}
                size="sm"
                aria-label={t('analytics.exportOf.funnel')}
                onClick={exportFunnel}
              >
                {t('analytics.export')}
              </Button>
            </div>
            {data.visitors === 0 ? (
              <EmptyState
                level={3}
                illustration={2}
                title={t('empty.analyticsTitle')}
                body={t('empty.analyticsBody')}
              />
            ) : (
              <Funnel
                rows={funnel}
                labels={labels}
                stepLabel={t('analytics.step')}
                reachLabel={t('analytics.reach')}
                dropLabel={t('analytics.dropOff')}
              />
            )}
          </Card>
        </>
      )}
    </>
  );
}

export function PeriodPicker({ days, setDays }: { days: number; setDays: (d: number) => void }) {
  const { t } = useTranslation();
  return (
    <ChoiceList
      label={t('analytics.period')}
      value={days}
      onChange={setDays}
      options={PERIODS.map((x) => ({ value: x, label: t('analytics.lastDays', { count: x }) }))}
    >
      <div className="fd-segmented" role="group" aria-label={t('analytics.period')}>
        {PERIODS.map((p) => (
          <button key={p} type="button" aria-pressed={days === p} onClick={() => setDays(p)}>
            {/* Texte court affiché, libellé complet pour les lecteurs d'écran (RGAA 11.2) */}
            <span aria-hidden="true">{t('analytics.daysShort', { count: p })}</span>
            <span className="sr-only">{t('analytics.lastDays', { count: p })}</span>
          </button>
        ))}
      </div>
    </ChoiceList>
  );
}
