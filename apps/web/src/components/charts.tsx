/** Graphiques partagés des pages Analytics (entonnoir). */
import { formatNumber } from '../lib/format';

/**
 * Entonnoir par étape (refonte DSI §3) : nom, nombre et perte sur une ligne, barre pleine largeur dessous, comme dans la
 * vue d'ensemble. Les rôles sont écrits : la mise en grille les ferait perdre au tableau.
 */
export function Funnel({
  rows,
  labels,
  stepLabel,
  reachLabel,
  dropLabel,
}: {
  rows: Array<{ stepIndex: number; visitors: number; reach: number; dropOff: number }>;
  labels: string[];
  stepLabel: string;
  reachLabel: string;
  dropLabel: string;
}) {
  const pct = (v: number) => `${Math.round(v * 100)}\u00a0%`;
  return (
    <table className="funnel" role="table">
      <thead className="sr-only" role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader">
            {stepLabel}
          </th>
          <th scope="col" role="columnheader">
            {reachLabel}
          </th>
          <th scope="col" role="columnheader">
            {reachLabel}
          </th>
          <th scope="col" role="columnheader">
            {dropLabel}
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map((r) => (
          <tr key={r.stepIndex} role="row" className="funnel__row" title={`${r.visitors} · ${pct(r.reach)}`}>
            <th scope="row" role="rowheader" className="funnel__label">
              <span className="funnel-step-num">{r.stepIndex + 1}</span>
              <span aria-hidden="true"> · </span>
              {labels[r.stepIndex] ?? ''}
            </th>
            <td role="cell" className="funnel__barcell">
              <span className="fd-bar fd-bar--h funnel__bar" aria-hidden="true">
                <span
                  className="fd-bar__fill"
                  style={{ width: `${Math.max(r.reach * 100, r.visitors ? 1 : 0)}%` }}
                />
              </span>
              <span className="sr-only">{pct(r.reach)}</span>
            </td>
            <td role="cell" className="funnel__n">
              {formatNumber(r.visitors)}
            </td>
            <td
              role="cell"
              className={`funnel__loss${r.stepIndex === 0 || r.dropOff === 0 ? ' is-none' : ''}`}
            >
              {r.stepIndex === 0 ? '—' : `−${pct(r.dropOff)}`}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
