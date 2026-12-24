/**
 * r109 A2 (spec recette-r109/ameliorations.md, planche r109-lot-a) : sous 768 px, les 4 tuiles d'indicateurs de
 * Mes démos deviennent une bande de 64 px : 4 colonnes égales, valeur en 18 px, libellé court en 12 px, sans
 * variations. La bande entière ouvre Analytics ; son nom accessible lit les 4 valeurs.
 */
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { completionRate } from '@flowdsiml/core';
import { formatNumber } from '../../lib/format';

type Kpis = { views: number; visitors: number; completions: number; leads: number };

export function KpiBand({ kpis }: { kpis: Kpis }) {
  const { t } = useTranslation();
  const completion = `${Math.round(completionRate(kpis.visitors, kpis.completions) * 100)}\u00a0%`;
  const cells = [
    [t('kpi.band.views'), formatNumber(kpis.views)],
    [t('kpi.band.visitors'), formatNumber(kpis.visitors)],
    [t('kpi.band.completion'), completion],
    [t('kpi.band.leads'), formatNumber(kpis.leads)],
  ] as const;
  const list = [
    t('kpi.band.views', { count: kpis.views, n: formatNumber(kpis.views) }),
    t('kpi.band.visitors', { count: kpis.visitors, n: formatNumber(kpis.visitors) }),
    t('kpi.band.completionOf', { value: completion }),
    t('kpi.band.leads', { count: kpis.leads, n: formatNumber(kpis.leads) }),
  ].join(', ');
  return (
    <Link className="kpi-band" to="/analytics" aria-label={t('kpi.band.label', { list })}>
      {cells.map(([label, value]) => (
        <span key={label} className="kpi-band__cell" aria-hidden="true">
          <b className="kpi-band__v">{value}</b>
          <span className="kpi-band__l">{label}</span>
        </span>
      ))}
    </Link>
  );
}
