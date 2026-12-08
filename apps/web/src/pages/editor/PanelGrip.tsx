import { Maximize2, Minimize2 } from 'lucide-react';
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthProvider';
import { OVERLAY_BELOW, WIDTH, canWiden, clampWidth, keyWidth, maxWidth, snapWidth } from './panelWidth';

/**
 * AGENT-01 §6 : largeur du panneau de l'assistant, réglée par une poignée sur son bord gauche.
 *  - useAssistantWidth : largeur gardée dans le profil (toutes les démos), maximum du moment selon la fenêtre ;
 *    une fenêtre trop étroite réduit l'affichage sans écraser la valeur gardée ;
 *  - PanelGrip : séparateur (glisser, clavier, double-clic) ;
 *  - PanelWidthButton : alternative sans glisser (WCAG 2.5.7), dans l'en-tête du panneau.
 */
export function useAssistantWidth(panel: RefObject<HTMLElement | null>, on: boolean) {
  const { prefs, savePrefs } = useAuth();
  const saved = prefs.assistantWidth ?? WIDTH.default;
  const [max, setMax] = useState<number>(WIDTH.max);
  /** Largeur pendant un glisser (non enregistrée avant la fin). */
  const [live, setLive] = useState<number | null>(null);
  /** Retour animé à la largeur par défaut (double-clic, Entrée, bouton), sauf mouvement réduit. */
  const [anim, setAnim] = useState(false);

  const measure = useCallback(() => {
    const aside = panel.current;
    const body = aside?.parentElement;
    if (!aside || !body) return;
    const overlay = window.innerWidth < OVERLAY_BELOW;
    const stage = body.querySelector<HTMLElement>(':scope > .stage')?.offsetWidth ?? 0;
    // Superposé, le panneau couvre le canevas : la place est celle du canevas seul (colonne des étapes exclue)
    const room = overlay ? stage : stage + aside.offsetWidth;
    setMax(maxWidth(room, overlay));
  }, [panel]);
  // Fenêtre, colonne des étapes repliée ou glissée : le maximum suit la place réelle
  useLayoutEffect(() => {
    const body = panel.current?.parentElement;
    if (!on || !body) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(body);
    const stage = body.querySelector(':scope > .stage');
    if (stage) ro.observe(stage);
    return () => ro.disconnect();
  }, [on, measure, panel]);

  const width = live ?? clampWidth(saved, max);
  return {
    width,
    max,
    anim,
    /** Pendant le glisser : affichage seulement. */
    preview: (w: number) => {
      setAnim(false);
      setLive(clampWidth(snapWidth(w), max));
    },
    /** Fin du geste, touche ou bouton : enregistré dans le profil. */
    commit: (w: number, animate = false) => {
      setLive(null);
      setAnim(animate);
      savePrefs({ assistantWidth: clampWidth(w, max) });
    },
    endDrag: () => {
      if (live !== null) savePrefs({ assistantWidth: live });
      setLive(null);
    },
  };
}

type Width = ReturnType<typeof useAssistantWidth>;

export function PanelGrip({ w, controls }: { w: Width; controls: string }) {
  const { t } = useTranslation();
  const [drag, setDrag] = useState(false);
  const start = useRef<{ x: number; w: number } | null>(null);
  const stop = (e: PointerEvent<HTMLDivElement>) => {
    if (!start.current) return;
    start.current = null;
    setDrag(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    w.endDrag();
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = keyWidth(e.key, e.shiftKey, w.width, w.max);
    if (next === null) return;
    // Ces touches règlent le panneau : elles ne déclenchent pas les raccourcis de l'éditeur
    e.preventDefault();
    e.stopPropagation();
    w.commit(next, e.key === 'Enter');
  };
  return (
    <div
      className={`ed-tool__grip${drag ? ' is-drag' : ''}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={t('editor.panelGrip.label')}
      aria-controls={controls}
      aria-valuemin={WIDTH.min}
      aria-valuemax={w.max}
      aria-valuenow={w.width}
      aria-valuetext={t('editor.panelGrip.value', { n: w.width })}
      data-tip={t('editor.panelGrip.tip')}
      tabIndex={0}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        // Pas de sélection de texte pendant le glisser
        e.preventDefault();
        e.currentTarget.focus();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, w: w.width };
        setDrag(true);
      }}
      onPointerMove={(e) => {
        // La poignée est à gauche du panneau : aller vers la gauche élargit
        if (start.current) w.preview(start.current.w - (e.clientX - start.current.x));
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onDoubleClick={() => w.commit(WIDTH.default, true)}
      onKeyDown={onKey}
    />
  );
}

/** Bouton de l'en-tête : bascule entre la largeur par défaut et le maximum du moment. */
export function PanelWidthButton({ w }: { w: Width }) {
  const { t } = useTranslation();
  const wide = w.width > WIDTH.default;
  // Sans place pour élargir (1 024 px, colonne des étapes ouverte), le bouton est masqué
  if (!canWiden(w.max) && !wide) return null;
  return (
    <button
      type="button"
      className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm ed-tool__widen"
      aria-label={wide ? t('editor.panelGrip.reset') : t('editor.panelGrip.widen')}
      onClick={() => w.commit(wide ? WIDTH.default : w.max, true)}
    >
      {wide ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
    </button>
  );
}
