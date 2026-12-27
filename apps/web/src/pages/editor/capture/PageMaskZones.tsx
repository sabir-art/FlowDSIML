import { useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { MaskCorners } from '../MaskCorners';
import { maskCss, type MaskRect } from '../types';
import { moveZone, resizeZone, type PageSize } from './pageZones';

type Drag =
  | { kind: 'draw'; x0: number; y0: number; rect: { x: number; y: number; w: number; h: number } }
  | { kind: 'move'; index: number; dx: number; dy: number }
  | { kind: 'resize'; index: number; ax: number; ay: number };

const CORNERS = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
] as const;
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * Zones masquées d'une page entière : tracer, choisir, déplacer, redimensionner, à la souris et au clavier (DEF-01). Posé sur
 * l'image de la page, qu'il recouvre. Le rendu des masques est dessiné dessous (MaskPreview) : ici, les contours seulement.
 */
export function PageMaskZones({
  frame,
  size,
  zones,
  selected,
  readOnly,
  onSelect,
  onChange,
  onAdd,
  onRemove,
}: {
  /** Boîte de l'image, pour convertir la position du pointeur. */
  frame: RefObject<HTMLDivElement | null>;
  size: PageSize;
  zones: MaskRect[];
  selected: number;
  readOnly: boolean;
  onSelect: (index: number) => void;
  /** Zone déplacée ou redimensionnée. */
  onChange: (index: number, rect: MaskRect) => void;
  onAdd: (rect: { x: number; y: number; w: number; h: number }) => void;
  onRemove: (index: number) => void;
}) {
  const { t } = useTranslation();
  const [drag, setDrag] = useState<Drag | null>(null);
  const [said, setSaid] = useState('');
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const at = (e: { clientX: number; clientY: number }) => {
    const b = frame.current!.getBoundingClientRect();
    return { x: clamp((e.clientX - b.left) / b.width), y: clamp((e.clientY - b.top) / b.height) };
  };
  const hold = (e: PointerEvent) => (e.target as Element).setPointerCapture(e.pointerId);
  const pct = (v: number) => Math.round(v * 100);

  function onMove(e: PointerEvent) {
    if (!drag) return;
    const p = at(e);
    if (drag.kind === 'draw')
      return setDrag({
        ...drag,
        rect: {
          x: Math.min(drag.x0, p.x),
          y: Math.min(drag.y0, p.y),
          w: Math.abs(p.x - drag.x0),
          h: Math.abs(p.y - drag.y0),
        },
      });
    const z = zones[drag.index];
    if (!z) return;
    if (drag.kind === 'move') onChange(drag.index, moveZone(z, { x: p.x - drag.dx, y: p.y - drag.dy }));
    else onChange(drag.index, resizeZone(z, { x: drag.ax, y: drag.ay }, p, size));
  }
  function onUp() {
    // Un simple clic ne pose rien : il faut quelques pixels de la page
    if (drag?.kind === 'draw' && drag.rect.w * size.w >= 4 && drag.rect.h * size.h >= 4) onAdd(drag.rect);
    setDrag(null);
  }

  /** Flèches : 1 px de la page (Maj : 10) ; Maj + Alt : taille ; Suppr : retire la zone. */
  function onKey(e: KeyboardEvent, i: number) {
    const z = zones[i]!;
    const by = ARROWS[e.key];
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(i);
      return setSaid(t('editor.a11ySelected', { x: pct(z.x), y: pct(z.y) }));
    }
    if (readOnly) return;
    if (by) {
      e.preventDefault();
      e.stopPropagation();
      const px = e.shiftKey ? 10 : 1;
      const [dx, dy] = [(by[0] * px) / size.w, (by[1] * px) / size.h];
      const next =
        e.shiftKey && e.altKey
          ? resizeZone(z, z, { x: z.x + z.w + dx, y: z.y + z.h + dy }, size)
          : moveZone(z, { x: z.x + dx, y: z.y + dy });
      onSelect(i);
      onChange(i, next);
      (e.currentTarget as HTMLElement).scrollIntoView({ block: 'nearest' });
      setSaid(
        e.shiftKey && e.altKey
          ? t('editor.fullPage.resized', { w: Math.round(next.w * size.w), h: Math.round(next.h * size.h) })
          : t('editor.a11yMoved', { x: pct(next.x), y: pct(next.y) }),
      );
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      onRemove(i);
      setSaid(t('editor.a11yDeleted'));
    }
  }

  return (
    <div
      className={`cap-pz${readOnly ? '' : ' is-live'}`}
      onPointerDown={(e) => {
        if (readOnly || e.button !== 0) return;
        const p = at(e);
        hold(e);
        onSelect(-1);
        setDrag({ kind: 'draw', x0: p.x, y0: p.y, rect: { x: p.x, y: p.y, w: 0, h: 0 } });
      }}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => setDrag(null)}
    >
      {zones.map((z, i) => {
        const radius = maskCss(z, size.w / size.h).borderRadius;
        const on = i === selected;
        return (
          <div
            key={i}
            className={`canvas-blur is-drawn${on ? ' selected' : ''}`}
            role="button"
            tabIndex={0}
            data-page-zone={i}
            aria-pressed={on}
            aria-label={[t('editor.blurN', { n: i + 1 }), on ? t(`editor.blur.${z.style ?? 'blur'}`) : null]
              .filter(Boolean)
              .join(' · ')}
            style={{
              left: `${z.x * 100}%`,
              top: `${z.y * 100}%`,
              width: `${z.w * 100}%`,
              height: `${z.h * 100}%`,
              borderRadius: radius,
            }}
            onKeyDown={(e) => onKey(e, i)}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              onSelect(i);
              if (readOnly) return;
              hold(e);
              const p = at(e);
              setDrag({ kind: 'move', index: i, dx: p.x - z.x, dy: p.y - z.y });
            }}
          >
            {(z.shape ?? 'rect') !== 'rect' && <MaskCorners radius={radius ?? '0%'} />}
            {on && (
              <>
                <span className="canvas-blur-tag">
                  {t('editor.blurN', { n: i + 1 })} · {t(`editor.blur.${z.style ?? 'blur'}`)}
                </span>
                {!readOnly &&
                  CORNERS.map(([cx, cy]) => (
                    <span
                      key={`${cx}${cy}`}
                      className={`canvas-blur-handle canvas-mask-grip h${cx}${cy}${(cx ? z.x + z.w > 0.98 : z.x < 0.02) ? ' is-edge' : ''}`}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        hold(e);
                        // Coin opposé fixe
                        setDrag({
                          kind: 'resize',
                          index: i,
                          ax: cx ? z.x : z.x + z.w,
                          ay: cy ? z.y : z.y + z.h,
                        });
                      }}
                    />
                  ))}
              </>
            )}
          </div>
        );
      })}
      {drag?.kind === 'draw' && (
        <div
          className="canvas-blur drawing"
          style={{
            left: `${drag.rect.x * 100}%`,
            top: `${drag.rect.y * 100}%`,
            width: `${drag.rect.w * 100}%`,
            height: `${drag.rect.h * 100}%`,
          }}
        />
      )}
      <span className="sr-only" role="status">
        {said}
      </span>
    </div>
  );
}
