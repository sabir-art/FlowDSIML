import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { OrbPlace } from '@flowdsiml/manifest';
import { Orb } from '../../../components/Orb';
import { cornerByKey, nearestCorner, type Corner } from './orbCorner';
import './orbPlacer.css';

const SIZE = 48;

/**
 * L62 (arbitrage UX du 02/12) : l'orbe dans l'aperçu de l'éditeur, quand l'outil Voix off est ouvert et
 * que le lecteur est l'Orbe. Posé à 16 px des bords du cadre, au coin choisi (Automatique : en bas à droite).
 * On le glisse ; le dépôt le pose au coin le plus proche, qui devient le réglage. Au clavier : flèches,
 * Échap annule un glisser en cours.
 */
export function OrbPlacer({
  place,
  readOnly,
  onPlace,
}: {
  place: OrbPlace;
  readOnly: boolean;
  onPlace: (p: Corner) => void;
}) {
  const { t } = useTranslation();
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const me = useRef<HTMLDivElement>(null);

  // Cadre de l'étape (capture, ou étape texte) : il change avec l'étape, on le retrouve à chaque rendu du canevas
  useEffect(() => {
    const find = () =>
      setHost(
        (cur) =>
          ((document.querySelector('.canvas-frame') ??
            document.querySelector('.canvas-text')) as HTMLElement | null) ?? cur,
      );
    find();
    const mo = new MutationObserver(find);
    const root = document.querySelector('.mk') ?? document.body;
    mo.observe(root, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);

  if (!host || !host.isConnected) return null;
  const corner: Corner = place === 'auto' ? 'bottom-right' : place;
  const name = t(`editor.voice.orbPlace_${place}`);

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (readOnly || e.button !== 0) return;
    const box = me.current!.getBoundingClientRect();
    const frame = host.getBoundingClientRect();
    start.current = { px: e.clientX, py: e.clientY, x: box.left - frame.left, y: box.top - frame.top };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.px;
    const dy = e.clientY - s.py;
    if (!drag && Math.hypot(dx, dy) < 4) return;
    // L'orbe reste entier dans le cadre
    const w = host.clientWidth;
    const h = host.clientHeight;
    setDrag({ x: Math.min(Math.max(0, s.x + dx), w - SIZE), y: Math.min(Math.max(0, s.y + dy), h - SIZE) });
  };
  const onUp = () => {
    const d = drag;
    start.current = null;
    setDrag(null);
    if (d) onPlace(nearestCorner(d.x + SIZE / 2, d.y + SIZE / 2, host.clientWidth, host.clientHeight));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && drag) {
      e.stopPropagation();
      start.current = null;
      return setDrag(null);
    }
    if (readOnly) return;
    const next = cornerByKey(place, e.key);
    if (!next) return;
    // Les flèches placent l'orbe, pas l'étape (raccourci de l'éditeur)
    e.preventDefault();
    e.stopPropagation();
    onPlace(next);
  };

  return createPortal(
    <div
      ref={me}
      className={`vo-orbspot vo-orbspot--${corner}${drag ? ' is-dragging' : ''}`}
      style={drag ? { left: drag.x, top: drag.y, right: 'auto', bottom: 'auto' } : undefined}
      role="button"
      tabIndex={readOnly ? -1 : 0}
      aria-disabled={readOnly || undefined}
      // La mention visible ouvre le nom accessible (WCAG 2.5.3)
      aria-label={`${t('editor.voice.orbSpotTag')}. ${t('editor.voice.orbSpotLabel', { place: name })}`}
      data-place={place}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => {
        start.current = null;
        setDrag(null);
      }}
      onKeyDown={onKey}
    >
      <Orb state="stopped" size={SIZE} className="vo-orbspot__orb" />
      <span className="vo-orbspot__tag" aria-hidden="true">
        {t('editor.voice.orbSpotTag')}
      </span>
    </div>,
    host,
  );
}
