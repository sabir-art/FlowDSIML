import { useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { DemoEditor } from '../useDemoEditor';
import type { useHideStep } from '../useHideStep';
import type { useRemoveStep } from '../useRemoveStep';
import { isHidden } from '../hiddenSteps';
import { dropBlock, nextAfter, shiftBlock } from './stepSelection';
import type { StepSelection } from './useStepSelection';

/** SEL-M : ce que font la barre, la souris et le clavier sur les étapes cochées. Le canevas garde l'étape ouverte. */
export function useSelectionActions({
  editor,
  sel,
  hide,
  remove,
  current,
  onSelect,
  focusStep,
}: {
  editor: DemoEditor;
  sel: StepSelection;
  hide: ReturnType<typeof useHideStep>;
  remove: ReturnType<typeof useRemoveStep>;
  current: number;
  onSelect: (i: number) => void;
  focusStep: (i: number, id: string | undefined) => void;
}) {
  const { t } = useTranslation();
  // Les actions finissent après un rendu : elles lisent l'éditeur et l'étape ouverte du moment
  const live = useRef({ editor, current });
  live.current = { editor, current };
  const ids = editor.steps.map((s) => s.id);
  /** Après un changement d'ordre ou une suppression : l'étape ouverte le reste, à son nouveau rang. */
  const follow = (next: string[], focus: string | null) => {
    const now = live.current;
    const open = now.editor.steps[now.current]?.id;
    const at = next.indexOf(open && next.includes(open) ? open : (focus ?? ''));
    if (at >= 0) onSelect(at);
    if (focus) focusStep(next.indexOf(focus), focus);
  };

  const picked = editor.steps.filter((s) => sel.has(s.id));
  const toHide = picked.filter((s) => !isHidden(s)).map((s) => s.id);
  const toShow = picked.filter(isHidden).map((s) => s.id);
  const setHidden = (on: boolean) => hide.setMany(on ? toHide : toShow, on);
  const removeAll = () => {
    const gone = new Set(sel.ids);
    const focus = nextAfter(ids, gone);
    void remove(sel.ids, ids.indexOf(sel.ids[0]!), () => {
      sel.clear();
      follow(
        live.current.editor.steps.map((s) => s.id).filter((id) => !gone.has(id)),
        focus,
      );
    });
  };
  const reorder = (next: string[], focus: string | null) => {
    if (next.every((id, i) => id === ids[i])) return;
    const count = sel.count;
    void editor
      .orderSteps(next, sel.ids, () => follow(next, focus))
      .then((done) => {
        if (!done) return;
        const from = next.indexOf(sel.ids[0]!) + 1;
        const total = next.length;
        sel.say(
          count > 1
            ? t('editor.selection.moved', { count, from, to: from + count - 1, total })
            : t('editor.stepMove.moved', { n: from, total }),
        );
      });
  };

  return {
    toHide,
    toShow,
    canHide: hide.canHide,
    /** Masquer laisserait la démo sans étape visible. */
    lastShown: hide.wouldHideAll(toHide),
    setHidden,
    remove: removeAll,
    /** Dépôt d'une étape cochée : toute la sélection se pose là. */
    drop: (dragged: string, target: string) =>
      reorder(dropBlock(ids, new Set(sel.ids), dragged, target), null),

    /** Clic sur une ligne avec Ctrl, ⌘ ou Maj ; faux : clic simple, qui ouvre l'étape. */
    click(e: MouseEvent, id: string): boolean {
      if (!sel.enabled || !(e.ctrlKey || e.metaKey || e.shiftKey)) return false;
      if (e.shiftKey) sel.range(id);
      else sel.toggle(id);
      return true;
    },
    /** Touches d'une ligne ou de sa case ; vrai : la touche a servi. */
    key(e: KeyboardEvent, i: number, grabbing: boolean): boolean {
      if (!sel.enabled || grabbing) return false;
      const id = ids[i]!;
      const cmd = e.ctrlKey || e.metaKey;
      const arrow = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      if (cmd && !e.shiftKey && !e.altKey && e.key === 'Enter') sel.toggle(id);
      else if (arrow && e.shiftKey && !cmd && !e.altKey) {
        const to = ids[i + arrow];
        if (to) {
          sel.extend(id, to);
          focusStep(i + arrow, to);
        }
      } else if (!sel.has(id)) return false;
      else if (arrow && e.altKey && !cmd) reorder(shiftBlock(ids, new Set(sel.ids), id, arrow as -1 | 1), id);
      else if (cmd && e.shiftKey && e.key.toLowerCase() === 'h') {
        // Une étape visible au moins : tout masquer ; toutes masquées : tout afficher
        if (toHide.length && hide.canHide) {
          if (hide.wouldHideAll(toHide)) sel.say(t('editor.hiddenStep.last'));
          else setHidden(true);
        } else if (toShow.length) setHidden(false);
      } else if (!cmd && !e.altKey && (e.key === 'Delete' || e.key === 'Backspace')) removeAll();
      else return false;
      e.preventDefault();
      e.stopPropagation();
      return true;
    },
    /** Touches de la liste et de la barre entières : tout cocher, tout décocher. */
    listKey(e: KeyboardEvent<HTMLElement>) {
      // Un menu ouvert vit hors de la liste : ses touches sont à lui
      if (!sel.enabled || !e.currentTarget.contains(e.target as Node)) return;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'a') sel.all();
      else if (e.key === 'Escape' && sel.count) {
        // La barre va disparaître : le focus revient à la liste
        if ((e.target as HTMLElement).closest('.stepsel-bar'))
          focusStep(live.current.current, live.current.editor.steps[live.current.current]?.id);
        sel.clear(t('editor.selection.cleared'));
      } else return;
      e.preventDefault();
      e.stopPropagation();
    },
    /** « Tout désélectionner » : le bouton disparaît, le focus revient à l'étape ouverte. */
    clear() {
      sel.clear(t('editor.selection.cleared'));
      focusStep(live.current.current, live.current.editor.steps[live.current.current]?.id);
    },
  };
}
export type SelectionActions = ReturnType<typeof useSelectionActions>;
