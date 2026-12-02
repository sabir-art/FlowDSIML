import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pause, Play } from 'lucide-react';
import { type ExportDemo } from '@flowdsiml/exports/model';
import { drawGifFrame, gifHeight, planGif, type GifOptions } from '@flowdsiml/exports/gif';
import { fetchBitmap } from './exportData';
import { unit } from '../../lib/format';
import { clock } from './exportMedia';

/** L15-02 : aperçu du GIF dessiné par le même moteur que le fichier. */
export function GifPreview({
  demo,
  opts,
  caption,
  timing,
}: {
  demo: ExportDemo | null;
  opts: GifOptions | null;
  /** L25-11 : taille de la vidéo à la place de celle du GIF. */
  caption?: string;
  /** L25-11 : minutage de la vidéo (écran de titre avant les étapes, durée totale), en ms. */
  timing?: { offset: number; total: number };
}) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [paused, setPaused] = useState(reduced);
  const [frame, setFrame] = useState(0);
  const [bmps, setBmps] = useState<Map<number, ImageBitmap | null>>(new Map());
  const frames = useMemo(() => (demo && opts ? planGif(demo.steps, opts) : []), [demo, opts]);
  const W = 640;
  const H = demo && opts ? gifHeight(demo.steps[opts.from]!, W) : 400;

  useEffect(() => setFrame(0), [frames]);
  useEffect(() => {
    if (!demo || !opts) return;
    let alive = true;
    for (let i = opts.from; i <= opts.to; i++) {
      const url = demo.steps[i]!.imageUrl;
      if (bmps.has(i)) continue;
      void (url ? fetchBitmap(url, undefined, demo.steps[i]!.crop) : Promise.resolve(null))
        .catch(() => null)
        .then((b) => alive && setBmps((m) => new Map(m).set(i, b)));
    }
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, opts?.from, opts?.to]);
  useEffect(() => {
    const f = frames[frame];
    const ctx = canvas.current?.getContext('2d');
    if (!f || !ctx || !demo) return;
    drawGifFrame(ctx, bmps.get(f.step) ?? null, demo.steps, f, W, H);
    if (paused) return;
    const id = setTimeout(() => setFrame((frame + 1) % frames.length), f.delay);
    return () => clearTimeout(id);
  }, [frame, frames, paused, bmps, demo, H]);

  const cur = frames[frame];
  const total = opts ? opts.to - opts.from + 1 : 0;
  const n = cur && opts ? cur.step - opts.from + 1 : 0;
  return (
    <aside className="x15-side" aria-label={t('export.previewGif')}>
      <div className="cap">
        <span>{t('export.preview')}</span>
        <span>
          {caption ??
            (opts
              ? `${opts.width} × ${unit(demo ? gifHeight(demo.steps[opts.from]!, opts.width) : 0, 'px')}`
              : '')}
        </span>
      </div>
      <div className="gif-frame" aria-hidden="true">
        <canvas ref={canvas} width={W} height={H} />
      </div>
      <div className="gif-dots" aria-hidden="true">
        {Array.from({ length: Math.min(total, 40) }, (_, i) => (
          <span key={i} className={i < n ? 'on' : ''} />
        ))}
      </div>
      <div className="gif-meta">
        <span>
          {t('export.stepOf', { n, total })}
          {timing && (
            <span className="gif-time">
              {' · '}
              {clock(timing.offset + frames.slice(0, frame).reduce((a, f) => a + f.delay, 0))} /{' '}
              {clock(timing.total)}
            </span>
          )}
        </span>
        <button type="button" className="fd-btn fd-btn--sm" onClick={() => setPaused(!paused)}>
          {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          {t(paused ? 'export.play' : 'export.pause')}
        </button>
      </div>
    </aside>
  );
}
