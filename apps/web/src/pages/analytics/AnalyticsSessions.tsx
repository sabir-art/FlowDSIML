import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { VisitBadge } from './returning';
import { sessionVisits, workspaceSessions } from './api';
import { formatNumber, formatRelativeShort } from '../../lib/format';
import { Loading } from '../../components/guards';
import { initials } from '../../lib/initials';
import { EmptyState, Status } from '@flowdsiml/ui';
import { NoMatch } from '../../components/empty/NoMatch';
import './cartes.css';
import { type Source, type Session, PAGE } from './analyticsShared';

export function Sessions({
  wsId,
  days,
  demo,
  source,
  title,
  segment,
  onDays,
  onClearFilters,
  hideDemo = false,
  sourceLabel,
}: {
  wsId: string;
  days: number;
  demo: string;
  source: Source | '';
  title: (id: string) => string;
  segment: unknown;
  /** « Élargir à 90 jours » de l'état vide, proposé seulement s'il y a des visites plus anciennes. */
  onDays: (days: number) => void;
  onClearFilters: () => void;
  /** Vue « Visiteurs » d'une démo : la colonne Démo répéterait la démo courante. */
  hideDemo?: boolean;
  /** Nom du moyen de partage (dans une démo : ceux de la fenêtre Partager). */
  sourceLabel?: (source: Source) => string;
}) {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const [res, setRes] = useState<{ total: number; rows: Session[]; tooSmall?: boolean } | null>(null);
  const [visits, setVisits] = useState<Record<string, number>>({});
  /** Rien sur la période, mais des visites dans les 90 jours. */
  const [older, setOlder] = useState(false);
  const segKey = JSON.stringify(segment);
  useEffect(() => setPage(0), [days, demo, source, segKey]);
  useEffect(() => {
    setRes(null);
    const from = (d: number) => new Date(Date.now() - d * 86400_000).toISOString();
    let stale = false;
    const args = {
      p_workspace: wsId,
      p_to: new Date().toISOString(),
      p_demo: demo || null,
      p_source: source || null,
      p_segment: segment as never,
    };
    void workspaceSessions({
      ...args,
      p_from: from(days),
      p_limit: PAGE,
      p_offset: page * PAGE,
    }).then(async ({ data }) => {
      const r = (data as unknown as { total: number; rows: Session[] }) ?? { total: 0, rows: [] };
      // L26-07 : numéro de visite des sessions affichées (vide si la mesure est désactivée)
      const ids = r.rows.map((x) => x.session_id);
      const v = ids.length ? await sessionVisits({ p_workspace: wsId, p_sessions: ids }) : { data: {} };
      const wide =
        !r.total && days < 90
          ? await workspaceSessions({ ...args, p_from: from(90), p_limit: 1, p_offset: 0 })
          : null;
      if (stale) return;
      setOlder(!!(wide?.data as { total?: number } | null)?.total);
      setVisits((v.data as Record<string, number> | null) ?? {});
      setRes(r);
    });
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsId, days, demo, source, page, segKey]);
  if (!res) return <Loading />;
  const dur = (s: number) =>
    s >= 60
      ? t('analytics.durMin', { m: Math.floor(s / 60), s: String(s % 60).padStart(2, '0') })
      : t('analytics.durSec', { s });
  if (res.total === 0) {
    if (res.tooSmall) return <p className="help">{t('analytics.adv.seg.tooSmall')}</p>;
    const widen = older ? (
      <button type="button" className="fd-btn" onClick={() => onDays(90)}>
        {t('analytics.widen')}
      </button>
    ) : undefined;
    // Filtres posés et rien de plus ancien : c'est le filtre qui vide la liste
    if ((source || segment) && !older)
      return (
        <NoMatch
          what="session"
          query=""
          filters={(source ? 1 : 0) + (segment ? 1 : 0)}
          onReset={onClearFilters}
        />
      );
    return (
      <EmptyState
        live
        illustration={3}
        title={t('analytics.noVisitsTitle')}
        body={t(older ? 'analytics.noVisitsOlder' : 'analytics.noVisitsBody')}
        action={widen}
      />
    );
  }
  const from = page * PAGE + 1;
  const to = Math.min(res.total, (page + 1) * PAGE);
  return (
    <div className="card an-sessions">
      {/* Tableau large : la zone qui défile se parcourt aussi au clavier (RGAA 12.9) */}
      <div className="table-wrap" role="region" aria-label={t('analytics.tab.sessions')} tabIndex={0}>
        <table className="table an-cartes">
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
                  <td className="an-cartes__main">
                    <div className="row an-sessions__who">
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
                  {!hideDemo && <td data-l={t('leads.demo')}>{title(s.demo_id)}</td>}
                  <td data-l={t('analytics.source')}>
                    <span className="badge">
                      {sourceLabel ? sourceLabel(s.source as Source) : t(`analytics.src.${s.source}`)}
                    </span>
                  </td>
                  <td className="r" data-l={t('analytics.duration')}>
                    {dur(s.duration_s)}
                  </td>
                  <td className="r" data-l={t('analytics.progress')}>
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
                  <td className="muted" data-l={t('analytics.date')}>
                    {formatRelativeShort(s.started_at)}
                  </td>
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
