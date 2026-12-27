/** AG3-6 : « Étapes supprimées (2) », en bas de la liste, s'il y a au moins une étape à rétablir. Ouvre l'Historique filtré. */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { agentRestorableOf } from '../api';
import type { DemoEditor } from '../useDemoEditor';
import './history.css';
import { RESTORE_DAYS, restorableSteps, type LogRow } from './historyModel';

export function DeletedStepsLink({ editor, onOpen }: { editor: DemoEditor; onOpen: () => void }) {
  const { t } = useTranslation();
  const demoId = editor.demo?.id ?? '';
  const [rows, setRows] = useState<LogRow[]>([]);
  // Relu quand une étape part ou revient
  const present = editor.steps.map((s) => s.id).join();
  useEffect(() => {
    if (!demoId) return;
    let live = true;
    const since = new Date(Date.now() - RESTORE_DAYS * 86_400_000).toISOString();
    void agentRestorableOf(demoId, since).then(({ data }) => live && setRows((data ?? []) as LogRow[]));
    return () => {
      live = false;
    };
  }, [demoId, present]);
  const count = useMemo(
    () =>
      restorableSteps(rows, new Date(), {
        steps: new Map(editor.steps.map((s) => [s.id, null])),
        voices: [],
        blocked: new Map(),
      }),
    [rows, editor.steps],
  );
  if (!count) return null;
  return (
    <button type="button" className="hi-trash" onClick={onOpen}>
      <Trash2 aria-hidden="true" />
      {t('history.deletedSteps', { count })}
    </button>
  );
}
