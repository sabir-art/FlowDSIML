import { hiddenWhy } from '@/lib/anchor';
import { frameOffset, watchFrames } from '@/lib/frames';
import { CAPTURE_MAX_MS } from '@/lib/captureQueue';
import { shadowControlsCss } from '@flowdsiml/ui/shadow';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { browser } from 'wxt/browser';
import { GONE_CSS, goneText, showGone, watchExtension } from '@/lib/barGone';
import { themeHost } from '@/lib/appearance';
import { readPref, watchPref, writePref, type FrameState } from '@/lib/pagePrefs';
import { Check, Crop, Monitor, SquareMousePointer, createElement, type IconNode } from 'lucide';
import {
  BAR_CSS,
  CARD_CSS,
  barMarkup,
  cardMarkup,
  ring,
  togglePause,
  wireBar,
  wireCard,
} from '@/lib/captureBar';
import { usableTarget, defaultHotspotTitle, type PxRect } from '@/lib/geometry';
import { INTERACTIVE, clickKind } from '@/lib/labelText';
import { clickedLabel } from '@/lib/typedField';
import { cssSelector } from '@/lib/selector';
import type { ClickPayload } from '@/lib/messages';
import { sameAddress, shortAddress } from '@/lib/pageAddress';
import { scanFullPage } from '@/lib/scan';
import { watchPage } from '@/lib/scanWatch';
import { barCount, guideChip, lang, strings, tabChip } from '@/lib/i18n';
import { elementCrop, type FrameMode } from '@/lib/frame';
import { collectTargets } from '@/lib/targets';

/**
 * Injecté à la demande (registration: runtime) dans l'onglet enregistré.
 * Écoute les clics en phase de capture et les transmet au service worker,
 * qui prend la capture d'écran. Le texte de la page n'est lu que pour repérer les données
 * personnelles possibles (spec f1-formation §1) : seuls le type, la boîte et un extrait masqué en
 * sortent, et rien n'est envoyé au serveur avant l'écran de vérification.
 *
 * EXT-02 §5 : barre d'enregistrement (pilule sombre, centrée en bas, déplaçable) : « Capture · n »,
 * segmenté « Page / Élément / Zone » qui vaut pour les clics suivants, « Redessiner » en mode Zone,
 * « Terminer ». La barre et les repères sont masqués pendant la prise de vue ; les clics sur la barre
 * ne créent pas d'étape. Le cadre et la zone sont gardés d'une page à l'autre (storage.local).
 */
const FRAME_KEY = 'fd.frameState';

export default defineContentScript({
  matches: ['<all_urls>'],
  registration: 'runtime',
  main() {
    const w = window as unknown as { __fdRecorder?: boolean };
    if (w.__fdRecorder) return;
    w.__fdRecorder = true;
    const s = strings;
    const PRIMARY = '#a3195b';

    const host = document.createElement('div');
    host.setAttribute('data-fd-ui', '');
    host.style.cssText = 'position:fixed;z-index:2147483647;inset:0;pointer-events:none';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        :host{all:initial}
        *{box-sizing:border-box}
        [hidden]{display:none!important}
        /* width:max-content : sans elle, « left:50% » limite la barre à la moitié de la fenêtre */
        .dock{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);width:max-content;pointer-events:auto;display:flex;
          flex-direction:column;align-items:center;gap:8px;font:500 13px system-ui,sans-serif}
        ${BAR_CSS}
        ${CARD_CSS}
        ${GONE_CSS}
        .seg{box-sizing:border-box;height:36px;display:flex;align-items:center;gap:2px;padding:2px;border-radius:999px;
          background:var(--fdb-ctl)}
        .bar .seg button{height:32px;background:transparent;color:var(--fdb-muted)}
        .bar .seg button:hover{color:var(--fdb-fg)}
        .bar .seg [aria-checked=true]{background:var(--fdb-seg-on-bg);color:var(--fdb-seg-on-fg)}
        button{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border:0;border-radius:999px;
          background:transparent;color:#d6d3d1;font:inherit;cursor:pointer}
        button:hover{color:#fff}
        ${shadowControlsCss(':host')}
        .seg [aria-checked=true]{background:#fff;color:#141311}
        .btn{height:32px;padding:0 12px;background:#2b2926;color:#fff}
        .btn:hover{background:#3a3734}
        .ok{background:#fff;color:#141311}.ok:hover{background:#e7e5e4;color:#141311}
        svg{flex:none}
        .hint{width:420px;max-width:calc(100vw - 32px);padding:16px;border-radius:12px;background:#141311;color:#fff;
          box-shadow:0 8px 24px rgba(0,0,0,.3);white-space:normal}
        .hint b{display:block;font-weight:700;font-size:14px}
        .hint p{margin:4px 0 12px;color:#d6d3d1;line-height:1.35}
        .hint .acts{display:flex;justify-content:flex-end;gap:8px}
        .sr{position:fixed;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
        .kept{position:fixed;border:2px dashed ${PRIMARY};border-radius:4px;pointer-events:none}
        .kept span{position:absolute;left:-2px;top:-24px;padding:2px 8px;border-radius:4px;background:${PRIMARY};
          color:#fff;font:600 12px system-ui,sans-serif;white-space:nowrap}
        .kept.low span{top:auto;bottom:-24px}
        .veil{position:fixed;inset:0;pointer-events:auto;cursor:crosshair}
        .zone{position:fixed;outline:2px solid #fff;box-shadow:0 0 0 100vmax rgba(0,0,0,.5);cursor:move}
        .zone:focus-visible{outline:2px solid #fff;box-shadow:0 0 0 100vmax rgba(0,0,0,.5),0 0 0 5px var(--fdb-focus)}
        .hd{position:absolute;width:12px;height:12px;background:#fff;border:2px solid #141311;border-radius:2px}
        .size{position:absolute;right:0;bottom:-30px;padding:2px 8px;border-radius:4px;background:#141311;color:#fff;
          font:600 12px system-ui,sans-serif;white-space:nowrap}
        /* Barre repliée (fit-1, posée par fitBar quand le contenu dépasse) : Page, Élément, Zone en icônes seules.
           La puce (« Étape à capturer : … », onglet suivi) reste : c'est elle qui guide la personne. */
        .bar.fit-1 .seg span{display:none}
      </style>
      <div class="sr" role="status"></div>
      <div class="kept el" hidden><span>${s.keptElement}</span></div>
      <div class="kept zn" hidden><span>${s.keptZone}</span></div>
      <div class="veil" hidden>
        <div class="zone" tabindex="0" role="application">
          ${['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((d) => `<i class="hd" data-d="${d}"></i>`).join('')}
          <span class="size"></span>
        </div>
      </div>
      <div class="dock">
        <div class="hint" role="dialog" aria-labelledby="fd-trace-t" hidden>
          <b id="fd-trace-t">${s.traceTitle}</b>
          <p>${s.traceText}</p>
          <div class="acts">
            <button type="button" class="btn cancel">${s.traceCancel}</button>
            <button type="button" class="btn ok"></button>
          </div>
        </div>
        ${cardMarkup()}
        ${barMarkup({
          label: s.barLabelClicks,
          name: s.barClicks,
          middle: `<span class="note chip chips" hidden></span>
            <div class="seg" role="radiogroup" aria-label="${s.frameGroup}"></div>
            <button type="button" class="btn redraw" hidden>${s.redraw}</button>`,
        })}
      </div>`;
    document.documentElement.appendChild(host);
    // L64 §4 : apparence de la barre (Système, Clair, Sombre)
    themeHost(host);
    const $ = <T extends Element>(q: string) => root.querySelector(q) as T;
    const icon = (node: IconNode) => {
      const svg = createElement(node);
      svg.setAttribute('width', '16');
      svg.setAttribute('height', '16');
      svg.setAttribute('aria-hidden', 'true');
      return svg;
    };
    const dock = $<HTMLDivElement>('.dock');
    const live = $<HTMLDivElement>('.sr');
    const chips = $<HTMLSpanElement>('.chips');
    // L60 §2 : barre commune (état, pastille, Pause, Terminer, déplacement)
    const ui = wireBar(root, {
      name: s.barClicks,
      mover: dock,
      onPause: togglePause,
      onStop: () => void browser.runtime.sendMessage({ type: 'fd:stop' }).catch(() => undefined),
      shortcut: true,
    });
    void browser.runtime
      .sendMessage({ type: 'fd:status' })
      .then((st: unknown) => ui.setPaused(!!(st as { paused?: boolean } | null)?.paused))
      .catch(() => undefined);
    // L60 §2 : carte « Étape n capturée », « Annuler » retire l'étape
    const card = wireCard(root, {
      onUndo: (c) =>
        browser.runtime
          .sendMessage({ type: 'fd:undo-step', id: c.id, n: c.n })
          .then(() => {
            say(s.cardRemoved.replace('{{n}}', String(c.n)));
            return refresh();
          })
          .catch(() => undefined),
    });
    // Étape manquée : un clic annoncé à l'appui dont la capture n'est jamais arrivée (la page est partie avant).
    // Vérifié 1,2 s après l'arrivée sur la page : une capture encore en cours a le temps de finir.
    const MISSED_CHECK_MS = 1200;
    /** Dit que la dernière étape n'a pas été capturée (jamais en silence), une seule fois. */
    type Missed = { id: string; at: number; url?: string; resized?: boolean };
    const tellMissed = (missed?: Missed | null) => {
      // A1 : la page a changé avant l'image (clic sur un lien). Refaire le clic demande de revenir en arrière :
      // la carte le dit et montre l'adresse de la page quittée
      const left = !!missed?.url && !sameAddress(missed.url, location.href);
      const sub = left ? s.missedLeftSub : missed?.resized ? s.missedResizedSub : s.missedSub;
      const address = left ? shortAddress(missed!.url!) : '';
      const title = !left && missed?.resized ? s.missedResizedTitle : s.missedTitle;
      say(`${title}. ${sub}${address ? ` ${address}` : ''}`);
      card.info({
        title,
        sub,
        ...(address ? { note: address } : {}),
        button: s.noticeOk,
        onButton: () => undefined,
        // Recette UX : un raté reste affiché jusqu'à « Compris » ou la prochaine étape capturée
        ms: 0,
        alert: true,
      });
      return browser.runtime.sendMessage({ type: 'fd:click-missed-seen' });
    };
    const missedNow = () =>
      browser.runtime
        .sendMessage({ type: 'fd:status' })
        .then((st: unknown) => (st as { missed?: Missed | null } | null)?.missed ?? null);
    window.setTimeout(() => {
      void missedNow()
        .then((missed) => {
          if (!missed || Date.now() - missed.at < MISSED_CHECK_MS) return;
          return tellMissed(missed);
        })
        .catch(() => undefined);
    }, MISSED_CHECK_MS);
    const seg = $<HTMLDivElement>('.seg');
    const redraw = $<HTMLButtonElement>('.redraw');
    const keptEl = $<HTMLDivElement>('.kept.el');
    const keptZone = $<HTMLDivElement>('.kept.zn');
    const veil = $<HTMLDivElement>('.veil');
    const zoneEl = $<HTMLDivElement>('.zone');
    const hint = $<HTMLDivElement>('.hint');
    $<HTMLButtonElement>('.ok').append(icon(Check), s.traceOk);
    redraw.title = s.redrawTitle;

    const MODES: Array<{ mode: FrameMode; label: string; tip: string; icon: IconNode }> = [
      { mode: 'page', label: s.framePage, tip: s.framePageTip, icon: Monitor },
      { mode: 'element', label: s.frameElement, tip: s.frameElementTip, icon: SquareMousePointer },
      { mode: 'zone', label: s.frameZone, tip: s.frameZoneTip, icon: Crop },
    ];
    const radios = MODES.map((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.dataset.mode = m.mode;
      b.title = m.tip;
      b.setAttribute('aria-label', m.label);
      const text = document.createElement('span');
      text.textContent = m.label;
      b.append(icon(m.icon), text);
      b.addEventListener('click', () => choose(m.mode));
      seg.append(b);
      return b;
    });
    seg.addEventListener('keydown', (e) => {
      const i = radios.indexOf(root.activeElement as HTMLButtonElement);
      const d =
        e.key === 'ArrowRight' || e.key === 'ArrowDown'
          ? 1
          : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
            ? -1
            : 0;
      if (!d || i < 0) return;
      e.preventDefault();
      const next = radios[(i + d + radios.length) % radios.length]!;
      next.focus();
      choose(next.dataset.mode as FrameMode);
    });

    // ===== Cadre des prochaines captures =====
    let frame: FrameState = { mode: 'page', zone: null };
    let tracing = false;
    // Annonces pour les lecteurs d'écran. Deux annonces rapprochées (l'onglet suivi, puis une étape, un cadre…)
    // sont dites ensemble : la seconde n'efface plus la première avant qu'elle ait été lue. Le texte est posé
    // tout de suite, sans attendre une image d'affichage (un onglet qui n'est pas au premier plan n'en produit pas).
    const SAID_MS = 3000;
    let spoken: Array<{ at: number; text: string }> = [];
    const say = (text: string) => {
      const now = Date.now();
      spoken = [...spoken.filter((x) => now - x.at < SAID_MS && x.text !== text), { at: now, text }];
      live.textContent = spoken.map((x) => x.text).join('. ');
    };
    const place = (el: HTMLElement, r: PxRect) => {
      el.style.left = `${r.left}px`;
      el.style.top = `${r.top}px`;
      el.style.width = `${r.width}px`;
      el.style.height = `${r.height}px`;
      el.classList.toggle('low', r.top < 28);
    };
    function paint() {
      for (const b of radios) {
        const on = b.dataset.mode === frame.mode;
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on ? 0 : -1;
      }
      redraw.hidden = frame.mode !== 'zone' || tracing;
      keptEl.hidden = true;
      keptZone.hidden = !(frame.mode === 'zone' && frame.zone && !tracing);
      if (!keptZone.hidden && frame.zone) place(keptZone, frame.zone);
    }
    // Le cadre est gardé par le service : la barre n'a pas accès au stockage de l'extension (S7)
    const store = () => writePref(FRAME_KEY, frame);
    function choose(mode: FrameMode) {
      if (tracing) endTrace(false);
      frame = { ...frame, mode };
      store();
      paint();
      say(s.frameAnnounce.replace('{{mode}}', MODES.find((m) => m.mode === mode)!.label.toLowerCase()));
      // Zone sans tracé : on la trace tout de suite
      if (mode === 'zone' && !frame.zone) startTrace();
    }
    redraw.addEventListener('click', () => startTrace());
    void readPref<FrameState>(FRAME_KEY)
      .then((v) => {
        frame = v;
        paint();
        if (frame.mode === 'zone' && !frame.zone) startTrace();
      })
      .catch(() => paint());
    // Un autre onglet suivi a changé le cadre : cette barre suit
    const unwatch = watchPref<FrameState>(FRAME_KEY, (v) => {
      if (tracing) return;
      frame = v;
      paint();
    });

    // ===== Tracé de la zone (souris et clavier) =====
    let draft: PxRect = { left: 0, top: 0, width: 0, height: 0 };
    const MIN = 40;
    const fit = (r: PxRect): PxRect => {
      const width = Math.min(innerWidth, Math.max(MIN, r.width));
      const height = Math.min(innerHeight, Math.max(MIN, r.height));
      return {
        left: Math.min(Math.max(0, r.left), innerWidth - width),
        top: Math.min(Math.max(0, r.top), innerHeight - height),
        width,
        height,
      };
    };
    function paintDraft() {
      place(zoneEl, draft);
      const [wpx, hpx] = [Math.round(draft.width), Math.round(draft.height)];
      $<HTMLSpanElement>('.size').textContent = `${wpx} × ${hpx}`;
      zoneEl.setAttribute(
        'aria-label',
        s.zoneLabel.replace('{{w}}', String(wpx)).replace('{{h}}', String(hpx)),
      );
      const pos: Record<string, [number, number]> = {
        nw: [0, 0],
        n: [0.5, 0],
        ne: [1, 0],
        e: [1, 0.5],
        se: [1, 1],
        s: [0.5, 1],
        sw: [0, 1],
        w: [0, 0.5],
      };
      for (const hd of zoneEl.querySelectorAll<HTMLElement>('.hd')) {
        const [x, y] = pos[hd.dataset.d!]!;
        hd.style.left = `calc(${x * 100}% - 6px)`;
        hd.style.top = `calc(${y * 100}% - 6px)`;
        hd.style.cursor = `${hd.dataset.d}-resize`;
      }
    }
    function startTrace() {
      tracing = true;
      draft = fit(
        frame.zone ?? {
          left: innerWidth * 0.2,
          top: innerHeight * 0.15,
          width: innerWidth * 0.6,
          height: innerHeight * 0.5,
        },
      );
      veil.hidden = false;
      hint.hidden = false;
      paintDraft();
      paint();
      zoneEl.focus();
    }
    function endTrace(keep: boolean) {
      tracing = false;
      veil.hidden = true;
      hint.hidden = true;
      if (keep) {
        frame = { mode: 'zone', zone: draft };
        say(
          s.zoneSaid
            .replace('{{w}}', String(Math.round(draft.width)))
            .replace('{{h}}', String(Math.round(draft.height))),
        );
      } else if (!frame.zone) frame = { ...frame, mode: 'page' };
      store();
      paint();
      radios.find((b) => b.dataset.mode === frame.mode)?.focus();
    }
    $<HTMLButtonElement>('.ok').addEventListener('click', () => endTrace(true));
    $<HTMLButtonElement>('.cancel').addEventListener('click', () => endTrace(false));
    zoneEl.addEventListener('keydown', (e) => {
      const step = 8;
      const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
      const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
      if (dx || dy) {
        draft = fit(
          e.shiftKey
            ? { ...draft, width: draft.width + dx, height: draft.height + dy }
            : { ...draft, left: draft.left + dx, top: draft.top + dy },
        );
        paintDraft();
      } else if (e.key === 'Enter') endTrace(true);
      else if (e.key === 'Escape') endTrace(false);
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    let gesture: { kind: string; x: number; y: number; from: PxRect } | null = null;
    veil.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const t = e.target as HTMLElement;
      const kind = t.classList.contains('hd') ? t.dataset.d! : t === zoneEl ? 'move' : 'draw';
      gesture = { kind, x: e.clientX, y: e.clientY, from: draft };
      veil.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    veil.addEventListener('pointermove', (e) => {
      if (!gesture) return;
      const dx = e.clientX - gesture.x;
      const dy = e.clientY - gesture.y;
      const f = gesture.from;
      if (gesture.kind === 'move') draft = fit({ ...f, left: f.left + dx, top: f.top + dy });
      else if (gesture.kind === 'draw') {
        const left = Math.max(0, Math.min(gesture.x, e.clientX));
        const top = Math.max(0, Math.min(gesture.y, e.clientY));
        draft = {
          left,
          top,
          width: Math.min(innerWidth - left, Math.max(MIN, Math.abs(dx))),
          height: Math.min(innerHeight - top, Math.max(MIN, Math.abs(dy))),
        };
      } else {
        let { left, top, width, height } = f;
        if (gesture.kind.includes('e')) width = f.width + dx;
        if (gesture.kind.includes('s')) height = f.height + dy;
        if (gesture.kind.includes('w')) {
          left = Math.min(f.left + dx, f.left + f.width - MIN);
          width = f.left + f.width - left;
        }
        if (gesture.kind.includes('n')) {
          top = Math.min(f.top + dy, f.top + f.height - MIN);
          height = f.top + f.height - top;
        }
        left = Math.max(0, left);
        top = Math.max(0, top);
        draft = {
          left,
          top,
          width: Math.min(innerWidth - left, Math.max(MIN, width)),
          height: Math.min(innerHeight - top, Math.max(MIN, height)),
        };
      }
      paintDraft();
    });
    veil.addEventListener('pointerup', () => {
      gesture = null;
      zoneEl.focus();
    });

    // ===== « Capture · n », onglet suivi, étape à capturer, cible d'un ajout =====
    /** Étapes prises, telles que la barre les compte (dites par la carte si le lien avec l'extension se perd). */
    let taken = 0;
    const refresh = () =>
      browser.runtime
        .sendMessage({ type: 'fd:tab-info' })
        .then((r: unknown) => {
          const info = r as {
            n: number;
            title: string;
            steps?: number;
            guide?: { title: string; n: number; total: number } | null;
            guideDone?: boolean;
            target?: string | null;
          } | null;
          taken = info?.steps ?? 0;
          ui.setCount(barCount('steps', taken));
          const said: string[] = [];
          const tab = info && info.n >= 2 ? tabChip(info.n, info.title || document.title) : null;
          if (tab) said.push(tab.announce);
          const guide = info?.guide ? guideChip(info.guide) : null;
          if (guide) said.push(guide.full);
          // Une seule puce à la fois (recette l60-lot-d) : cible d'un ajout, sinon étape à capturer, sinon onglet
          const one = info?.target || guide?.label || tab?.label || '';
          // Étape à capturer : « 1 / 2 · Se connecter » à l'écran, « Étape à capturer : … » en nom et infobulle
          const full = !info?.target && guide ? guide.full : one;
          chips.textContent = one;
          chips.title = full;
          if (full && full !== one) chips.setAttribute('aria-label', full);
          else chips.removeAttribute('aria-label');
          chips.hidden = !one;
          // Capture guidée terminée : dit une fois, avec « Continuer »
          if (info?.guideDone) {
            said.push(`${s.guideDoneTitle}. ${s.guideDoneSub}`);
            card.info({
              title: s.guideDoneTitle,
              sub: s.guideDoneSub,
              // Revue du 31/12 (X3-03) : la carte ne répète plus « Terminer », déjà bouton principal de la barre ;
              // « Continuer » ferme la carte
              button: s.guideContinue,
              onButton: () => undefined,
              ms: 0,
              sticky: true,
              done: true,
            });
            void browser.runtime.sendMessage({ type: 'fd:guide-done-seen' }).catch(() => undefined);
          }
          if (said.length) say(said.join('. '));
        })
        .catch(() => undefined);
    void refresh();

    const rect = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    };
    const pick = (target: Element | null) => target?.closest(INTERACTIVE) ?? target;

    // Mode Élément : au survol, le cadre qui sera gardé (pointillé, étiquette dans le coin)
    function onPointerMove(ev: PointerEvent) {
      if (frame.mode !== 'element' || tracing) return;
      const target = ev.target instanceof Element ? ev.target : null;
      const el = target?.closest('[data-fd-ui]') ? null : pick(target);
      const vp = { width: innerWidth, height: innerHeight };
      const crop = el ? elementCrop(rect(el), vp) : null;
      keptEl.hidden = !crop;
      if (crop)
        place(keptEl, {
          left: crop.x * vp.width,
          top: crop.y * vp.height,
          width: crop.w * vp.width,
          height: crop.h * vp.height,
        });
    }
    document.addEventListener('pointermove', onPointerMove, true);

    /** Données suivies de l'appui jusqu'à l'image, par clic. */
    const watches = new Map<string, ReturnType<typeof watchPage>>();
    let last = 0;
    let lastAt = { x: -99, y: -99 };
    /** `inFrame` : l'appui vient d'un cadre du même site (positions à décaler de la place du cadre). */
    function onPointerDown(ev: PointerEvent, inFrame?: HTMLIFrameElement) {
      // En pause, les clics ne sont pas capturés (L60 §2)
      if (!ev.isTrusted || ev.button !== 0 || tracing || ui.paused) return;
      const now = Date.now();
      // Anti double-clic : un second appui au même endroit dans les 400 ms. Un appui ailleurs (un bouton puis,
      // aussitôt, un lien) est une autre étape : il n'est pas écarté en silence
      if (now - last < 400 && Math.hypot(ev.clientX - lastAt.x, ev.clientY - lastAt.y) < 12) return;
      lastAt = { x: ev.clientX, y: ev.clientY };
      // Un élément d'un cadre vient d'une autre fenêtre : `instanceof Element` y est faux
      const target = (ev.target as Node | null)?.nodeType === 1 ? (ev.target as Element) : null;
      if (target?.closest('[data-fd-ui]')) return;
      last = now;
      const el = pick(target);
      const off = inFrame ? frameOffset(inFrame) : { left: 0, top: 0 };
      const at = { x: ev.clientX + off.left, y: ev.clientY + off.top };
      const box = (e: Element) => {
        const r = rect(e);
        return { ...r, left: r.left + off.left, top: r.top + off.top };
      };
      // Annoncé tout de suite : si la page part avant la capture, l'étape ne se perd pas en silence
      const intent = crypto.randomUUID();
      // Données personnelles et zones imposées, suivies jusqu'à l'image : le service les demande (fd:shot-taken)
      watches.set(intent, watchPage());
      void browser.runtime
        .sendMessage({ type: 'fd:click-intent', id: intent, url: location.href })
        .catch(() => undefined);
      const payload: ClickPayload = {
        type: 'fd:click',
        intent,
        click: at,
        element: el ? box(el) : null,
        label: el ? clickedLabel(el) : '',
        kind: el ? clickKind(el) : undefined,
        selector: el ? cssSelector(el) : '',
        tag: el?.tagName.toLowerCase() ?? '',
        // 0.4.30 : la bulle désignera cet élément ; s'il est caché à l'écran, elle sera à placer dans l'éditeur
        anchorWhy:
          (el &&
            !inFrame &&
            usableTarget(box(el), { width: innerWidth, height: innerHeight }) &&
            hiddenWhy(el)) ||
          undefined,
        viewport: { width: innerWidth, height: innerHeight },
        dpr: devicePixelRatio,
        url: location.href,
        title: document.title,
        // AGENT-01 : autres éléments visibles, que l'agent pourra désigner
        targets: collectTargets(),
        // L25-01 : page entière (animation de défilement dans l'éditeur)
        page: {
          width: document.documentElement.scrollWidth,
          height: document.documentElement.scrollHeight,
          scrollX,
          scrollY,
        },
        pageDetections: scanFullPage(),
        // EXT-02 §5 : cadre demandé pour cette capture (la zone est relative à la fenêtre)
        frame: { mode: frame.mode, zone: frame.mode === 'zone' ? frame.zone : null },
      };
      // La barre et les repères ne doivent laisser aucune trace dans l'image
      host.style.visibility = 'hidden';
      // Deux images d'affichage : la barre masquée est bien peinte avant la capture
      const painted = new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
      // Le service abandonne une capture sans réponse (page qui change pendant la prise d'image) ; la barre
      // ne reste de toute façon jamais masquée au-delà de ce délai
      const late = new Promise<null>((r) => window.setTimeout(() => r(null), CAPTURE_MAX_MS + 4000));
      void painted
        .then(() => Promise.race([browser.runtime.sendMessage(payload), late]))
        .then((r: unknown) => {
          const got = r as { n?: number; id?: string; thumb?: string; drafting?: boolean } | null;
          if (!got?.n) {
            // Capture échouée ou abandonnée sur cette page : le dire tout de suite, pas à la page suivante
            return missedNow().then((missed) => (missed?.id === intent ? tellMissed(missed) : undefined));
          }
          // Hors de l'image : l'anneau et la carte arrivent une fois la capture prise
          ring(at.x, at.y);
          card.show({
            n: got.n,
            id: got.id,
            thumb: got.thumb,
            label: payload.label ? defaultHotspotTitle(payload.label, lang) : '',
            drafting: got.drafting,
          });
          taken = got.n;
          ui.setCount(barCount('steps', got.n));
        })
        .catch(() => undefined)
        .finally(() => {
          // Image abandonnée : le suivi s'arrête aussi
          watches.get(intent)?.stop();
          watches.delete(intent);
          host.style.visibility = 'visible';
          // La capture est gardée de façon asynchrone : relecture un peu après
          setTimeout(() => void refresh(), 600);
        });
    }

    const onDown = (ev: PointerEvent) => onPointerDown(ev);
    document.addEventListener('pointerdown', onDown, true);
    // Cadres : ceux du même site sont capturés comme la page ; pour les autres, on le dit une fois
    const stopFrames = watchFrames({
      inside: onPointerDown,
      outside: () => {
        if (ui.paused) return;
        say(`${s.frameTitle}. ${s.frameSubClicks}`);
        card.info({
          title: s.frameTitle,
          sub: s.frameSubClicks,
          button: s.noticeOk,
          onButton: () => undefined,
          ms: 8000,
        });
      },
    });
    browser.runtime.onMessage.addListener((msg: unknown, _sender: unknown, answer: (r: unknown) => void) => {
      if ((msg as { type?: string })?.type === 'fd:shot-taken') {
        // Un clic que ce script n'a pas suivi : il se tait. Celui d'une capture terminée est encore dans la page, et sa
        // réponse arriverait avant celle du script de la capture en cours
        const id = String((msg as { intent?: unknown }).intent ?? '');
        const watch = watches.get(id);
        if (watch) answer(watch.stop());
        watches.delete(id);
      }
      if ((msg as { type?: string })?.type === 'fd:paused')
        ui.setPaused(!!(msg as { paused?: boolean }).paused);
      if ((msg as { type?: string })?.type === 'fd:draft') {
        const d = msg as { n?: number; text?: string | null };
        if (typeof d.n === 'number') card.draft(d.n, d.text ?? null);
      }
      if ((msg as { type?: string })?.type === 'fd:recorder-stop') {
        detach();
        host.remove();
        w.__fdRecorder = false;
      }
    });
    /** Plus rien n'est écouté dans la page (fin de la capture, ou lien perdu avec l'extension). */
    const detach = () => {
      document.removeEventListener('pointerdown', onDown, true);
      stopFrames();
      document.removeEventListener('pointermove', onPointerMove, true);
      unwatch();
      stopGone();
    };
    // Extension mise à jour pendant la capture : la barre, devenue sans effet, laisse la place à une carte
    const stopGone = watchExtension(() => {
      detach();
      showGone(host, card, goneText(taken));
    });
  },
});
