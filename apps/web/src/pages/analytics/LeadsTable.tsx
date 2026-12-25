import { Download, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toCsv } from '@flowdsiml/core';
import type { Tables } from '@flowdsiml/supabase-types';
import { Button, EmptyState } from '@flowdsiml/ui';
import { LoadError } from '../../components/Skeleton';
import { NoMatch } from '../../components/empty/NoMatch';
import { leadsOf } from './api';
import { LeadsGrid } from './LeadsGrid';
import { downloadText } from '../../lib/download';
import { useWorkspace } from '../../workspace/WorkspaceProvider';

type Lead = Tables<'leads'> & { demos: { title: string } | null };

/** Leads d'une démo : recherche, export CSV et tableau commun `LeadsGrid`, avec les champs du formulaire. */
export function LeadsTable({ demoId }: { demoId: string }) {
  const { t } = useTranslation();
  const { current, can } = useWorkspace();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    let query = leadsOf(current!.id).eq('demo_id', demoId);
    if (q.trim()) query = query.ilike('email', `%${q.trim()}%`);
    const { data, error: e } = await query;
    // ERR-01 §1.6 : une lecture en échec n'est pas « Aucun lead pour l'instant »
    if (e) return setFailed(true);
    setFailed(false);
    setLeads((data ?? []) as Lead[]);
  }, [current, demoId, q]);

  useEffect(() => {
    const id = setTimeout(() => void load(), 250);
    return () => clearTimeout(id);
  }, [load]);

  const known: Record<string, string> = {
    full_name: t('editor.fieldName'),
    name: t('editor.fieldName'),
    first_name: t('editor.fieldName'),
    company: t('editor.fieldCompany'),
    job_title: t('editor.fieldJob'),
    phone: t('editor.fieldPhone'),
  };
  const fieldLabel = (k: string) => known[k] ?? k;
  const fieldKeys = [
    ...new Set(leads.flatMap((l) => Object.keys((l.fields as Record<string, unknown>) ?? {}))),
  ];

  function exportCsv() {
    const headers = ['email', ...fieldKeys, 'demo', 'consent', 'created_at'];
    const rows = leads.map((l) => [
      l.email,
      ...fieldKeys.map((k) => (l.fields as Record<string, unknown>)?.[k] ?? ''),
      l.demos?.title ?? '',
      l.consent ? 'yes' : 'no',
      l.created_at,
    ]);
    downloadText(`leads-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(headers, rows));
  }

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
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <input
          className="fd-input"
          style={{ maxWidth: 280 }}
          type="search"
          placeholder={t('leads.search')}
          aria-label={t('leads.search')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {leads.length > 0 && (
          <Button icon={<Download />} aria-label={t('analytics.exportOf.leads')} onClick={exportCsv}>
            {t('analytics.export')}
          </Button>
        )}
        <span className="fd-muted">{t('leads.count', { count: leads.length })}</span>
      </div>
      {leads.length === 0 && q.trim() ? (
        <NoMatch what="lead" query={q} filters={0} />
      ) : leads.length === 0 ? (
        // EMPTY-01 : aperçu ; « Ajouter un formulaire » mène ailleurs (éditeur), action secondaire
        <EmptyState
          level={3}
          illustration={3}
          title={t('leads.emptyTitle')}
          body={t('leads.emptyHintDemo')}
          action={
            can('demo.edit') ? (
              <Link className="fd-btn" to={`/demos/${demoId}/edit?tab=settings`}>
                <span className="fd-btn__icon" aria-hidden="true">
                  <Plus />
                </span>
                {t('leads.addForm')}
              </Link>
            ) : undefined
          }
        />
      ) : (
        <LeadsGrid<Lead>
          rows={leads}
          caption={t('leads.title')}
          onDeleted={load}
          columns={fieldKeys.map((k) => ({
            key: k,
            label: fieldLabel(k),
            cell: (l) => String((l.fields as Record<string, unknown> | null)?.[k] ?? '') || null,
          }))}
        />
      )}
    </div>
  );
}
