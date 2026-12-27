import { SHADOW_VARS_DARK, SHADOW_VARS_LIGHT, shadowControlsCss } from '@flowdsiml/ui/shadow';
import { browser } from 'wxt/browser';
import {
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Code,
  MousePointerClick,
  Pause,
  Sparkles,
  Undo2,
  createElement,
  type IconNode,
} from 'lucide';
import { strings as s } from './i18n';
import { BAR_MIN_KEY, captureFlag, setCaptureFlag } from './captureFlags';

/**
 * L60 §2 : une seule barre de capture, la même forme dans les 4 modes. Capsule de 48 px, fond sombre fixe
 * (lisible sur tous les sites), contrôles de 36 px sur la même ligne. De gauche à droite : état (point,
 * nom du mode, pastille « 3 étapes »), partie propre au mode, filet, Pause, Terminer.
 * En pause : point orange, « En pause », « Vos clics ne sont pas capturés », « Reprendre » à la place de
 * Pause ; raccourci Alt + Maj + P.
 */
/**
 * Couleurs de la barre et de la carte en variables (L64 §4) : la barre claire ne change que ces variables.
 */
export const BAR_VARS = `
  :host{--fdb-bg:#16181d;--fdb-fg:#fff;--fdb-muted:#b8bcc6;--fdb-line:rgba(255,255,255,.18);
    --fdb-pill:rgba(255,255,255,.14);--fdb-ctl:rgba(255,255,255,.08);--fdb-ctl-hover:rgba(255,255,255,.16);
    --fdb-seg-on-bg:#fff;--fdb-seg-on-fg:#16181d;--fdb-fin-bg:#fff;--fdb-fin-fg:#16181d;--fdb-fin-hover:#e7e5e4;
    --fdb-thumb:#2b2f38;--fdb-warn:#f8bb61;--fdb-ok:#aed054;--fdb-err-bg:#7a1f12;--fdb-err-fg:#fff;--fdb-err-line:transparent;--fdb-err-ico:#fff;--fdb-ring:rgba(255,255,255,.9);--fdb-shadow:0 12px 32px rgba(0,0,0,.28),0 2px 6px rgba(0,0,0,.2);${SHADOW_VARS_DARK}}
  /* L64 §4 : barre claire (fond blanc, contour de 1 px à 8 %, segment actif sombre, Terminer de marque) */
  :host([data-theme=light]){--fdb-bg:#fff;--fdb-fg:#1d2433;--fdb-muted:#5b6475;--fdb-line:rgba(16,24,40,.12);
    --fdb-pill:rgba(16,24,40,.06);--fdb-ctl:rgba(16,24,40,.05);--fdb-ctl-hover:rgba(16,24,40,.1);
    --fdb-seg-on-bg:#1d2433;--fdb-seg-on-fg:#fff;--fdb-fin-bg:#a3195b;--fdb-fin-fg:#fff;--fdb-fin-hover:#85164b;
    --fdb-thumb:#eef0f4;--fdb-warn:#855104;--fdb-ok:#557014;--fdb-err-bg:#fff;--fdb-err-fg:#1d2433;--fdb-err-line:#c42b1c;--fdb-err-ico:#c42b1c;--fdb-ring:#fff;--fdb-shadow:0 0 0 1px rgba(16,24,40,.08),0 12px 32px rgba(16,24,40,.16),0 2px 6px rgba(16,24,40,.08);${SHADOW_VARS_LIGHT}}
  @media (prefers-color-scheme: light){:host([data-theme=system]){--fdb-bg:#fff;--fdb-fg:#1d2433;--fdb-muted:#5b6475;--fdb-line:rgba(16,24,40,.12);
    --fdb-pill:rgba(16,24,40,.06);--fdb-ctl:rgba(16,24,40,.05);--fdb-ctl-hover:rgba(16,24,40,.1);
    --fdb-seg-on-bg:#1d2433;--fdb-seg-on-fg:#fff;--fdb-fin-bg:#a3195b;--fdb-fin-fg:#fff;--fdb-fin-hover:#85164b;
    --fdb-thumb:#eef0f4;--fdb-warn:#855104;--fdb-ok:#557014;--fdb-err-bg:#fff;--fdb-err-fg:#1d2433;--fdb-err-line:#c42b1c;--fdb-err-ico:#c42b1c;--fdb-ring:#fff;--fdb-shadow:0 0 0 1px rgba(16,24,40,.08),0 12px 32px rgba(16,24,40,.16),0 2px 6px rgba(16,24,40,.08);${SHADOW_VARS_LIGHT}}}
`;

export const BAR_CSS = `
  ${BAR_VARS}
  .bar{box-sizing:border-box;height:48px;max-width:min(720px,calc(100vw - 32px));display:flex;align-items:center;
    gap:8px;padding:6px 6px 6px 16px;border-radius:999px;background:var(--fdb-bg);color:var(--fdb-fg);
    font:500 13px/1.2 system-ui,sans-serif;box-shadow:var(--fdb-shadow);cursor:grab;user-select:none;white-space:nowrap}
  .bar .st,.bar .mid{display:flex;align-items:center;gap:8px}
  .bar .st,.bar > button,.bar .sep{flex:none}
  .bar .mid{min-width:0}
  .bar .dot{width:10px;height:10px;border-radius:50%;background:#e5484d;flex:none}
  .bar.is-paused .dot{background:#f5a524}
  .bar .nm{font-weight:600}
  .bar .pill{display:inline-flex;align-items:center;height:22px;padding:0 8px;border-radius:999px;
    background:var(--fdb-pill);font-variant-numeric:tabular-nums}
  .bar .note{color:var(--fdb-muted)}
  /* Repli mesuré par script (fitBar) : la barre se replie quand son contenu dépasse la place, quelle que soit
     la police du poste. fit-1 : libellés secondaires masqués, phrase de pause courte. fit-2 : le nom du mode
     n'est plus affiché (il reste dans le nom accessible de la barre) et la phrase de pause est masquée.
     Une phrase d'état n'est jamais coupée par « … ». */
  .bar .pz .pz-s{display:none}
  .bar.fit-1 .pz .pz-l{display:none}
  .bar.fit-1 .pz .pz-s{display:inline}
  .bar.fit-2 .pz{display:none}
  /* fit-3, dernier recours (fenêtre minimale et police très large) : le compteur s'efface, les actions restent */
  .bar.fit-3 .pill{display:none}
  /* En pause, « En pause » reste affiché : c'est lui qui dit l'état quand la phrase est masquée */
  .bar.fit-2:not(.is-paused) .nm{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  /* 0.4.26 : quand le nom du mode n'a plus la place, son icône le remplace (jamais de nom coupé) ; le nom
     reste le nom accessible de la barre et l'infobulle de l'état */
  .bar .nmi{display:none}
  .bar.fit-2:not(.is-paused) .nmi{display:inline-flex}
  .bar .nmi svg{width:16px;height:16px}
  /* Une seule puce à la fois. Elle s'étend jusqu'à 280 px quand la barre a de la place et se coupe par « … »
     au-delà ; 200 px lui sont gardés avant que la barre se replie (recettes l60-lot-d et lot 10) */
  .bar .chip{max-width:280px;overflow:hidden;text-overflow:ellipsis;flex:0 1 auto;min-width:0}
  /* Bulle d'erreur : elle suit l'apparence (clair : fond blanc, contour et icône danger ; sombre : fond rouge) */
  :is(.toast,.alert).fdb-err{display:flex;align-items:center;gap:8px;background:var(--fdb-err-bg);color:var(--fdb-err-fg);
    box-shadow:0 0 0 1px var(--fdb-err-line),0 12px 32px rgba(16,24,40,.16)}
  :is(.toast,.alert).fdb-err > svg{flex:none;color:var(--fdb-err-ico)}
  .bar .sep{width:1px;height:24px;background:var(--fdb-line)}
  .bar button{box-sizing:border-box;height:36px;display:inline-flex;align-items:center;justify-content:center;gap:6px;
    padding:0 12px;border:0;border-radius:999px;background:var(--fdb-ctl);color:var(--fdb-fg);font:inherit;cursor:pointer}
  .bar button:hover{background:var(--fdb-ctl-hover)}
  ${shadowControlsCss('.bar')}
  .bar button.ico{width:36px;padding:0}
  .bar .fin{background:var(--fdb-fin-bg);color:var(--fdb-fin-fg)}
  .bar .fin:hover{background:var(--fdb-fin-hover)}
  .bar svg{flex:none}
  /* Lot 15 (P6) : « Réduire », dernier bouton de la barre ; la barre devient une pastille de 44 px en bas à
     droite (point d'enregistrement et compteur). L'attribut data-fd-min est posé sur l'élément qui porte
     la barre : l'hôte (HTML, vidéo) ou le socle (captures). */
  .puck{box-sizing:border-box;width:44px;height:44px;display:grid;place-content:center;justify-items:center;gap:3px;
    padding:0;border:0;border-radius:50%;background:var(--fdb-bg);color:var(--fdb-fg);
    font:600 11px/1 system-ui,sans-serif;font-variant-numeric:tabular-nums;box-shadow:var(--fdb-shadow);
    cursor:pointer;pointer-events:auto;white-space:nowrap}
  .puck:focus-visible{outline:none;box-shadow:inset 0 0 0 2px var(--fdb-focus),var(--fdb-shadow)}
  .puck .dot{width:10px;height:10px;border-radius:50%;background:#e5484d;animation:fdb-rec 1.6s ease-in-out infinite}
  .puck.is-paused .dot{background:#f5a524;animation:none}
  @keyframes fdb-rec{50%{opacity:.35}}
  @media (prefers-reduced-motion:reduce){.puck .dot{animation:none}}
  /* Cartes et bulles au-dessus de la pastille, en plus petit, alignées sur son bord droit */
  [data-fd-min]{align-items:flex-end}
  :host([data-fd-min]) :is(.card,.toast,.alert),[data-fd-min] :is(.card,.toast,.alert){left:auto;right:0;bottom:52px;
    transform:none;width:max-content;max-width:min(320px,calc(100vw - 32px));font-size:12px;white-space:normal}
  :host([data-fd-min]) .card .th,[data-fd-min] .card .th{width:48px;height:30px}
  /* CB-02 : si le bouton empêche le titre de tenir sur une ligne, il passe sous le texte, à gauche */
  :host([data-fd-min]) .card,[data-fd-min] .card{flex-wrap:wrap}
  :host([data-fd-min]) .card button,[data-fd-min] .card button{margin-left:0}
  /* Le texte reste à côté de l'icône ou de la vignette : seul le bouton passe à la ligne */
  :host([data-fd-min]) .card .tx,[data-fd-min] .card .tx{max-width:calc(100% - 32px)}
  :host([data-fd-min]) .card img.th~.tx,[data-fd-min] .card img.th~.tx{max-width:calc(100% - 60px)}
  /* Même largeur réduite pour une carte d'information (sa limite de 520 px ne vaut que pour la barre entière) */
  :host([data-fd-min]) .card[data-kind=info],[data-fd-min] .card[data-kind=info]{
    max-width:min(320px,calc(100vw - 32px))}
  /* L60 §3 : Terminer, la barre devient le panneau d'envoi */
  .snd{box-sizing:border-box;width:min(380px,calc(100vw - 32px));display:grid;gap:8px;padding:14px 16px;
    border-radius:16px;background:var(--fdb-bg);color:var(--fdb-fg);font:500 13px/1.35 system-ui,sans-serif;
    box-shadow:var(--fdb-shadow)}
  .snd b{font-weight:600;font-variant-numeric:tabular-nums}
  .snd .pb{height:6px;border-radius:999px;background:var(--fdb-pill);overflow:hidden}
  .snd .pb i{display:block;height:100%;width:0;border-radius:inherit;background:var(--fdb-fin-bg);
    transition:width .2s ease-out}
  @media (prefers-reduced-motion:reduce){.snd .pb i{transition:none}}
  .snd small{font-size:12px;color:var(--fdb-muted)}
`;

/** Barre : `middle` est la partie propre au mode (segmenté, « Ajouter cette page », micro…). */
export function barMarkup(o: {
  label: string;
  name: string;
  middle: string;
  /** Phrase de pause propre au mode (entière et courte) ; par défaut, celle des clics. */
  paused?: { long: string; short: string };
}): string {
  const paused = o.paused ?? { long: s.barPausedNote, short: s.barPausedShort };
  return `
    <div class="bar" role="toolbar" aria-label="${o.label}">
      <span class="st"><span class="dot" aria-hidden="true"></span><span class="nm">${o.name}</span
        ><span class="pill"></span></span>
      <span class="mid">${o.middle}</span>
      <span class="note pz" hidden><span class="pz-l">${paused.long}</span
        ><span class="pz-s">${paused.short}</span></span>
      <span class="sep" aria-hidden="true"></span>
      <button type="button" class="ico pause" title="${s.shortcutPause}"></button>
      <button type="button" class="fin" title="${s.shortcutStop}"></button>
      <button type="button" class="ico min" aria-label="${s.barMin}" title="${s.barMin}"></button>
    </div>
    <button type="button" class="puck" hidden><span class="dot" aria-hidden="true"></span
      ><span class="pn" aria-hidden="true"></span></button>
    <div class="snd" role="status" hidden>
      <b class="snd-t"></b>
      <span class="pb" role="progressbar" aria-valuemin="0"><i></i></span>
      <small>${s.sendingHelp}</small>
    </div>`;
}

/** Place laissée à la barre : 720 px au plus (L60), 16 px de marge de chaque côté de la fenêtre. */
const BAR_MAX = 720;
const BAR_MARGIN = 32;
/** Largeur gardée à une puce avant de replier la barre (elle se coupe par « … », 280 px au plus). */
const CHIP_MIN = 200;

/**
 * Repli de la barre selon la place réelle, pas selon des seuils en pixels : la largeur naturelle du contenu
 * dépend de la police du poste. À chaque changement (fenêtre, compteur, pause, puce), on repart de la barre
 * complète et on monte d'un cran tant que le contenu dépasse : fit-1, fit-2, puis fit-3 (voir BAR_CSS).
 */
export function fitBar(bar: HTMLElement): void {
  const LEVELS = ['fit-1', 'fit-2', 'fit-3'];
  const natural = () => {
    // Sans plafond, la barre prend la largeur de son contenu (son hôte est en width:max-content)
    bar.style.maxWidth = 'none';
    let w = bar.getBoundingClientRect().width;
    // Une puce (étape à capturer, onglet suivi, cible) sait rétrécir avec « … » : seule sa part
    // incompressible compte, sinon la barre se replierait pour une puce qui tient
    for (const chip of bar.querySelectorAll<HTMLElement>('.chip:not([hidden])')) {
      const cw = chip.getBoundingClientRect().width;
      w -= Math.max(0, cw - CHIP_MIN);
    }
    bar.style.maxWidth = '';
    return w;
  };
  const fit = () => {
    const room = Math.min(BAR_MAX, window.innerWidth - BAR_MARGIN);
    bar.classList.remove(...LEVELS);
    for (const level of LEVELS) {
      if (natural() <= room + 0.5) break;
      bar.classList.add(level);
    }
  };
  let queued = false;
  const later = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      fit();
    });
  };
  window.addEventListener('resize', later);
  // Contenu de la barre : compteur, pause, puce, boutons affichés ou masqués (la classe de repli, posée sur
  // la barre elle-même, n'est pas observée : pas de boucle)
  new MutationObserver(later).observe(bar, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['hidden'],
  });
  fit();
}

/** Icône circle-alert d'une bulle d'erreur (toujours présente : l'erreur ne repose pas sur la couleur seule). */
export function errorIcon(size = 16): SVGElement {
  const svg = barIcon(CircleAlert, size);
  // Classe de l'icône Lucide, pour la reconnaître (tests, styles)
  svg.classList.add('lucide-circle-alert');
  return svg;
}

export function barIcon(node: IconNode, size = 16): SVGElement {
  const svg = createElement(node);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  return svg;
}

export type Bar = {
  bar: HTMLElement;
  setCount(text: string): void;
  setPaused(paused: boolean): void;
  /** Nom du mode affiché ; `label` remplace aussi le nom accessible de la barre (« Sandbox en cours »). */
  /** `icon` (0.4.26) : icône du mode, à la place de son nom quand la barre manque de place ; null : aucune. */
  setName(name: string, label?: string, icon?: IconNode | null): void;
  /** L60 §3 : Terminer, la barre devient le panneau d'envoi (« Envoi des étapes… 5 / 8 »). */
  sending(done: number, total: number): void;
  readonly paused: boolean;
  readonly isSending: boolean;
  /** Lot 15 (P6) : barre réduite en pastille. */
  readonly min: boolean;
};

/**
 * Câble la barre : Pause (et Alt + Maj + P si `shortcut`), Terminer, déplacement à la souris de `mover`.
 * `onPause` bascule la pause et rend le nouvel état.
 */
export function wireBar(
  root: ShadowRoot,
  o: {
    name: string;
    /** 0.4.26 : icône du mode, affichée à la place de son nom quand la barre manque de place. */
    icon?: IconNode;
    mover: HTMLElement;
    onPause: (key?: boolean) => Promise<boolean>;
    onStop: () => void;
    shortcut?: boolean;
    /** Lot 15 (P6) : la barre vient d'être réduite ou rouverte (fermer un panneau ouvert, par exemple). */
    onMin?: (min: boolean) => void;
  },
): Bar {
  const $ = <T extends Element>(q: string) => root.querySelector(q) as T;
  const bar = $<HTMLElement>('.bar');
  const nm = $<HTMLElement>('.nm');
  // 0.4.26 : icône du mode à côté de son nom (visible seulement quand le nom est replié), nom en infobulle
  const nmi = document.createElement('span');
  nmi.className = 'nmi';
  nmi.setAttribute('aria-hidden', 'true');
  nm.after(nmi);
  const paintName = (n: string, icon?: IconNode | null) => {
    (nm.parentElement as HTMLElement).title = n;
    if (icon !== undefined) nmi.replaceChildren(...(icon ? [barIcon(icon)] : []));
  };
  paintName(o.name, o.icon ?? null);
  const pill = $<HTMLElement>('.pill');
  const mid = $<HTMLElement>('.mid');
  const pz = $<HTMLElement>('.pz');
  const pauseBtn = $<HTMLButtonElement>('.pause');
  const fin = $<HTMLButtonElement>('.fin');
  fin.append(barIcon(Check), s.finish);
  let paused = false;
  let sendingNow = false;
  let name = o.name;
  // ── Lot 15 (P6) : réduire la barre en pastille ──
  const minBtn = $<HTMLButtonElement>('.min');
  const puck = $<HTMLButtonElement>('.puck');
  const puckN = $<HTMLElement>('.pn');
  minBtn.append(barIcon(ChevronDown));
  let min = false;
  /** Place de la barre avant la réduction (centrée en bas, ou là où on l'a déplacée). */
  let place = '';
  /** Compteur de la pastille (« 4 » pour « 4 étapes », le chronomètre en vidéo) et son nom accessible. */
  function puckLabel() {
    const count = pill.textContent?.trim() ?? '';
    puckN.textContent = /^\d+\s/.test(count) ? String(parseInt(count, 10)) : count;
    puck.classList.toggle('is-paused', paused);
    puck.setAttribute('aria-label', (paused ? s.barMinPuckPaused : s.barMinPuck).replace('{{count}}', count));
  }
  function setMin(on: boolean, keep = true) {
    if (on === min) return;
    min = on;
    if (on) {
      place = o.mover.style.cssText;
      Object.assign(o.mover.style, {
        left: 'auto',
        top: 'auto',
        right: '16px',
        bottom: '16px',
        transform: 'none',
      });
    } else o.mover.style.cssText = place;
    o.mover.toggleAttribute('data-fd-min', on);
    bar.hidden = on;
    puck.hidden = !on;
    puckLabel();
    if (keep) setCaptureFlag(BAR_MIN_KEY, on);
    if (!on) fitBar(bar);
    o.onMin?.(on);
  }
  function setPaused(p: boolean) {
    paused = p;
    bar.classList.toggle('is-paused', p);
    nm.textContent = p ? s.barPaused : name;
    mid.hidden = p;
    pz.hidden = !p;
    pauseBtn.replaceChildren(p ? s.resume : barIcon(Pause));
    puckLabel();
    pauseBtn.classList.toggle('ico', !p);
    if (p) pauseBtn.removeAttribute('aria-label');
    else pauseBtn.setAttribute('aria-label', s.pause);
  }
  setPaused(false);
  // L'état réduit est gardé pendant la capture, d'une page à l'autre
  void captureFlag(BAR_MIN_KEY).then((on) => on && !sendingNow && setMin(true, false));
  minBtn.addEventListener('click', () => {
    setMin(true);
    puck.focus();
  });
  puck.addEventListener('click', () => {
    setMin(false);
    minBtn.focus();
  });
  let busy = false;
  const toggle = (key = false) => {
    if (busy) return;
    busy = true;
    void o
      .onPause(key)
      .then(setPaused)
      .catch(() => undefined)
      .finally(() => (busy = false));
  };
  pauseBtn.addEventListener('click', () => toggle());
  fin.addEventListener('click', () => o.onStop());
  if (o.shortcut) {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.code === 'KeyP') {
        e.preventDefault();
        e.stopPropagation();
        toggle(true);
      }
    };
    document.addEventListener('keydown', onKey, true);
  }
  // Déplacement à la souris (la barre ne cache jamais le contenu en permanence)
  let drag: { x: number; y: number; left: number; top: number } | null = null;
  bar.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('button, [role=radiogroup]')) return;
    const r = o.mover.getBoundingClientRect();
    drag = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
    bar.setPointerCapture(e.pointerId);
  });
  bar.addEventListener('pointermove', (e) => {
    if (!drag) return;
    o.mover.style.transform = 'none';
    o.mover.style.bottom = 'auto';
    o.mover.style.left = `${Math.max(0, drag.left + e.clientX - drag.x)}px`;
    o.mover.style.top = `${Math.max(0, drag.top + e.clientY - drag.y)}px`;
  });
  bar.addEventListener('pointerup', () => (drag = null));
  fitBar(bar);
  // Le service vérifie au démarrage que la barre est bien là : sans réponse en 5 s, la capture est annulée
  browser.runtime.onMessage.addListener((msg: unknown) =>
    (msg as { type?: string } | null)?.type === 'fd:bar-ping' ? Promise.resolve(true) : undefined,
  );
  return {
    bar,
    setCount: (t) => {
      pill.textContent = t;
      puckLabel();
    },
    setPaused,
    setName: (n, label, icon) => {
      name = n;
      paintName(n, icon);
      if (!paused) nm.textContent = n;
      if (label) bar.setAttribute('aria-label', label);
    },
    get paused() {
      return paused;
    },
    get isSending() {
      return !!sendingNow;
    },
    get min() {
      return min;
    },
    sending(done, total) {
      sendingNow = true;
      // Le panneau d'envoi reprend la place de la barre, même réduite
      setMin(false, false);
      bar.hidden = true;
      const box = $<HTMLElement>('.snd');
      box.hidden = false;
      box.querySelector('.snd-t')!.textContent = s.sendingSteps
        .replace('{{done}}', String(done))
        .replace('{{total}}', String(total));
      const pb = box.querySelector<HTMLElement>('.pb')!;
      pb.setAttribute('aria-valuemax', String(total));
      pb.setAttribute('aria-valuenow', String(done));
      pb.setAttribute(
        'aria-label',
        s.sendingSteps.replace('{{done}}', String(done)).replace('{{total}}', String(total)),
      );
      pb.querySelector('i')!.style.width = `${total ? Math.round((done / total) * 100) : 0}%`;
    },
  };
}

/** Pause des captures (clics, HTML) : bascule dans le service worker, nouvel état relu. */
export async function togglePause(key = false): Promise<boolean> {
  await browser.runtime.sendMessage({ type: 'fd:pause', key });
  const st = (await browser.runtime.sendMessage({ type: 'fd:status' })) as { paused?: boolean } | null;
  return !!st?.paused;
}

/**
 * L60 §2 : retour à chaque capture. Carte sombre 8 px au-dessus de la barre pendant 2 s : miniature
 * (72 × 45), « Étape 3 capturée », libellé du clic, « Annuler » (retire l'étape). Annoncée poliment.
 */
export const CARD_CSS = `
  .card{box-sizing:border-box;display:flex;align-items:center;gap:12px;padding:8px;border-radius:12px;
    background:var(--fdb-bg);color:var(--fdb-fg);font:500 13px/1.3 system-ui,sans-serif;
    width:max-content;max-width:min(440px,calc(100vw - 32px));box-shadow:var(--fdb-shadow);white-space:nowrap}
  /* Carte d'alerte (étape non capturée) : icône en couleur d'avertissement, valeurs du jeton warning */
  .card .th.warn{color:var(--fdb-warn)}
  /* Carte de réussite (toutes les étapes capturées) : circle-check, valeurs du jeton success */
  .card .th.ok{color:var(--fdb-ok)}
  .card .th{width:72px;height:45px;flex:none;display:grid;place-items:center;border-radius:6px;object-fit:cover;
    background:var(--fdb-thumb);color:var(--fdb-muted)}
  .card .tx{min-width:0;display:grid;gap:2px}
  .card b{font-weight:600}
  .card small{font-size:12px;color:var(--fdb-muted);overflow:hidden;text-overflow:ellipsis}
  .card button{box-sizing:border-box;height:32px;display:inline-flex;align-items:center;gap:6px;padding:0 12px;
    margin-left:auto;border:0;border-radius:999px;background:var(--fdb-ctl);color:var(--fdb-fg);font:inherit;
    cursor:pointer}
  .card button:hover{background:var(--fdb-ctl-hover)}
  /* Carte à deux boutons : même style secondaire pour les deux (CB-03 : le seul bouton plein est le « Terminer »
     de la barre) ; le second suit sans marge automatique */
  .card button.second{margin-left:0}
  /* Carte d'information : sa phrase n'est jamais coupée, elle passe à la ligne ; les boutons gardent leur largeur */
  .card[data-kind=info]{max-width:min(520px,calc(100vw - 32px))}
  .card[data-kind=info] .tx{white-space:normal}
  .card[data-kind=info] small{overflow:visible}
  /* PNC-01 : sans vraie vignette (une image), l'icône est seule (20 px), sans bloc, à la hauteur du titre */
  .card span.th,:host([data-fd-min]) .card span.th,[data-fd-min] .card span.th{width:20px;height:20px;
    background:none;border-radius:0;align-self:flex-start}
  .card .nt{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .card button{flex:none;white-space:nowrap}
  .card button[hidden]{display:none}
  ${shadowControlsCss('.card')}
  /* L64 §3 : « Texte proposé : « … » », précédé de Sparkles ; « Rédaction… » bat en attendant */
  .card .ai{display:flex;align-items:flex-start;gap:6px;min-width:0;font-size:12px;color:var(--fdb-fg)}
  .card .ai svg{flex:none;margin-top:1px}
  .card .ai span{white-space:normal;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;
    -webkit-line-clamp:2}
  .card .ai.wait span{animation:fdb-beat 1.2s ease-in-out infinite}
  @keyframes fdb-beat{50%{opacity:.4}}
  @media (prefers-reduced-motion:reduce){.card .ai.wait span{animation:none}}
`;

export function cardMarkup(): string {
  return `
    <div class="card" role="status" hidden>
      <span class="th" aria-hidden="true"></span>
      <span class="tx"><b></b><small></small><span class="ai" hidden></span></span>
      <button type="button" class="undo"></button>
    </div>`;
}

export type StepCard = { n: number; label: string; thumb?: string; id?: string; drafting?: boolean };

export function wireCard(
  root: ShadowRoot,
  o: {
    onUndo: (c: StepCard) => Promise<unknown>;
    /** CB-01 : une carte s'affiche ; l'appelant retire ce qu'il montrait au même endroit (une seule à la fois). */
    onShow?: () => void;
  },
) {
  const card = root.querySelector<HTMLElement>('.card')!;
  const title = card.querySelector('b')!;
  const sub = card.querySelector('small')!;
  const undo = card.querySelector<HTMLButtonElement>('.undo')!;
  undo.append(barIcon(Undo2), s.cardUndo);
  card.dataset.kind = 'step';
  let cur: StepCard | null = null;
  const ai = card.querySelector<HTMLElement>('.ai')!;
  /** Ligne d'adresse sous le texte d'une carte d'information (créée à la demande, retirée sinon). */
  const paintNote = (text: string | null) => {
    let note = card.querySelector<HTMLElement>('.nt');
    if (!text) return note?.remove();
    if (!note) {
      note = document.createElement('small');
      note.className = 'nt';
      sub.after(note);
    }
    note.textContent = text;
  };
  /** '' : en attente ; null : rien ; sinon le texte proposé. */
  const paintDraft = (text: string | null) => {
    ai.hidden = text === null;
    ai.classList.toggle('wait', text === '');
    if (text === null) return ai.replaceChildren();
    ai.replaceChildren(
      barIcon(Sparkles, 14),
      Object.assign(document.createElement('span'), {
        textContent: text === '' ? s.cardDrafting : s.cardProposed.replace('{{text}}', text),
      }),
    );
  };
  let timer = 0;
  let hold = false;
  /** Carte d'alerte : elle reste jusqu'à son bouton ou jusqu'à la prochaine étape (un raté ne disparaît pas seul). */
  let sticky = false;
  const hide = () => {
    clearTimeout(timer);
    card.hidden = true;
    cur = null;
    sticky = false;
  };
  const arm = () => {
    clearTimeout(timer);
    // « Rédaction… » : la carte attend le texte proposé (ou l'échec, 5 s au plus) avant ses 2 s
    if (!hold && !sticky && !ai.classList.contains('wait')) timer = window.setTimeout(hide, 2000);
  };
  // Survol ou focus : la carte reste le temps de viser « Annuler »
  card.addEventListener('pointerenter', () => ((hold = true), clearTimeout(timer)));
  card.addEventListener('pointerleave', () => ((hold = false), arm()));
  card.addEventListener('focusin', () => ((hold = true), clearTimeout(timer)));
  card.addEventListener('focusout', () => ((hold = false), arm()));
  /** r079 : carte d'information (« Ce clic n'a rien changé ») : son bouton fait `action` au lieu d'« Annuler ». */
  let action: (() => void) | null = null;
  // Second bouton des cartes d'information (« Continuer ») : il ferme la carte, rien d'autre
  const second = document.createElement('button');
  second.type = 'button';
  second.className = 'second';
  second.hidden = true;
  undo.after(second);
  second.addEventListener('click', () => hide());
  const undoLabel = () => undo.replaceChildren(barIcon(Undo2), s.cardUndo);
  undo.addEventListener('click', () => {
    if (action) {
      const a = action;
      hide();
      return a();
    }
    if (!cur) return;
    const c = cur;
    hide();
    void o.onUndo(c);
  });
  return {
    show(c: StepCard) {
      o.onShow?.();
      cur = c;
      action = null;
      sticky = false;
      second.hidden = true;
      card.dataset.kind = 'step';
      undoLabel();
      // Miniature de la capture ; une page HTML n'a pas d'image : icône Code
      let next: HTMLElement;
      if (c.thumb) {
        const img = document.createElement('img');
        img.alt = '';
        img.src = c.thumb;
        next = img;
      } else {
        next = document.createElement('span');
        next.append(barIcon(Code, 20));
      }
      next.className = 'th';
      next.setAttribute('aria-hidden', 'true');
      card.querySelector('.th')!.replaceWith(next);
      paintNote(null);
      card.setAttribute('role', 'status');
      title.textContent = s.cardCaptured.replace('{{n}}', String(c.n));
      sub.textContent = c.label;
      sub.hidden = !c.label;
      paintDraft(c.drafting ? '' : null);
      card.hidden = false;
      arm();
    },
    /** r079 : information sans étape (icône de clic, titre, ligne, bouton), affichée `ms` millisecondes. */
    info(i: {
      title: string;
      sub: string;
      button: string;
      onButton: () => void;
      /** Durée d'affichage ; 0 avec `alert` : la carte reste jusqu'au bouton ou à la prochaine étape. */
      ms: number;
      /** Un raté, pas une information : icône circle-alert en couleur d'avertissement. */
      alert?: boolean;
      /** Une réussite : icône circle-check en couleur de succès (l'icône de clic reste pour le neutre). */
      done?: boolean;
      /** Sans délai : la carte reste jusqu'à un bouton ou à la prochaine étape. */
      sticky?: boolean;
      /** Second bouton, secondaire : il ferme la carte (« Continuer »). */
      secondary?: string;
      /** Ligne de plus sous le texte, en couleur atténuée (une adresse). */
      note?: string;
      /** Annoncée tout de suite aux lecteurs d'écran (role="alert") : un fait que la personne doit connaître. */
      assertive?: boolean;
    }) {
      o.onShow?.();
      cur = null;
      action = i.onButton;
      card.dataset.kind = 'info';
      sticky = (!!i.alert && !i.ms) || !!i.sticky;
      const th = document.createElement('span');
      th.className = i.alert ? 'th warn' : i.done ? 'th ok' : 'th';
      th.setAttribute('aria-hidden', 'true');
      const mark = i.alert ? errorIcon(20) : barIcon(i.done ? CircleCheck : MousePointerClick, 20);
      if (i.done) mark.classList.add('lucide-circle-check');
      th.append(mark);
      card.querySelector('.th')!.replaceWith(th);
      title.textContent = i.title;
      sub.textContent = i.sub;
      sub.hidden = false;
      paintNote(i.note ?? null);
      card.setAttribute('role', i.assertive ? 'alert' : 'status');
      paintDraft(null);
      undo.replaceChildren(i.button);
      second.hidden = !i.secondary;
      second.textContent = i.secondary ?? '';
      card.hidden = false;
      clearTimeout(timer);
      if (!hold && !sticky) timer = window.setTimeout(hide, i.ms);
    },
    /** L64 §3 : texte proposé pour l'étape n (null : échec, la ligne disparaît sans message). */
    draft(n: number, text: string | null) {
      if (cur?.n !== n) return;
      paintDraft(text);
      arm();
    },
    hide,
  };
}

/** Anneau rouge sur le point cliqué pendant 400 ms (rien en mouvement réduit). Hors des captures. */
export function ring(x: number, y: number): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = document.createElement('div');
  el.setAttribute('data-fd-ui', '');
  el.setAttribute('data-fd-ring', '');
  el.style.cssText =
    `position:fixed;left:${x - 18}px;top:${y - 18}px;width:36px;height:36px;box-sizing:border-box;` +
    'border:3px solid #e5484d;border-radius:50%;pointer-events:none;z-index:2147483647;' +
    'transition:transform .4s ease-out,opacity .4s ease-out';
  document.documentElement.append(el);
  requestAnimationFrame(() => {
    el.style.transform = 'scale(1.6)';
    el.style.opacity = '0';
  });
  setTimeout(() => el.remove(), 450);
}
