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
  Phone,
  TriangleAlert,
  ScanSearch,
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
import { strings } from '@/lib/i18n';
import { demoGone, errorText, refusalKind, refusalText, tooBigStep } from '@/lib/errorText';
import { canMove, moveCapture, openReconnect, spaceName, watchReconnect } from '@/lib/sendRecover';
import { openSpacePicker, otherSpaces } from '@/lib/spacePicker';
import { createRemover } from './retirer';
import { limitLeft, limitReached, limitText, stepLimit, stepsInDemo, stepsOver } from '@/lib/stepLimit';
import { loadPlan } from '@/lib/sendPlan';
import { defaultHotspotTitle } from '@/lib/geometry';
import { frameFor, type FrameMode } from '@/lib/frame';
import { ADD_KEY, type AddTarget } from '@/lib/external';
import { supabase } from '@/lib/supabase';
import { followAppearance } from '@/lib/appearance';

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
  (n === 1 ? one : other).replace('{{count}}', String(n));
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
  $('blur-all-text').textContent = tr('blurAll');
  $('add-hint').textContent = tr('addZone');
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
    $('send').setAttribute('disabled', '');
    return;
  }
  const total = captures.reduce((n, c) => n + detected(c).length, 0);
  // D4 : la limite d'étapes est lue avant tout envoi (un envoi automatique ne part pas au-delà)
  await loadLimit();
  render();
  // L60 §3 : sans donnée repérée, pas d'écran de vérification : l'envoi part tout de suite, la barre de
  // l'onglet capturé montre l'avancement (cet onglet reste en arrière-plan)
  const auto = (await browser.storage.local.get('fd.autoSend'))['fd.autoSend'] as
    { tabId: number; at: number } | undefined;
  await browser.storage.local.remove('fd.autoSend');
  if (!total && auto && Date.now() - auto.at < 60_000 && !target.addTo && !overLimit) {
    autoTab = auto.tabId;
    // A4 : l'envoi part sans validation. Les phrases « rien n'a encore quitté votre navigateur » et « aucune
    // image n'est envoyée avant votre validation » seraient fausses : une seule phrase les remplace
    autoSending = true;
    lockTools();
    $('subtitle').textContent = tr('subtitleAuto', { demo: target.title ?? '', count: captures.length });
    $('summary').className = 'rv-alert rv-alert--info';
    $('summary').replaceChildren(h('p', {}, tr('autoSending')));
    $('privacy').closest('p')!.hidden = true;
    ($('send') as HTMLButtonElement).click();
    // Le bouton dit tout de suite que l'envoi est en cours, avant la première étape arrivée
    $('send-text').textContent = tr('sending', { done: 0, total: captures.length });
  }
}
/** L60 §3 : onglet capturé dont la barre montre l'envoi (envoi sans vérification). */
let autoTab: number | null = null;
/** A4 : l'envoi automatique a commencé, le bandeau le dit et ne revient pas à « Relisez vos captures ». */
let autoSending = false;
/**
 * A4-b : dès que l'envoi automatique démarre, les outils de la capture (flouter, tracer une zone, cadre) sont
 * inactifs : une modification faite ici ne partirait pas avec l'envoi. Ils le restent ensuite sur cet écran.
 */
let locked = false;
/** Rien n'est parti (erreur dès la première image) : outils et mentions d'avant l'envoi automatique. */
function unlockTools() {
  locked = false;
  autoSending = false;
  $('main').classList.remove('rv-locked');
  for (const el of document.querySelectorAll<HTMLElement>(
    '#blur-all, #caps-list [data-frame], #zones [data-toggle]',
  ))
    el.removeAttribute('aria-disabled');
  $('add-hint').textContent = tr('addZone');
  $('privacy').closest('p')!.hidden = false;
  if (target)
    $('subtitle').textContent = tr('subtitle', { demo: target.title ?? '', count: captures.length });
  const text = $('send-text').textContent;
  const banner = [...$('summary').childNodes];
  render();
  // Le bandeau et le bouton gardent ce qu'ils viennent de dire (l'arrêt, « Réessayer »)
  $('summary').replaceChildren(...banner);
  $('send-text').textContent = text;
}
/** A4-b : envoi en cours, et arrêt demandé par l'auteur (« Arrêter l'envoi »). */
let sendingNow = false;
/** D2 : arrête l'attente du retour de la personne, après « Se reconnecter ». */
let stopBack: () => void = () => undefined;
/** Action du bouton du bandeau d'erreur : « Se reconnecter » (D2) ou « Choisir un autre espace » (D3). */
let errorAct: () => void = () => undefined;
/** D3 : nom de l'espace choisi après un refus ; le bouton d'envoi le dit. */
let movedTo: string | null = null;
/** D5 : capture refusée pour son poids au dernier envoi ; le bandeau disparaît quand elle est retirée. */
let tooBigId: string | null = null;
let stopAsked = false;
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
    if (tooBigId && !captures.some((c) => c.id === tooBigId)) {
      tooBigId = null;
      $('error').hidden = true;
      const send = $('send') as HTMLButtonElement;
      send.disabled = false;
      send.removeAttribute('aria-describedby');
    }
    current = Math.max(
      0,
      captures.findIndex((c) => c.id === shown),
    );
    selected = null;
    for (const c of captures) if (!urls.has(c.id)) urls.set(c.id, URL.createObjectURL(c.image));
    render();
  },
  blocked: (c) =>
    sendingNow || locked ? strings.capBusyReason : sentIds.has(c.id) ? strings.capSentReason : null,
  toast: $('rm-toast'),
  rows: $('caps-list'),
});
function lockTools() {
  locked = true;
  $('main').classList.add('rv-locked');
  $('add-hint').textContent = tr('sendLocked');
  for (const el of document.querySelectorAll<HTMLElement>(
    '#blur-all, #caps-list [data-frame], #zones [data-toggle]',
  ))
    el.setAttribute('aria-disabled', 'true');
}
const toBar = (m: { type: 'fd:send-progress'; done: number; total: number } | { type: 'fd:send-done' }) =>
  autoTab === null
    ? undefined
    : void browser.runtime.sendMessage({ ...m, tabId: autoTab }).catch(() => undefined);
/** Montre cet onglet (envoi en arrière-plan : erreur à lire, ou rien d'autre où aller). */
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
  if (state === summaryState || autoSending) return;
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

function render() {
  renderSummary();
  renderRail();
  renderStage();
  renderPanel();
  renderFrames();
  // Pendant un envoi, le bouton garde son avancement ; outils inactifs après un envoi automatique (A4-b)
  if (!sendingNow) $('send-text').textContent = sendLabel(captures.length);
  if (locked) lockTools();
  syncLimit();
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
          },
          h('img', { src: urls.get(c.id) ?? '', alt: '' }),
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
  stage.replaceChildren(img, ...kept, ...zones);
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
        ),
        h(
          'button',
          {
            type: 'button',
            role: 'switch',
            class: 'rv-switch',
            'aria-checked': String(z.blur),
            'aria-label': tr('toggle', { type: typeLabel(z.type) }),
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
  ($('blur-all') as HTMLButtonElement).disabled = c.zones.every((z) => z.blur);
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
  if (t && locked) return;
  if (t) return toggle(t.dataset.toggle!);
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
  if (locked) return;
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
  if (locked) return;
  const z = (e.target as HTMLElement).closest<HTMLElement>('[data-z]');
  if (z) toggle(z.dataset.z!);
});
$('stage').addEventListener('pointerdown', (e) => {
  if (locked) return;
  if ((e.target as HTMLElement).closest('[data-z]') || e.button !== 0) return;
  const p = rel(e);
  const el = h('div', { class: 'rv-draft' });
  $('stage').append(el);
  draw = { x0: p.x, y0: p.y, el };
  $('stage').setPointerCapture(e.pointerId);
});
$('stage').addEventListener('pointermove', (e) => {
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

$('cancel').addEventListener('click', () => {
  // A4-b : pendant l'envoi automatique, ce bouton arrête l'envoi (à la fin de l'image en cours)
  if (sendingNow && autoSending) {
    stopAsked = true;
    return $('cancel').setAttribute('disabled', '');
  }
  ($('confirm') as HTMLDialogElement).showModal();
});
$('confirm-no').addEventListener('click', () => ($('confirm') as HTMLDialogElement).close());
$('confirm-yes').addEventListener('click', async () => {
  await pending.clear();
  await browser.storage.local.remove('fd.review');
  window.close();
});

$('error-act').addEventListener('click', () => errorAct());

$('send').addEventListener('click', async () => {
  if (!target) return;
  const send = $('send') as HTMLButtonElement;
  send.disabled = true;
  sendingNow = true;
  stopAsked = false;
  // A4-b : l'envoi automatique peut être arrêté ; un envoi validé par l'auteur garde « Annuler » inactif
  if (autoSending) {
    $('cancel').textContent = tr('stopSend');
    $('cancel').removeAttribute('disabled');
  } else $('cancel').setAttribute('disabled', '');
  $('error').hidden = true;
  $('back').hidden = true;
  stopBack();
  remover.dismiss();
  // Pendant l'envoi, « Retirer » est inactif (la liste est redessinée : les outils verrouillés le restent)
  renderFrames();
  if (locked) lockTools();
  const ordered = [...captures].sort((a, b) => a.order - b.order);
  // A4 : nouvel essai d'un envoi automatique arrêté : le bandeau redit que l'envoi est en cours
  if (autoSending) $('summary').replaceChildren(h('p', {}, tr('autoSending')));
  let arrived = 0;
  try {
    const created: string[] = [];
    // r013 : l'app qui montre la capture sait que l'envoi est en cours, coupé, ou fini
    await markSending();
    const demoId = await sendCaptures(
      ordered,
      { ...target, appendTo: target.addTo?.demoId ?? target.appendTo ?? null },
      (done) => {
        arrived = done;
        // A4-b : arrêt demandé : l'image en cours est arrivée, on s'arrête là (l'envoi reprendra d'ici)
        if (stopAsked && done < ordered.length) throw new Error('STOPPED');
        $('send-text').textContent = tr('sending', { done, total: ordered.length });
        toBar({ type: 'fd:send-progress', done, total: ordered.length });
      },
      created,
    );
    await markSent(demoId);
    await noteSent(demoId, target.title ?? '');
    await pending.clear();
    await browser.storage.local.remove('fd.review');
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
    toBar({ type: 'fd:send-done' });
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
    sendingNow = false;
    const byAuthor = (err as Error)?.message === 'STOPPED';
    // Étapes déjà arrivées dans la démo : elles ne se retirent plus de cet écran
    sentIds = new Set((await loadPlan(captures.map((c) => c.id)))?.done ?? []);
    renderFrames();
    if (locked) lockTools();
    await markStopped();
    toBar({ type: 'fd:send-done' });
    await showSelf();
    $('cancel').textContent = tr('cancel');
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
    // Le bandeau ne s'affiche qu'avec son texte (une alerte vide serait annoncée telle quelle)
    $('error').hidden = byAuthor;
    send.disabled = false;
    $('cancel').removeAttribute('disabled');
    // D6 : panne du serveur, réessayer peut marcher : le bouton le dit. Sinon il garde son libellé
    const retry = !offline && !kind && !gone;
    $('send-text').textContent = retry ? strings.sendRetry : sendLabel(ordered.length);
    // D2 : session expirée. « Se reconnecter » ouvre la connexion ; au retour, l'écran propose de reprendre
    const act = $('error-act');
    act.hidden = kind !== 'session' && !others.length && !partial;
    if (heavy && tooBigId) {
      const id = tooBigId;
      // EC-03 : l'envoi échouerait de nouveau sur cette étape ; inactif, avec la raison, tant qu'elle est là
      send.disabled = true;
      send.setAttribute('aria-describedby', 'error-text');
      act.hidden = false;
      act.textContent = strings.sendGoToStep.replace('{n}', String(heavy.step));
      errorAct = () => {
        const b = document.querySelector<HTMLElement>(`#caps-list [data-remove="${id}"]`);
        b?.closest('li')?.scrollIntoView({ block: 'center' });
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
      send.setAttribute('aria-describedby', 'error-text');
      stopBack = watchReconnect(() => {
        $('error').hidden = true;
        $('back').textContent = strings.sendReconnected;
        $('back').hidden = false;
        $('send-text').textContent = strings.sendResume;
        send.removeAttribute('aria-describedby');
        send.disabled = false;
      });
    }
    // D3 : « Envoyer » attend le choix d'un autre espace ; la raison est le texte du bandeau
    if (others.length) {
      act.textContent = strings.sendPickSpace;
      send.disabled = true;
      send.setAttribute('aria-describedby', 'error-text');
      errorAct = () =>
        openSpacePicker(act, others, (space) => {
          void moveCapture('clicks', space.id).then(() => {
            if (!target) return;
            target.workspaceId = space.id;
            target.folderId = null;
            movedTo = space.name;
            void loadLimit().then(syncLimit);
            $('error').hidden = true;
            $('back').textContent = strings.sendMoved.replace('{space}', space.name);
            $('back').hidden = false;
            send.disabled = false;
            send.removeAttribute('aria-describedby');
            $('send-text').textContent = sendLabel(captures.length);
          });
        });
    }
    // A4 : l'envoi automatique s'est arrêté. « L'envoi a commencé » serait faux à son tour : le bandeau dit où il
    // s'est arrêté, l'erreur suit, et le bouton propose de réessayer
    if (autoSending) {
      $('summary').replaceChildren(
        h(
          'p',
          {},
          byAuthor
            ? arrived > 0
              ? tr('stoppedByYouAfter', { count: arrived, total: ordered.length })
              : tr('stoppedByYou')
            : arrived > 0
              ? tr('autoStoppedAfter', { count: arrived, total: ordered.length })
              : tr('autoStopped'),
        ),
      );
      // « Réessayer » après une erreur, « Reprendre l'envoi » après un arrêt voulu
      // Un refus que réessayer ne règle pas garde le libellé du bouton (D2 à D5)
      if (byAuthor || !kind) $('send-text').textContent = tr(byAuthor ? 'resumeSend' : 'autoRetry');
      // Rien n'est parti : l'écran revient à son état normal (outils actifs, mentions d'avant l'envoi). Dès qu'une
      // image est partie, les outils restent inactifs
      if (arrived === 0) unlockTools();
    }
  }
});

void boot();
