import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/**
 * Pourcentage affiché, hors de l'état de la page : seul le sélecteur de zoom se met à jour quand il change
 * (l'éditeur entier ne se ré-affiche pas à chaque mesure).
 */
export type PercentStore = { get: () => number; subscribe: (fn: () => void) => () => void };
function percentStore(initial: number) {
  let value = initial;
  const subs = new Set<() => void>();
  return {
    get: () => value,
    set: (v: number) => {
      if (v === value) return;
      value = v;
      subs.forEach((fn) => fn());
    },
    subscribe: (fn: () => void) => {
      subs.add(fn);
      return () => void subs.delete(fn);
    },
  };
}
import { motionMs } from '../../../lib/flip';
import { cssWidth, fitCap, keepUnderPointer, stepLevel, wheelLevel, type ZoomLevel } from './zoomMath';

/** Métadonnées de capture utiles au 100 % : densité d'écran et largeur de la fenêtre capturée. */
type Meta = { dpr?: number; viewport?: { w?: number; h?: number } | null } | null;

/** Lit `element_meta` d'une étape (JSON libre) sans supposer sa forme. */
function readMeta(raw: unknown): Meta {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const vp = o.viewport && typeof o.viewport === 'object' ? (o.viewport as Record<string, unknown>) : null;
  return {
    dpr: typeof o.dpr === 'number' ? o.dpr : undefined,
    viewport:
      vp && typeof vp.w === 'number' ? { w: vp.w, ...(typeof vp.h === 'number' ? { h: vp.h } : {}) } : null,
  };
}

/** Largeur réelle de la capture affichée dans le cadre (image, vidéo ou page HTML), en pixels CSS. */
function naturalWidth(frame: HTMLElement, meta: Meta): number {
  const dpr = meta?.dpr;
  const img = frame.querySelector<HTMLImageElement>('.shot img');
  if (img?.naturalWidth) return cssWidth(img.naturalWidth, dpr);
  const video = frame.querySelector<HTMLVideoElement>('.shot video');
  if (video?.videoWidth) return cssWidth(video.videoWidth, dpr);
  const vw = meta?.viewport?.w;
  return vw && vw > 0 ? vw : 0;
}

/** Hauteur occupée par les autres enfants de la zone (fil d'Ariane HTML, frise vidéo, barre du guide…). */
function othersHeight(stage: HTMLElement, frame: HTMLElement): number {
  const gap = parseFloat(getComputedStyle(stage).rowGap) || 0;
  const kids = [...stage.children].filter(
    (c): c is HTMLElement =>
      c instanceof HTMLElement &&
      c !== frame &&
      c.offsetHeight > 0 &&
      getComputedStyle(c).position !== 'absolute',
  );
  return kids.reduce((sum, c) => sum + c.offsetHeight + gap, 0);
}

/**
 * VIDEO-ZOOM-01 §5 : zoom du canevas. Le cadre reçoit sa largeur en style (Ajuster : contenu dans la zone,
 * sans plafond ; sinon un pourcentage de la taille réelle). Raccourcis Ctrl + / − / 0 / 1, Ctrl + molette
 * centrée sur le pointeur, Espace + glisser et bouton du milieu pour se déplacer.
 */
export function useCanvasZoom(
  stage: RefObject<HTMLElement | null>,
  stepKey: string | undefined,
  rawMeta: unknown,
) {
  const meta = readMeta(rawMeta);
  const [level, setLevel] = useState<ZoomLevel>('fit');
  const pct = useRef(percentStore(100)).current;
  /** Molette : pas d'animation, et le point sous le pointeur reste en place. */
  const anchor = useRef<{ x: number; y: number; frame: DOMRect } | null>(null);
  const metaRef = useRef(meta);
  metaRef.current = meta;
  /** Changement de niveau choisi (menu, boutons, clavier) : seul cas animé (MOTION-01, 0 ms en mouvement réduit). */
  const animate = useRef(false);

  const apply = useCallback(() => {
    const el = stage.current;
    const f = el?.querySelector<HTMLElement>(':scope > .frame');
    const shot = f?.querySelector<HTMLElement>('.shot');
    if (!el || !f || !shot || !shot.offsetWidth || !shot.offsetHeight) return;
    const natural = naturalWidth(f, metaRef.current);
    const cs = getComputedStyle(el);
    const availH =
      el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - othersHeight(el, f);
    const chrome = f.offsetHeight - shot.offsetHeight;
    // r088 (16/12) : page HTML, rapport connu de la fenêtre capturée. Mesuré sur le cadre, il était faux pendant
    // un rendu (la hauteur de la page suit sa largeur avec un temps de retard) et « Ajuster » oscillait
    const vp = metaRef.current?.viewport;
    const html = !!shot.querySelector('.html-stage');
    const ratio = html && vp?.w && vp.h ? vp.w / vp.h : shot.offsetWidth / shot.offsetHeight;
    const from = anchor.current;
    const prev = f.offsetWidth;
    let width: string;
    if (level === 'fit' || !natural) {
      // Ajuster : la largeur de la zone, plafonnée par sa hauteur (la capture entière), sans plafond fixe
      const cap = fitCap(availH, chrome, ratio);
      width = cap ? `min(100%, ${cap}px)` : '100%';
    } else width = `${Math.round((natural * level) / 100)}px`;
    Object.assign(f.style, {
      width,
      maxWidth: 'none',
      flex: 'none',
      // Plus large que la zone : on garde le bord gauche atteignable au défilement
      justifySelf: 'safe center',
      alignSelf: 'safe center',
    });
    // Mouvement réduit : la taille change d'un coup (l'animation de la scène est coupée, MOTION-01)
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) f.style.transition = 'none';
    const w = f.offsetWidth;
    if (!w) return;
    // Animation par l'API Web Animations : la propriété `transition` du cadre reste à l'animation de la scène
    const ms = animate.current && !from ? motionMs('--fd-motion-duration-fast') : 0;
    animate.current = false;
    if (ms > 0 && prev && Math.abs(prev - w) > 1)
      f.animate([{ width: `${prev}px` }, { width: `${w}px` }], { duration: ms, easing: 'ease-out' });
    pct.set(natural ? Math.round((w / natural) * 100) : 100);
    if (from) {
      anchor.current = null;
      const r = f.getBoundingClientRect();
      el.scrollLeft += keepUnderPointer(
        from.x,
        { start: from.frame.left, size: from.frame.width },
        { start: r.left, size: r.width },
      );
      el.scrollTop += keepUnderPointer(
        from.y,
        { start: from.frame.top, size: from.frame.height },
        { start: r.top, size: r.height },
      );
    }
  }, [stage, level, pct]);

  /**
   * La zone du canevas apparaît après le chargement de l'éditeur, et peut être recréée : on suit l'élément
   * en place à chaque rendu (et on l'attend s'il n'est pas encore là).
   */
  const [ready, setReady] = useState<HTMLElement | null>(null);
  useEffect(() => {
    let id = 0;
    const look = () => {
      const el = stage.current;
      if (el?.isConnected) {
        if (el !== ready) setReady(el);
      } else id = requestAnimationFrame(look);
    };
    look();
    return () => cancelAnimationFrame(id);
  });

  // Au changement d'étape, de niveau ou de taille de la zone ou de la capture (l'image arrive après le cadre)
  useLayoutEffect(() => {
    apply();
    const el = ready;
    if (!el) return;
    const ro = new ResizeObserver(() => apply());
    ro.observe(el);
    const shot = el.querySelector(':scope > .frame .shot');
    if (shot) ro.observe(shot);
    const onLoad = (e: Event) => {
      if (e.target instanceof HTMLImageElement || e.target instanceof HTMLVideoElement) apply();
    };
    el.addEventListener('load', onLoad, true);
    el.addEventListener('loadedmetadata', onLoad, true);
    return () => {
      ro.disconnect();
      el.removeEventListener('load', onLoad, true);
      el.removeEventListener('loadedmetadata', onLoad, true);
    };
  }, [apply, ready, stepKey]);

  /** Niveau choisi par la personne (menu, boutons, clavier) : animé. */
  const choose = useCallback((l: ZoomLevel) => {
    animate.current = true;
    setLevel(l);
  }, []);
  const change = useCallback((dir: 1 | -1) => choose(stepLevel(pct.get(), dir)), [choose, pct]);

  // Clavier : Ctrl (ou Cmd) + « + », « − », « 0 » (Ajuster), « 1 » (100 %)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (e.key === '+' || e.key === '=') change(1);
      else if (e.key === '-' || e.key === '_') change(-1);
      else if (e.key === '0') choose('fit');
      else if (e.key === '1') choose(100);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [change, choose]);

  // Ctrl (ou Cmd) + molette, pincement du pavé tactile : ± 10 %, centré sur le pointeur
  useEffect(() => {
    const el = ready;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const f = el.querySelector<HTMLElement>(':scope > .frame');
      if (!f) return;
      e.preventDefault();
      anchor.current = { x: e.clientX, y: e.clientY, frame: f.getBoundingClientRect() };
      setLevel(wheelLevel(pct.get(), e.deltaY));
    };
    el.addEventListener('wheel', onWheel, { passive: false, capture: true });
    return () => el.removeEventListener('wheel', onWheel, { capture: true });
  }, [ready, pct]);

  // Espace + glisser (curseur main) et bouton du milieu : déplacement quand la capture dépasse
  useEffect(() => {
    const el = ready;
    if (!el) return;
    let space = false;
    let drag: { x: number; y: number; left: number; top: number } | null = null;
    const typing = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    const overflows = () => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || typing(e.target) || !overflows()) return;
      if (!space) el.style.cursor = 'grab';
      space = true;
      e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      space = false;
      if (!drag) el.style.cursor = '';
    };
    const onDown = (e: PointerEvent) => {
      if (!(space || e.button === 1) || !overflows()) return;
      e.preventDefault();
      drag = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
      el.style.cursor = 'grabbing';
      el.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!drag) return;
      el.scrollLeft = drag.left - (e.clientX - drag.x);
      el.scrollTop = drag.top - (e.clientY - drag.y);
    };
    const onUp = () => {
      drag = null;
      el.style.cursor = space ? 'grab' : '';
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    el.addEventListener('pointerdown', onDown, true);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      el.removeEventListener('pointerdown', onDown, true);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
    };
  }, [ready]);

  return { level, percent: pct as PercentStore, setLevel: choose, change };
}
