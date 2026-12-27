import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { useToast } from '../../../components/Toast';
import type { DemoEditor } from '../useDemoEditor';
import { hotspotTrashOf, voiceTrashOf } from '../api';
import {
  restoreRefOf,
  targetOf,
  type BubbleTrash,
  type LogRow,
  type RestoreContext,
  type VoiceTrash,
} from './historyModel';

/**
 * AGENT-03 · « Rétablir » ce que l'assistant a supprimé (spec docs/ux/specs/agent-03-retablir-suppressions.md §1, §2) :
 * le même geste pour l'Historique et les rappels des outils Voix off et Quiz. Le serveur rétablit
 * (`restore_agent_action`) ; ici, la fenêtre « Remplacer la voix off actuelle ? », les toasts, et les refus qui
 * désactivent le bouton avec leur raison (étape supprimée, audio introuvable).
 */
export function useAgentRestore(
  editor: DemoEditor,
  onGoToStep: ((index: number) => void) | undefined,
  onDone: () => void,
) {
  const { t } = useTranslation();
  const toast = useToast();
  const demoId = editor.demo?.id ?? '';
  const [voices, setVoices] = useState<VoiceTrash[]>([]);
  const [bubbles, setBubbles] = useState<BubbleTrash[]>([]);
  const [blocked, setBlocked] = useState<ReadonlyMap<number, 'step' | 'file'>>(new Map());
  const [asking, setAsking] = useState<LogRow | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const reloadVoices = useCallback(async () => {
    if (!demoId) return;
    const [{ data }, hs] = await Promise.all([voiceTrashOf(demoId), hotspotTrashOf(demoId)]);
    // Bulles gardées (AGENT-03 §7) : identifiants et étapes, pour « Déjà en place. » et l'étape supprimée
    setBubbles(
      (hs.data ?? [])
        .filter((b) => !b.restored_at)
        .map((b) => {
          const items = Array.isArray(b.items) ? (b.items as Array<Record<string, unknown>>) : [];
          const str = (v: unknown) => (typeof v === 'string' ? [v] : []);
          return {
            id: b.id,
            ids: items.flatMap((x) => str(x.id)),
            steps: [...new Set(items.flatMap((x) => str(x.step_id)))],
          };
        }),
    );
    setVoices(
      (data ?? [])
        .filter((v) => !v.restored_at)
        .map((v) => ({ id: v.id, step_id: v.step_id, voice_path: v.voice_path })),
    );
  }, [demoId]);
  useEffect(() => {
    void reloadVoices();
  }, [reloadVoices]);

  const ctx: RestoreContext = useMemo(
    () => ({
      steps: new Map(editor.steps.map((s) => [s.id, s.voice_path ?? null])),
      voices,
      blocked,
      hotspots: new Set(editor.hotspots.map((h) => h.id)),
      bubbles,
    }),
    [editor.steps, editor.hotspots, voices, blocked, bubbles],
  );

  /** Numéro actuel (1, 2…) de l'étape d'une voix gardée, pour la fenêtre de remplacement. */
  const stepOfVoice = (row: LogRow) => {
    const v = voices.find((x) => x.id === restoreRefOf(row)?.trash);
    return v ? editor.steps.findIndex((s) => s.id === v.step_id) + 1 : 0;
  };

  const restore = useCallback(
    async (row: LogRow, replace = false) => {
      setBusy(row.id);
      const { data, error } = await editor.restoreFromHistory(row.id, replace);
      setBusy(null);
      if (error) {
        const code = error.message;
        if (code.includes('VOICE_EXISTS')) return setAsking(row);
        const reason = code.includes('VOICE_FILE_MISSING')
          ? 'file'
          : code.includes('STEP_DELETED')
            ? 'step'
            : null;
        if (reason) {
          // Refus découvert au clic : le toast dit pourquoi, puis le bouton reste désactivé avec la même raison
          setBlocked((m) => new Map(m).set(row.id, reason));
          toast(t(reason === 'file' ? 'history.voiceFileMissing' : 'history.restoreBlockedStep'), undefined, {
            tone: 'warning',
          });
          return;
        }
        toast(t('history.restoreFailed'), undefined, { tone: 'warning' });
        onDone();
        return;
      }
      if (!data) return;
      // SEL-M : une partie du groupe ne pouvait plus revenir
      const asked = data.kind === 'steps' ? (targetOf(row.summary_params).count ?? 1) : 0;
      const text =
        data.kind === 'steps' && data.count < asked
          ? t('history.restored.stepsSome', { count: data.count, total: asked })
          : data.kind === 'steps' || data.kind === 'questions'
            ? t(`history.restored.${data.kind}`, { count: data.count })
            : data.kind === 'bubbles'
              ? t('history.restored.hotspots', { count: data.count })
              : t(`history.restored.${data.kind === 'quiz' ? 'quiz' : 'voice'}`);
      const n = data.step;
      toast(
        text,
        n && onGoToStep
          ? { label: t('history.goToStep', { n }), onClick: () => onGoToStep(n - 1) }
          : undefined,
        // §7 : une bulle reliée à une étape supprimée revient sans lien, le toast le dit
        data.unlinked
          ? { detail: t('history.restored.hotspotsUnlinked', { count: data.unlinked }) }
          : undefined,
      );
      void reloadVoices();
      onDone();
    },
    [editor, toast, t, onGoToStep, onDone, reloadVoices],
  );

  const dialog = asking ? (
    <ConfirmDialog
      open
      title={t('history.replaceVoice.title')}
      body={<p>{t('history.replaceVoice.body', { n: stepOfVoice(asking) })}</p>}
      confirmLabel={t('history.replaceVoice.confirm')}
      onConfirm={() => {
        const row = asking;
        setAsking(null);
        void restore(row, true);
      }}
      onClose={() => setAsking(null)}
    />
  ) : null;

  return { ctx, restore, dialog, busy, reloadVoices };
}
