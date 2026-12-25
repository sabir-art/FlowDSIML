import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { deleteLeads } from './api';
import { check, useAction } from '../../lib/useAction';
import { formatDateTime, formatRelativeShort } from '../../lib/format';
import { useConfirm } from '../../components/ConfirmDialog';
import { YesNo } from '../../components/YesNo';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import './cartes.css';

export interface LeadLine {
  id: string;
  email: string;
  consent: boolean;
  created_at: string;
}
export interface LeadColumn<T> {
  key: string;
  label: string;
  right?: boolean;
  /** Contenu de la cellule ; null : vide (« — », et rien dans la carte à 390 px). */
  cell: (row: T) => ReactNode;
}

/**
 * Tableau des leads, le même pour l'espace et pour une démo : cases à cocher, colonnes propres à la vue, Collecté,
 * Consentement, corbeille grise. Supprimer (RGPD) demande une confirmation, seul endroit en rouge, et reste réservé
 * aux administrateurs, comme dans la base : les autres rôles n'ont ni cases ni corbeille. Petit écran : une carte par lead.
 */
export function LeadsGrid<T extends LeadLine>({
  rows,
  columns,
  caption,
  onDeleted,
  footer,
}: {
  rows: T[];
  columns: LeadColumn<T>[];
  caption: string;
  onDeleted: () => Promise<void>;
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  const { can } = useWorkspace();
  const canDelete = can('members.manage');
  const [dialog, ask] = useConfirm();
  const { error, run } = useAction();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // Une ligne partie (suppression, autre page) n'est plus choisie
  const selected = rows.filter((r) => picked.has(r.id)).map((r) => r.id);
  const all = rows.length > 0 && selected.length === rows.length;

  async function remove(ids: string[], email: string) {
    const yes = await ask({
      title: t('leads.deleteTitle', { count: ids.length, email }),
      body: t('leads.deleteBody'),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!yes) return;
    await run(async () => {
      check(await deleteLeads(ids));
      await onDeleted();
    });
  }

  return (
    <div className="card">
      {dialog}
      {error && (
        <div className="alert alert-danger an-leads-alert" role="alert">
          {error}
        </div>
      )}
      {selected.length > 0 && (
        <div className="row between an-bulk">
          <span className="t-label">{t('leads.selected', { count: selected.length })}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void remove(selected, rows.find((r) => r.id === selected[0])?.email ?? '')}
          >
            <Trash2 aria-hidden="true" />
            {t('leads.deleteSelected')}
          </button>
        </div>
      )}
      {/* Tableau large : la zone qui défile se parcourt aussi au clavier (RGAA 12.9) */}
      <div className="table-wrap" role="region" aria-label={caption} tabIndex={0}>
        <table className="table an-cartes">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {canDelete && (
                <th className="an-cartes__pick">
                  <label>
                    <input
                      type="checkbox"
                      aria-label={t('leads.selectAll')}
                      checked={all}
                      onChange={(e) =>
                        setPicked(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())
                      }
                    />
                    <span className="an-cartes__all">{t('leads.selectAll')}</span>
                  </label>
                </th>
              )}
              <th>{t('leads.email')}</th>
              {columns.map((c) => (
                <th key={c.key} className={c.right ? 'r' : undefined}>
                  {c.label}
                </th>
              ))}
              <th>{t('leads.collected')}</th>
              <th>{t('leads.consent')}</th>
              {canDelete && (
                <th>
                  <span className="sr-only">{t('members.actions')}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.id}>
                {canDelete && (
                  <td className="an-cartes__pick">
                    <input
                      type="checkbox"
                      aria-label={t('leads.select', { email: l.email })}
                      checked={picked.has(l.id)}
                      onChange={(e) => {
                        const n = new Set(picked);
                        if (e.target.checked) n.add(l.id);
                        else n.delete(l.id);
                        setPicked(n);
                      }}
                    />
                  </td>
                )}
                <td className="an-cartes__main">
                  <b>{l.email}</b>
                </td>
                {columns.map((c) => {
                  const v = c.cell(l);
                  return (
                    <td
                      key={c.key}
                      className={`${c.right ? 'r' : ''}${v === null ? ' is-vide' : ''}`.trim() || undefined}
                      data-l={c.label}
                    >
                      {v ?? '—'}
                    </td>
                  );
                })}
                <td className="muted" data-l={t('leads.collected')}>
                  <time dateTime={l.created_at} title={formatDateTime(l.created_at)}>
                    {formatRelativeShort(l.created_at)}
                  </time>
                </td>
                <td data-l={t('leads.consent')}>
                  <YesNo value={l.consent} />
                </td>
                {canDelete && (
                  <td className="r an-cartes__act">
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm"
                      aria-label={t('leads.deleteOne', { email: l.email })}
                      onClick={() => void remove([l.id], l.email)}
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}
