/**
 * r108 §2 : vignette de la démo depuis l'éditeur, menu « ⋯ » d'une étape de la liste.
 * - Étape avec image : « Utiliser comme vignette » ; toast « Vignette de la démo mise à jour. »
 * - Étape vidéo affichée : « Utiliser l'image affichée comme vignette », l'image à la position de lecture.
 * - Étape qui sert déjà de vignette : « Revenir à la vignette par défaut » à la place ; toast avec « Annuler ».
 * La modification passe par l'éditeur (enregistrement et Ctrl + Z) ; seulement si l'éditeur peut modifier.
 */
import { useTranslation } from 'react-i18next';
import { ImageIcon, ImageOff } from 'lucide-react';
import type { MenuItem } from '../../components/Menu';
import { useToast } from '../../components/Toast';
import { stepCoverBlob, uploadCover } from '../../lib/cover';
import { coverStepId } from '../../lib/coverPath';
import { grabFrame } from './video/VideoCanvas';
import { isHidden } from './hiddenSteps';
import type { StepRow } from './types';
import type { DemoEditor } from './useDemoEditor';

/** Annuler le retour à la vignette par défaut : 10 s, comme dans Mes démos. */
const UNDO_MS = 10_000;

export function useStepCover(editor: DemoEditor, readOnly: boolean) {
  const { t } = useTranslation();
  const toast = useToast();
  const demo = editor.demo;
  const failed = () => {
    toast(t('demos.cover.failed'), undefined, { tone: 'warning' });
  };

  async function choose(s: StepRow, frame: boolean) {
    if (!demo) return;
    try {
      // Vidéo : image affichée dans le canevas (la vidéo est publiée telle quelle, sans masque de l'éditeur)
      const video = frame ? document.querySelector<HTMLVideoElement>('.vd-stage video') : null;
      const blob = frame ? video && (await grabFrame(video)) : await stepCoverBlob(s);
      if (!blob) throw new Error('NO_FRAME');
      const path = await uploadCover(demo, s.id, blob);
      editor.updateDemo({ cover_path: path });
    } catch {
      return failed();
    }
    toast(t('demos.cover.updated'));
  }

  function reset() {
    const prev = demo?.cover_path ?? null;
    editor.updateDemo({ cover_path: null });
    toast(t('demos.cover.resetDone'), {
      label: t('demos.sel.undo'),
      durationMs: UNDO_MS,
      onClick: () => editor.updateDemo({ cover_path: prev }),
    });
  }

  /** `shown` : l'étape est celle affichée dans le canevas (pour l'image d'une vidéo). */
  return (s: StepRow, shown: boolean): MenuItem[] => {
    if (readOnly || !demo) return [];
    const image = s.kind === 'image' && !!s.image_path;
    const video = s.kind === 'video' && !!s.video_path && shown;
    if (!image && !video) return [];
    if (coverStepId(demo.cover_path) === s.id && image)
      return [{ label: t('demos.cover.reset'), icon: <ImageOff />, onSelect: reset }];
    // P2-3 : rien d'une étape masquée n'est publié
    if (isHidden(s)) return [];
    return [
      {
        label: t(video ? 'demos.cover.useFrame' : 'demos.cover.useStep'),
        icon: <ImageIcon />,
        onSelect: () => void choose(s, video),
      },
      // Vidéo déjà en vignette : on peut prendre une autre image ou revenir au défaut
      ...(video && coverStepId(demo.cover_path) === s.id
        ? [{ label: t('demos.cover.reset'), icon: <ImageOff />, onSelect: reset }]
        : []),
    ];
  };
}
