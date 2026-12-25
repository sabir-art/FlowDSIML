import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PeriodPicker } from '../analytics/DemoAnalyticsPage';
import { Sessions } from '../analytics/AnalyticsPage';
import { SegmentedChoice } from '../../components/SegmentedChoice';
import { useDemoView } from './DemoViewShell';

const SOURCES = ['', 'direct', 'embed', 'link', 'page'] as const;
type Source = (typeof SOURCES)[number];

/**
 * §9 : visiteurs de la démo, une ligne par session (visiteur anonyme ou identifié, date, source,
 * progression, durée), filtrée par période et par moyen de partage.
 */
export function DemoVisitorsView() {
  const { t } = useTranslation();
  const { demo } = useDemoView();
  const [days, setDays] = useState<number>(30);
  const [source, setSource] = useState<Source>('');
  return (
    <>
      <div className="dv-tools">
        <PeriodPicker days={days} setDays={setDays} />
        <SegmentedChoice
          className="dv-source"
          label={t('demoViews.sourceFilter')}
          value={source}
          options={SOURCES.map((s) => ({
            value: s,
            label: s ? t(`demoViews.channelName.${s}`) : t('demoViews.allSources'),
          }))}
          onChange={setSource}
        />
      </div>
      <Sessions
        wsId={demo.workspace_id}
        days={days}
        onDays={setDays}
        demo={demo.id}
        source={source}
        onClearFilters={() => setSource('')}
        title={() => demo.title}
        segment={null}
        hideDemo
        sourceLabel={(s) => t(`demoViews.channelName.${s}`)}
      />
    </>
  );
}
