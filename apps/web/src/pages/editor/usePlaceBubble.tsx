/**
 * « Bulle à placer » : placement de la bulle, « Ce n'est pas une étape à clic » et ligne grise du canevas. Chaque action
 * est une seule annulation (Ctrl Z ou « Annuler » de la notification).
 */
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { MapPinOff } from 'lucide-react';
import { useToast } from '../../components/Toast';
import { anchorOptions, toPlace, unanchored } from './bubbleAnchor';
import type { StepRow } from './types';
import type { DemoEditor } from './useDemoEditor';

/** Élément d'une page HTML : la bulle s'y attache, le rectangle sert de secours. */
export type BubbleSpot = { x: number; y: number; w: number; h: number; sel: string };
/** Côté d'une bulle posée sur une capture : celui de « Ajouter un hotspot ». */
const SIDE = 0.04;
const corner = (v: number) => Math.max(0, Math.min(1 - SIDE, v - SIDE / 2));

export function usePlaceBubble(editor: DemoEditor) {
  const { t } = useTranslation();
  const toast = useToast();
  // « Annuler » agit après un rendu : il passe par l'éditeur à jour
  const live = useRef(editor);
  live.current = editor;
  const bubbleOf = (stepId: string) =>
    live.current.hotspots.filter((h) => h.step_id === stepId).sort((a, b) => a.position - b.position)[0];

  /** Pose la bulle au point donné (capture) ou sur un élément (page HTML) ; rend son identifiant. */
  function place(step: StepRow, at: { x: number; y: number } | BubbleSpot): string | null {
    const h = bubbleOf(step.id);
    if (!h || !unanchored(step)) return null;
    const { x, y, w, h: height, sel } = h;
    const before = { x, y, w, h: height, sel };
    const after = 'sel' in at ? at : { x: corner(at.x), y: corner(at.y), w: SIDE, h: SIDE, sel: null };
    const options = step.options;
    const set = (rect: typeof before, o: StepRow['options']) =>
      live.current.batch(() => {
        live.current.updateHotspot(h.id, rect);
        live.current.updateStep(step.id, { options: o });
      });
    set(after, anchorOptions(step, null));
    toast(t('editor.toPlace.placed'), { label: t('demos.sel.undo'), onClick: () => set(before, options) });
    return h.id;
  }

  /** « Ce n'est pas une étape à clic » : bulle au centre, avec « Suivant ». */
  const center = (step: StepRow) =>
    live.current.batch(() => live.current.updateStep(step.id, { options: anchorOptions(step, 'center') }));

  return { place, center };
}

/** Ligne sous l'en-tête de l'étape, comme pour une étape masquée. */
export function ToPlaceLine({
  editor,
  index,
  readOnly,
  onCentered,
}: {
  editor: DemoEditor;
  index: number;
  readOnly: boolean;
  onCentered: () => void;
}) {
  const { t } = useTranslation();
  const { center } = usePlaceBubble(editor);
  const s = editor.steps[index];
  if (!s || !toPlace(s)) return null;
  return (
    <p className="hidstep-line">
      <MapPinOff aria-hidden="true" />
      <span>
        {t('editor.toPlace.line')}
        {!readOnly && (
          <>
            {' · '}
            <button
              type="button"
              className="mk-link-inline"
              onClick={() => {
                center(s);
                onCentered();
              }}
            >
              {t('editor.toPlace.notClick')}
            </button>
          </>
        )}
      </span>
    </p>
  );
}
