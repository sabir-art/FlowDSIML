import type { TFunction } from 'i18next';
import type { DemoEditor } from './useDemoEditor';
import { asFields, type FormRow } from './types';

type Ask = (o: { title: string; body?: string; confirmLabel: string; danger?: boolean }) => Promise<boolean>;
type Toast = (text: string, action?: { label: string; durationMs?: number; onClick: () => void }) => void;

/**
 * Suppression du formulaire de la démo, depuis son menu dans la liste des étapes ou depuis son panneau :
 * confirmation qui dit ce qui est retiré, puis notification avec « Annuler » (comme pour une étape).
 * Les réponses déjà reçues ne sont pas liées au formulaire : elles restent dans Leads.
 * Renvoie true si le formulaire a été supprimé.
 */
export async function deleteFormWithUndo(
  editor: DemoEditor,
  form: FormRow,
  ask: Ask,
  toast: Toast,
  t: TFunction,
): Promise<boolean> {
  const yes = await ask({
    title: t('editor.confirmDeleteForm'),
    // Les réponses ne sont pas liées au formulaire (elles restent dans Leads) ; l'annulation se fait
    // depuis la notification qui suit, pas avec Ctrl + Z : le texte ne promet que cela
    body: t('editor.confirmDeleteFormBody', { count: asFields(form.fields).length }),
    confirmLabel: t('editor.deleteForm'),
    danger: true,
  });
  if (!yes) return false;
  const stepId = editor.steps.find((s) => s.gate_form_id === form.id)?.id ?? null;
  await editor.deleteForm(form.id);
  toast(t('editor.form.deletedToast'), {
    label: t('common.undo'),
    durationMs: 6000,
    onClick: () => void editor.restoreForm(form, stepId),
  });
  return true;
}

/**
 * Annulation d'une suppression de formulaire par l'assistant (§1 quinquies) : les étapes qui l'affichaient et sont
 * restées sans formulaire le retrouvent ; la première qui en a reçu un autre depuis est signalée (« à rebrancher sur
 * l'étape n »), sans rien lui retirer. `wired` : les étapes qui l'affichaient avant la suppression.
 */
export function formRewire(
  steps: ReadonlyArray<{ id: string; gate_form_id: string | null }>,
  wired: readonly string[],
): { rewire: string[]; blocked?: number } {
  const rewire: string[] = [];
  let blocked: number | undefined;
  for (const id of wired) {
    const i = steps.findIndex((x) => x.id === id);
    const st = steps[i];
    if (!st) continue;
    if (!st.gate_form_id) rewire.push(id);
    else if (blocked === undefined) blocked = i + 1;
  }
  return blocked ? { rewire, blocked } : { rewire };
}
