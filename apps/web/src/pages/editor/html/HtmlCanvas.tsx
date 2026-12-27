import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Copy, Droplet, EyeOff, ImageUp, Link2, MoreHorizontal, PenLine, Route, Trash2 } from 'lucide-react';
import { noteImport } from '../ImportNotice';
import { MediaLibrary, mediaUrl } from '../../../components/media/MediaLibrary';
import { useToast } from '../../../components/Toast';
import {
  FRAME_SANDBOX,
  buildSrcdoc,
  parseFromFrame,
  type FrameOp,
  type ToFrame,
} from '@flowdsiml/player-core';
import type { DemoEditor } from '../useDemoEditor';
import { usePlaceBubble } from '../usePlaceBubble';
import type { Json } from '@flowdsiml/supabase-types';
import type { Selection, StepRow } from '../types';
import { sandboxOf } from '../draftManifest';
import { ignoredOf } from './sandboxGraph';
import { fallbackRect, GUIDE_MAX, onCapture } from './sandboxGuide';
import {
  asOps,
  scrollOf,
  frameSend,
  guideHint,
  htmlProbe,
  opOn,
  removeOp,
  setHtmlEdit,
  upsertOp,
  useHtmlEdit,
} from './htmlModel';
import { crumbLevels, nomDepuisSelecteur, nomElement, nomSelection, elType } from './elementName';
import { HtmlDetections } from './HtmlDetections';
import './html.css';

const ICON = { size: 16, 'aria-hidden': true } as const;

/**
 * A8 (L20-01) : étape HTML dans l'éditeur. La page capturée est rendue telle quelle dans le cadre
 * navigateur (iframe srcdoc sandbox, origine opaque) ; survol en pointillé, sélection avec
 * étiquette, fil du sélecteur en tête ; barre d'actions (toolbar) sous l'élément, retournée
 * au-dessus s'il n'y a pas la place, sans jamais le couvrir. Tout se fait aussi au clavier.
 */
export function HtmlCanvas({
  editor,
  step,
  readOnly,
  setSelection,
  blurMode = false,
  onEndBlur,
  placeMode = false,
}: {
  editor: DemoEditor;
  step: StepRow;
  readOnly: boolean;
  /** A8 : la bulle du guide ajoutée s'ouvre dans son panneau. */
  setSelection?: (s: Selection) => void;
  /** r087 (b) : outil Flou actif, un clic sur un élément le floute. */
  blurMode?: boolean;
  /** r087 (b) : Échap dans la page termine le mode Flou. */
  onEndBlur?: () => void;
  /** Bulle à placer : l'élément choisi (clic, ou Tab puis Entrée) reçoit la bulle. */
  placeMode?: boolean;
}) {
  const { t } = useTranslation();
  const ed = useHtmlEdit(step.id);
  const { place } = usePlaceBubble(editor);
  const [crumbSlot, setCrumbSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setCrumbSlot(document.getElementById('html-crumbs-slot')), [step.id]);
  const frame = useRef<HTMLIFrameElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [scale, setScale] = useState(1);
  const [menu, setMenu] = useState<'more' | 'link' | null>(null);
  const toast = useToast();
  const [notice, setNotice] = useState('');
  const [barPos, setBarPos] = useState<{ left: number; top: number } | null>(null);
  const url = step.html_path ? editor.imageUrls[step.html_path] : undefined;
  const meta = (step.html_meta ?? {}) as {
    title?: string;
    url?: string;
    viewport?: { w: number; h: number };
  };
  const vw = meta.viewport?.w ?? 1280;
  const vh = meta.viewport?.h ?? 800;
  const at = scrollOf(step.html_meta);
  const ops = asOps(step.html_ops);
  const frameOps = useMemo<FrameOp[]>(
    // L28 051 : images remplacées affichées depuis la médiathèque (fichier public de l'espace)
    () =>
      ops.map((o) => ({
        id: o.id,
        sel: o.sel,
        op: o.op,
        value: o.op === 'image' && typeof o.value === 'string' ? mediaUrl(o.value) : o.value,
        ...(o.sels ? { sels: o.sels } : {}),
        ...(o.fit ? { fit: o.fit } : {}),
      })),
    [step.html_ops], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const ready = useRef(false);
  // ERR-01 n° 6 : « Réessayer » relance la lecture de la page en échec
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!url) return;
    let alive = true;
    setDoc(null);
    setFailed(false);
    ready.current = false;
    fetch(url)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then(buildSrcdoc)
      .then((d) => alive && setDoc(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [url, attempt]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    // VIDEO-ZOOM-01 §5 : la page suit la largeur du cadre zoomé, au-delà de sa taille réelle
    const ro = new ResizeObserver(() => setScale(el.clientWidth / vw));
    ro.observe(el);
    return () => ro.disconnect();
  }, [vw, doc]);

  const post = (m: ToFrame) => frame.current?.contentWindow?.postMessage(m, '*');
  useEffect(() => {
    frameSend.current = (m) => post({ fd: 1, ...m } as ToFrame);
    return () => {
      frameSend.current = null;
    };
  });

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      const win = frame.current?.contentWindow;
      if (!win || e.source !== win) return;
      const m = parseFromFrame(e.data);
      if (!m) return;
      if (m.t === 'ready') {
        ready.current = true;
        post({ fd: 1, t: 'init', mode: 'editor', ops: frameOps, ...(at ? { at } : {}) });
        // A8 : vérification d'une bulle demandée avant que la page soit prête
        const pending = htmlProbe();
        if (pending && pending.ok === null) post({ fd: 1, t: 'probe', sel: pending.sel });
      } else if (m.t === 'probe') {
        const pending = htmlProbe();
        if (pending) setHtmlEdit({ probe: { ...pending, ok: m.ok } });
      } else if (m.t === 'applied') setHtmlEdit({ notFound: m.notFound });
      else if (m.t === 'select') {
        setMenu(null);
        setHtmlEdit({ selected: m.el, multi: [] });
        if (blurMode && m.click && m.el) blurEl(m.el);
        if (placeMode && m.click && m.el) placeOn(m.el);
      } else if (m.t === 'multi') {
        setMenu(null);
        // L25-07 : nombre d'éléments annoncé
        setHtmlEdit({ multi: m.els.length > 1 ? m.els : [] });
        if (m.els.length > 1) setNotice(t('editor.data.multiAnnounce', { count: m.els.length }));
      } else if (m.t === 'key' && m.key === 'esc') {
        if (blurMode || placeMode) onEndBlur?.();
      } else if (m.t === 'key' && !readOnly && ed.selected) {
        // r087 (b) : en mode Flou, Entrée floute l'élément choisi au clavier (Tab)
        if (m.key === 'edit') {
          if (blurMode) blurEl(ed.selected);
          else if (placeMode) placeOn(ed.selected);
          else setHtmlEdit({ focusText: ed.focusText + 1 });
        } else toggle('hide');
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  });

  // Opérations modifiées (panneau, annulation) : la page est rejouée
  useEffect(() => {
    if (ready.current) post({ fd: 1, t: 'ops', ops: frameOps });
  }, [frameOps]);

  // Barre d'actions : sous l'élément, au-dessus s'il n'y a pas la place ; jamais dessus
  useLayoutEffect(() => {
    const sel = ed.selected;
    if (!sel || !wrap.current || !bar.current) return setBarPos(null);
    const box = wrap.current.getBoundingClientRect();
    const bh = bar.current.offsetHeight || 40;
    const bw = bar.current.offsetWidth || 420;
    const top = sel.rect.y * scale;
    const bottom = (sel.rect.y + sel.rect.h) * scale;
    const below = bottom + 8;
    const above = top - bh - 8;
    // L25-08 : au-dessus d'un graphique (son panneau est à droite), pour ne rien masquer dessous
    const y = sel.chart && above >= 0 ? above : below + bh <= box.height ? below : Math.max(0, above);
    const x = Math.min(Math.max(0, sel.rect.x * scale), Math.max(0, box.width - bw));
    setBarPos({ left: x, top: y });
  }, [ed.selected, scale]);

  function toggle(op: 'hide' | 'blur' | 'remove') {
    const sel = ed.selected;
    if (!sel) return;
    const existing = opOn(step, sel.sel, op);
    if (existing) removeOp(editor, step, existing.id);
    else upsertOp(editor, step, { sel: sel.sel, op, before: sel.text.trim().slice(0, 200) }, ed.scope);
  }
  /** r087 (b) : floute l'élément s'il n'est ni flouté ni masqué (le retrait se fait dans le panneau). */
  function blurEl(el: { sel: string; text: string; short: string }) {
    if (readOnly || opOn(step, el.sel, 'blur') || opOn(step, el.sel, 'hide')) return;
    upsertOp(editor, step, { sel: el.sel, op: 'blur', before: el.text.trim().slice(0, 200) }, 'step');
    setNotice(t('editor.blurTool.blurred', { sel: nomDepuisSelecteur(el.sel, el.text, t) }));
  }
  function placeOn(el: Parameters<typeof onCapture>[0] & { sel: string }) {
    const id = place(step, { ...fallbackRect(onCapture(el), vw, vh), sel: el.sel });
    if (id) setSelection?.({ kind: 'hotspot', id });
    onEndBlur?.();
  }
  function linkTo(stepId: string | null) {
    const sel = ed.selected;
    if (!sel) return;
    setMenu(null);
    const existing = opOn(step, sel.sel, 'link');
    if (!stepId) return existing && removeOp(editor, step, existing.id);
    upsertOp(editor, step, { sel: sel.sel, op: 'link', value: stepId }, 'step');
  }
  // A8 : guide du Sandbox. « Bulle du guide » pose une bulle sur l'élément sélectionné (sélecteur unique,
  // rect de secours) et l'ajoute à la fin du guide
  const demo = editor.demo;
  const guide = demo?.kind === 'sandbox' ? sandboxOf(demo.sandbox, editor.steps) : null;
  const guideFull = !!guide && guide.guideSteps.length >= GUIDE_MAX;
  async function addBubble() {
    const sel = ed.selected;
    if (!sel || !guide || guideFull || !demo) return;
    const h = await editor.addGuideBubble(step.id, sel.sel, fallbackRect(onCapture(sel), vw, vh));
    if (!h) return;
    const guideSteps = [...guide.guideSteps, { page: step.id, hotspot: h.id, advance: 'click' as const }];
    editor.updateDemo({
      sandbox: { ...guide, ignoredLinks: ignoredOf(demo.sandbox), guideSteps } as unknown as Json,
    });
    guideHint.close?.();
    guideHint.close = null;
    toast(t('editor.sandbox.guideAdded', { n: guideSteps.length }));
    setSelection?.({ kind: 'hotspot', id: h.id });
  }

  async function copySel() {
    if (!ed.selected) return;
    setMenu(null);
    await navigator.clipboard?.writeText(ed.selected.sel).catch(() => undefined);
    setNotice(t('editor.html.copied'));
  }

  const multi = ed.multi.length > 1 ? ed.multi : null;
  const sel = multi ? null : ed.selected;
  const linked = sel ? opOn(step, sel.sel, 'link') : undefined;
  const others = editor.steps.map((s, i) => ({ s, n: i + 1 })).filter(({ s }) => s.id !== step.id);
  if (!step.html_path) return <div className="muted html-empty">{t('editor.html.missing')}</div>;
  const crumbsEl = (
    <div className="html-crumbs" role="group" aria-label={t('editor.html.trail')}>
      <span className="badge">{t('editor.html.kind')}</span>
      {blurMode ? (
        // r087 (b) : consigne du mode Flou à la place du fil
        <span className="html-crumb">{t('editor.blurTool.htmlBar')}</span>
      ) : multi ? (
        <span className="html-crumb" title={commonShort(multi)}>
          <b>
            {t('editor.data.trailMulti', {
              count: multi.length,
              sel: t(`editor.html.types.${elType({ tag: multi[0]?.short.split(/[.#]/)[0] ?? 'div' })}`),
            })}
          </b>
        </span>
      ) : sel ? (
        // r109 B1 : niveaux nommés pour un humain (« Page › Zone principale › Bloc › Texte « 312 » ») ; le
        // sélecteur reste en info-bulle du dernier niveau
        (sel.nodes.length === sel.trail.length ? crumbLevels(sel.nodes) : sel.trail.map((_, i) => i)).map(
          (i, k) => {
            const isLast = i === sel.trail.length - 1;
            const label = sel.nodes[i] ? nomElement(sel.nodes[i], t) : sel.trail[i];
            return (
              <span key={`${i}-${label}`} className="html-crumb">
                {k > 0 && <span aria-hidden="true"> › </span>}
                <button
                  type="button"
                  className="crumb-btn"
                  aria-current={isLast ? 'true' : undefined}
                  aria-label={t('editor.html.trailBtn', { el: label })}
                  title={isLast ? sel.short : undefined}
                  onClick={() => frameSend.current?.({ t: 'up', n: sel.trail.length - 1 - i })}
                >
                  {isLast ? <b>{label}</b> : label}
                </button>
              </span>
            );
          },
        )
      ) : (
        <span className="muted">{t('editor.html.noSelection')}</span>
      )}
    </div>
  );

  return (
    <div className="html-canvas">
      {/* L20-01 : fil du sélecteur en tête du canevas, au-dessus du cadre navigateur */}
      {crumbSlot ? createPortal(crumbsEl, crumbSlot) : crumbsEl}
      <div className="html-stage" ref={wrap} style={{ height: `${Math.round(vh * scale)}px` }}>
        {doc ? (
          <iframe
            ref={frame}
            key={step.id}
            srcDoc={doc}
            sandbox={FRAME_SANDBOX}
            referrerPolicy="no-referrer"
            title={t('editor.html.frame', { title: meta.title || step.title || '' })}
            style={{ width: `${vw}px`, height: `${vh}px`, transform: `scale(${scale})` }}
          />
        ) : (
          <p className="html-state" role={failed ? 'alert' : 'status'}>
            {failed ? t('editor.html.error') : t('editor.html.loading')}
            {failed && (
              <>
                {' '}
                <button type="button" className="link-button" onClick={() => setAttempt((n) => n + 1)}>
                  {t('ai.retry')}
                </button>
              </>
            )}
          </p>
        )}
        {doc && (
          <HtmlDetections
            editor={editor}
            step={step}
            frame={frame}
            scale={scale}
            size={{ w: vw, h: vh }}
            readOnly={readOnly}
            onDone={setNotice}
          />
        )}
        {sel && !readOnly && !blurMode && !placeMode && (
          <div
            ref={bar}
            className="eltb"
            role="toolbar"
            aria-label={t('editor.html.toolbar')}
            style={barPos ? { left: barPos.left, top: barPos.top } : { visibility: 'hidden' }}
          >
            {/* L20-01 : étiquette du sélecteur, dans la barre (elle ne masque aucun texte de la page) */}
            <span className="eltb-tag" aria-hidden="true" title={sel.short}>
              {nomSelection(sel, t)}
            </span>
            {/* L28-05 : une image se remplace, elle ne se réécrit pas */}
            {sel.img ? (
              <button type="button" onClick={() => setHtmlEdit({ library: sel.sel })}>
                <ImageUp {...ICON} />
                {t('editor.html.replaceImage')}
              </button>
            ) : (
              <button
                type="button"
                disabled={sel.canvas}
                title={sel.canvas ? t('editor.html.canvasHelp') : undefined}
                onClick={() => setHtmlEdit({ focusText: ed.focusText + 1 })}
              >
                <PenLine {...ICON} />
                {t('editor.html.editText')}
              </button>
            )}
            <button type="button" aria-pressed={!!opOn(step, sel.sel, 'hide')} onClick={() => toggle('hide')}>
              <EyeOff {...ICON} />
              {opOn(step, sel.sel, 'hide') ? t('editor.html.unhide') : t('editor.html.hide')}
            </button>
            <button type="button" aria-pressed={!!opOn(step, sel.sel, 'blur')} onClick={() => toggle('blur')}>
              <Droplet {...ICON} />
              {opOn(step, sel.sel, 'blur') ? t('editor.html.unblur') : t('editor.html.blur')}
            </button>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menu === 'link'}
              aria-pressed={!!linked}
              onClick={() => setMenu(menu === 'link' ? null : 'link')}
            >
              <Link2 {...ICON} />
              {t('editor.html.link')}
            </button>
            {guide?.guide && (
              <button
                type="button"
                aria-disabled={guideFull || undefined}
                title={guideFull ? t('editor.sandbox.guideMax') : undefined}
                onClick={() => void addBubble()}
              >
                <Route {...ICON} />
                {t('editor.html.guideBubble')}
              </button>
            )}
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menu === 'more'}
              aria-label={t('editor.html.more')}
              onClick={() => setMenu(menu === 'more' ? null : 'more')}
            >
              <MoreHorizontal {...ICON} />
            </button>
            {menu === 'link' && (
              <div className="menu eltb-menu" role="menu">
                {others.map(({ s, n }) => (
                  <button
                    key={s.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={linked?.value === s.id}
                    onClick={() => linkTo(s.id)}
                  >
                    {t('editor.html.linkTo', { n, title: s.title || '' })}
                  </button>
                ))}
                {linked && (
                  <button type="button" role="menuitem" onClick={() => linkTo(null)}>
                    {t('editor.html.unlink')}
                  </button>
                )}
              </div>
            )}
            {menu === 'more' && (
              <div className="menu eltb-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(null);
                    toggle('remove');
                  }}
                >
                  <Trash2 {...ICON} />
                  {t('editor.html.remove')}
                </button>
                <button type="button" role="menuitem" onClick={() => void copySel()}>
                  <Copy {...ICON} />
                  {t('editor.html.copySel')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      <p className="muted html-keys">{t('editor.html.keysHelp')}</p>
      <div className="sr-only" role="status" aria-live="polite">
        {notice}
      </div>
      {ed.library && !readOnly && (
        <MediaLibrary
          wsId={step.workspace_id}
          kind="image"
          destination={t('media.dest.stepImage')}
          onClose={() => setHtmlEdit({ library: null })}
          onPick={(f) => {
            const target = ed.library;
            if (f.kind === 'font' || !target) return;
            const fit = opOn(step, target, 'image')?.fit;
            upsertOp(
              editor,
              step,
              { sel: target, op: 'image', value: f.path, ...(fit ? { fit } : {}) },
              'step',
            );
            setHtmlEdit({ library: null });
            toast(t('editor.html.imageReplaced'), {
              label: t('editor.undo'),
              onClick: () => editor.undo(),
              durationMs: 8000,
            });
            // Image importée : aucune détection automatique, comptée au bilan RGPD
            noteImport(editor.demo!.id);
          }}
        />
      )}
    </div>
  );
}

/** Sélecteur court commun (« b.value »), sinon celui du premier élément. */
export function commonShort(els: Array<{ short: string }>): string {
  const first = els[0]?.short ?? '';
  return els.every((e) => e.short === first) ? first : `${first}…`;
}

export { removeOp };
