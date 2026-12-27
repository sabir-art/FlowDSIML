import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../components/Toast';
import { watchStepChoice } from './stepChoice';
import type { DemoEditor } from './useDemoEditor';

/** Notifications avec « Annuler » encore ouvertes (étape supprimée, version reprise), par numéro d'action. */
const open = new Map<number, () => void>();
/** Garde de quoi fermer la notification d'une action. */
export const keepUndoToast = (entry: number, close: () => void) => void open.set(entry, close);
/** Action défaite avec Ctrl Z : sa notification n'a plus rien à annuler. */
export function closeRemoveToast(entry: number | undefined) {
  if (entry === undefined) return;
  open.get(entry)?.();
  open.delete(entry);
}

/**
 * Suppression d'une étape (ou de plusieurs, SEL-M), la même depuis le menu de la liste et le panneau : tout de suite, sans fenêtre, avec
 * « Annuler » pendant 6 s ; Ctrl Z la défait aussi. `onBack` : rang de l'étape revenue, ou de la première.
 */
export function useRemoveStep(editor: DemoEditor, onBack: (index: number) => void) {
  const { t } = useTranslation();
  const toast = useToast();
  // La notification agit après un rendu : elle passe par l'éditeur à jour, pas par celui du clic
  const live = useRef(editor);
  live.current = editor;
  return async (stepIds: string | readonly string[], index: number, shown?: () => void): Promise<boolean> => {
    const ids = typeof stepIds === 'string' ? [stepIds] : [...stepIds];
    const done = await editor.deleteSteps(ids, shown);
    if (!done) return false;
    const { entry, online } = done;
    const close = toast(
      typeof stepIds === 'string'
        ? t(online ? 'editor.stepMenu.deletedOnline' : 'editor.stepMenu.deleted', { n: index + 1 })
        : t(online ? 'editor.selection.deletedOnline' : 'editor.selection.deleted', { count: ids.length }),
      {
        label: t('common.undo'),
        durationMs: 6000,
        onClick: () => {
          const choice = watchStepChoice();
          void live.current.undoEntry(entry).then((r) => r && onBack(choice(live.current.steps) ?? index));
        },
      },
    );
    keepUndoToast(entry, close);
    return true;
  };
}
