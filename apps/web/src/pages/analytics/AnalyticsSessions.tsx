import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { VisitBadge } from './returning';
import { supabase } from '../../lib/supabase';
import { formatNumber, formatRelativeShort } from '../../lib/format';
import { Loading } from '../../components/guards';
import { initials } from '../../lib/initials';
import { Status } from '@flowdsiml/ui';
import { type Source, type Session, PAGE } from './analyticsShared';

export function Sessions({
  wsId,
  days,
  demo,
  source,
  title,
  segment,
  hideDemo = false,
  sourceLabel,
}: {
  wsId: string;
  days: number;
  demo: string;
  source: Source | '';
  title: (id: string) => string;
  segment: unknown;
  /** Vue « Visiteurs » d'une démo : la colonne Démo répéterait la démo courante. */
  hideDemo?: boolean;
  /** Nom du moyen de partage (dans une démo : ceux de la fenêtre Partager). */
  sourceLabel?: (source: Source) => string;
}) {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const [res, setRes] = useState<{ total: number; rows: Session[]; tooSmall?: boolean } | null>(null);
  const [visits, setVisits] = useState<Record<string, number>>({});
  const segKey = JSON.stringify(segment);
  useEffect(() => setPage(0), [days, demo, source, segKey]);
  useEffect(() => {
    setRes(null);
    void supabase
      .rpc('workspace_sessions', {
        p_workspace: wsId,
        p_from: new Date(Date.now() - days * 86400_000).toISOString(),
        p_to: new Date().toISOString(),
        p_demo: demo || null,
        p_source: source || null,
        p_limit: PAGE,
        p_offset: page * PAGE,
        p_segment: segment as never,
      })
      .then(async ({ data }) => {
        const r = (data as unknown as { total: number; rows: Session[] }) ?? { total: 0, rows: [] };
        // L26-07 : numéro de visite des sessions affichées (vide si la mesure est désactivée)
        const ids = r.rows.map((x) => x.session_id);
        const v = ids.length
          ? await supabase.rpc('session_visits', { p_workspace: wsId, p_sessions: ids })
          : { data: {} };
        setVisits((v.data as Record<string, number> | null) ?? {});
        setRes(r);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsId, days, demo, source, page, segKey]);
  if (!res) return <Loading />;
  const dur = (s: number) =>
    s >= 60
      ? t('analytics.durMin', { m: Math.floor(s / 60), s: String(s % 60).padStart(2, '0') })
      : t('analytics.durSec', { s });
  const from = res.total ? page * PAGE + 1 : 0;
  const to = Math.min(res.total, (page + 1) * PAGE);
  return (
    <div className="card">
      {/* Tableau large : la zone qui défile se parcourt aussi au clavier (RGAA 12.9) */}
      <div className="table-wrap" role="region" aria-label={t('analytics.tab.sessions')} tabIndex={0}>
        <table className="table">
          <caption className="sr-only">{t('analytics.tab.sessions')}</caption>
          <thead>
            <tr>
              <th>{t('analytics.visitor')}</th>
              {!hideDemo && <th>{t('leads.demo')}</th>}
              <th>{t('analytics.source')}</th>
              <th className="r">{t('analytics.duration')}</th>
              <th className="r">{t('analytics.progress')}</th>
              <th>{t('analytics.date')}</th>
            </tr>
          </thead>
          <tbody>
            {res.rows.length === 0 && (
              <tr>
                <td colSpan={hideDemo ? 5 : 6} className="muted">
                  {res.tooSmall ? t('analytics.adv.seg.tooSmall') : t('analytics.noSessions')}
                </td>
              </tr>
            )}
            {res.rows.map((s) => {
              const f = s.lead_fields ?? {};
              const str = (k: string) => (typeof f[k] === 'string' ? (f[k] as string).trim() : '');
              const company = str('company');
              const name =
                str('name') ||
                str('full_name') ||
                [str('first_name'), str('last_name')].filter(Boolean).join(' ');
              // Ligne 1 : nom (ou email) ; ligne 2 : « email · entreprise ». Lieu et navigateur des anonymes
              // ne sont pas enregistrés. Un viewer ne voit pas le lead (has_lead seulement).
              const main =
                name || s.lead_email || (s.has_lead ? t('analytics.identified') : t('analytics.anonymous'));
              const sub = [name ? s.lead_email : null, company || null].filter(Boolean).join(' · ');
              return (
                <tr key={s.session_id}>
                  <td>
                    <div className="row">
                      <span
                        className={`avatar avatar-sm${s.lead_email ? '' : ' an-anon'}`}
                        aria-hidden="true"
                      >
                        {s.lead_email ? initials(name || s.lead_email) : '?'}
                      </span>
                      <div>
                        <b>{main}</b>
                        {sub && <div className="t-caption subtle">{sub}</div>}
                        <VisitBadge no={visits[s.session_id]} />
                      </div>
                    </div>
                  </td>
                  {!hideDemo && <td>{title(s.demo_id)}</td>}
                  <td>
                    <span className="badge">
                      {sourceLabel ? sourceLabel(s.source as Source) : t(`analytics.src.${s.source}`)}
                    </span>
                  </td>
                  <td className="r">{dur(s.duration_s)}</td>
                  <td className="r">
                    {s.completed ? (
                      <Status size="sm" tone="success">
                        {t('analytics.completed')}
                      </Status>
                    ) : (
                      <span className="num">
                        {(s.max_step ?? -1) + 1} / {s.steps_total}
                      </span>
                    )}
                  </td>
                  <td className="muted">{formatRelativeShort(s.started_at)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="row between an-pager">
        <span className="t-caption muted">
          {t('analytics.range', {
            from: formatNumber(from),
            to: formatNumber(to),
            total: formatNumber(res.total),
          })}
        </span>
        <div className="row">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            aria-disabled={page === 0 ? 'true' : undefined}
            onClick={() => page > 0 && setPage(page - 1)}
          >
            {t('analytics.prev')}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            aria-disabled={to >= res.total ? 'true' : undefined}
            onClick={() => to < res.total && setPage(page + 1)}
          >
            {t('analytics.next')}
          </button>
        </div>
      </div>
    </div>
  );
}
