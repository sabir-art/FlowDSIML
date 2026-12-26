/**
 * VT-01 : page HTML sur téléphone. Réduite à la largeur de l'écran, une page de 1 280 px a un texte de 4 px. Ici, elle est
 * agrandie dans un cadre qui prend la hauteur libre, et se déplace au doigt (défilement natif du cadre et de la page). Deux
 * doigts règlent le zoom : la page est isolée, elle envoie l'écart des doigts et rien d'autre (htmlFrame.ts, « pinch »).
 */
import { useCallback, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Rect } from '@flowdsiml/manifest';

/** Page sans élément montré, et Sandbox à l'ouverture. */
export const READ_ZOOM = 0.5;
/** Zoom le plus petit au doigt dans un Sandbox. */
const MIN_ZOOM = 0.3;
/** Marge autour de l'élément montré. */
const EDGE = 16;
/** Taille de texte visée à l'écran, et taille supposée quand la page ne la donne pas. */
const MIN_TEXT = 12;
const USUAL_TEXT = 14;
/** Temps laissé à la page pour se mettre en place : l'élément est recentré, ensuite le visiteur a la main. */
const SETTLE_MS = 1000;

export interface Size {
  w: number;
  h: number;
}

/**
 * Zoom sur l'élément montré : 40 % de la largeur au moins et un texte de 12 px, élément entier, jamais plus grand que la page
 * réelle. Un élément trop large pour tout tenir garde le zoom de lecture : lisible passe avant entier.
 */
export function panZoom(el: Size, font: number | undefined, view: Size): number {
  const want = Math.max((0.4 * view.w) / el.w, MIN_TEXT / (font || USUAL_TEXT));
  const whole = Math.min((view.w - 2 * EDGE) / el.w, (view.h - 2 * EDGE) / el.h);
  // Au centième supérieur : la taille visée est atteinte, pas frôlée
  return Math.max(READ_ZOOM, Math.min(1, Math.ceil(want * 100) / 100, whole));
}

/** Défilement qui met l'élément au centre ; plus grand que la vue, on montre son début. */
export function panTo(start: number, length: number, scale: number, view: number): number {
  return length * scale > view - 2 * EDGE ? start * scale - EDGE : (start + length / 2) * scale - view / 2;
}

export const clampZoom = (z: number, min: number) => Math.min(1, Math.max(min, z));

/**
 * on : page agrandie. spot : élément montré, en px de la page. fit : zoom qui montre toute la largeur. free : Sandbox (zoom
 * de lecture à l'ouverture). `key` change quand la page doit se recentrer (étape, élément).
 */
export function useHtmlPan(o: {
  on: boolean;
  view: Size;
  spot: { rect: Rect; font?: number } | null;
  free: boolean;
  fit: number;
  page: Size;
  key: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  const min = o.free ? MIN_ZOOM : Math.min(o.fit, READ_ZOOM);
  const auto = !o.free && o.spot && o.view.w ? panZoom(o.spot.rect, o.spot.font, o.view) : READ_ZOOM;
  const scale = clampZoom(zoom ?? auto, min);
  // La page couvre toujours le cadre : sous ce zoom, sa fenêtre grandit au lieu de laisser un vide
  const page = { w: Math.max(o.page.w, o.view.w / scale), h: Math.max(o.page.h, o.view.h / scale) };

  const settle = useRef(0);
  const settleKey = `${o.on}|${o.key}|${o.view.w}x${o.view.h}`;
  useLayoutEffect(() => {
    settle.current = Date.now() + SETTLE_MS;
  }, [settleKey]);
  const x = o.spot?.rect.x;
  const y = o.spot?.rect.y;
  useLayoutEffect(() => {
    const el = box.current;
    if (!o.on || !el || !o.spot || zoom !== null || Date.now() > settle.current) return;
    const r = o.spot.rect;
    el.scrollLeft = panTo(r.x, r.w, scale, o.view.w);
    el.scrollTop = panTo(r.y, r.h, scale, o.view.h);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recentré quand l'élément, le zoom ou le cadre changent
  }, [settleKey, x, y, scale]);

  /** Deux doigts : le point entre eux reste sous eux. */
  const grip = useRef<{ zoom: number; x: number; y: number; left: number; top: number } | null>(null);
  const scaleRef = useRef(scale);
  scaleRef.current = o.on ? scale : o.fit;
  const pinch = useCallback(
    (m: { k: number; x: number; y: number; start: boolean }) => {
      const el = box.current;
      if (!el) return;
      const from = scaleRef.current;
      if (m.start || !grip.current)
        grip.current = {
          zoom: from,
          x: m.x,
          y: m.y,
          left: m.x * from - el.scrollLeft,
          top: m.y * from - el.scrollTop,
        };
      if (!m.start) setZoom(clampZoom(grip.current.zoom * m.k, min));
    },
    [min],
  );
  useLayoutEffect(() => {
    const el = box.current;
    const g = grip.current;
    if (!o.on || !el || !g || zoom === null) return;
    el.scrollLeft = g.x * scale - g.left;
    el.scrollTop = g.y * scale - g.top;
  }, [o.on, zoom, scale]);
  const reset = useCallback(() => {
    grip.current = null;
    setZoom(null);
  }, []);

  return { box, scale, page, pinch, reset };
}
