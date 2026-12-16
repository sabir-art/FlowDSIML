/**
 * L15-01 à L15-05 : modale d'export d'une démo (PDF ou GIF animé), créés dans le navigateur à partir
 * de la version publiée. L25-11/12 : vidéo MP4 (WebCodecs). Hors-ligne : visible avec « Bientôt ».
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Accessibility,
  ChevronLeft,
  CircleAlert,
  CircleCheck,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Info,
  RefreshCw,
  X,
} from 'lucide-react';
import { fileName, formatSize, gifDuration, type ExportDemo } from '@flowdsiml/exports/model';
import {
  DEFAULT_PDF,
  planDemoPdf,
  type Measure,
  type Page,
  type PdfOptions,
} from '@flowdsiml/exports/layout';
import {
  DEFAULT_GIF,
  GifWriter,
  drawGifFrame,
  gifHeight,
  planGif,
  type GifOptions,
} from '@flowdsiml/exports/gif';
import type { FontFiles } from '@flowdsiml/exports/pdf-tagged';
import {
  MP4_MAX_SECONDS,
  audioTimeline,
  buildVtt,
  defaultMp4,
  drawVideoFrame,
  encodeMp4,
  mp4Duration,
  mp4Size,
  planVideo,
  type Mp4Format,
  type Mp4Options,
  type StepImages,
  type Subtitles,
} from '@flowdsiml/exports/mp4';
import { download, fetchBitmap, loadExportSource, toPdfImage, type ExportSource } from './exportData';
import { ExportRefused, exportFailed, exportTicket, refusalText, refusalUnknown } from './exportTicket';
import { ExportTooBig, serverHtml } from './exportServer';
import './export.css';
import { unit } from '../../lib/format';
import { loadVideo, seekVideo, decodeSound, stepStill, type ExportVideo } from './exportMedia';
import { type Fmt } from './exportTypes';
import { Options } from './ExportOptions';
import { ExportAudioWarning } from './ExportAudioWarning';
import { intlLocale } from '@flowdsiml/core';

/** L25-12 : fichiers prêts (vidéo et sous-titres). */
interface ReadyFile {
  name: string;
  meta: string;
  kind: 'video' | 'text';
  bytes: ArrayBuffer | Uint8Array;
  type: string;
}
type Phase =
  | { kind: 'options' }
  | { kind: 'running'; fmt: Fmt; stage: 0 | 1 | 2 | 3; pct: number; n: number; total: number }
  | {
      kind: 'done';
      fmt: Fmt;
      name: string;
      meta: string;
      files?: ReadyFile[];
      /** Export MP4 : étapes (numéros) dont le son n'a pas pu être lu ; elles sont muettes dans la vidéo. */
      mutedSteps?: number[];
    }
  | {
      kind: 'error';
      fmt: Fmt;
      message: string;
      detail: string;
      fallback: boolean;
      /** L27 (a) : refus du serveur (phrase en role="alert") ; « Réessayer » seulement pour une cause inconnue. */
      refusal?: { retry: boolean };
      /** L27 (b) : fichier trop lourd ; « Modifier les options » ramène aux réglages gardés. */
      editOptions?: boolean;
    };

class StepImageError extends Error {
  constructor(readonly step: number) {
    super('STEP_IMAGE');
  }
}

const tick = () => new Promise((r) => setTimeout(r, 0));
const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

export function ExportDialog({
  demoId,
  onClose,
  initialFormat,
  onBack,
}: {
  demoId: string;
  onClose: () => void;
  /**
   * Ouverte depuis Partager › Exporter : elle remplace la fenêtre Partager (jamais deux fenêtres l'une sur
   * l'autre) ; « ← Partager » y revient et le titre prend le focus.
   */
  onBack?: () => void;
  /** REV-10 : « GIF / vidéo » de Partager ouvre l'export sur le GIF. */
  initialFormat?: Fmt;
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const [src, setSrc] = useState<ExportSource | null>(null);
  const [failed, setFailed] = useState(false);
  const [fonts, setFonts] = useState<FontFiles | null>(null);
  const [measure, setMeasure] = useState<Measure | null>(null);
  const [fmt, setFmt] = useState<Fmt>(initialFormat ?? 'pdf');
  const [pdf, setPdf] = useState<PdfOptions>(DEFAULT_PDF);
  const [gif, setGif] = useState<
    Omit<GifOptions, 'from' | 'to'> & { range: 'all' | 'range'; from: number; to: number }
  >({
    ...DEFAULT_GIF,
    range: 'all',
    from: 0,
    to: 0,
  });
  // L25-11 : options propres à la vidéo (vitesse, étapes, bulle et curseur : celles du GIF)
  const [mp4x, setMp4x] = useState<{
    format: Mp4Format;
    zoom: boolean;
    title: boolean;
    subtitles: Subtitles;
  }>(() => {
    const d = defaultMp4();
    return { format: d.format, zoom: d.zoom, title: d.title, subtitles: d.subtitles };
  });
  const [page, setPage] = useState(0);
  const [phase, setPhase] = useState<Phase>({ kind: 'options' });
  const abort = useRef<AbortController | null>(null);
  const ticket = useRef<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  // Venue de Partager : le titre prend le focus dès qu'il est rendu (les lecteurs d'écran l'annoncent)
  // (le titre change avec l'état : options, erreur, export en cours ; on ne reprend jamais le focus
  // d'un contrôle que la personne utilise)
  // (recette UX de l'export MP4 : le même titre peut rester d'un état à l'autre, « Réessayer l'export » ramène
  // « Vidéo prête » ; un changement d'état compte donc comme un nouveau titre)
  const titled = useRef<{ el: HTMLElement; kind: Phase['kind'] } | null>(null);
  useEffect(() => {
    if (!onBack) return;
    const d = ref.current;
    const h = d?.querySelector<HTMLElement>('h2');
    if (!d || !h || (h === titled.current?.el && phase.kind === titled.current.kind)) return;
    const active = document.activeElement;
    const free = !active || active === document.body || active === d || active === titled.current?.el;
    const first = titled.current === null;
    titled.current = { el: h, kind: phase.kind };
    if (!first && !free) return;
    h.tabIndex = -1;
    h.focus();
  });

  // L27 (b), spec UX du fichier trop lourd : retour aux options, focus sur l'interrupteur « Captures »
  // (après l'effet du titre, qui sinon prendrait le focus)
  const focusImages = useRef(false);
  useEffect(() => {
    if (!focusImages.current || phase.kind !== 'options') return;
    focusImages.current = false;
    ref.current?.querySelector<HTMLElement>('input[role="switch"]')?.focus();
  });

  useEffect(() => {
    let alive = true;
    loadExportSource(demoId)
      .then((s) => {
        if (!alive) return;
        setSrc(s);
        if (s.kind === 'ok') {
          setGif((g) => ({ ...g, to: Math.max(0, s.demo.steps.length - 1) }));
          // Démo mobile : 9:16 proposé par défaut
          setMp4x((x) => ({ ...x, format: defaultMp4(s.demo.device).format }));
        }
      })
      .catch(() => alive && setFailed(true));
    // L35 : polices et mesure du moteur PDF balisé (PDFKit) : le même sert à l'aperçu et au fichier
    void import('@flowdsiml/exports/pdf-tagged')
      .then(async (m) => {
        const f = await m.loadFonts();
        if (!alive) return;
        setFonts(f);
        setMeasure(m.measureFor(f));
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      abort.current?.abort();
    };
  }, [demoId]);

  const demo = src?.kind === 'ok' ? src.demo : null;
  const pages = useMemo<Page[]>(
    () => (demo && measure ? planDemoPdf(demo, pdf, measure) : []),
    [demo, measure, pdf],
  );
  useEffect(() => setPage((p) => Math.min(p, Math.max(0, pages.length - 1))), [pages.length]);

  const gifOpts = (d: ExportDemo): GifOptions => ({
    seconds: gif.seconds,
    width: gif.width,
    bubble: gif.bubble,
    cursor: gif.cursor,
    loop: gif.loop,
    from: gif.range === 'all' ? 0 : gif.from,
    to: gif.range === 'all' ? d.steps.length - 1 : gif.to,
  });

  const mp4Opts = (d: ExportDemo): Mp4Options => ({
    ...gifOpts(d),
    format: mp4x.format,
    zoom: mp4x.zoom,
    title: mp4x.title,
    subtitles: mp4x.subtitles,
  });

  const close = () => {
    abort.current?.abort();
    ref.current?.close();
  };

  // ---------------------------------------------------------------------------------------------
  // Exports
  // ---------------------------------------------------------------------------------------------
  async function runPdf(opts: PdfOptions) {
    if (!demo || !fonts || !measure) return;
    const ac = new AbortController();
    abort.current = ac;
    const layout = planDemoPdf(demo, opts, measure);
    const used = opts.images ? demo.steps.map((s, i) => (s.imageUrl ? i : -1)).filter((i) => i >= 0) : [];
    setPhase({ kind: 'running', fmt: 'pdf', stage: 0, pct: 0, n: 0, total: layout.length });
    try {
      ticket.current = null;
      ticket.current = await exportTicket(demoId, 'pdf');
      const { renderPdf } = await import('@flowdsiml/exports/pdf-tagged');
      const imgs = new Map<number, Awaited<ReturnType<typeof toPdfImage>>>();
      for (const [k, i] of used.entries()) {
        try {
          imgs.set(
            i,
            await toPdfImage(
              await fetchBitmap(demo.steps[i]!.imageUrl!, ac.signal, demo.steps[i]!.crop),
              1600,
              'JPEG',
            ),
          );
        } catch (e) {
          if (isAbort(e)) throw e;
          throw new StepImageError(i);
        }
        setPhase({
          kind: 'running',
          fmt: 'pdf',
          stage: 0,
          pct: Math.round(((k + 1) / used.length) * 40),
          n: 0,
          total: layout.length,
        });
      }
      let logo = null;
      if (src?.kind === 'ok' && src.logoUrl)
        logo = await fetchBitmap(src.logoUrl, ac.signal)
          .then((b) => toPdfImage(b, 256, 'PNG'))
          .catch(() => null);
      const buf = await renderPdf(layout, {
        fonts,
        orientation: opts.orientation,
        title: demo.title,
        lang: demo.lang ?? intlLocale(i18n.language),
        author: demo.workspace,
        image: async (i) => imgs.get(i) ?? null,
        logo,
        signal: ac.signal,
        onProgress: (n, total) =>
          setPhase({
            kind: 'running',
            fmt: 'pdf',
            stage: 1,
            pct: 40 + Math.round((n / total) * 55),
            n,
            total,
          }),
      });
      setPhase({ kind: 'running', fmt: 'pdf', stage: 2, pct: 100, n: layout.length, total: layout.length });
      await tick();
      const name = fileName(demo.title, 'pdf');
      download(buf, name, 'application/pdf');
      delivered();
      setPhase({
        kind: 'done',
        fmt: 'pdf',
        name,
        meta: [
          t('export.pages', { count: layout.length }),
          formatSize(buf.byteLength, i18n.language),
          t(opts.orientation === 'portrait' ? 'export.a4portrait' : 'export.a4landscape'),
        ].join(' · '),
      });
    } catch (e) {
      if (isAbort(e)) {
        exportFailed(takeTicket());
        return setPhase({ kind: 'options' });
      }
      failWith('pdf', e);
    }
  }

  /**
   * L29-03 : version accessible (HTML autonome, images intégrées). L27 (b) : fabriquée par le serveur, qui demande
   * lui-même le ticket (règle de l'espace, accès, journal) ; l'app n'envoie que les réglages et les textes.
   */
  async function runHtml(opts: PdfOptions) {
    if (!demo) return;
    const ac = new AbortController();
    abort.current = ac;
    const total = demo.steps.length;
    setPhase({ kind: 'running', fmt: 'html', stage: 0, pct: 0, n: 0, total });
    try {
      // Modèles : le serveur remplit {{n}}, {{title}} et {{version}} et échappe tout
      const lt = (k: string, o?: Record<string, unknown>) => t(k, { lng: demo.lang?.slice(0, 2), ...o });
      const { bytes, name } = await serverHtml(
        demoId,
        { images: opts.images, text: opts.text },
        {
          skip: lt('export.a11y.skip'),
          toc: lt('export.a11y.toc'),
          step: lt('export.a11y.step', { n: '{{n}}', title: '{{title}}' }),
          altCapture: lt('export.a11y.altCapture', { title: '{{title}}' }),
          altTarget: lt('export.a11y.altTarget'),
          altVideo: lt('export.a11y.altVideo', { title: '{{title}}' }),
          transcript: lt('export.a11y.transcript'),
          quiz: lt('export.a11y.quiz'),
          noChapter: lt('export.a11y.noChapter'),
          allSteps: lt('export.a11y.allSteps'),
          generated: lt('export.a11y.generated', { version: '{{version}}' }),
        },
        ac.signal,
        fileName(demo.title, 'accessible.html'),
      );
      setPhase({ kind: 'running', fmt: 'html', stage: 2, pct: 100, n: total, total });
      await tick();
      download(bytes, name, 'text/html;charset=utf-8');
      delivered();
      setPhase({
        kind: 'done',
        fmt: 'html',
        name,
        meta: [t('export.stepsCount', { count: total }), formatSize(bytes.byteLength, i18n.language)].join(
          ' · ',
        ),
      });
    } catch (e) {
      if (isAbort(e)) return setPhase({ kind: 'options' });
      failWith('html', e);
    }
  }

  async function runGif() {
    if (!demo) return;
    const o = gifOpts(demo);
    const frames = planGif(demo.steps, o);
    const first = demo.steps[o.from]!;
    const w = o.width;
    const h = gifHeight(first, w);
    const total = o.to - o.from + 1;
    const ac = new AbortController();
    abort.current = ac;
    setPhase({ kind: 'running', fmt: 'gif', stage: 0, pct: 0, n: 0, total });
    try {
      ticket.current = null;
      ticket.current = await exportTicket(demoId, 'gif');
      const bmps = new Map<number, ImageBitmap | null>();
      for (let i = o.from; i <= o.to; i++) {
        // VIDEO-ZOOM-01 §1d : étape vidéo, première image avec la bulle webcam incrustée
        try {
          bmps.set(i, await stepStill(demo.steps[i]!, ac.signal));
        } catch (e) {
          if (isAbort(e)) throw e;
          throw new StepImageError(i);
        }
        setPhase({
          kind: 'running',
          fmt: 'gif',
          stage: 0,
          pct: Math.round(((i - o.from + 1) / total) * 30),
          n: 0,
          total,
        });
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      await document.fonts?.load(`700 15px "Plus Jakarta Sans"`).catch(() => undefined);
      const writer = new GifWriter(w, h, o.loop);
      for (const [k, f] of frames.entries()) {
        if (ac.signal.aborted) throw new DOMException('Export annulé', 'AbortError');
        drawGifFrame(ctx, bmps.get(f.step) ?? null, demo.steps, f, w, h);
        writer.add(ctx.getImageData(0, 0, w, h).data, f.delay);
        const n = f.step - o.from + 1;
        setPhase({
          kind: 'running',
          fmt: 'gif',
          stage: 1,
          pct: 30 + Math.round(((k + 1) / frames.length) * 65),
          n,
          total,
        });
        await tick();
      }
      setPhase({ kind: 'running', fmt: 'gif', stage: 2, pct: 100, n: total, total });
      await tick();
      const bytes = writer.finish();
      const name = fileName(demo.title, 'gif');
      download(bytes, name, 'image/gif');
      delivered();
      setPhase({
        kind: 'done',
        fmt: 'gif',
        name,
        meta: [
          t('export.seconds', { n: gifDuration(total, o.seconds).toLocaleString(intlLocale(i18n.language)) }),
          formatSize(bytes.byteLength, i18n.language),
          `${w} × ${unit(h, 'px')}`,
        ].join(' · '),
      });
    } catch (e) {
      if (isAbort(e)) {
        exportFailed(takeTicket());
        return setPhase({ kind: 'options' });
      }
      failWith('gif', e);
    }
  }

  /** L25-11 / L25-12 : vidéo MP4 (et sous-titres .vtt), créée dans le navigateur. */
  async function runMp4() {
    if (!demo) return;
    const o = mp4Opts(demo);
    const total = o.to - o.from + 1;
    if (mp4Duration(o, demo.steps) > MP4_MAX_SECONDS) {
      setPhase({
        kind: 'error',
        fmt: 'mp4',
        message: t('export.errTooLong', { max: MP4_MAX_SECONDS / 60 }),
        detail: t('export.errTooLongDetail', {
          n: mp4Duration(o, demo.steps).toLocaleString(intlLocale(i18n.language)),
        }),
        fallback: false,
      });
      return;
    }
    const ac = new AbortController();
    abort.current = ac;
    const run = (stage: 0 | 1 | 2 | 3, pct: number, n = 0) =>
      setPhase({ kind: 'running', fmt: 'mp4', stage, pct, n, total });
    run(0, 0);
    try {
      ticket.current = null;
      ticket.current = await exportTicket(demoId, 'mp4');
      const images = new Map<number, StepImages>();
      // L25-11 : étapes vidéo (L21) : lecture image par image et son décodé (48 kHz)
      const steps = demo.steps.slice();
      const videos = new Map<number, ExportVideo>();
      const sound = new Map<number, Float32Array[]>();
      const mutedSteps: number[] = [];
      for (let i = o.from; i <= o.to; i++) {
        const st = steps[i]!;
        if (!st.video) continue;
        try {
          const v = await loadVideo(st.video, ac.signal);
          videos.set(i, v);
          steps[i] = { ...st, width: v.videoWidth || 1280, height: v.videoHeight || 720 };
          const decoded = await decodeSound(st.video.url, ac.signal, st.video.sound === true);
          sound.set(i, decoded.channels);
          if (decoded.unreadable) mutedSteps.push(i + 1);
        } catch (e) {
          if (isAbort(e)) throw e;
          throw new StepImageError(i);
        }
      }
      for (let i = o.from; i <= o.to; i++) {
        const st = demo.steps[i]!;
        if (st.video) continue;
        try {
          images.set(i, {
            img: st.imageUrl ? await fetchBitmap(st.imageUrl, ac.signal, st.crop) : null,
            full: st.fullPage ? await fetchBitmap(st.fullPage.url, ac.signal).catch(() => null) : null,
          });
        } catch (e) {
          if (isAbort(e)) throw e;
          throw new StepImageError(i);
        }
        run(0, Math.round(((i - o.from + 1) / total) * 15));
      }
      const logo =
        src?.kind === 'ok' && src.logoUrl && o.title
          ? await fetchBitmap(src.logoUrl, ac.signal).catch(() => null)
          : null;
      await document.fonts?.load(`700 15px "Plus Jakarta Sans"`).catch(() => undefined);
      const fmtx = mp4Size(o.format, steps[o.from]);
      const canvas = document.createElement('canvas');
      canvas.width = fmtx.w;
      canvas.height = fmtx.h;
      const ctx = canvas.getContext('2d')!;
      const stageCanvas = new OffscreenCanvas(1, 1);
      const stage = { canvas: stageCanvas, ctx: stageCanvas.getContext('2d')! };
      const vdemo = { ...demo, steps };
      const frames = planVideo(steps, o);
      const bytes = await encodeMp4({
        canvas,
        frames,
        signal: ac.signal,
        audio: audioTimeline(steps, o, sound),
        draw: async (k) => {
          const f = frames[k]!;
          const v = f.src !== undefined ? videos.get(f.step) : undefined;
          if (v) {
            await seekVideo(v, f.src! / 1000);
            images.set(f.step, { img: v.frame });
          }
          drawVideoFrame(ctx, vdemo, images, f, fmtx.w, fmtx.h, o, logo, stage);
        },
        progress: (k) => {
          if (k % 10 === 0 || k === frames.length - 1)
            run(1, 15 + Math.round(((k + 1) / frames.length) * 75), frames[k]!.step - o.from + 1);
        },
      });
      run(2, 92, total);
      await tick();
      const name = fileName(demo.title, 'mp4');
      const files: ReadyFile[] = [
        {
          name,
          kind: 'video',
          type: 'video/mp4',
          bytes,
          meta: [
            t('export.seconds', { n: mp4Duration(o, steps).toLocaleString(intlLocale(i18n.language)) }),
            `${fmtx.w.toLocaleString(intlLocale(i18n.language))} × ${fmtx.h.toLocaleString(intlLocale(i18n.language))}`,
            formatSize(bytes.byteLength, i18n.language),
          ].join(' · '),
        },
      ];
      if (o.subtitles === 'vtt') {
        run(3, 96, total);
        await tick();
        const vtt = buildVtt(steps, o);
        files.push({
          name: fileName(demo.title, i18n.language.startsWith('en') ? 'en.vtt' : 'fr.vtt'),
          kind: 'text',
          type: 'text/vtt',
          bytes: new TextEncoder().encode(vtt.text),
          meta: t('export.cues', { count: vtt.cues }),
        });
      }
      for (const f of files) download(f.bytes, f.name, f.type);
      delivered();
      setPhase({
        kind: 'done',
        fmt: 'mp4',
        name,
        meta: files[0]!.meta,
        files,
        ...(mutedSteps.length ? { mutedSteps } : {}),
      });
    } catch (e) {
      if (isAbort(e)) {
        exportFailed(takeTicket());
        return setPhase({ kind: 'options' });
      }
      failWith('mp4', e);
    }
  }

  /** L27 (a) : ticket du fichier en cours, rendu une seule fois (échec ou annulation : « Échec » au journal). */
  // Fichier livré : l'export n'est plus annulable (Échap ferme la fenêtre) et sa ligne du journal reste
  // « Téléchargé » ; sans cela, un échec suivant (autre format) marquait ce ticket en « Échec »
  function delivered() {
    ticket.current = null;
    abort.current = null;
  }

  function takeTicket() {
    const id = ticket.current;
    ticket.current = null;
    return id;
  }

  function failWith(f: Fmt, e: unknown) {
    exportFailed(takeTicket());
    // L27 (a) : le serveur a refusé le ticket ; aucun fichier n'a été fabriqué
    if (e instanceof ExportRefused)
      return setPhase({
        kind: 'error',
        fmt: f,
        message: refusalText(t, e),
        detail: t('export.errRefusedDetail'),
        fallback: false,
        refusal: { retry: refusalUnknown(e) },
      });
    if (e instanceof ExportTooBig)
      return setPhase({
        kind: 'error',
        fmt: f,
        message: t('export.errTooBigServer'),
        detail: t('export.errRefusedDetail'),
        fallback: false,
        refusal: { retry: false },
        editOptions: true,
      });
    if (e instanceof StepImageError && demo) {
      const s = demo.steps[e.step]!;
      setPhase({
        kind: 'error',
        fmt: f,
        message: t(
          f === 'pdf' || f === 'html'
            ? 'export.errImage'
            : f === 'mp4'
              ? 'export.errImageMp4'
              : 'export.errImageGif',
          { n: e.step + 1 },
        ),
        detail: t('export.errImageDetail', { n: e.step + 1, title: s.title }),
        fallback: f === 'pdf',
      });
    } else
      setPhase({
        kind: 'error',
        fmt: f,
        message: t('export.errGeneric'),
        detail: t(
          f === 'pdf'
            ? 'export.errStagePdf'
            : f === 'html'
              ? 'export.errStageHtml'
              : f === 'mp4'
                ? 'export.errStageMp4'
                : 'export.errStageGif',
        ),
        fallback: false,
      });
  }

  const start = () =>
    fmt === 'pdf'
      ? void runPdf(pdf)
      : fmt === 'html'
        ? void runHtml(pdf)
        : fmt === 'mp4'
          ? void runMp4()
          : void runGif();

  // ---------------------------------------------------------------------------------------------
  // Rendu
  // ---------------------------------------------------------------------------------------------
  const small = phase.kind !== 'options' || src?.kind === 'unpublished' || failed;
  let body: ReactNode;
  if (failed)
    body = (
      <>
        <div className="x15-head">
          <span className="fd-icon-chip x15-chip--danger">
            <CircleAlert aria-hidden="true" />
          </span>
          <h2 id={`${id}-t`}>{t('export.errTitle')}</h2>
        </div>
        <p className="x15-p">{t('export.errLoad')}</p>
        <div className="x15-foot">
          <button type="button" className="fd-btn" onClick={close}>
            {t('common.close')}
          </button>
        </div>
      </>
    );
  else if (src?.kind === 'unpublished')
    body = (
      <>
        <div className="x15-head">
          <span className="fd-icon-chip">
            <Info aria-hidden="true" />
          </span>
          <h2 id={`${id}-t`}>{t('export.title', { title: src.title })}</h2>
        </div>
        <p className="x15-p">{t('export.unpublished')}</p>
        <div className="x15-foot">
          <button type="button" className="fd-btn fd-btn--primary" onClick={close}>
            {t('common.close')}
          </button>
        </div>
      </>
    );
  else if (phase.kind === 'running') {
    const labels =
      phase.fmt === 'pdf'
        ? [t('export.stagePrepare'), t('export.stageLayout'), t('export.stagePdf')]
        : phase.fmt === 'html'
          ? [t('export.stageImages'), t('export.stageHtml'), t('export.stageDone')]
          : phase.fmt === 'mp4'
            ? [
                t('export.stagePrepare'),
                t('export.stageRender', { n: phase.n, total: phase.total }),
                t('export.stageEncode'),
                ...(mp4x.subtitles === 'vtt' ? [t('export.stageVtt')] : []),
              ]
            : [t('export.stagePrepare'), t('export.stageFrames'), t('export.stageGif')];
    const runTitle =
      phase.fmt === 'pdf'
        ? 'export.runningPdf'
        : phase.fmt === 'html'
          ? 'export.runningHtml'
          : phase.fmt === 'mp4'
            ? 'export.runningMp4'
            : 'export.runningGif';
    body = (
      <>
        <div className="x15-head">
          <span className="fd-icon-chip">
            {phase.fmt === 'pdf' ? (
              <FileText aria-hidden="true" />
            ) : phase.fmt === 'html' ? (
              <Accessibility aria-hidden="true" />
            ) : phase.fmt === 'mp4' ? (
              <Film aria-hidden="true" />
            ) : (
              <ImageIcon aria-hidden="true" />
            )}
          </span>
          <h2 id={`${id}-t`}>{t(runTitle)}</h2>
        </div>
        <div className="exp-progress">
          <div
            className="exp-bar"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={phase.pct}
            aria-label={t('export.progress')}
          >
            <span style={{ transform: `translateX(${phase.pct - 100}%)` }} />
          </div>
          <p className="fd-label x15-live" aria-live="polite">
            {phase.stage === 0 || phase.fmt === 'mp4' || phase.fmt === 'html'
              ? `${phase.pct}\u00a0%`
              : t(phase.fmt === 'pdf' ? 'export.livePdf' : 'export.liveGif', {
                  pct: phase.pct,
                  n: phase.n,
                  total: phase.total,
                })}
          </p>
          <ol className="exp-steps">
            {labels.map((l, i) => (
              <li key={l} className={i < phase.stage ? 'done' : i === phase.stage ? 'cur' : ''}>
                {i < phase.stage ? (
                  <CircleCheck aria-hidden="true" />
                ) : i === phase.stage ? (
                  <span className="spin" aria-hidden="true" />
                ) : (
                  <span className="todo" aria-hidden="true" />
                )}
                {i === 1 && phase.stage === 1 && phase.fmt === 'pdf'
                  ? `${l} (${phase.n} / ${phase.total})`
                  : l}
              </li>
            ))}
          </ol>
        </div>
        <p className="fd-help x15-p">{t(phase.fmt === 'mp4' ? 'export.keepTabVideo' : 'export.keepTab')}</p>
        <div className="x15-foot">
          <button type="button" className="fd-btn" onClick={() => abort.current?.abort()}>
            {t('export.cancelRun')}
          </button>
        </div>
      </>
    );
  } else if (phase.kind === 'done')
    body = (
      <>
        <div className="x15-head">
          <span className="fd-icon-chip x15-chip--success">
            <CircleCheck aria-hidden="true" />
          </span>
          <h2 id={`${id}-t`}>
            {t(
              phase.fmt === 'pdf'
                ? 'export.donePdf'
                : phase.fmt === 'html'
                  ? 'export.doneHtml'
                  : phase.fmt === 'mp4'
                    ? 'export.doneMp4'
                    : 'export.doneGif',
            )}
          </h2>
          <button
            type="button"
            className="fd-btn fd-btn--ghost fd-btn--icon"
            aria-label={t('common.close')}
            onClick={close}
          >
            <X aria-hidden="true" />
          </button>
        </div>
        {phase.mutedSteps && <ExportAudioWarning steps={phase.mutedSteps} onRetry={() => void runMp4()} />}
        {phase.files ? (
          // L25-12 : vidéo et sous-titres, chacun avec son bouton
          phase.files.map((f) => (
            <div className="exp-file" key={f.name}>
              <span className="fd-icon-chip">
                {f.kind === 'video' ? <Film aria-hidden="true" /> : <FileText aria-hidden="true" />}
              </span>
              <span>
                <b>{f.name}</b>
                <small>{f.meta}</small>
              </span>
              <button
                type="button"
                className="fd-btn fd-btn--primary"
                aria-label={t('export.downloadFile', { name: f.name })}
                onClick={() => download(f.bytes, f.name, f.type)}
              >
                <Download aria-hidden="true" />
                {t('export.download')}
              </button>
            </div>
          ))
        ) : (
          <div className="exp-file">
            <span className="fd-icon-chip">
              {phase.fmt === 'pdf' ? (
                <FileText aria-hidden="true" />
              ) : phase.fmt === 'html' ? (
                <Accessibility aria-hidden="true" />
              ) : (
                <ImageIcon aria-hidden="true" />
              )}
            </span>
            <span>
              <b>{phase.name}</b>
              <small>{phase.meta}</small>
            </span>
            <button type="button" className="fd-btn fd-btn--primary" onClick={start}>
              <Download aria-hidden="true" />
              {t('export.download')}
            </button>
          </div>
        )}
        {phase.files?.some((f) => f.kind === 'text') && (
          <p className="fd-help x15-p">{t('export.vttHelp')}</p>
        )}
        {!phase.files && <p className="fd-help x15-p">{t('export.notKept')}</p>}
        {phase.fmt === 'pdf' && (
          // L29-03 : la version accessible est proposée après chaque PDF
          <p className="x15-p">
            <button type="button" className="mk-link-inline" onClick={() => void runHtml(pdf)}>
              <Accessibility aria-hidden="true" className="exp-inline-ico" />
              {t('export.alsoHtml')}
            </button>
          </p>
        )}
        <div className="x15-foot">
          <button type="button" className="fd-btn" onClick={() => setPhase({ kind: 'options' })}>
            {t('export.other')}
          </button>
        </div>
      </>
    );
  else if (phase.kind === 'error')
    body = (
      <>
        <div className="x15-head">
          <span className="fd-icon-chip x15-chip--danger">
            <CircleAlert aria-hidden="true" />
          </span>
          <h2 id={`${id}-t`}>{t('export.errTitle')}</h2>
        </div>
        <p className="x15-p" id={`${id}-d`} role={phase.refusal ? 'alert' : undefined}>
          {phase.message}
        </p>
        <div className="err-box">
          <b>{t('export.detail')}</b> {phase.detail}
        </div>
        <div className="x15-foot">
          <button type="button" className="fd-btn" onClick={close}>
            {t('common.close')}
          </button>
          {phase.fallback && (
            <button
              type="button"
              className="fd-btn"
              onClick={() => {
                const o = { ...pdf, images: false, text: true };
                setPdf(o);
                void runPdf(o);
              }}
            >
              {t('export.withoutImages')}
            </button>
          )}
          {phase.editOptions && (
            <button
              type="button"
              className="fd-btn fd-btn--primary"
              onClick={() => {
                focusImages.current = true;
                setPhase({ kind: 'options' });
              }}
            >
              {t('export.editOptions')}
            </button>
          )}
          {(!phase.refusal || phase.refusal.retry) && (
            <button type="button" className="fd-btn fd-btn--primary" onClick={start}>
              <RefreshCw aria-hidden="true" />
              {t('export.retry')}
            </button>
          )}
        </div>
      </>
    );
  else
    body = (
      <Options
        id={id}
        demo={demo}
        title={demo?.title ?? ''}
        fmt={fmt}
        setFmt={setFmt}
        pdf={pdf}
        setPdf={setPdf}
        gif={gif}
        setGif={setGif}
        pages={pages}
        page={page}
        setPage={setPage}
        ready={!!demo && !!measure}
        onClose={close}
        onStart={start}
        gifOpts={demo ? gifOpts(demo) : null}
        mp4x={mp4x}
        setMp4x={setMp4x}
        mp4Opts={demo ? mp4Opts(demo) : null}
      />
    );

  return (
    <dialog
      ref={ref}
      className={small ? 'x15-dialog x15-small' : 'x15-dialog x15-dlg'}
      /* §18.6 : deux volets accolés (options, aperçu sur fond) */ data-gap-exempt=""
      role={phase.kind === 'error' ? 'alertdialog' : undefined}
      aria-labelledby={`${id}-t`}
      aria-describedby={phase.kind === 'error' ? `${id}-d` : undefined}
      onCancel={(e) => {
        if (phase.kind === 'running' && abort.current) {
          e.preventDefault();
          abort.current?.abort();
        }
      }}
      onClose={onClose}
    >
      {/* Venue de Partager : « ← Partager » y revient (sauf pendant un export, qu'on annule d'abord) */}
      {onBack && phase.kind !== 'running' && (
        <button
          type="button"
          className="fd-back x15-back"
          onClick={() => {
            abort.current?.abort();
            onBack();
          }}
        >
          <ChevronLeft size={16} aria-hidden="true" />
          <span>{t('export.backToShare')}</span>
        </button>
      )}
      {body}
    </dialog>
  );
}
