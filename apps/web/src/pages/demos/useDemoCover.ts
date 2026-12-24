/**
 * r108 §2 : vignette choisie depuis Mes démos. Entrées du menu « ⋯ » d'une carte (« Changer la vignette… »,
 * « Revenir à la vignette par défaut » quand une vignette est choisie), fenêtre de choix et toasts.
 * Seulement avec demo.edit : sinon aucune entrée n'est rendue.
 */
import { createElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImageIcon, ImageOff } from 'lucide-react';
import type { ContentType } from '@flowdsiml/core';
import type { Tables } from '@flowdsiml/supabase-types';
import type { MenuItem } from '../../components/Menu';
import { useToast } from '../../components/Toast';
import { setCoverPath, stepToCover } from '../../lib/cover';
import { CoverDialog, type CoverChoice } from './CoverDialog';

type Demo = Tables<'demos'>;
/** Annuler le retour à la vignette par défaut : 10 s, comme les actions groupées. */
const UNDO_MS = 10_000;

export function useDemoCover({
  editable,
  covers,
  typeOf,
  reload,
}: {
  editable: boolean;
  /** Adresses signées des vignettes affichées (choisie ou première capture). */
  covers: Record<string, string>;
  typeOf: (d: Demo) => ContentType;
  reload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [editing, setEditing] = useState<Demo | null>(null);

  const failed = () => {
    toast(t('demos.cover.failed'), undefined, { tone: 'warning' });
  };

  /** Efface cover_path (le fichier reste, pour « Annuler »). */
  async function reset(d: Demo) {
    const prev = d.cover_path;
    try {
      await setCoverPath(d.id, null);
    } catch {
      return failed();
    }
    await reload();
    toast(t('demos.cover.resetDone'), {
      label: t('demos.sel.undo'),
      durationMs: UNDO_MS,
      onClick: () =>
        void setCoverPath(d.id, prev)
          .then(reload)
          .then(() => toast(t('demos.sel.undone')))
          .catch(failed),
    });
  }

  /** La fenêtre reste ouverte (bouton occupé) pendant la copie de l'image. */
  async function apply(d: Demo, choice: CoverChoice) {
    if (choice === 'default') {
      setEditing(null);
      return reset(d);
    }
    try {
      await stepToCover(d, choice.step);
    } catch {
      return failed();
    }
    setEditing(null);
    await reload();
    toast(t('demos.cover.updated'));
  }

  const itemsFor = (d: Demo): MenuItem[] =>
    editable
      ? [
          { label: t('demos.cover.menu'), icon: createElement(ImageIcon), onSelect: () => setEditing(d) },
          ...(d.cover_path
            ? [
                {
                  label: t('demos.cover.reset'),
                  icon: createElement(ImageOff),
                  onSelect: () => void reset(d),
                },
              ]
            : []),
        ]
      : [];

  const dialog =
    editing &&
    createElement(CoverDialog, {
      demo: editing,
      type: typeOf(editing),
      current: covers[editing.id] || null,
      onClose: () => setEditing(null),
      onApply: (choice: CoverChoice) => apply(editing, choice),
    });

  return { itemsFor, dialog };
}
