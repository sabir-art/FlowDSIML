import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DemoEditor } from '../useDemoEditor';
import { agentRestorableOf } from '../api';
import { formatDate } from '../../../lib/format';
import { RESTORE_DAYS, restoreRefOf, restoreStateOf, type LogRow } from './historyModel';
import { useAgentRestore } from './useAgentRestore';

/**
 * AGENT-03 §2 : rappel dans l'outil, quand il est vide. Voix off : la dernière voix supprimée de l'étape ; Quiz : le
 * dernier quiz supprimé. Rien quand il n'y a rien à rétablir (déjà rétabli, plus de 30 jours, audio introuvable,
 * étape supprimée) : on ne propose pas un bouton toujours désactivé, l'explication reste dans l'Historique.
 */
export function useRestoreNotice(
  editor: DemoEditor,
  what: { kind: 'voice'; stepId: string } | { kind: 'quiz' },
  enabled: boolean,
  onGoToStep?: (index: number) => void,
) {
  const demoId = editor.demo?.id ?? '';
  const [rows, setRows] = useState<LogRow[]>([]);
  const load = useCallback(async () => {
    if (!demoId || !enabled) return;
    const since = new Date(Date.now() - RESTORE_DAYS * 86_400_000).toISOString();
    const { data } = await agentRestorableOf(demoId, since);
    setRows((data ?? []) as LogRow[]);
  }, [demoId, enabled]);
  useEffect(() => {
    void load();
  }, [load]);
  const restorer = useAgentRestore(editor, onGoToStep, () => void load());
  const now = useMemo(() => new Date(), []);
  const row = rows.find((r) => {
    const ref = restoreRefOf(r);
    if (!ref) return false;
    if (what.kind === 'quiz') {
      if (r.tool !== 'delete_quiz' || ref.kind !== 'quiz') return false;
    } else {
      const v = restorer.ctx.voices.find((x) => x.id === ref.trash);
      if (ref.kind !== 'voice' || v?.step_id !== what.stepId) return false;
    }
    return restoreStateOf(r, now, restorer.ctx).kind === 'available';
  });
  return {
    row: enabled ? row : undefined,
    date: row ? formatDate(row.at, { day: 'numeric', month: 'long' }) : '',
    restore: () => row && void restorer.restore(row),
    busy: !!row && restorer.busy === row.id,
    dialog: restorer.dialog,
  };
}
