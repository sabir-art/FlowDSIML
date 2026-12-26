import { useTranslation } from 'react-i18next';
import { completionRate, countTrend, rateTrend } from '@flowdsiml/core';
import { type Returning } from './returning';
import {
  KpiTabs,
  TrendChart,
  alignDays,
  dayValue,
  type KpiItem,
  type KpiKey,
  type Series,
  type SeriesDay,
} from '../../components/kpi/KpiTabs';
import { publicationDay, tooNewToCompare } from './firstPub';
import { formatDate, formatNumber } from '../../lib/format';
import { DevicesWidget, ReturningWidget, SourcesWidget, StepsWidget } from './widgets';
import { type WsAnalytics } from './analyticsShared';

export function emptyAnalytics(): WsAnalytics {
  return {
    views: 0,
    visitors: 0,
    completions: 0,
    ctaClicks: 0,
    leads: 0,
    daily: [],
    sources: { direct: 0, embed: 0, link: 0 },
  };
}

export function Overview({
  data,
  prev,
  firstPub,
  series,
  keys,
  metric,
  onMetric,
  days,
  onWiden,
  demo,
  demos,
  ret,
  onHow,
}: {
  data: WsAnalytics;
  prev: WsAnalytics | null;
  /** CR-03 : première publication de la démo choisie ; null : toutes les démos, jamais publiée ou inconnue. */
  firstPub: string | null;
  series: { cur: Series | null; prev: Series | null; end: number } | null;
  keys: KpiKey[];
  metric: KpiKey;
  onMetric: (k: KpiKey) => void;
  days: number;
  /** Absent s'il n'existe pas de données plus anciennes. */
  onWiden?: () => void;
  demo: string;
  demos: Array<{ id: string; title: string }>;
  ret: Returning | null;
  onHow: () => void;
}) {
  const { t } = useTranslation();
  const rate = completionRate(data.visitors, data.completions);
  const none = { kind: 'none' } as const;
  const all: KpiItem[] = [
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
      trend: prev ? rateTrend(rate, completionRate(prev.visitors, prev.completions), prev.visitors) : none,
    },
    {
      key: 'leads',
      label: t('kpi.leads'),
      value: formatNumber(data.leads),
      trend: prev ? countTrend(data.leads, prev.leads) : none,
    },
  ];
  const tooNew = tooNewToCompare(firstPub, days);
  const note = tooNew
    ? t('kpi.publishedOn', { date: formatDate(firstPub, { day: 'numeric', month: 'short' }) })
    : undefined;
  const items = all.filter((i) => keys.includes(i.key as KpiKey)).map((i) => ({ ...i, note }));
  const pick = (d: SeriesDay) => dayValue(d, metric);
  // Étape par étape : démo filtrée, sinon la plus vue de la période, sinon la première
  const top = [...(series?.cur?.byDemo ?? [])].sort((a, b) => b.views - a.views)[0]?.demo_id;
  const initial = demo || top || demos[0]?.id || '';
  const common = { days, onWiden };

  return (
    <>
      <KpiTabs items={items} active={metric} onSelect={onMetric} days={days}>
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
      <div className="an-grid">
        <SourcesWidget {...common} sources={data.sources} />
        <StepsWidget {...common} demos={demos} initial={initial} />
        <ReturningWidget {...common} ret={ret} onHow={onHow} />
        <DevicesWidget {...common} devices={data.devices ?? {}} browsers={data.browsers ?? {}} />
      </div>
    </>
  );
}
