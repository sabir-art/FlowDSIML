import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ScrollText, SquareDashed, Trash2 } from 'lucide-react';
import { Button, Modal } from '@flowdsiml/ui';
import { fullPageFrame, pageMasks } from '../../../lib/publishMasks';
import { unit } from '../../../lib/format';
import { MaskFields } from '../panels/MaskFields';
import type { DemoEditor } from '../useDemoEditor';
import { asMasks, asStepOptions, type MaskRect, type StepRow } from '../types';
import { PageMaskPreview } from './PageMaskPreview';
import { PageMaskZones } from './PageMaskZones';
import { centredZone, drawnZone, pageSize } from './pageZones';

/** Zoom de la page : ajustée à la fenêtre, ou en part de sa taille réelle. */
const ZOOMS = ['fit', 0.5, 1] as const;
type Zoom = (typeof ZOOMS)[number];

/**
 * Page entière d'une étape avec défilement, telle que le visiteur la verra, et ses zones masquées (DEF-01, spec
 * lot-b-editeur). Les masques de l'étape s'y voient, en lecture seule : ils se règlent sur le canevas. Ouverte depuis le
 * panneau Étape et la fenêtre Publier. `step` null : fermée.
 */
export function FullPageDialog({
  editor,
  step,
  n,
  readOnly,
  onClose,
}: {
  editor: DemoEditor;
  step: StepRow | null;
  /** Numéro de l'étape. */
  n: number;
  readOnly: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const fp = step ? asStepOptions(step.options).fullPage : null;
  const url = fp?.path ? editor.imageUrls[fp.path] : undefined;
  // Hors du panneau et de la barre qui l'ouvrent : leurs styles la changeraient d'un endroit à l'autre
  return createPortal(
    <div className="mk">
      <Modal
        open={!!step}
        size="xl"
        icon={<ScrollText />}
        title={t('editor.capture.fullPageTitle')}
        subtitle={t('editor.capture.fullPageSub', { n })}
        closeLabel={t('common.close')}
        onClose={onClose}
        footer={<Button onClick={onClose}>{t('common.close')}</Button>}
      >
        {step && fp && url ? (
          <PageMasks key={step.id} editor={editor} step={step} n={n} url={url} readOnly={readOnly} />
        ) : (
          <p className="help">{t('editor.capture.fullPageMissing')}</p>
        )}
      </Modal>
    </div>,
    document.body,
  );
}

function PageMasks({
  editor,
  step,
  n,
  url,
  readOnly,
}: {
  editor: DemoEditor;
  step: StepRow;
  n: number;
  url: string;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const raw = (step.options ?? {}) as Record<string, unknown>;
  const fp = asStepOptions(step.options).fullPage!;
  const zones = asMasks(fp.masks);
  const size = pageSize(fp, (step.element_meta as { viewport?: { width?: unknown } } | null)?.viewport);
  const screen = fullPageFrame(fp);
  const drawn = pageMasks(step.blurs, fp) ?? zones;
  const [picked, setPicked] = useState(-1);
  const sel = zones[picked] ? picked : -1;
  const [zoom, setZoom] = useState<Zoom>('fit');
  const view = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  /** Zone à montrer et à prendre au clavier une fois dessinée. */
  const [reach, setReach] = useState(-1);

  // À l'ouverture : l'écran capturé, pas le haut de la page
  useLayoutEffect(() => {
    if (view.current && frame.current && screen)
      view.current.scrollTop = Math.max(0, screen.y * frame.current.offsetHeight - 24);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- à l'ouverture seulement
  }, []);
  useLayoutEffect(() => {
    if (reach < 0) return;
    frame.current?.querySelector<HTMLElement>(`[data-page-zone="${reach}"]`)?.focus();
    setReach(-1);
  }, [reach]);

  const write = (masks: MaskRect[]) =>
    editor.updateStep(step.id, {
      options: {
        ...raw,
        fullPage: { ...(raw.fullPage as object), masks: masks.length ? masks : undefined },
      } as unknown as StepRow['options'],
    });
  const replace = (i: number, z: MaskRect) => write(zones.map((x, k) => (k === i ? z : x)));
  const add = (z: MaskRect) => {
    editor.batch(() => write([...zones, z]));
    setPicked(zones.length);
    setReach(zones.length);
  };
  const remove = (i: number) => {
    editor.batch(() => write(zones.filter((_, k) => k !== i)));
    setPicked(-1);
    view.current?.focus();
  };
  const addCentred = () => {
    const [v, f] = [view.current!, frame.current!];
    const [w, h] = [f.offsetWidth, f.offsetHeight];
    add(
      centredZone(
        {
          x: v.scrollLeft / w,
          y: v.scrollTop / h,
          w: Math.min(v.clientWidth, w) / w,
          h: Math.min(v.clientHeight, h) / h,
        },
        size,
      ),
    );
  };
  /** Changer de zoom garde le même endroit de la page au milieu. */
  const zoomTo = (z: Zoom) => {
    const v = view.current!;
    const mid = (v.scrollTop + v.clientHeight / 2) / frame.current!.offsetHeight;
    setZoom(z);
    requestAnimationFrame(() => {
      if (view.current && frame.current)
        view.current.scrollTop = mid * frame.current.offsetHeight - view.current.clientHeight / 2;
    });
  };

  return (
    <div className="cap-pg">
      <div className="cap-pg__bar">
        {!readOnly && (
          <Button icon={<SquareDashed />} onClick={addCentred}>
            {t('editor.fullPage.add')}
          </Button>
        )}
        <span className="cap-pg__n" role="status">
          {t('editor.fullPage.count', { count: zones.length })}
        </span>
        <div className="fd-segmented cap-pg__zoom" role="radiogroup" aria-label={t('editor.fullPage.zoom')}>
          {ZOOMS.map((z, i) => (
            <button
              key={z}
              type="button"
              role="radio"
              aria-checked={zoom === z}
              tabIndex={zoom === z ? 0 : -1}
              onClick={() => zoomTo(z)}
              onKeyDown={(e) => {
                const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
                if (!d) return;
                e.preventDefault();
                const k = (i + d + ZOOMS.length) % ZOOMS.length;
                zoomTo(ZOOMS[k]!);
                (e.currentTarget.parentElement?.children[k] as HTMLElement | undefined)?.focus();
              }}
            >
              {z === 'fit' ? t('editor.fullPage.fit') : unit(z * 100, '%')}
            </button>
          ))}
        </div>
      </div>
      <div className="cap-pg__main">
        {/* Atteignable au clavier : les flèches font défiler la page */}
        <div
          ref={view}
          className="cap-page"
          role="region"
          aria-label={t('editor.capture.fullPageAlt', { n })}
          tabIndex={0}
        >
          <div
            ref={frame}
            className="cap-page__img"
            style={
              {
                width: zoom === 'fit' ? '100%' : `${size.w * zoom}px`,
                aspectRatio: `${fp.width} / ${fp.height}`,
              } as CSSProperties
            }
          >
            <img
              src={url}
              width={fp.width}
              height={fp.height}
              alt={t('editor.capture.fullPageAlt', { n })}
              draggable={false}
            />
            <PageMaskPreview url={url} masks={drawn} />
            {screen && (
              <div
                className="cap-pg__screen"
                aria-hidden="true"
                style={{ top: `${screen.y * 100}%`, height: `${screen.h * 100}%` }}
              >
                <span>{t('editor.fullPage.screen')}</span>
              </div>
            )}
            <PageMaskZones
              frame={frame}
              size={size}
              zones={zones}
              selected={sel}
              readOnly={readOnly}
              onSelect={setPicked}
              onChange={replace}
              onAdd={(r) => add(drawnZone(r, size))}
              onRemove={remove}
            />
          </div>
        </div>
        {!readOnly && (
          <aside className="ed-tool fd-dense flo cap-pg__side" aria-label={t('editor.blur.title')}>
            {sel >= 0 ? (
              <>
                <MaskFields
                  id="cap-pg-mk"
                  mask={zones[sel]!}
                  n={sel + 1}
                  url={url}
                  readOnly={false}
                  patch={(p) => editor.batch(() => replace(sel, { ...zones[sel]!, ...p }))}
                />
                <Button className="cap-pg__del" icon={<Trash2 />} onClick={() => remove(sel)}>
                  {t('editor.fullPage.remove')}
                </Button>
              </>
            ) : (
              <p className="help">{t('editor.fullPage.help')}</p>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
