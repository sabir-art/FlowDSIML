import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { leadsPage } from './api';
import { formatNumber } from '../../lib/format';
import { LeadsGrid } from './LeadsGrid';
import { EmptyState, StatusBadge } from '@flowdsiml/ui';
import { NoMatch } from '../../components/empty/NoMatch';
import { LoadError } from '../../components/Skeleton';

interface LeadRow {
  id: string;
  email: string;
  fields: Record<string, unknown> | null;
  consent: boolean;
  created_at: string;
  demo_id: string | null;
  max_step: number | null;
  completed: boolean;
  steps_total: number;
}
const PAGE = 50;

/**
 * Leads de l'espace (maquette analytics.html, onglet Leads, ANA-08) : tableau commun `LeadsGrid`, avec Entreprise,
 * Démo et Progression.
 * Lecture via workspace_leads (rôle editor et plus). L'export se fait par le bouton de l'en-tête.
 */
export function LeadsMkTable({
  wsId,
  days,
  demo,
  title,
  formDemo,
  segment,
  search,
}: {
  wsId: string;
  days: number;
  demo: string;
  title: (id: string) => string;
  /** ANA-09 : démo ouverte par « Ajouter un formulaire » (filtre courant, sinon la première). */
  formDemo?: string;
  /** L19-04 : segment appliqué (sous 5 visiteurs, aucune ligne). */
  segment?: unknown;
  /** RE-04 : partie d'adresse cherchée. */
  search: string;
}) {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const [res, setRes] = useState<{ total: number; rows: LeadRow[] } | null>(null);
  // ERR-01 §1.6 : une lecture en échec n'est pas « Aucun lead pour l'instant »
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const { data, error: e } = await leadsPage({
      search,
      p_workspace: wsId,
      p_from: new Date(Date.now() - days * 86400_000).toISOString(),
      p_to: new Date().toISOString(),
      p_demo: demo || null,
      p_limit: PAGE,
      p_offset: page * PAGE,
      p_segment: (segment ?? null) as never,
    });
    if (e) return setFailed(true);
    setFailed(false);
    setRes((data as unknown as { total: number; rows: LeadRow[] }) ?? { total: 0, rows: [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsId, days, demo, search, page, JSON.stringify(segment ?? null)]);

  useEffect(() => setPage(0), [days, demo, search]);
  useEffect(() => {
    void load();
  }, [load]);

  if (failed)
    return (
      <LoadError
        title={t('loading.pageError')}
        body={t('loading.errorBody')}
        onRetry={() => {
          void load();
        }}
      />
    );
  if (!res) return null;
  if (res.total === 0 && search.trim()) return <NoMatch what="lead" query={search} filters={0} />;
  if (res.total === 0)
    return (
      <EmptyState
        illustration={3}
        title={t('leads.emptyTitle')}
        body={t('leads.emptyBody')}
        action={
          <Link className="fd-btn" to={formDemo ? `/demos/${formDemo}/edit?tab=settings` : '/'}>
            <Plus aria-hidden="true" />
            {t('leads.addForm')}
          </Link>
        }
      />
    );

  const from = page * PAGE + 1;
  const to = Math.min(res.total, (page + 1) * PAGE);
  return (
    <LeadsGrid
      rows={res.rows}
      caption={t('analytics.tab.leads')}
      onDeleted={load}
      columns={[
        {
          key: 'company',
          label: t('leads.company'),
          cell: (l) => (typeof l.fields?.company === 'string' && l.fields.company) || null,
        },
        { key: 'demo', label: t('leads.demo'), cell: (l) => (l.demo_id ? title(l.demo_id) : null) },
        {
          key: 'progress',
          label: t('analytics.progress'),
          right: true,
          cell: (l) =>
            l.completed ? (
              <StatusBadge tone="success">{t('analytics.completed')}</StatusBadge>
            ) : (
              <span className="num">
                {(l.max_step ?? -1) + 1} / {l.steps_total}
              </span>
            ),
        },
      ]}
      footer={
        res.total > PAGE ? (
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
        ) : null
      }
    />
  );
}
