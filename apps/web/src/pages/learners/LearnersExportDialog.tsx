import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Download, X } from 'lucide-react';
import { toCsv } from '@flowdsiml/core';
import { Alert, Button } from '@flowdsiml/ui';
import { supabase } from '../../lib/supabase';
import { downloadText } from '../../lib/download';
import { check, useAction } from '../../lib/useAction';
import { csvTable, type ExportColumn, type LearnerRow, type ProgressData } from './progress';
import { useOverlayFocus } from './useOverlayFocus';

// ---------------------------------------------------------------------------
// L13-04 : export CSV
// ---------------------------------------------------------------------------
type Scope = 'filtered' | 'selection' | 'all' | 'path' | 'learner';

export function ExportDialog({
  data,
  wsId,
  rows,
  filtered,
  filterLabel,
  selected,
  preset,
  onClose,
  onDone,
}: {
  data: ProgressData;
  wsId: string;
  rows: LearnerRow[];
  filtered: LearnerRow[];
  filterLabel: string;
  selected: LearnerRow[];
  preset?: { path?: string; learner?: string };
  onClose: () => void;
  onDone: (n: number) => void;
}) {
  const { t } = useTranslation();
  const ref = useOverlayFocus(onClose);
  const pathRows = preset?.path ? rows.filter((r) => r.paths.some((s) => s.path.id === preset.path)) : [];
  const one = preset?.learner ? rows.filter((r) => r.raw.id === preset.learner) : [];
  const options: Array<{ id: Scope; title: string; hint: string; rows: LearnerRow[] }> = [
    ...(preset?.learner
      ? [{ id: 'learner' as const, title: t('learners.export.one'), hint: one[0]?.label ?? '', rows: one }]
      : []),
    ...(preset?.path
      ? [
          {
            id: 'path' as const,
            title: t('learners.export.path'),
            hint:
              t('learners.export.lines', { count: pathRows.length }) +
              ` · ${data.paths.find((p) => p.id === preset.path)?.title ?? ''}`,
            rows: pathRows,
          },
        ]
      : []),
    {
      id: 'filtered',
      title: t('learners.export.filtered'),
      hint:
        t('learners.export.lines', { count: filtered.length }) +
        (filterLabel ? ` · ${t('learners.export.filter', { f: filterLabel })}` : ''),
      rows: filtered,
    },
    ...(selected.length
      ? [
          {
            id: 'selection' as const,
            title: t('learners.export.selection'),
            hint: t('learners.count', { count: selected.length }),
            rows: selected,
          },
        ]
      : []),
    {
      id: 'all',
      title: t('learners.export.all'),
      hint: t('learners.export.lines', { count: rows.length }),
      rows,
    },
  ];
  const [scope, setScope] = useState<Scope>(options[0]!.id);
  const [cols, setCols] = useState<ExportColumn[]>(['identity', 'progress', 'quiz']);
  const { error, run, busy } = useAction();
  const chosen = options.find((o) => o.id === scope)!.rows;
  const colIds: ExportColumn[] = ['identity', 'progress', 'quiz', 'modules'];

  function exportNow() {
    void run(async () => {
      check(
        await supabase.rpc('log_learners_export', {
          p_workspace: wsId,
          p_rows: chosen.length,
          p_columns: cols,
        }),
      );
      const table = csvTable(chosen, data, cols, {
        name: t('learners.csv.name'),
        email: t('learners.csv.email'),
        structure: t('learners.csv.structure'),
        group: t('learners.csv.group'),
        source: t('learners.csv.source'),
        sourceValue: (s) => t(`learners.csv.source_${s}`),
        paths: t('learners.csv.paths'),
        progress: t('learners.csv.progress'),
        status: t('learners.csv.status'),
        statusValue: (s) => t(`learners.status.${s}`),
        lastActivity: t('learners.csv.last'),
        best: t('learners.csv.best'),
        attempts: t('learners.csv.attempts'),
        moduleValue: (s) => t(`learners.moduleStatus.${s}`),
      });
      downloadText(
        `apprenants-${new Date().toISOString().slice(0, 10)}.csv`,
        toCsv(table.headers, table.data, ';'),
      );
      onDone(chosen.length);
    });
  }

  return createPortal(
    <div className="mk l13-layer l13-layer--top">
      <div className="l13-scrim" aria-hidden="true" onClick={onClose} />
      <div
        className="l13-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="l13-ex-t"
        ref={ref as React.RefObject<HTMLDivElement>}
      >
        <header>
          <h2 id="l13-ex-t" tabIndex={-1} data-autofocus>
            {t('learners.export.title')}
          </h2>
          <Button size="sm" variant="ghost" icon={<X />} aria-label={t('common.close')} onClick={onClose} />
        </header>
        <div className="body">
          <div className="l13-radio" role="radiogroup" aria-label={t('learners.export.rows')}>
            {options.map((o) => (
              <label key={o.id}>
                <input type="radio" name="l13-ex" checked={scope === o.id} onChange={() => setScope(o.id)} />
                <span>
                  <b>{o.title}</b>
                  <small>{o.hint}</small>
                </span>
              </label>
            ))}
          </div>
          <fieldset className="l13-checks">
            <legend className="fd-label">{t('learners.export.columns')}</legend>
            {colIds.map((c) => (
              <label key={c}>
                <input
                  type="checkbox"
                  checked={cols.includes(c)}
                  onChange={() =>
                    setCols((x) =>
                      x.includes(c)
                        ? x.filter((y) => y !== c)
                        : colIds.filter((y) => y === c || x.includes(y)),
                    )
                  }
                />
                {t(`learners.export.col.${c}`)}
              </label>
            ))}
          </fieldset>
          <p className="fd-help">{t('learners.export.help')}</p>
          {error && <Alert kind="error">{error}</Alert>}
        </div>
        <footer>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            icon={<Download />}
            disabled={!chosen.length || !cols.length || busy}
            onClick={exportNow}
          >
            {t('learners.export.submit', { count: chosen.length })}
          </Button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
