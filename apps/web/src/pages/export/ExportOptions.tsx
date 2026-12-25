import { ONE_LANGUAGE } from '../../lib/uneLangue';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Accessibility,
  ArrowLeft,
  ArrowRight,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Lock,
  X,
} from 'lucide-react';
import { gifDuration, type ExportDemo } from '@flowdsiml/exports/model';
import { pageSize, type Page, type PdfOptions } from '@flowdsiml/exports/layout';
import { GIF_SPEEDS, GIF_WIDTHS, type GifOptions } from '@flowdsiml/exports/gif';
import {
  MP4_FORMATS,
  canEncodeVideo,
  mp4Duration,
  mp4HasBars,
  mp4Size,
  type Mp4Format,
  type Mp4Options,
  type Subtitles,
} from '@flowdsiml/exports/mp4';
import { PdfPagePreview } from './PdfPagePreview';
import { Select } from '@flowdsiml/ui';
import { GifPreview } from './GifPreview';
import { type Fmt } from './exportTypes';
import { intlLocale } from '@flowdsiml/core';
import { ChoiceList } from '../../components/ChoiceList';

// -------------------------------------------------------------------------------------------------
// L15-01 / L15-02 : options et aperçu
// -------------------------------------------------------------------------------------------------
export type GifState = Omit<GifOptions, 'from' | 'to'> & { range: 'all' | 'range'; from: number; to: number };

export function Options(p: {
  id: string;
  demo: ExportDemo | null;
  title: string;
  fmt: Fmt;
  setFmt: (f: Fmt) => void;
  pdf: PdfOptions;
  setPdf: (o: PdfOptions) => void;
  gif: GifState;
  setGif: (g: GifState) => void;
  pages: Page[];
  page: number;
  setPage: (n: number) => void;
  ready: boolean;
  onClose: () => void;
  onStart: () => void;
  gifOpts: GifOptions | null;
  mp4x: { format: Mp4Format; zoom: boolean; title: boolean; subtitles: Subtitles };
  setMp4x: (x: { format: Mp4Format; zoom: boolean; title: boolean; subtitles: Subtitles }) => void;
  mp4Opts: Mp4Options | null;
}) {
  const { t, i18n } = useTranslation();
  const { pdf, setPdf, gif, setGif, demo } = p;
  const n = demo?.steps.length ?? 0;
  // L25-11 : MP4 actif si le navigateur sait encoder (WebCodecs), sinon visible et désactivé
  const videoOk = canEncodeVideo();
  const formats: Array<{ key: string; icon: ReactNode; soon?: boolean; off?: boolean }> = [
    { key: 'pdf', icon: <FileText aria-hidden="true" /> },
    { key: 'gif', icon: <ImageIcon aria-hidden="true" /> },
    { key: 'html', icon: <Accessibility aria-hidden="true" /> },
    { key: 'mp4', icon: <Film aria-hidden="true" />, off: !videoOk },
  ];
  const { mp4x, setMp4x } = p;
  // Taille réelle de la vidéo : rapport de la première étape exportée (milliers séparés par U+00A0 en français) ;
  // une étape vidéo n'a pas ses dimensions dans le manifeste : lues dans le fichier (métadonnées seulement)
  const first = demo?.steps[p.mp4Opts?.from ?? 0];
  const videoDims = useVideoDims(first?.video?.url);
  const vsize = mp4Size(mp4x.format, first?.video ? videoDims : first);
  const num = (x: number) => x.toLocaleString(intlLocale(i18n.language)).replace(/\u202f/g, '\u00a0');
  const sizeText = `${num(vsize.w)} × ${num(vsize.h)}`;
  const sw = (
    label: string,
    help: string | null,
    checked: boolean,
    on: (v: boolean) => void,
    disabled = false,
  ) => (
    <label className="fd-switch">
      <span>
        {label}
        {help && <small>{help}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => on(e.target.checked)}
      />
      <span className="fd-switch__track" aria-hidden="true" />
    </label>
  );
  const seg = <T extends string | number>(
    label: string,
    value: T,
    opts: Array<{ v: T; label: string }>,
    on: (v: T) => void,
  ) => (
    <ChoiceList
      label={label}
      value={value}
      onChange={on}
      options={opts.map((o) => ({ value: o.v, label: o.label }))}
    >
      <div className="fd-segmented" role="radiogroup" aria-label={label}>
        {opts.map((o) => (
          <button
            key={String(o.v)}
            type="button"
            role="radio"
            aria-checked={o.v === value}
            onClick={() => on(o.v)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </ChoiceList>
  );
  const range = p.gifOpts ? p.gifOpts.to - p.gifOpts.from + 1 : 0;
  return (
    <>
      <div className="x15-main">
        <div className="x15-head">
          <span className="fd-icon-chip">
            <Download aria-hidden="true" />
          </span>
          <h2 id={`${p.id}-t`}>{t('export.title', { title: p.title })}</h2>
          <button
            type="button"
            className="fd-btn fd-btn--ghost fd-btn--icon"
            aria-label={t('common.close')}
            onClick={p.onClose}
          >
            <X aria-hidden="true" />
          </button>
        </div>
        {/* L45 : formats en liste verticale (une ligne par format), vrais boutons radio */}
        <fieldset className="exp-formats">
          <legend className="fd-label">{t('export.format')}</legend>
          {formats.map((f) => {
            const on = f.key === p.fmt;
            const off = f.soon || f.off;
            return (
              <label key={f.key} className={`exp-format${on ? ' is-on' : ''}${off ? ' is-off' : ''}`}>
                <input
                  type="radio"
                  name={`${p.id}-fmt`}
                  value={f.key}
                  checked={on}
                  disabled={off}
                  onChange={() => p.setFmt(f.key as Fmt)}
                />
                <span className="fd-icon-chip">{f.icon}</span>
                <span className="exp-format__text">
                  <b>{t(`export.fmt_${f.key}`)}</b>
                  <small>{f.off ? t('export.mp4Unsupported') : t(`export.fmt_${f.key}_help`)}</small>
                </span>
                {f.soon && <span className="soon">{t('shell.soon')}</span>}
              </label>
            );
          })}
        </fieldset>

        {p.fmt === 'pdf' || p.fmt === 'html' ? (
          <>
            {/* L29-03 : la version accessible garde les options de contenu, pas la mise en page */}
            {p.fmt === 'pdf' && (
              <fieldset>
                <legend className="fd-label">{t('export.layout')}</legend>
                {seg(
                  t('export.layout'),
                  pdf.layout,
                  [
                    { v: 'one', label: t('export.layoutOne') },
                    { v: 'two', label: t('export.layoutTwo') },
                  ],
                  (v) => setPdf({ ...pdf, layout: v }),
                )}
              </fieldset>
            )}
            <fieldset>
              <legend className="fd-label">{t('export.content')}</legend>
              <div className="opts">
                {sw(t('export.images'), t('export.imagesHelp'), pdf.images, (v) =>
                  setPdf({ ...pdf, images: v, text: v ? pdf.text : true }),
                )}
                {sw(
                  t('export.text'),
                  pdf.images ? t('export.textHelp') : t('export.textLocked'),
                  pdf.text,
                  (v) => setPdf({ ...pdf, text: v }),
                  !pdf.images,
                )}
                {p.fmt === 'pdf' && (
                  <>
                    {sw(t('export.numbering'), t('export.numberingHelp'), pdf.numbering, (v) =>
                      setPdf({ ...pdf, numbering: v }),
                    )}
                    {sw(
                      t('export.bubbles'),
                      pdf.images ? t('export.bubblesHelp') : t('export.bubblesLocked'),
                      pdf.images && pdf.bubbles,
                      (v) => setPdf({ ...pdf, bubbles: v }),
                      !pdf.images,
                    )}
                    {sw(t('export.cover'), t('export.coverHelp'), pdf.cover, (v) =>
                      setPdf({ ...pdf, cover: v }),
                    )}
                  </>
                )}
              </div>
            </fieldset>
            {p.fmt === 'pdf' && (
              <div className="row-2">
                <div className="fd-field">
                  <label className="fd-label" htmlFor={`${p.id}-fmt`}>
                    {t('export.paper')}
                  </label>
                  <Select
                    id={`${p.id}-fmt`}
                    value={pdf.orientation}
                    onChange={(e) =>
                      setPdf({ ...pdf, orientation: e.target.value as PdfOptions['orientation'] })
                    }
                  >
                    <option value="portrait">{t('export.a4portrait')}</option>
                    <option value="landscape">{t('export.a4landscape')}</option>
                  </Select>
                </div>
                {/* D23 (r105) : une seule langue, plus de « Langue du document » (le PDF est déclaré en français) */}
                {!ONE_LANGUAGE && (
                  <div className="fd-field">
                    <label className="fd-label" htmlFor={`${p.id}-lng`}>
                      {t('export.lang')}
                    </label>
                    <Select id={`${p.id}-lng`} defaultValue="demo">
                      <option value="demo">
                        {t(i18n.language.startsWith('en') ? 'export.langEn' : 'export.langFr')}
                      </option>
                    </Select>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            <fieldset>
              <legend className="fd-label">{t('export.speed')}</legend>
              {seg(
                t('export.speed'),
                gif.seconds,
                GIF_SPEEDS.map((s) => ({ v: s.seconds as number, label: t(`export.speed_${s.key}`) })),
                (v) => setGif({ ...gif, seconds: v }),
              )}
            </fieldset>
            <div className="row-2">
              {p.fmt === 'mp4' ? (
                <div className="fd-field">
                  <label className="fd-label" htmlFor={`${p.id}-vfmt`}>
                    {t('export.frameFormat')}
                  </label>
                  <Select
                    id={`${p.id}-vfmt`}
                    aria-describedby={`${p.id}-vfmt-h`}
                    value={mp4x.format}
                    onChange={(e) => setMp4x({ ...mp4x, format: e.target.value as Mp4Format })}
                  >
                    {MP4_FORMATS.map((f) => (
                      <option key={f.key} value={f.key}>
                        {t(`export.vfmt_${f.key}`)}
                      </option>
                    ))}
                  </Select>
                  {/* VIDEO-ZOOM-01 §4 (choix A) : vraie taille de la vidéo ; bandes seulement en Carré et Vertical */}
                  <p className="fd-help" id={`${p.id}-vfmt-h`}>
                    {t(mp4HasBars(mp4x.format) ? 'export.vfmtHelpBars' : 'export.vfmtHelp', {
                      size: sizeText,
                    })}
                  </p>
                </div>
              ) : (
                <div className="fd-field">
                  <label className="fd-label" htmlFor={`${p.id}-gsz`}>
                    {t('export.size')}
                  </label>
                  <Select
                    id={`${p.id}-gsz`}
                    value={gif.width}
                    onChange={(e) => setGif({ ...gif, width: Number(e.target.value) as GifOptions['width'] })}
                  >
                    {GIF_WIDTHS.map((w) => (
                      <option key={w} value={w}>
                        {t(`export.size_${w}`)}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <div className="fd-field">
                <label className="fd-label" htmlFor={`${p.id}-grg`}>
                  {t('export.steps')}
                </label>
                <Select
                  id={`${p.id}-grg`}
                  value={gif.range}
                  onChange={(e) => setGif({ ...gif, range: e.target.value as 'all' | 'range' })}
                >
                  <option value="all">{t('export.allSteps', { count: n })}</option>
                  <option value="range">{t('export.someSteps')}</option>
                </Select>
              </div>
            </div>
            {gif.range === 'range' && (
              <div className="row-2">
                {(['from', 'to'] as const).map((k) => (
                  <div className="fd-field" key={k}>
                    <label className="fd-label" htmlFor={`${p.id}-${k}`}>
                      {t(`export.range_${k}`)}
                    </label>
                    <Select
                      id={`${p.id}-${k}`}
                      value={gif[k]}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setGif(
                          k === 'from'
                            ? { ...gif, from: v, to: Math.max(v, gif.to) }
                            : { ...gif, to: v, from: Math.min(v, gif.from) },
                        );
                      }}
                    >
                      {demo?.steps.map((s, i) => (
                        <option key={i} value={i}>
                          {`${i + 1}. ${s.title || t('export.stepN', { n: i + 1 })}`}
                        </option>
                      ))}
                    </Select>
                  </div>
                ))}
              </div>
            )}
            <fieldset>
              <legend className="fd-label">{t('export.content')}</legend>
              <div className="opts">
                {sw(t('export.bubble'), null, gif.bubble, (v) => setGif({ ...gif, bubble: v }))}
                {sw(t('export.cursor'), null, gif.cursor, (v) => setGif({ ...gif, cursor: v }))}
                {p.fmt === 'mp4' ? (
                  <>
                    {sw(t('export.zooms'), null, mp4x.zoom, (v) => setMp4x({ ...mp4x, zoom: v }))}
                    {sw(t('export.titleScreen'), t('export.titleScreenHelp'), mp4x.title, (v) =>
                      setMp4x({ ...mp4x, title: v }),
                    )}
                  </>
                ) : (
                  sw(t('export.loop'), null, gif.loop, (v) => setGif({ ...gif, loop: v }))
                )}
              </div>
            </fieldset>
            {p.fmt === 'mp4' && (
              <fieldset>
                <legend className="fd-label">{t('export.subtitles')}</legend>
                {seg(
                  t('export.subtitles'),
                  mp4x.subtitles,
                  [
                    { v: 'vtt' as Subtitles, label: t('export.sub_vtt') },
                    { v: 'burn' as Subtitles, label: t('export.sub_burn') },
                    { v: 'none' as Subtitles, label: t('export.sub_none') },
                  ],
                  (v) => setMp4x({ ...mp4x, subtitles: v }),
                )}
                <p className="fd-help">{t('export.subtitlesHelp')}</p>
              </fieldset>
            )}
          </>
        )}

        <div className="fd-alert x15-alert">
          <Lock aria-hidden="true" />
          <div>{t('export.privacy')}</div>
        </div>
        <div className="x15-foot">
          <p className="fd-help">
            {!p.ready
              ? t('export.preparing')
              : p.fmt === 'pdf'
                ? t('export.helpPdf', { count: p.pages.length })
                : p.fmt === 'html'
                  ? t('export.helpHtml', { count: n })
                  : p.fmt === 'mp4' && p.mp4Opts
                    ? t(p.mp4x.title ? 'export.helpMp4' : 'export.helpMp4NoTitle', {
                        n: mp4Duration(p.mp4Opts, demo?.steps).toLocaleString(intlLocale(i18n.language)),
                      })
                    : `${t(gif.loop ? 'export.helpGifLoop' : 'export.helpGifOnce', {
                        n: gifDuration(range, gif.seconds).toLocaleString(intlLocale(i18n.language)),
                      })} ${t('export.helpGifLong')}`}
          </p>
          <button type="button" className="fd-btn" onClick={p.onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="fd-btn fd-btn--primary" disabled={!p.ready} onClick={p.onStart}>
            <Download aria-hidden="true" />
            {t(
              p.fmt === 'pdf'
                ? 'export.goPdf'
                : p.fmt === 'html'
                  ? 'export.goHtml'
                  : p.fmt === 'mp4'
                    ? 'export.goMp4'
                    : 'export.goGif',
            )}
          </button>
        </div>
      </div>
      {p.fmt === 'html' ? (
        // L29-03 : aperçu du plan de la page (titres dans l'ordre de lecture)
        <aside className="x15-side" aria-label={t('export.preview')}>
          <div className="cap">
            <span>{t('export.preview')}</span>
          </div>
          <div className="exp-outline">
            <b>{demo?.title}</b>
            <ol>
              {demo?.steps.map((s, i) => (
                <li key={i}>{t('export.a11y.step', { n: i + 1, title: s.title })}</li>
              ))}
            </ol>
          </div>
        </aside>
      ) : p.fmt === 'pdf' ? (
        <aside className="x15-side" aria-label={t('export.preview')}>
          <div className="cap">
            <span>{t('export.preview')}</span>
            <span>{t('export.previewLive')}</span>
          </div>
          <div className="x15-page" aria-hidden="true">
            {p.pages[p.page] && demo ? (
              <PdfPagePreview page={p.pages[p.page]!} size={pageSize(pdf)} demo={demo} />
            ) : (
              <div
                className="x15-page-wait"
                style={{ aspectRatio: pdf.orientation === 'portrait' ? '210 / 297' : '297 / 210' }}
              />
            )}
          </div>
          <div className="pager">
            <button
              type="button"
              aria-label={t('export.prevPage')}
              disabled={p.page === 0}
              onClick={() => p.setPage(p.page - 1)}
            >
              <ArrowLeft aria-hidden="true" />
            </button>
            <span>{t('export.pageOf', { n: p.pages.length ? p.page + 1 : 0, total: p.pages.length })}</span>
            <button
              type="button"
              aria-label={t('export.nextPage')}
              disabled={p.page >= p.pages.length - 1}
              onClick={() => p.setPage(p.page + 1)}
            >
              <ArrowRight aria-hidden="true" />
            </button>
          </div>
        </aside>
      ) : (
        <GifPreview
          demo={demo}
          opts={p.gifOpts}
          timing={
            p.fmt === 'mp4' && p.mp4Opts
              ? {
                  offset: p.mp4Opts.title ? 3000 : 0,
                  total: mp4Duration(p.mp4Opts, demo?.steps) * 1000,
                }
              : undefined
          }
          caption={p.fmt === 'mp4' ? sizeText : undefined}
        />
      )}
    </>
  );
}

/** Dimensions d'une vidéo (métadonnées seulement) ; null tant qu'elles ne sont pas lues. */
function useVideoDims(url: string | undefined): { width: number; height: number } | null {
  const [dims, setDims] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    setDims(null);
    if (!url) return;
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.crossOrigin = 'anonymous';
    v.muted = true;
    v.onloadedmetadata = () => setDims({ width: v.videoWidth, height: v.videoHeight });
    v.src = url;
    return () => {
      v.onloadedmetadata = null;
      v.removeAttribute('src');
      v.load();
    };
  }, [url]);
  return dims;
}
