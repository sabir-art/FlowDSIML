import { ownsCaptures } from '@/lib/unsent';
import { markSending, markSent, markStopped } from '@/lib/liveFlow';
import { noteSent } from '@/lib/lastSent';
import '@flowdsiml/ui/tokens.css';
import './style.css';
import { browser } from 'wxt/browser';
import {
  Cake,
  Check,
  CircleAlert,
  Crop,
  Images,
  Info,
  Monitor,
  SquareMousePointer,
  House,
  IdCard,
  KeyRound,
  Landmark,
  Lock,
  EyeOff,
  Mail,
  MapPinOff,
  Move,
  RotateCcw,
  Phone,
  TriangleAlert,
  ScanSearch,
  LoaderCircle,
  Send,
  SquareDashed,
  User,
  createElement as lucideEl,
  createIcons,
  type IconNode,
} from 'lucide';
import { APP_URL } from '@/lib/config';
import { APP_NAME } from '@flowdsiml/core';
import { pending, type PendingCapture, type PendingZone } from '@/lib/pending';
import type { PiiType } from '@/lib/pii';
import { sendCaptures } from '@/lib/upload';
import type { FillTarget } from '@/lib/messages';
import { rs, tr } from '@/lib/reviewStrings';
import { coversTarget, dragCorner, nudgeEdge, sameRect, type ArrowKey, type Corner } from '@/lib/zoneResize';
import { toRelRect } from '@/lib/geometry';
import { strings } from '@/lib/i18n';
import { demoGone, errorText, refusalKind, refusalText, tooBigStep } from '@/lib/errorText';
import { canMove, moveCapture, openReconnect, spaceName, watchReconnect } from '@/lib/sendRecover';
import { openSpacePicker, otherSpaces } from '@/lib/spacePicker';
import { createRemover } from './retirer';
import { limitLeft, limitReached, limitText, stepLimit, stepsInDemo, stepsOver } from '@/lib/stepLimit';
import { loadPlan } from '@/lib/sendPlan';
import { defaultHotspotTitle } from '@/lib/geometry';
import { frameFor, type FrameMode } from '@/lib/frame';
import { captureAnchorWhy } from '@/lib/anchor';
import { ADD_KEY, type AddTarget } from '@/lib/external';
import { supabase } from '@/lib/supabase';
import { followAppearance } from '@/lib/appearance';
import { isOne } from '@/lib/plural';
import { sendFeedback } from '@/lib/sendFeedback';
import { vs } from '@/lib/verifyStrings';

// L64 §4 : apparence choisie dans les réglages (Système, Clair, Sombre)
followAppearance();

/**
 * Écran de vérification des flous avant envoi (spec f1-formation §1). Tout se passe dans le
 * navigateur : les captures restent dans IndexedDB jusqu'au clic sur « Flouter et envoyer ».
 * Les extraits viennent de pages tierces : ils ne sont jamais injectés en HTML (textContent).
 */
const ICON: Record<PiiType, IconNode> = {
  name: User,
  nir: IdCard,
  phone: Phone,
  email: Mail,
  address: House,
  birthdate: Cake,
  iban: Landmark,
  identifier: KeyRound,
  zone: SquareDashed,
};
const typeLabel = (t: PiiType) => rs.types[t];
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | boolean | undefined> = {},
  ...children: Array<Node | string | null | undefined>
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children) if (c !== null && c !== undefined) el.append(c);
  return el;
}
const icon = (node: IconNode, size = 16) => {
  const svg = lucideEl(node);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  return svg;
};

let captures: PendingCapture[] = [];
let current = 0;
let selected: string | null = null;
let target: {
  workspaceId: string;
  title: string;
  device?: 'desktop' | 'mobile';
  viewport?: { w: number; h: number } | null;
  /** L26-04 : capture guidée d'une démo créée depuis un modèle. */
  fill?: FillTarget | null;
  /** EXT-02 §8 : ajout à la démo ouverte dans l'éditeur, après l'étape choisie. */
  addTo?: { demoId: string; title: string; after: { n: number; title: string } | null } | null;
  /** L64 §2 : dossier de la nouvelle démo, ou démo existante (étapes ajoutées à la fin). */
  folderId?: string | null;
  appendTo?: string | null;
  /** Titre de la démo visée par « Ajouter à une démo » (popup). */
  appendTitle?: string | null;
} | null = null;
/** Lot 15 (P1) : au moins une zone sera floutée, détectée ou tracée à la main. */
const willBlur = () => captures.some((c) => c.zones.some((z) => z.blur));
const count = (one: string, other: string, n: number) =>
  (isOne(n) ? one : other).replace('{{count}}', String(n));
/**
 * Libellé du bouton principal : il dit ce qui va se passer (lot 15, P1). Sans zone à flouter : « Envoyer
 * n captures », ou « Ajouter n étapes » ; avec : « Flouter et envoyer n captures », « Flouter et ajouter
 * n étapes ». Ajout depuis l'éditeur (§8.4) : toujours « Ajouter n étapes ».
 */
const sendLabel = (n: number) =>
  movedTo
    ? strings.sendInSpace.replace('{space}', movedTo)
    : target?.addTo
      ? count(strings.addSend_one, strings.addSend_other, n)
      : target?.appendTo
        ? // « Ajouter à une démo » depuis le popup
          willBlur()
          ? count(strings.appendSend_one, strings.appendSend_other, n)
          : count(strings.addSend_one, strings.addSend_other, n)
        : tr(willBlur() ? 'send' : 'sendPlain', { count: n });
const urls = new Map<string, string>();

const detected = (c: PendingCapture) => c.zones.filter((z) => !z.manual);
const save = (c: PendingCapture) => void pending.put(c);

async function boot() {
  // D5 et D22 (16/12) : l'extension est en français seul, quelle que soit la langue du navigateur.
  document.documentElement.lang = 'fr';
  document.title = `${tr('pageTitle')} · ${APP_NAME}`;
  $('title').textContent = tr('pageTitle');
  $('rail-title').textContent = tr('captures');
  $('privacy').textContent = tr('privacy');
  $('cancel').textContent = tr('cancel');
  // Le bouton d'envoi n'est jamais sans nom : « Envoyer », inactif, jusqu'à son texte définitif (render)
  $('send-text').textContent = tr('sendWait');
  $('send').setAttribute('aria-disabled', 'true');
  $('blur-all-text').textContent = tr('blurAll');
  $('add-hint').textContent = tr('addZone');
  $('uncheck-hint').textContent = tr('uncheckHint');
  $('confirm-text').textContent = tr('cancelConfirm');
  $('confirm-no').textContent = tr('back');
  $('confirm-yes').textContent = tr('cancelYes');
  $('state-text').textContent = tr('analyzing');
  createIcons({
    icons: { Lock, Check, CircleAlert, Send, Scan: ScanSearch, EyeOff, Images },
    attrs: { width: 16, height: 16, 'aria-hidden': 'true' },
  });

  target = ((await browser.storage.local.get('fd.review'))['fd.review'] as typeof target) ?? null;
  // Capture d'un autre compte (navigateur partagé) : rien n'est montré ici
  const all = (await ownsCaptures()) ? await pending.all() : [];
  // Captures avec détections d'abord (spec), numérotation d'origine conservée
  captures = [...all].sort(byRail);
  // Envoi coupé en cours avant cette ouverture : les étapes déjà dans la démo ne se retirent plus d'ici
  sentIds = new Set((await loadPlan(all.map((c) => c.id)))?.done ?? []);
  for (const c of captures) urls.set(c.id, URL.createObjectURL(c.image));
  // D4 : la limite d'étapes est lue avant de dire l'écran prêt (sinon le bouton d'envoi resterait un instant
  // sans texte, sur un réseau lent)
  if (captures.length && target) await loadLimit();
  $('main').setAttribute('aria-busy', 'false');
  $('state-text').textContent = tr('done');
  $('state').classList.add('is-done');
  $('subtitle').textContent = target?.addTo
    ? (target.addTo.after ? strings.addDestAfter : strings.addDestStart)
        .replace('{{demo}}', target.addTo.title)
        .replace('{{n}}', String(target.addTo.after?.n ?? ''))
        .replace('{{title}}', target.addTo.after?.title ?? '')
    : target?.appendTo && target.appendTitle
      ? strings.appendDest.replace('{{demo}}', target.appendTitle)
      : tr('subtitle', { demo: target?.title ?? '', count: captures.length });
  if (!captures.length || !target) {
    $('summary').hidden = false;
    $('summary').textContent = tr('empty');
    $('send').removeAttribute('aria-disabled');
    $('send').setAttribute('disabled', '');
    return;
  }
  render();
}
/** Envoi en cours : « Retirer » et « Annuler » sont inactifs. */
let sendingNow = false;
/** D2 : arrête l'attente du retour de la personne, après « Se reconnecter ». */
let stopBack: () => void = () => undefined;
/** Action du bouton du bandeau d'erreur : « Se reconnecter » (D2) ou « Choisir un autre espace » (D3). */
let errorAct: () => void = () => undefined;
/** D3 : nom de l'espace choisi après un refus ; le bouton d'envoi le dit. */
let movedTo: string | null = null;
/** D5 : capture refusée pour son poids au dernier envoi ; le bandeau disparaît quand elle est retirée. */
let tooBigId: string | null = null;
/** Revue du 31/12 (X3-01) : nombre de captures au refus « limite d'étapes » ; l'envoi attend qu'il baisse. */
let planBlocked: number | null = null;
// ===== D4 : limite d'étapes par démo de l'offre, connue avant l'envoi (lib/stepLimit.ts) =====
let limitMax: number | null = null;
/** Étapes déjà dans la démo visée par un ajout. */
let limitExisting = 0;
let overLimit = false;
/** Lit la limite de l'espace visé (et les étapes de la démo complétée). Illisible : aucun contrôle ici. */
async function loadLimit() {
  if (!target) return;
  limitMax = await stepLimit(target.workspaceId);
  const demo = target.addTo?.demoId ?? target.appendTo ?? null;
  limitExisting = limitMax !== null && demo ? await stepsInDemo(demo) : 0;
}
/** Bandeau, compteur et bouton d'envoi selon le dépassement ; à chaque retrait, le compte se met à jour. */
function syncLimit() {
  // Capture guidée : seules les captures prises après la dernière étape à remplir ajoutent des étapes
  const adding = target?.fill ? Math.max(0, captures.length - target.fill.steps.length) : captures.length;
  const over = stepsOver(limitMax, limitExisting, adding);
  const send = $('send') as HTMLButtonElement;
  $('limit').hidden = !over;
  $('limit-left').textContent = over ? limitLeft(over) : '';
  if (over && limitMax !== null) {
    $('limit').replaceChildren(
      icon(TriangleAlert, 18),
      h('p', {}, limitText(limitMax, limitExisting, adding)),
    );
    send.disabled = true;
    send.setAttribute('aria-describedby', 'limit');
  } else if (overLimit && !sendingNow) {
    send.disabled = false;
    send.removeAttribute('aria-describedby');
  }
  overLimit = over > 0;
}

/** Capture guidée : cette capture remplit-elle une étape « À capturer » de la démo (elle ne se retire pas) ? */
const guidedSlot = (c: PendingCapture) => !!target?.fill && c.order < target.fill.steps.length;
/** Captures dont l'étape est déjà dans la démo (envoi coupé en cours) : elles ne se retirent plus d'ici. */
let sentIds = new Set<string>();
const byRail = (a: PendingCapture, b: PendingCapture) =>
  Number(detected(b).length > 0) - Number(detected(a).length > 0) || a.order - b.order;
const remover = createRemover({
  list: () => captures,
  set: (list) => {
    const shown = captures[current]?.id;
    captures = list.sort(byRail);
    const fewer = planBlocked !== null && list.length < planBlocked;
    if (fewer) planBlocked = null;
    if (fewer || (tooBigId && !captures.some((c) => c.id === tooBigId))) {
      tooBigId = null;
      $('error').hidden = true;
      feedback.error(null);
      const send = $('send') as HTMLButtonElement;
      send.disabled = false;
    }
    current = Math.max(
      0,
      captures.findIndex((c) => c.id === shown),
    );
    selected = null;
    for (const c of captures) if (!urls.has(c.id)) urls.set(c.id, URL.createObjectURL(c.image));
    render();
  },
  blocked: (c) => (sendingNow ? strings.capBusyReason : sentIds.has(c.id) ? strings.capSentReason : null),
  toast: $('rm-toast'),
  rows: $('caps-list'),
});
/** Montre cet onglet (erreur à lire, ou rien d'autre où aller). */
async function showSelf() {
  const self = await browser.tabs.getCurrent();
  if (self?.id !== undefined) await browser.tabs.update(self.id, { active: true }).catch(() => undefined);
}

/**
 * Bandeau du haut. Il suit l'état des détections, comme le bouton d'envoi (recette UX du lot 15) :
 * « 2 détections · 1 sera floutée », « 2 détections · aucune ne sera floutée ».
 */
let summaryState = '';
function renderSummary() {
  const found = captures.flatMap((c) => detected(c));
  const blurred = found.filter((z) => z.blur).length;
  // Le bandeau est une alerte : il n'est réécrit (donc relu par un lecteur d'écran) que si l'état change
  const state = `${found.length}:${blurred}`;
  if (state === summaryState) return;
  summaryState = state;
  const sum = $('summary');
  sum.hidden = false;
  sum.className = `rv-alert ${found.length ? 'rv-alert--warning' : 'rv-alert--info'}`;
  sum.replaceChildren(
    ...(found.length ? [icon(TriangleAlert, 18)] : []),
    found.length
      ? h(
          'p',
          {},
          h(
            'strong',
            {},
            tr('summaryState', {
              detections: tr('captureCount', { count: found.length }),
              blurred: blurred ? tr('willBlur', { count: blurred }) : tr('willBlurNone'),
            }),
          ),
          ' ',
          tr(blurred ? 'summaryHelp' : 'summaryHelpNone'),
        )
      : h('p', {}, tr('none')),
  );
}

/** 0.4.30 : cette capture partira sans position de bulle (cible cachée au clic, ou hors du cadre gardé). */
const toPlace = (c: PendingCapture) => captureAnchorWhy({ ...c, crop: c.frame?.crop ?? null }) !== null;
/** Ligne d'information sous le bandeau : combien d'étapes auront leur bulle à placer. L'envoi n'est pas bloqué. */
function renderAnchorNote() {
  const n = captures.filter(toPlace).length;
  const note = $('anchor-note');
  note.hidden = !n;
  if (n) note.replaceChildren(icon(Info, 18), h('p', {}, tr('anchorNote', { count: n })));
}

function render() {
  renderSummary();
  renderAnchorNote();
  renderSingle();
  renderRail();
  renderStage();
  renderPanel();
  renderFrames();
  // Pendant un envoi, le bouton garde son avancement
  if (!sendingNow) {
    $('send-text').textContent = sendLabel(captures.length);
    sizeSend();
  }
  $('send').removeAttribute('aria-disabled');
  syncLimit();
}

/**
 * 0.4.33 (spec ext-verification-une-capture) : avec une seule capture, la colonne des miniatures n'aide à rien.
 * Elle n'est pas affichée, l'aperçu prend sa place, et une ligne au-dessus donne le nom et le compteur.
 */
function renderSingle() {
  const single = captures.length === 1;
  $('main').classList.toggle('rv-main--single', single);
  $('rail-wrap').hidden = single;
  const line = $('stage-title');
  line.hidden = !single;
  if (!single) return;
  const c = captures[0]!;
  const n = c.zones.filter((z) => z.blur).length;
  const blurred = tr('blurredCount', { count: n });
  const name = (c.title || c.label || '').trim() || tr('captureN', { n: c.order + 1 });
  line.replaceChildren(
    // Revue du 31/12 (X2-03) : une seule espace de chaque côté du point médian (le texte commençait par une espace,
    // en plus de l'écart de la ligne)
    h('span', { class: 'rv-stage-title__name' }, name),
    ' ',
    h('span', { class: 'rv-stage-title__sep', 'aria-hidden': 'true' }, '·'),
    ' ',
    h(
      'span',
      { class: 'rv-stage-title__count' },
      c.zones.length ? tr('captureCount', { count: c.zones.length }) : tr('captureNone'),
    ),
    n
      ? h(
          'span',
          { class: 'rv-pill rv-pill--danger rv-stage-title__pill', title: blurred, 'aria-label': blurred },
          String(n),
        )
      : '',
  );
}

function renderRail() {
  $('rail').replaceChildren(
    ...captures.map((c, i) => {
      // Lot 15 (P7) : la pastille compte les zones qui seront floutées ; à zéro, elle n'est pas affichée
      const n = c.zones.filter((z) => z.blur).length;
      const blurred = tr('blurredCount', { count: n });
      return h(
        'li',
        {},
        h(
          'button',
          {
            type: 'button',
            class: 'rv-thumb',
            'aria-current': i === current ? 'true' : undefined,
            'data-i': String(i),
            // 0.4.30 : « Étape 4, bulle à placer » (spec bulle-a-placer-0430 §2)
            'aria-label': toPlace(c) ? tr('anchorThumb', { n: c.order + 1 }) : undefined,
          },
          h('img', { src: urls.get(c.id) ?? '', alt: '' }),
          toPlace(c) ? h('span', { class: 'rv-thumb__pin' }, icon(MapPinOff, 14), tr('anchorBadge')) : null,
          // FL-3 : « n · titre » puis la pastille du nombre de détections, à droite du libellé
          h(
            'span',
            { class: 'rv-thumb__label' },
            h('span', { class: 'rv-thumb__title' }, thumbTitle(c)),
            n
              ? h(
                  'span',
                  { class: 'rv-pill rv-pill--danger', title: blurred, 'aria-label': blurred },
                  String(n),
                )
              : null,
          ),
        ),
      );
    }),
  );
}

/** « n · titre » : titre de la page capturée (texte tiers, inséré en textContent). */
function thumbTitle(c: PendingCapture) {
  const t = (c.title || c.label || '').trim();
  return t ? `${c.order + 1} · ${t}` : tr('captureN', { n: c.order + 1 });
}

function zoneLabel(z: PendingZone) {
  return tr(z.blur ? 'zoneBlurred' : 'zoneNotBlurred', { type: typeLabel(z.type) });
}

function renderStage() {
  const c = captures[current]!;
  const stage = $('stage');
  stage.style.setProperty('--ratio', `${c.width} / ${c.height}`);
  const img = h('img', {
    src: urls.get(c.id) ?? '',
    alt: tr('captureN', { n: c.order + 1 }),
    draggable: 'false',
  });
  const zones = c.zones.map((z) =>
    h('button', {
      type: 'button',
      class: `rv-zone${z.blur ? ' is-blur' : ' is-off'}${selected === z.id ? ' is-selected' : ''}`,
      style: `left:${z.rect.x * 100}%;top:${z.rect.y * 100}%;width:${z.rect.w * 100}%;height:${z.rect.h * 100}%`,
      'aria-label': zoneLabel(z),
      'aria-pressed': String(z.blur),
      'data-z': z.id,
    }),
  );
  // EXT-02 §5 : cadre gardé (le reste de l'image n'apparaîtra pas dans la démo)
  const crop = c.frame?.crop;
  const kept = crop
    ? [
        h('div', {
          class: 'rv-frame',
          style: `left:${crop.x * 100}%;top:${crop.y * 100}%;width:${crop.w * 100}%;height:${crop.h * 100}%`,
          'aria-hidden': 'true',
        }),
      ]
    : [];
  // 0.4.33 : poignées aux quatre coins de la zone agrandie sélectionnée
  const sel = c.zones.find((z) => z.id === selected && z.grown);
  const handles = sel
    ? (['nw', 'ne', 'sw', 'se'] as const).map((k) =>
        h('span', {
          class: `rv-handle rv-handle--${k}`,
          'data-handle': k,
          'aria-hidden': 'true',
          style: `left:${(sel.rect.x + (k.includes('e') ? sel.rect.w : 0)) * 100}%;top:${(sel.rect.y + (k.includes('s') ? sel.rect.h : 0)) * 100}%`,
        }),
      )
    : [];
  stage.replaceChildren(img, ...kept, ...zones, ...handles);
  // L'aide de l'aperçu annonce les gestes dès qu'une zone agrandie existe
  $('add-hint').textContent = c.zones.some((z) => z.grown)
    ? `${tr('addZone')} ${tr('resizeHint')}`
    : tr('addZone');
  $('legend').replaceChildren(
    h('li', {}, h('i', { class: 'rv-sw rv-sw--blur' }), tr('legendBlur')),
    h('li', {}, h('i', { class: 'rv-sw rv-sw--off' }), tr('legendDetected')),
    h('li', {}, h('i', { class: 'rv-sw rv-sw--sel' }), tr('legendSelected')),
  );
  // 0.4.25 (P3-8) : sans aucune zone, la légende n'explique rien ; elle revient dès qu'une zone existe
  $('legend').hidden = !captures.some((c) => c.zones.length > 0);
}

// ===== EXT-02 §5 : cadre de chaque capture =====
const FRAMES: Array<{ mode: FrameMode; label: string; icon: IconNode }> = [
  { mode: 'page', label: strings.framePage, icon: Monitor },
  { mode: 'element', label: strings.frameElement, icon: SquareMousePointer },
  { mode: 'zone', label: strings.frameZone, icon: Crop },
];
/** Nature du cadre, ou la raison pour laquelle la page entière est gardée. */
function frameNature(c: PendingCapture): { text: string; info: boolean } {
  const f = c.frame ?? { mode: 'page' as FrameMode, crop: null };
  if (f.mode === 'zone')
    return f.crop
      ? { text: strings.fnZone, info: false }
      : { text: c.zone ? strings.fnOutside : strings.fnNoZone, info: true };
  if (f.mode === 'element')
    return f.crop ? { text: strings.fnElement, info: false } : { text: strings.fnWide, info: true };
  return { text: strings.fnPage, info: false };
}
function setFrame(c: PendingCapture, mode: FrameMode) {
  c.frame = frameFor(mode, { element: c.element, click: c.click, viewport: c.viewport, zone: c.zone });
  save(c);
  renderFrames();
  if (captures[current] === c) renderStage();
}
function renderFrames() {
  const ordered = [...captures].sort((a, b) => a.order - b.order);
  $('caps').hidden = !ordered.length;
  $('caps-title').textContent = strings.capsTitle.replace('{{n}}', String(ordered.length));
  $('caps-help').textContent = strings.capsHelp;
  const focused = (document.activeElement as HTMLElement | null)?.dataset;
  $('caps-list').replaceChildren(
    ...ordered.map((c) => {
      const mode = c.frame?.mode ?? 'page';
      const crop = c.frame?.crop ?? { x: 0, y: 0, w: 1, h: 1 };
      const nature = frameNature(c);
      const n = c.order + 1;
      return h(
        'li',
        { class: 'rv-cap' },
        h('span', { class: 'rv-cap__n', 'aria-hidden': 'true' }, String(n)),
        h(
          'span',
          { class: 'rv-cap__thumb', style: `aspect-ratio:${c.width} / ${c.height}` },
          h('img', { src: urls.get(c.id) ?? '', alt: '' }),
          h('i', {
            style: `left:${crop.x * 100}%;top:${crop.y * 100}%;width:${crop.w * 100}%;height:${crop.h * 100}%`,
          }),
        ),
        h(
          'span',
          { class: 'rv-cap__text' },
          h('b', {}, c.label ? defaultHotspotTitle(c.label, 'fr') : thumbTitle(c)),
          // Capture guidée : prise après la dernière étape à remplir, elle s'ajoute à la fin
          ...(target?.fill && c.order >= target.fill.steps.length
            ? [h('span', { class: 'rv-cap__new' }, strings.newStep)]
            : []),
          h(
            'span',
            { class: `rv-cap__nature${nature.info ? ' is-info' : ''}` },
            ...(nature.info ? [icon(Info, 16)] : []),
            nature.text,
          ),
        ),
        h(
          'span',
          { class: 'rv-seg', role: 'radiogroup', 'aria-label': strings.frameOf.replace('{{n}}', String(n)) },
          ...FRAMES.map((f) => {
            // « Zone » n'a de sens que si une zone était tracée au moment du clic
            const off = f.mode === 'zone' && !c.zone;
            return h(
              'button',
              {
                type: 'button',
                role: 'radio',
                'aria-checked': String(mode === f.mode),
                'aria-label': f.label,
                'aria-disabled': off ? 'true' : undefined,
                title: off ? strings.fnNoZone : undefined,
                tabindex: mode === f.mode ? '0' : '-1',
                'data-cap': c.id,
                'data-frame': f.mode,
              },
              icon(f.icon, 16),
              h('span', {}, f.label),
            );
          }),
        ),
        // Capture guidée : chaque capture remplit l'étape de son rang, en retirer une décalerait les suivantes.
        // Seules les captures prises après la dernière étape à remplir (des étapes en plus) se retirent
        ...(guidedSlot(c) ? [] : [remover.button(c)]),
      );
    }),
  );
  // Le focus reste sur le segment qui vient d'être actionné
  if (focused?.cap)
    document.querySelector<HTMLElement>(`[data-cap="${focused.cap}"][aria-checked="true"]`)?.focus();
}
$('caps-list').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-frame]');
  if (!b || b.getAttribute('aria-disabled') === 'true') return;
  const c = captures.find((x) => x.id === b.dataset.cap);
  if (c) setFrame(c, b.dataset.frame as FrameMode);
});
$('caps-list').addEventListener('keydown', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-frame]');
  const d =
    e.key === 'ArrowRight' || e.key === 'ArrowDown'
      ? 1
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
        ? -1
        : 0;
  if (!b || !d) return;
  e.preventDefault();
  const all = [...b.parentElement!.querySelectorAll<HTMLElement>('[data-frame]:not([aria-disabled="true"])')];
  const next = all[(all.indexOf(b) + d + all.length) % all.length];
  const c = captures.find((x) => x.id === b.dataset.cap);
  if (c && next) {
    next.focus();
    setFrame(c, next.dataset.frame as FrameMode);
  }
});

function renderPanel() {
  const c = captures[current]!;
  const n = c.zones.length;
  $('panel-title').textContent =
    `${tr('captureN', { n: c.order + 1 })} · ${n ? tr('captureCount', { count: n }) : tr('captureNone')}`;
  $('zones').replaceChildren(
    ...c.zones.map((z) =>
      h(
        'li',
        { class: `rv-row${selected === z.id ? ' is-selected' : ''}`, 'data-z': z.id, 'data-type': z.type },
        h('span', { class: 'rv-chip' }, icon(ICON[z.type])),
        h(
          'span',
          { class: 'rv-row__text' },
          h('span', { class: 'rv-row__type' }, typeLabel(z.type)),
          z.excerpt ? h('code', { class: 'rv-row__excerpt' }, z.excerpt) : null,
          // 0.4.33 : zone agrandie, dite sous la détection ; réduite à la main, la phrase change
          z.grown
            ? h(
                'span',
                { class: 'rv-row__grown', id: `grown-${z.id}` },
                icon(Move, 14),
                h(
                  'span',
                  {},
                  reduced(z)
                    ? tr('zoneReduced')
                    : `${tr('zoneGrown')}${coversClicked(c, z) ? ` ${tr('zoneGrownTarget')}` : ''}`,
                ),
              )
            : null,
        ),
        // « Rétablir la zone agrandie » : seulement après une réduction à la main
        reduced(z)
          ? h(
              'button',
              {
                type: 'button',
                class: 'rv-row__restore',
                'data-restore': z.id,
                title: tr('zoneWiden'),
                'aria-label': tr('zoneWidenName', { type: typeLabel(z.type) }),
              },
              icon(RotateCcw, 16),
            )
          : null,
        h(
          'button',
          {
            type: 'button',
            role: 'switch',
            class: 'rv-switch',
            'aria-checked': String(z.blur),
            'aria-label': tr('toggle', { type: typeLabel(z.type) }),
            // Lecteur d'écran : la mention « Zone agrandie… » est lue avec la ligne de la détection
            'aria-describedby': z.grown ? `grown-${z.id}` : undefined,
            'data-toggle': z.id,
          },
          h('span', { class: 'rv-switch__knob' }),
        ),
      ),
    ),
  );
  const off = [...new Set(c.zones.filter((z) => !z.blur).map((z) => typeLabel(z.type)))];
  // FL-5 : phrase qui nomme les détections non floutées (« ne seront pas floutées », « pas » en gras)
  $('warning').hidden = off.length === 0;
  const list = new Intl.ListFormat(document.documentElement.lang, { type: 'conjunction' }).format(off);
  const [before, after] = (
    off.length
      ? tr('notBlurredWarning', { types: list, not: '{{not}}', count: c.zones.filter((z) => !z.blur).length })
      : ''
  ).split('{{not}}');
  $('warning').replaceChildren(before ?? '', ...(after !== undefined ? [h('b', {}, tr('not')), after] : []));
  $('uncheck-hint').hidden = c.zones.length === 0;
  ($('blur-all') as HTMLButtonElement).disabled = c.zones.every((z) => z.blur);
}

// ===== 0.4.33 : zone agrandie, réduite à la main (coins, Maj + flèches) et rétablie =====
/** La zone agrandie a-t-elle été réduite à la main ? */
const reduced = (z: PendingZone) => !!z.grown && !sameRect(z.rect, z.grown.wide);
/** La zone couvre-t-elle l'élément cliqué de l'étape ? */
const coversClicked = (c: PendingCapture, z: PendingZone) =>
  coversTarget(
    z.rect,
    c.element ? toRelRect(c.element, c.viewport) : null,
    c.viewport.width > 0 && c.viewport.height > 0
      ? { x: c.click.x / c.viewport.width, y: c.click.y / c.viewport.height }
      : null,
  );
/** Plus petite zone admise : 8 points de l'aperçu. */
const minZone = () => {
  const r = $('stage').getBoundingClientRect();
  return { w: 8 / Math.max(1, r.width), h: 8 / Math.max(1, r.height) };
};
/** « Rétablir la zone agrandie » : la zone retrouve sa taille d'origine. */
function restore(id: string) {
  const c = captures[current]!;
  const z = c.zones.find((x) => x.id === id);
  if (!z?.grown) return;
  z.rect = z.grown.wide;
  selected = id;
  save(c);
  render();
  ($('zones').querySelector(`[data-toggle="${id}"]`) as HTMLElement | null)?.focus();
}

function toggle(id: string) {
  const c = captures[current]!;
  const z = c.zones.find((x) => x.id === id);
  if (!z) return;
  z.blur = !z.blur; // un par un : jamais de décochage par lot (spec)
  selected = id;
  save(c);
  render();
  ($(`zones`).querySelector(`[data-toggle="${id}"]`) as HTMLElement | null)?.focus();
}

$('rail').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-i]');
  if (!b) return;
  current = Number(b.dataset.i);
  selected = null;
  render();
});
$('zones').addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-toggle]');
  if (t) return toggle(t.dataset.toggle!);
  const r = (e.target as HTMLElement).closest<HTMLElement>('[data-restore]');
  if (r) return restore(r.dataset.restore!);
  const row = (e.target as HTMLElement).closest<HTMLElement>('[data-z]');
  if (row) {
    selected = row.dataset.z!;
    render();
  }
});
$('zones').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const sw = [...$('zones').querySelectorAll<HTMLElement>('[data-toggle]')];
  const i = sw.indexOf(document.activeElement as HTMLElement);
  const next = sw[Math.min(sw.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
  if (next) {
    e.preventDefault();
    next.focus();
    selected = next.dataset.toggle!;
    $('stage')
      .querySelectorAll('.rv-zone')
      .forEach((el) => el.classList.toggle('is-selected', (el as HTMLElement).dataset.z === selected));
  }
});
$('blur-all').addEventListener('click', () => {
  const c = captures[current]!;
  c.zones.forEach((z) => (z.blur = true));
  save(c);
  render();
});

// Zone sur la capture : clic = basculer ; glisser sur l'image = ajouter une zone
let draw: { x0: number; y0: number; el: HTMLElement } | null = null;
const rel = (e: PointerEvent) => {
  const r = $('stage').getBoundingClientRect();
  return {
    x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
    y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
  };
};
$('stage').addEventListener('click', (e) => {
  const z = (e.target as HTMLElement).closest<HTMLElement>('[data-z]');
  if (z) toggle(z.dataset.z!);
});
// 0.4.33 : coin d'une zone agrandie tiré à la souris
let pull: { corner: Corner; zone: PendingZone } | null = null;
$('stage').addEventListener('pointerdown', (e) => {
  const handle = (e.target as HTMLElement).closest<HTMLElement>('[data-handle]');
  const zone = captures[current]!.zones.find((z) => z.id === selected && z.grown);
  if (handle && zone && e.button === 0) {
    pull = { corner: handle.dataset.handle as Corner, zone };
    $('stage').setPointerCapture(e.pointerId);
    e.preventDefault();
    return;
  }
  if ((e.target as HTMLElement).closest('[data-z]') || e.button !== 0) return;
  const p = rel(e);
  const el = h('div', { class: 'rv-draft' });
  $('stage').append(el);
  draw = { x0: p.x, y0: p.y, el };
  $('stage').setPointerCapture(e.pointerId);
});
$('stage').addEventListener('pointermove', (e) => {
  if (pull) {
    pull.zone.rect = dragCorner(pull.zone.rect, pull.corner, rel(e), minZone());
    renderStage();
    return;
  }
  if (!draw) return;
  const p = rel(e);
  Object.assign(draw.el.style, {
    left: `${Math.min(p.x, draw.x0) * 100}%`,
    top: `${Math.min(p.y, draw.y0) * 100}%`,
    width: `${Math.abs(p.x - draw.x0) * 100}%`,
    height: `${Math.abs(p.y - draw.y0) * 100}%`,
  });
});
$('stage').addEventListener('pointerup', (e) => {
  if (pull) {
    pull = null;
    save(captures[current]!);
    render();
    return;
  }
  if (!draw) return;
  const p = rel(e);
  const rect = {
    x: Math.min(p.x, draw.x0),
    y: Math.min(p.y, draw.y0),
    w: Math.abs(p.x - draw.x0),
    h: Math.abs(p.y - draw.y0),
  };
  draw.el.remove();
  draw = null;
  if (rect.w < 0.01 || rect.h < 0.01) return;
  const c = captures[current]!;
  const z: PendingZone = {
    id: crypto.randomUUID(),
    type: 'zone',
    rect,
    excerpt: '',
    blur: true,
    manual: true,
  };
  c.zones.push(z);
  selected = z.id;
  save(c);
  render();
});

// 0.4.33 : Maj + flèches sur une zone agrandie (4 points par bord, 16 avec Alt)
$('stage').addEventListener('keydown', (e) => {
  if (!e.shiftKey || !/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-z]')?.dataset.z;
  const c = captures[current]!;
  const z = c.zones.find((x) => x.id === id);
  if (!z?.grown) return;
  e.preventDefault();
  const r = $('stage').getBoundingClientRect();
  const px = e.altKey ? 16 : 4;
  z.rect = nudgeEdge(z.rect, e.key as ArrowKey, { x: px / r.width, y: px / r.height }, minZone());
  selected = z.id;
  save(c);
  render();
  ($('stage').querySelector(`[data-z="${z.id}"]`) as HTMLElement | null)?.focus();
});

$('cancel').addEventListener('click', () => {
  ($('confirm') as HTMLDialogElement).showModal();
});
$('confirm-no').addEventListener('click', () => ($('confirm') as HTMLDialogElement).close());
$('confirm-yes').addEventListener('click', async () => {
  await pending.clear();
  await browser.storage.local.remove('fd.review');
  window.close();
});

$('error-act').addEventListener('click', () => errorAct());

/**
 * Revue des parcours (PX-01) : pendant l'envoi, le bouton n'est pas désactivé (il pâlissait, sans rien dire) : il
 * est occupé (`aria-busy`), garde sa couleur, montre une roue et dit tout de suite « Préparation de l'envoi… ».
 */
function sendBusy(on: boolean, after: IconNode = Send) {
  const send = $('send');
  const mark = on
    ? h('span', { class: 'rv-send-spin', 'aria-hidden': 'true' }, icon(LoaderCircle))
    : icon(after);
  send.firstElementChild?.replaceWith(mark);
  if (on) {
    send.setAttribute('aria-busy', 'true');
    $('send-text').textContent = tr('preparing');
  } else send.removeAttribute('aria-busy');
}

/** Lot E (E13, E14) : jauge d'envoi sur le pied de page, message d'échec à gauche du bouton. */
const feedback = sendFeedback({
  bar: document.querySelector<HTMLElement>('.rv-foot')!,
  err: $('send-err'),
  send: $('send') as HTMLButtonElement,
  gaugeLabel: vs.gaugeLabel,
  actClass: 'btn btn-sm',
});
/**
 * E14 : largeur du bouton, celle de son texte le plus long (libellé du moment, préparation, « Envoi n sur n… »,
 * « Réessayer », « Envoyé ») : il ne change pas de taille du premier affichage au résultat.
 */
function sizeSend() {
  const send = $('send');
  const text = $('send-text');
  const now = text.textContent;
  const n = captures.length;
  send.style.removeProperty('--rv-send-w');
  let widest = 0;
  for (const t of [now, tr('preparing'), tr('sending', { done: n, total: n }), strings.sendRetry, vs.sent]) {
    text.textContent = t;
    widest = Math.max(widest, send.getBoundingClientRect().width);
  }
  text.textContent = now;
  // Par une variable : en fenêtre étroite, les deux boutons se partagent la ligne (envoi.css)
  send.style.setProperty('--rv-send-w', `${Math.ceil(widest)}px`);
}

$('send').addEventListener('click', async () => {
  if (!target || $('send').getAttribute('aria-disabled') === 'true') return;
  const send = $('send') as HTMLButtonElement;
  // PX-01 : un clic pendant l'envoi est ignoré
  if (send.getAttribute('aria-busy') === 'true') return;
  sendBusy(true);
  feedback.begin();
  sendingNow = true;
  // Un envoi validé par l'auteur garde « Annuler » inactif
  $('cancel').setAttribute('disabled', '');
  $('error').hidden = true;
  $('back').hidden = true;
  stopBack();
  remover.dismiss();
  // Pendant l'envoi, « Retirer » est inactif (la liste est redessinée)
  renderFrames();
  const ordered = [...captures].sort((a, b) => a.order - b.order);
  try {
    const created: string[] = [];
    // r013 : l'app qui montre la capture sait que l'envoi est en cours, coupé, ou fini
    await markSending();
    const demoId = await sendCaptures(
      ordered,
      { ...target, appendTo: target.addTo?.demoId ?? target.appendTo ?? null },
      (done) => {
        $('send-text').textContent = done ? tr('sending', { done, total: ordered.length }) : tr('preparing');
        feedback.progress(done, ordered.length);
      },
      created,
    );
    await markSent(demoId);
    await noteSent(demoId, target.title ?? '');
    await pending.clear();
    await browser.storage.local.remove('fd.review');
    // E14 : l'état d'envoi dure au moins 800 ms, puis « Envoyé » se lit avant l'ouverture de la démo
    await feedback.settle();
    sendBusy(false, Check);
    $('send-text').textContent = vs.sent;
    send.setAttribute('aria-disabled', 'true');
    await feedback.sent();
    // L'app lit l'état de l'extension (version, dernière capture, dernière démo)
    void supabase
      .rpc('extension_report', { p_version: browser.runtime.getManifest().version, p_demo: demoId })
      .then(
        () => undefined,
        () => undefined,
      );
    // L60 §3 : « ready » : l'éditeur dit « Démo prête : n étapes capturées » et marque les étapes « Nouvelle »
    const editor = `${APP_URL.replace(/\/$/, '')}/#/demos/${demoId}/edit${target.addTo || target.appendTo ? '' : `?ready=${ordered.length}`}`;
    if (target.addTo) {
      // EXT-02 §8.4 : l'extension rend la main à l'onglet de l'éditeur, qui insère les étapes
      const t = (await browser.storage.local.get(ADD_KEY))[ADD_KEY] as AddTarget | undefined;
      if (t && t.demoId === demoId) {
        await browser.storage.local.set({ [ADD_KEY]: { ...t, state: 'sent', stepIds: created } });
        const back =
          t.editorTabId !== null
            ? await browser.tabs.update(t.editorTabId, { active: true }).catch(() => null)
            : null;
        if (back) {
          if (back.windowId !== undefined)
            await browser.windows.update(back.windowId, { focused: true }).catch(() => undefined);
          const self = await browser.tabs.getCurrent();
          if (self?.id !== undefined) return void browser.tabs.remove(self.id);
        }
      }
    }
    // L60 §3 : l'éditeur s'ouvre dans l'onglet TutoClick déjà ouvert, sinon dans celui-ci
    const origin = new URL(APP_URL).origin;
    // Onglet de l'app : routes en #/ (une page capturée du même hôte n'est pas l'app)
    const app = (await browser.tabs.query({}).catch(() => [])).find((t) => t.url?.startsWith(`${origin}/#/`));
    const self = await browser.tabs.getCurrent();
    if (app?.id !== undefined && app.id !== self?.id) {
      await browser.tabs.update(app.id, { url: editor, active: true }).catch(() => undefined);
      if (app.windowId !== undefined)
        await browser.windows.update(app.windowId, { focused: true }).catch(() => undefined);
      if (self?.id !== undefined) return void browser.tabs.remove(self.id);
    }
    await showSelf();
    location.href = editor;
  } catch (err) {
    // E14 : même après un échec immédiat, l'état d'envoi s'est vu (800 ms au moins)
    await feedback.settle();
    sendingNow = false;
    sendBusy(false);
    feedback.failed();
    // Étapes déjà arrivées dans la démo : elles ne se retirent plus de cet écran
    sentIds = new Set((await loadPlan(captures.map((c) => c.id)))?.done ?? []);
    renderFrames();
    await markStopped();
    await showSelf();
    // §8.5 : démo supprimée ou droits retirés entre-temps : message clair, les captures restent ici
    // Sinon, l'erreur du serveur est dite en français (D5), jamais affichée telle quelle
    // EXT-043-05 : sans réseau, on dit que les captures sont gardées
    const offline = navigator.onLine === false;
    const kind = offline ? null : refusalKind(err);
    // D3 : droits retirés sur l'espace d'une nouvelle démo pas encore créée : elle peut aller dans un autre
    const movable =
      kind === 'forbidden' && !target.addTo && !target.appendTo && !target.fill && (await canMove('clicks'));
    const others = movable ? await otherSpaces(target.workspaceId) : [];
    // D4, refus en cours d'envoi : ce qui est déjà dans la démo, ce qui reste ici, et « Ouvrir la démo »
    const partial = kind === 'planSteps' && sentIds.size > 0;
    // D5 : l'étape trop lourde est nommée ; un bouton y mène, et le bandeau part quand elle est retirée
    const heavyCap = (step: number) => captures.find((c) => c.order === step - 1);
    const raw = offline ? null : tooBigStep(err);
    const fixed = !!raw && !!heavyCap(raw.step) && guidedSlot(heavyCap(raw.step)!);
    const heavy = raw && fixed ? tooBigStep(err, true) : raw;
    tooBigId = heavy && !fixed ? (heavyCap(heavy.step)?.id ?? null) : null;
    const refused = partial
      ? limitReached(sentIds.size, captures.length)
      : heavy
        ? heavy.text
        : kind
          ? refusalText(kind, await spaceName(target.workspaceId), !others.length)
          : null;
    const said = offline
      ? { title: undefined, text: strings.sendOffline }
      : errorText((err as Error).message ?? String(err), 'send');
    // Ajout à une démo : « cette démo n'existe plus » seulement si la base le dit (droits, démo absente).
    // Une coupure de réseau n'en est pas une : « Envoyer » reprendra, on ne pousse pas à annuler l'ajout.
    // Refus que réessayer ne règle pas (session, droits, limite, poids) : sa cause, les captures restent.
    const gone = kind !== 'session' && demoGone(err);
    const addGone = !!target.addTo && gone;
    const destGone = !!(target.appendTo || target.fill) && !offline && gone;
    $('error-text').textContent = addGone
      ? strings.addGone
      : destGone
        ? strings.destGone
        : (refused ?? [said.title, said.text].filter(Boolean).join('. '));
    // E13 : le message d'un envoi échoué s'affiche dans le pied de page, à gauche du bouton (fin de ce bloc). Le
    // bandeau du haut ne reste que pour le choix d'un autre espace
    $('error').hidden = !others.length;
    send.disabled = false;
    $('cancel').removeAttribute('disabled');
    // D6 : panne du serveur, réessayer peut marcher : le bouton le dit. Sinon il garde son libellé
    const retry = !offline && !kind && !gone;
    $('send-text').textContent = retry ? strings.sendRetry : sendLabel(ordered.length);
    if (retry) sendBusy(false, RotateCcw);
    // D2 : session expirée. « Se reconnecter » ouvre la connexion ; au retour, l'écran propose de reprendre
    const act = $('error-act');
    act.hidden = kind !== 'session' && !others.length && !partial;
    if (heavy && tooBigId) {
      const id = tooBigId;
      // EC-03 : l'envoi échouerait de nouveau sur cette étape ; inactif, avec la raison, tant qu'elle est là
      send.disabled = true;
      act.hidden = false;
      act.textContent = strings.sendGoToStep.replace('{n}', String(heavy.step));
      errorAct = () => {
        const b = document.querySelector<HTMLElement>(`#caps-list [data-remove="${id}"]`);
        b?.closest('li')?.scrollIntoView({ block: 'center' });
        b?.focus();
      };
    }
    // X3-01 : limite d'étapes, rien n'est parti. Un nouvel essai échouerait pareil : l'envoi attend qu'une étape soit
    // retirée, et le bouton mène à la liste des captures
    planBlocked = kind === 'planSteps' && !partial && captures.length > 1 ? captures.length : null;
    if (planBlocked !== null) {
      send.disabled = true;
      act.hidden = false;
      act.textContent = strings.sendRemoveSteps;
      errorAct = () => {
        const b = document.querySelector<HTMLElement>('#caps-list [data-remove]');
        $('caps').scrollIntoView({ block: 'start' });
        b?.focus();
      };
    }
    if (partial) {
      const demoId = (await loadPlan(captures.map((c) => c.id)))?.demoId;
      act.hidden = !demoId;
      act.textContent = strings.limitOpenDemo;
      errorAct = () =>
        void browser.tabs.create({ url: `${APP_URL.replace(/\/$/, '')}/#/demos/${demoId}/edit` });
    }
    stopBack();
    if (kind === 'session') {
      act.textContent = strings.sendReconnect;
      errorAct = () => void openReconnect();
      // EC-01 : l'envoi échouerait à coup sûr ; inactif, avec la raison, jusqu'au retour de la connexion
      send.disabled = true;
      stopBack = watchReconnect(() => {
        $('error').hidden = true;
        feedback.error(null);
        $('back').textContent = strings.sendReconnected;
        $('back').hidden = false;
        $('send-text').textContent = strings.sendResume;
        send.disabled = false;
      });
    }
    // D3 : « Envoyer » attend le choix d'un autre espace ; la raison est le texte du bandeau
    if (others.length) {
      act.textContent = strings.sendPickSpace;
      send.disabled = true;
      errorAct = () =>
        openSpacePicker(act, others, (space) => {
          void moveCapture('clicks', space.id).then(() => {
            if (!target) return;
            target.workspaceId = space.id;
            target.folderId = null;
            movedTo = space.name;
            void loadLimit().then(syncLimit);
            $('error').hidden = true;
            feedback.error(null);
            $('back').textContent = strings.sendMoved.replace('{space}', space.name);
            $('back').hidden = false;
            send.disabled = false;
            $('send-text').textContent = sendLabel(captures.length);
          });
        });
    }
    // E13 : où le message se lit. Autre espace : le choix reste en haut, le pied de page y mène. Sinon, le message
    // et son action sont à gauche du bouton
    if (others.length)
      feedback.error(vs.pickSpaceBar, {
        label: vs.pickSpaceSee,
        run: () => {
          $('error').scrollIntoView({ block: 'center' });
          act.focus();
        },
      });
    else
      feedback.error(
        $('error-text').textContent ?? '',
        act.hidden ? undefined : { label: act.textContent ?? '', run: () => errorAct() },
      );
  }
});

void boot();
