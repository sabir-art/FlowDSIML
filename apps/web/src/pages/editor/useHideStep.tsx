/**
 * P2-3 « Masquer l'étape » : entrée du menu « ⋯ » de l'étape et raccourci Ctrl Maj H de la liste. La modification passe
 * par l'éditeur (enregistrement et Ctrl + Z). La dernière étape visible ne se masque pas. Sandbox : l'entrée n'est pas
 * proposée, les pages y sont reliées par des liens ; une étape déjà masquée peut toujours être affichée.
 */
import { useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff } from 'lucide-react';
import type { MenuItem } from '../../components/Menu';
import { useToast } from '../../components/Toast';
import { hiddenOptions, isHidden, isLastShown, wouldHideAll } from './hiddenSteps';
import type { StepRow } from './types';
import type { DemoEditor } from './useDemoEditor';
import './hidden-step.css';

export function useHideStep(editor: DemoEditor, readOnly: boolean) {
  const { t } = useTranslation();
  const toast = useToast();
  // « Annuler » agit après un rendu : il passe par l'éditeur à jour
  const live = useRef(editor);
  live.current = editor;

  const set = (id: string, hidden: boolean) => {
    const s = live.current.steps.find((x) => x.id === id);
    // `batch` : une annulation à elle seule, jamais fondue avec un réglage de la même étape changé juste avant
    if (s) live.current.batch(() => live.current.updateStep(id, { options: hiddenOptions(s, hidden) }));
  };
  const canHide = !readOnly && editor.demo?.kind !== 'sandbox';
  const offered = (s: StepRow) => canHide || (!readOnly && isHidden(s));

  /** Masque ou affiche l'étape de rang `i` ; faux si ce n'est pas possible. */
  function toggle(s: StepRow, i: number): boolean {
    if (!offered(s) || isLastShown(editor.steps, s)) return false;
    const hide = !isHidden(s);
    set(s.id, hide);
    toast(t(hide ? 'editor.hiddenStep.hidden' : 'editor.hiddenStep.shown', { n: i + 1 }), {
      label: t('demos.sel.undo'),
      onClick: () => set(s.id, !hide),
    });
    return true;
  }

  /** SEL-M : masque ou affiche plusieurs étapes, en une seule annulation. */
  function setMany(ids: readonly string[], hidden: boolean) {
    const apply = (on: boolean) =>
      live.current.batch(() => {
        for (const s of live.current.steps)
          if (ids.includes(s.id)) live.current.updateStep(s.id, { options: hiddenOptions(s, on) });
      });
    if (!ids.length || (hidden && (!canHide || wouldHideAll(editor.steps, ids)))) return;
    apply(hidden);
    toast(t(hidden ? 'editor.selection.hidden' : 'editor.selection.shown', { count: ids.length }), {
      label: t('demos.sel.undo'),
      onClick: () => apply(!hidden),
    });
  }

  /** Entrée du menu ; `keys` : raccourci affiché. */
  function items(s: StepRow, i: number, keys: ReactNode): MenuItem[] {
    if (!offered(s)) return [];
    const last = isLastShown(editor.steps, s);
    return [
      {
        label: t(isHidden(s) ? 'editor.hiddenStep.show' : 'editor.stepMenu.hide'),
        icon: isHidden(s) ? <Eye /> : <EyeOff />,
        end: keys,
        disabled: last,
        hint: last ? t('editor.hiddenStep.last') : undefined,
        onSelect: () => void toggle(s, i),
      },
    ];
  }
  return {
    items,
    toggle,
    setMany,
    canHide,
    wouldHideAll: (ids: readonly string[]) => wouldHideAll(editor.steps, ids),
  };
}

/** Ligne sous l'en-tête de l'étape, dans le canevas : l'étape s'édite normalement. */
export function HiddenStepLine({
  editor,
  index,
  readOnly,
}: {
  editor: DemoEditor;
  index: number;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const { toggle } = useHideStep(editor, readOnly);
  const s = editor.steps[index];
  if (!s || !isHidden(s)) return null;
  return (
    <p className="hidstep-line">
      <EyeOff aria-hidden="true" />
      <span>
        {t('editor.hiddenStep.line')}
        {!readOnly && (
          <>
            {' · '}
            <button type="button" className="mk-link-inline" onClick={() => toggle(s, index)}>
              {t('editor.hiddenStep.show')}
            </button>
          </>
        )}
      </span>
    </p>
  );
}
