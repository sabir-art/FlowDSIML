import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Building2, Download, Image, Layers, TrendingUp, TriangleAlert, Users } from 'lucide-react';
import { Button } from '@flowdsiml/ui';
import { downloadText } from '../../lib/download';
import { ICON, pct } from './learnersParts';
import type { ProgressData } from './progress';
import { MIN_GROUP, heatLevel, structureStats, structuresCsv, trainedByWeek, weekTicks } from './structures';
import { heatmapPng } from './structuresPng';
import { ChoiceList } from '../../components/ChoiceList';

// ---------------------------------------------------------------------------
// F3 §2 : onglet « Pilotage par structure » (maquette f3-suivi.html, vue « structures »)
// ---------------------------------------------------------------------------
type Period = 4 | 8 | 'all';

export function StructuresView({
  data,
  selectedPath,
  onList,
}: {
  data: ProgressData;
  selectedPath: string;
  /** Un clic sur une case ouvre l'onglet Apprenants filtré sur la structure et le module. */
  onList: (patch: Record<string, string | null>) => void;
}) {
  const { t } = useTranslation();
  const path = data.paths.find((p) => p.id === selectedPath) ?? data.paths[0]!;
  const now = useMemo(() => Date.now(), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = useMemo(() => structureStats(data, path, now), [data, path, now]);
  const [period, setPeriod] = useState<Period>(8);
  const weeks = useMemo(() => trainedByWeek(data, path, now, period), [data, path, now, period]);
  const table = useRef<HTMLTableElement>(null);
  const masked = t('learners.structures.minGroup');
  const delta = Math.round(s.trained * 100) - Math.round(s.weekAgo * 100);

  // ===== Exports =====
  const exportCsv = () =>
    downloadText(
      `${t('learners.structures.file')}.csv`,
      structuresCsv(s, {
        structure: t('learners.structures.csvStructure'),
        people: t('learners.structures.csvPeople'),
        trained: t('learners.structures.csvTrained'),
        masked: '—',
      }),
    );
  const exportPng = () => {
    if (table.current) void heatmapPng(table.current, `${t('learners.structures.file')}.png`);
  };

  return (
    <section
      className="l13-structures"
      role="tabpanel"
      id="l13-panel-structures"
      aria-labelledby="l13-tab-structures"
    >
      {/* ===== KPI ===== */}
      <div className="kpis l13-structures__kpis">
        <article className="fd-card fd-card--hero fd-kpi">
          <div className="fd-card__head l13-structures__head">
            <span className="fd-icon-chip">
              <Users {...ICON} />
            </span>
            <span className="fd-kpi__label">{t('learners.structures.kpiTrained')}</span>
          </div>
          <span className="fd-kpi__value">{s.people ? pct(s.trained) : '—'}</span>
          <span className="fd-kpi__foot">
            {t('learners.structures.kpiTrainedFoot', { modules: s.mustDo, target: Math.round(s.goal * 100) })}
          </span>
        </article>
        <article className="fd-card fd-kpi">
          <div className="fd-card__head l13-structures__head">
            <span className="fd-icon-chip">
              <Building2 {...ICON} />
            </span>
            <span className="fd-kpi__label">{t('learners.structures.kpiAbove')}</span>
          </div>
          <span className="fd-kpi__value">{s.counted ? `${s.above.length} / ${s.counted}` : '—'}</span>
          <span className="fd-kpi__foot">{s.above.join(', ') || t('learners.structures.noneAbove')}</span>
        </article>
        <article className="fd-card fd-kpi">
          <div className="fd-card__head l13-structures__head">
            <span className="fd-icon-chip">
              <TrendingUp {...ICON} />
            </span>
            <span className="fd-kpi__label">{t('learners.structures.kpiWeek')}</span>
          </div>
          <span className="fd-kpi__value">
            {t('learners.structures.points', { sign: delta > 0 ? '+' : '', n: delta })}
          </span>
          <span className="fd-kpi__foot">
            {t('learners.structures.kpiWeekFoot', {
              from: Math.round(s.weekAgo * 100),
              to: Math.round(s.trained * 100),
            })}
          </span>
        </article>
        <article className="fd-card fd-kpi">
          <div className="fd-card__head l13-structures__head">
            <span className="fd-icon-chip">
              <TriangleAlert {...ICON} />
            </span>
            <span className="fd-kpi__label">{t('learners.structures.kpiWeakest')}</span>
          </div>
          <span className="fd-kpi__value l13-structures__module">
            {s.weakest ? `${s.weakest.index} · ${s.weakest.title}` : '—'}
          </span>
          <span className="fd-kpi__foot">
            {s.weakest
              ? t('learners.structures.kpiWeakestFoot', { value: Math.round(s.weakest.pct * 100) })
              : ''}
          </span>
        </article>
      </div>

      <div className="st-grid">
        {/* ===== Carte de chaleur structure × module ===== */}
        <article className="fd-card">
          <div className="fd-card__head">
            <span className="fd-icon-chip">
              <Layers {...ICON} />
            </span>
            <h2 className="fd-card__title">{t('learners.structures.heatTitle')}</h2>
            {/* Recette UX 872a8fef (P2) : exports du tableau dans l'en-tête de sa carte */}
            <div className="l13-structures__acts">
              <Button size="sm" onClick={exportCsv} aria-label={t('learners.structures.exportCsvLabel')}>
                <Download {...ICON} />
                CSV
              </Button>
              <Button
                size="sm"
                onClick={exportPng}
                disabled={!s.rows.length}
                aria-label={t('learners.structures.exportPngLabel')}
              >
                <Image {...ICON} />
                PNG
              </Button>
            </div>
          </div>
          {s.rows.length ? (
            <>
              <div className="l13-structures__scroll">
                <table className="heat" ref={table} style={{ ['--l13-cols' as string]: s.modules.length }}>
                  <caption className="sr-only">{t('learners.structures.heatCaption')}</caption>
                  <thead>
                    <tr>
                      <th scope="col">
                        <span className="sr-only">{t('learners.filters.structure')}</span>
                      </th>
                      {s.modules.map((m) => (
                        <th scope="col" key={m.index}>
                          {m.index} · {m.title}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {s.rows.map((r) => (
                      <tr key={r.id}>
                        <th scope="row">{r.name}</th>
                        {r.cells.map((v, i) =>
                          v === null ? (
                            <td key={i} className="h0" title={masked}>
                              <span aria-hidden="true">—</span>
                              <span className="sr-only">{masked}</span>
                            </td>
                          ) : (
                            <td key={i} className={`h${heatLevel(v)}`}>
                              <button
                                type="button"
                                className="l13-heat-cell"
                                aria-label={t('learners.structures.cellLabel', {
                                  structure: r.name,
                                  module: s.modules[i]!.title,
                                  value: pct(v),
                                })}
                                onClick={() =>
                                  onList({
                                    formation: path.id,
                                    structure: r.id,
                                    module: path.modules[i]!.demoId,
                                  })
                                }
                              >
                                {pct(v)}
                              </button>
                            </td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="heat-legend l13-structures__legend" aria-hidden="true">
                0 %<i className="l13-heat-swatch h0" />
                <i className="l13-heat-swatch h1" />
                <i className="l13-heat-swatch h2" />
                <i className="l13-heat-swatch h3" />
                <i className="l13-heat-swatch h4" />
                100 %
              </div>
              {s.rows.some((r) => r.people < MIN_GROUP) && <p className="fd-help">{masked}</p>}
            </>
          ) : (
            <p className="fd-help">{t('learners.structures.noStructure')}</p>
          )}
        </article>

        {/* ===== Courbe des personnes formées dans le temps ===== */}
        <article className="fd-card l13-structures__trend">
          <div className="fd-card__head">
            <span className="fd-icon-chip">
              <TrendingUp {...ICON} />
            </span>
            <h2 className="fd-card__title">{t('learners.structures.trendTitle')}</h2>
            <ChoiceList
              label={t('learners.structures.period')}
              value={period}
              onChange={setPeriod}
              options={([4, 8, 'all'] as const).map((x) => ({
                value: x,
                label: t(`learners.structures.weeks.${x}`),
              }))}
            >
              <div className="fd-segmented" role="group" aria-label={t('learners.structures.period')}>
                {([4, 8, 'all'] as const).map((p) => (
                  <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)}>
                    {t(`learners.structures.weeks.${p}`)}
                  </button>
                ))}
              </div>
            </ChoiceList>
          </div>
          <TrendChart weeks={weeks} goal={s.goal} />
          <p className="fd-help">{t('learners.structures.definition')}</p>
        </article>
      </div>
    </section>
  );
}

// ===== Courbe : dessinée à la taille réelle de sa zone (recette UX 872a8fef, P1) =====
// Mêmes éléments que la maquette (grille 0 à 100 %, objectif en pointillé, aire, dernière valeur écrite), mais en
// pixels de l'écran : graduations à 12 px, valeurs à 12 px en gras, tracé d'au moins 200 px de haut.
const PAD = { left: 48, right: 12, top: 20, bottom: 28 };
function TrendChart({ weeks, goal }: { weeks: Array<{ label: string; pct: number }>; goal: number }) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 600, h: 240 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const r = e!.contentRect;
      setSize({ w: Math.max(240, Math.round(r.width)), h: Math.max(200, Math.round(r.height)) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (!weeks.length) return <p className="fd-help">{t('learners.structures.noTrend')}</p>;
  const { w, h } = size;
  const x0 = PAD.left;
  const x1 = w - PAD.right;
  const yTop = PAD.top;
  const yBot = h - PAD.bottom;
  const x = (i: number) => (weeks.length === 1 ? x1 : x0 + (i * (x1 - x0)) / (weeks.length - 1));
  const y = (p: number) => yBot - p * (yBot - yTop);
  const pts = weeks.map((wk, i) => `${x(i).toFixed(1)},${y(wk.pct).toFixed(1)}`);
  const last = weeks[weeks.length - 1]!;
  const summary = t('learners.structures.trendSummary', {
    from: weeks[0]!.label,
    to: last.label,
    a: Math.round(weeks[0]!.pct * 100),
    b: Math.round(last.pct * 100),
    goal: Math.round(goal * 100),
  });
  // Un libellé de semaine tous les 64 px au plus
  const ticks = new Set(weekTicks(weeks.length, x1 - x0));
  return (
    <>
      <div className="l13-trend" ref={box}>
        <svg
          className="l13-trend__svg"
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          role="img"
          aria-label={summary}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((g) => (
            <g key={g}>
              <line x1={x0} x2={x1} y1={y(g)} y2={y(g)} stroke="var(--fd-color-border)" />
              <text x={x0 - 8} y={y(g) + 4} textAnchor="end" fontSize="12" fill="var(--fd-color-text-muted)">
                {pct(g)}
              </text>
            </g>
          ))}
          <line
            x1={x0}
            x2={x1}
            y1={y(goal)}
            y2={y(goal)}
            stroke="var(--fd-color-text)"
            strokeDasharray="6 4"
          />
          <text
            x={x1}
            y={y(goal) - 6}
            textAnchor="end"
            fontSize="12"
            fontWeight="700"
            fill="var(--fd-color-text)"
          >
            {t('learners.structures.target', { value: Math.round(goal * 100) })}
          </text>
          <path
            d={`M${pts.join(' L')} L${x(weeks.length - 1).toFixed(1)},${yBot} L${x(0).toFixed(1)},${yBot} Z`}
            fill="var(--fd-color-primary)"
            opacity=".12"
          />
          <path
            d={`M${pts.join(' L')}`}
            fill="none"
            stroke="var(--fd-color-primary)"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <circle cx={x(weeks.length - 1)} cy={y(last.pct)} r="5" fill="var(--fd-color-primary)" />
          <text
            x={x(weeks.length - 1) - 8}
            y={y(last.pct) - 10}
            textAnchor="end"
            fontSize="12"
            fontWeight="700"
            fill="var(--fd-color-text)"
          >
            {pct(last.pct)}
          </text>
          {weeks.map((wk, i) =>
            ticks.has(i) ? (
              <text
                key={wk.label + i}
                x={x(i)}
                y={h - 8}
                textAnchor={i === 0 ? 'start' : i === weeks.length - 1 ? 'end' : 'middle'}
                fontSize="12"
                fill="var(--fd-color-text-muted)"
              >
                {wk.label}
              </text>
            ) : null,
          )}
        </svg>
      </div>
      {/* Valeurs de la courbe pour les lecteurs d'écran */}
      <table className="sr-only">
        <caption>{t('learners.structures.trendTitle')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('learners.structures.week')}</th>
            <th scope="col">{t('learners.structures.kpiTrained')}</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((w, i) => (
            <tr key={w.label + i}>
              <th scope="row">{w.label}</th>
              <td>{pct(w.pct)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
