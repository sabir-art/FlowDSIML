import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { PeriodPicker } from '../analytics/DemoAnalyticsPage';
import { Sessions } from '../analytics/AnalyticsPage';
import { useScrollFade } from '../../components/useScrollFade';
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
  // R2-01 : petit écran, le filtre défile comme les onglets d'Analytics ; le choix actif reste dans la vue
  const sourceRow = useScrollFade<HTMLDivElement>();
  /** Flèches : choix suivant ou précédent, le focus suit (un seul arrêt de tabulation pour le groupe). */
  const onArrow = (e: KeyboardEvent<HTMLDivElement>) => {
    const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const i = (SOURCES.indexOf(source) + dir + SOURCES.length) % SOURCES.length;
    setSource(SOURCES[i]!);
    // `preventScroll` : la rangée défile elle-même jusqu'au choix, avec la place du fondu
    (e.currentTarget.children[i] as HTMLElement).focus({ preventScroll: true });
  };
  return (
    <>
      <div className="dv-tools">
        <PeriodPicker days={days} setDays={setDays} />
        <div
          ref={sourceRow}
          className="fd-segmented dv-source"
          role="radiogroup"
          aria-label={t('demoViews.sourceFilter')}
          onKeyDown={onArrow}
        >
          {SOURCES.map((s) => (
            <button
              key={s || 'all'}
              type="button"
              role="radio"
              aria-checked={source === s}
              tabIndex={source === s ? 0 : -1}
              onClick={() => setSource(s)}
            >
              {s ? t(`demoViews.channelName.${s}`) : t('demoViews.allSources')}
            </button>
          ))}
        </div>
      </div>
      <Sessions
        wsId={demo.workspace_id}
        days={days}
        demo={demo.id}
        source={source}
        title={() => demo.title}
        segment={null}
        hideDemo
        sourceLabel={(s) => t(`demoViews.channelName.${s}`)}
      />
    </>
  );
}
