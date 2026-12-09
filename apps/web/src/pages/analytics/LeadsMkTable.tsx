import { Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { countLeads, deleteLeads, workspaceLeads } from './api';
import { check, useAction } from '../../lib/useAction';
import { formatDateTime, formatNumber, formatRelativeShort } from '../../lib/format';
import { useConfirm } from '../../components/ConfirmDialog';
import { YesNo } from '../../components/YesNo';
import { EmptyState, StatusBadge } from '@flowdsiml/ui';
import { LoadError } from '../../components/Skeleton';
import { LeadsPreview } from '../../components/EmptyPreviews';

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
 * Leads au format de la maquette analytics.html (onglet Leads, ANA-08) : case à cocher, Email,
 * Entreprise, Démo, Progression, Collecté ; Consentement et suppression (RGPD) en fin de ligne.
 * Lecture via workspace_leads (rôle editor et plus). L'export se fait par le bouton de l'en-tête.
 */
export function LeadsMkTable({
  wsId,
  days,
  demo,
  title,
  onChange,
  formDemo,
  segment,
}: {
  wsId: string;
  days: number;
  demo: string;
  title: (id: string) => string;
  /** Prévient la page quand le nombre total de leads change (suppression). */
  onChange?: (total: number) => void;
  /** ANA-09 : démo ouverte par « Ajouter un formulaire » (filtre courant, sinon la première). */
  formDemo?: string;
  /** L19-04 : segment appliqué (sous 5 visiteurs, aucune ligne). */
  segment?: unknown;
}) {
  const { t } = useTranslation();
  const [dialog, ask] = useConfirm();
  const [page, setPage] = useState(0);
  const [res, setRes] = useState<{ total: number; rows: LeadRow[] } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const { error, run } = useAction();
  // ERR-01 §1.6 : une lecture en échec n'est pas « Aucun lead pour l'instant »
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const { data, error: e } = await workspaceLeads({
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
    setSelected(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsId, days, demo, page, JSON.stringify(segment ?? null)]);

  useEffect(() => setPage(0), [days, demo]);
  useEffect(() => {
    void load();
  }, [load]);

  async function remove(ids: string[], label: string) {
    if (
      !(await ask({
        title: t('leads.deleteTitle', { count: ids.length, email: label }),
        body: t('leads.deleteBody'),
        confirmLabel: t('common.delete'),
        danger: true,
      }))
    )
      return;
    await run(async () => {
      check(await deleteLeads(ids));
      await load();
      const { count } = await countLeads(wsId);
      onChange?.(count ?? 0);
    });
  }

  if (failed)
    return (
      <LoadError
        title={t('loading.pageError')}
        body={t('loading.errorBody')}
        onRetry={() => {
          setFailed(false);
          void load();
        }}
      />
    );
  if (!res) return null;
  if (res.total === 0)
    return (
      <EmptyState
        preview={<LeadsPreview />}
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

  const all = res.rows.length > 0 && res.rows.every((r) => selected.has(r.id));
  const from = page * PAGE + 1;
  const to = Math.min(res.total, (page + 1) * PAGE);
  return (
    <div className="card">
      {dialog}
      {error && (
        <div className="alert alert-danger an-leads-alert" role="alert">
          {error}
        </div>
      )}
      {selected.size > 0 && (
        <div className="row between an-bulk">
          <span className="t-label">{t('leads.selected', { count: selected.size })}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm an-danger"
            onClick={() => void remove([...selected], '')}
          >
            <Trash2 aria-hidden="true" />
            {t('leads.deleteSelected')}
          </button>
        </div>
      )}
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">{t('analytics.tab.leads')}</caption>
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label={t('leads.selectAll')}
                  checked={all}
                  onChange={(e) =>
                    setSelected(e.target.checked ? new Set(res.rows.map((r) => r.id)) : new Set())
                  }
                />
              </th>
              <th>{t('leads.email')}</th>
              <th>{t('leads.company')}</th>
              <th>{t('leads.demo')}</th>
              <th className="r">{t('analytics.progress')}</th>
              <th>{t('leads.collected')}</th>
              <th>{t('leads.consent')}</th>
              <th>
                <span className="sr-only">{t('members.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {res.rows.map((l) => {
              const company = typeof l.fields?.company === 'string' ? l.fields.company : '—';
              return (
                <tr key={l.id}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={t('leads.select', { email: l.email })}
                      checked={selected.has(l.id)}
                      onChange={(e) => {
                        const n = new Set(selected);
                        if (e.target.checked) n.add(l.id);
                        else n.delete(l.id);
                        setSelected(n);
                      }}
                    />
                  </td>
                  <td>
                    <b>{l.email}</b>
                  </td>
                  <td>{company}</td>
                  <td>{l.demo_id ? title(l.demo_id) : '—'}</td>
                  <td className="r">
                    {l.completed ? (
                      <StatusBadge tone="success">{t('analytics.completed')}</StatusBadge>
                    ) : (
                      <span className="num">
                        {(l.max_step ?? -1) + 1} / {l.steps_total}
                      </span>
                    )}
                  </td>
                  <td className="muted">
                    <time dateTime={l.created_at} title={formatDateTime(l.created_at)}>
                      {formatRelativeShort(l.created_at)}
                    </time>
                  </td>
                  <td>
                    <YesNo value={l.consent} />
                  </td>
                  <td className="r">
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm"
                      aria-label={t('leads.deleteOne', { email: l.email })}
                      onClick={() => void remove([l.id], l.email)}
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {res.total > PAGE && (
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
      )}
    </div>
  );
}
