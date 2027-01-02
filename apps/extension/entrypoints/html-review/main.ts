import { ownsCaptures } from '@/lib/unsent';
import { markSending, markSent, markStopped } from '@/lib/liveFlow';
import { noteSent } from '@/lib/lastSent';
import '@flowdsiml/ui/tokens.css';
import '@/lib/fonts.css';
import '@flowdsiml/ui/modal.css';
import './style.css';
import { browser } from 'wxt/browser';
import { strings, tr } from '@/lib/i18n';
import { refusalKind, refusalText, sendFailure } from '@/lib/errorText';
import { canMove, moveCapture, openReconnect, spaceName, watchReconnect } from '@/lib/sendRecover';
import { openSpacePicker, otherSpaces, type OtherSpace } from '@/lib/spacePicker';
import { htmlCaptureSetting } from '@/lib/popupData';
import { loadHtmlPlan } from '@/lib/sendPlan';
import { sendFeedback } from '@/lib/sendFeedback';
import { limitLeft, limitReached, limitText, stepLimit, stepsInDemo, stepsOver } from '@/lib/stepLimit';
import { normUrl, reasonsOf, siteSummary } from '@/lib/linkedPages';
import type { Series } from '@/lib/linkedSeries';
import { ADD_KEY, type AddTarget } from '@/lib/external';
import {
  Box,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  ChevronUp,
  CircleQuestionMark,
  Code,
  ExternalLink,
  EyeOff,
  FileX,
  Shield,
  Table,
  Files,
  ImageOff,
  Info,
  LoaderCircle,
  PanelTop,
  Search,
  Repeat2,
  Route,
  Server,
  TextCursorInput,
  Trash2,
  TriangleAlert,
  UserRound,
  X,
  type IconNode,
} from 'lucide';
import { h, icon } from '@/lib/dom';
import {
  HTML_MAX_BYTES,
  HTML_REVIEW_GROUPS,
  type HtmlRemovedItem,
  type HtmlReviewGroup,
  intlLocale,
  liveHolds,
  stillHidden,
  htmlCaptureVerdict,
  parseHtmlCapture,
} from '@flowdsiml/core';
import { APP_URL } from '@/lib/config';
import { htmlStore, type PendingHtmlPage } from '@/lib/htmlStore';
import { restorePii } from '@/lib/htmlKeep';
import { applyWidgets } from '@/lib/htmlWidgets';
import { sendHtml, type HtmlDemoKind, type SendPage } from '@/lib/htmlUpload';
import { keptValues, pairsOf, readableText, redactLive } from '@/lib/liveCapture';
import { blurredImage, maskedValues } from '@/lib/liveMasked';
import { columnGroups, hasHeader } from '@/lib/piiColumns';
import { fixedFrame } from '@/lib/liveFrames';
import { rs } from '@/lib/reviewStrings';
import { supabase } from '@/lib/supabase';
import { fmt, plural, vs } from '@/lib/verifyStrings';
import { followAppearance } from '@/lib/appearance';
import { isOne } from '@/lib/plural';
import { shortDate } from '@/lib/dates';

// L64 §4 : apparence choisie dans les réglages (Système, Clair, Sombre)
followAppearance();

/**
 * EXT-02 §2 : « Vérifier avant l'envoi ». Titre et type, bilan, pages copiées, puis six groupes de ce
 * qui n'a pas été copié ou a été protégé. Une donnée remplacée ou un lien externe peut être gardé ;
 * rien d'autre. Rien ne quitte le navigateur avant « Envoyer ».
 */
const s = vs;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
// Dates et nombres : anglais britannique ou français (intlLocale)
const lang = intlLocale(document.documentElement.lang);
const PAGE_SIZE = 20;
/**
 * Groupes de l'écran. Décision du chef (suivi UX du lot B) : les éléments ajoutés par un script d'un
 * autre site forment un groupe à part, sous « Scripts de la page », pour que les chiffres concordent avec
 * la tuile. Dans les données, ils restent du groupe pageScripts (raison widgetThirdParty).
 */
type ReviewGroup = HtmlReviewGroup | 'widgets';
/** Page vivante : réponses du site (D16 : plus de groupe Scripts). */
type GroupKey = 'pages' | 'responses' | ReviewGroup;
const REVIEW_GROUPS: ReviewGroup[] = [
  'pageScripts',
  'widgets',
  ...HTML_REVIEW_GROUPS.filter((g) => g !== 'pageScripts'),
];
const groupOf = (it: HtmlRemovedItem): ReviewGroup =>
  it.reason === 'widgetThirdParty' ? 'widgets' : it.group;

// Sous 0,1 Mo, le poids est donné en Ko (« 12 Ko » plutôt que « 0,0 Mo »)
const size = (bytes: number) =>
  bytes < 104858
    ? fmt(s.sizeKb, { n: Math.max(1, Math.round(bytes / 1024)).toLocaleString(lang) })
    : fmt(s.size, {
        n: (bytes / 1024 / 1024).toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
      });
const MAX = fmt(s.size, { n: (HTML_MAX_BYTES / 1024 / 1024).toLocaleString(lang) });
const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
};
const addressOf = (url: string) => {
  try {
    const u = new URL(url);
    return (u.host + u.pathname).replace(/\/$/, '') + (u.hash.startsWith('#/') ? u.hash : '');
  } catch {
    return url;
  }
};

// ---------- État ----------
let pages: PendingHtmlPage[] = [];
/** Pages retirées de la démo (par leur ordre de capture). */
const gone = new Set<number>();
/** Éléments gardés : « ordre de la page : identifiant ». */
const kept = new Set<string>();
const active = () => pages.filter((p) => !gone.has(p.order));
const pageNo = (p: PendingHtmlPage) => pages.indexOf(p) + 1;
const pageTitle = (p: PendingHtmlPage) => p.title || addressOf(p.url);
const keyOf = (p: PendingHtmlPage, it: HtmlRemovedItem) => `${p.order}:${it.id}`;

interface Row {
  key: string;
  icon: IconNode;
  thumb?: PendingHtmlPage;
  name: string;
  mono: boolean;
  source: string;
  status: string;
  /** plain : neutre ; done : neutre avec une coche ; kept : choix de l'auteur (orange) ; warn : alerte */
  tone: 'plain' | 'done' | 'kept' | 'warn';
  why: string;
  action?: { label: string; aria: string; run: () => void };
  /** Seconde action, affichée avant la première (colonne en partie gardée : « Tout retirer », « Tout garder »). */
  before?: { label: string; aria: string; run: () => void };
  /** Ligne d'une colonne de tableau : ses valeurs une à une, dépliées par « Voir les n valeurs ». */
  sub?: { see: string; hide: string; found: (k: number) => string; rows: Row[] };
}

const GROUP_ICON: Record<GroupKey, IconNode> = {
  pages: Files,
  responses: Repeat2,
  pageScripts: Code,
  widgets: PanelTop,
  trackingScripts: ChartNoAxesColumn,
  frames: PanelTop,
  forms: TextCursorInput,
  pii: EyeOff,
  externalLinks: ExternalLink,
};

/** Un lien externe ne peut être gardé que s'il est en https et retrouvable dans la page. */
const linkKeepable = (it: HtmlRemovedItem) => !!it.sel && /^https:\/\/[^\s"'<>]+$/.test(it.href ?? '');

function itemName(it: HtmlRemovedItem): { name: string; mono: boolean } {
  if (it.group === 'pii') {
    const type = it.piiType ? rs.types[it.piiType] : s.fallback.pii;
    return { name: it.name ? `${type} · «\u00a0${it.name}\u00a0»` : type, mono: false };
  }
  // Lot B : élément ajouté par un script tiers, nommé par son texte (« Discuter avec nous »)
  if (it.reason === 'widgetThirdParty') return { name: it.name || s.fallback.widget, mono: false };
  if (it.group === 'pageScripts' || it.group === 'trackingScripts')
    return it.name
      ? { name: it.name, mono: true }
      : { name: it.reason === 'scriptInline' ? s.fallback.scriptInline : s.fallback.script, mono: false };
  if (it.group === 'frames')
    return {
      name:
        it.name ||
        (it.reason === 'frameVideo'
          ? s.fallback.frameVideo
          : it.reason === 'frameMap'
            ? s.fallback.frameMap
            : s.fallback.frame),
      mono: false,
    };
  return { name: it.name || (it.group === 'forms' ? s.fallback.form : s.fallback.link), mono: false };
}

function itemRow(p: PendingHtmlPage, it: HtmlRemovedItem): Row {
  const key = keyOf(p, it);
  const isKept = kept.has(key);
  const { name, mono } = itemName(it);
  const many = pages.length > 1;
  const origin = fmt(s.pageN, { n: pageNo(p), title: pageTitle(p) });
  // Un lien externe montre son hôte complet (« legal.example.com »), les autres leur site d'origine
  const from = (it.group === 'externalLinks' && hostOf(it.href ?? '')) || it.source;
  const source = from ? (many ? `${from} · ${origin}` : from) : many ? origin : s.inPage;
  const live = liveOn() && !!p.live;
  const canKeep =
    it.group === 'pii'
      ? !!p.piiOriginals?.[it.id]
      : it.reason === 'widgetThirdParty' || (it.group === 'externalLinks' && linkKeepable(it));
  const status = isKept
    ? s.status.kept
    : it.group === 'pii'
      ? s.status.replaced
      : it.group === 'frames'
        ? live
          ? s.live.frameStatus
          : s.status.removed
        : it.group === 'forms' && live
          ? s.live.simulated
          : it.group === 'externalLinks' || it.group === 'forms'
            ? s.status.disabled
            : s.status.notCopied;
  const why =
    it.group === 'pii'
      ? isKept
        ? s.reasonWhy.piiKept
        : s.reasonWhy.pii
      : it.group === 'externalLinks'
        ? isKept
          ? s.reasonWhy.linkKept
          : canKeep
            ? s.reasonWhy.linkExternal
            : s.reasonWhy.linkLocked
        : it.group === 'forms' && live
          ? s.live.whyForms
          : it.group === 'frames' && live
            ? s.live.whyFrames
            : s.reasonWhy[it.reason as keyof typeof s.reasonWhy];
  const row: Row = {
    key,
    // Suivi UX du lot B : un élément ajouté par un script n'est pas un script, il a l'icône d'un panneau
    icon: it.group === 'pii' ? UserRound : it.reason === 'widgetThirdParty' ? PanelTop : GROUP_ICON[it.group],
    name,
    mono,
    // Sandbox vivant : une donnée lue dans les réponses du site le dit
    source: live && it.group === 'pii' && inResponses(p, it) ? `${s.live.inResponses} · ${source}` : source,
    status,
    tone: isKept ? 'kept' : 'plain',
    why,
  };
  if (isKept)
    row.action = {
      label: s.remove,
      aria: fmt(s.removeOf, { name }),
      run: () => {
        kept.delete(key);
        refresh(groupOf(it), key);
      },
    };
  else if (canKeep)
    row.action = {
      label: s.keep,
      aria: fmt(s.keepOf, { name }),
      run: () => {
        const keep = () => {
          kept.add(key);
          refresh(groupOf(it), key);
        };
        if (it.group !== 'externalLinks') return keep();
        void ask(
          s.keepLinkTitle,
          fmt(s.keepLinkBody, { label: name, host: hostOf(it.href ?? '') || it.source }),
          s.keepLinkOk,
          false,
          ExternalLink,
        ).then((yes) => yes && keep());
      },
    };
  return row;
}

/**
 * 0.4.30 (spec bulle-a-placer-0430 §2) : en démo guidée, la bulle de cette étape partira sans position (ce qui a été
 * cliqué était caché sur la page copiée). Un Sandbox n'a pas de bulle.
 */
const toPlace = (p: PendingHtmlPage) => kind === 'guided' && !p.tooBig && !!p.clickSel && !!p.clickAnchor;
function renderAnchorNote() {
  const n = active().filter(toPlace).length;
  const note = $('anchor-note');
  note.hidden = !n;
  if (n) note.replaceChildren(icon(Info), plural(s.anchorNote_one, s.anchorNote_other, n));
}

function pageRow(p: PendingHtmlPage): Row {
  const title = pageTitle(p);
  return {
    key: `page:${p.order}`,
    icon: Files,
    thumb: p,
    name: fmt(s.pageN, { n: pageNo(p), title }),
    mono: false,
    source: `${addressOf(p.url)} · ${size(p.bytes)}`,
    // Une page manque juste avant celle-ci (quittée avant la fin de sa copie) : dit ici, sans rien bloquer
    status: p.tooBig
      ? s.status.heavy
      : p.skippedBefore
        ? s.status.missingBefore
        : toPlace(p)
          ? s.status.anchor
          : s.status.ready,
    tone: p.tooBig || p.skippedBefore ? 'warn' : 'plain',
    why:
      !p.tooBig && p.skippedBefore
        ? `${s.pageWhyMissingBefore} ${fmt(s.pageMissingAddress, { address: p.skippedBefore })}`
        : fmt(p.tooBig ? s.pageWhyHeavy : s.pageWhyReady, { title, size: size(p.bytes), max: MAX }),
    action: {
      label: s.remove,
      aria: fmt(s.removeOf, { name: title }),
      run: () => removePage(p),
    },
  };
}

// ---------- Page vivante (D16 : toute capture HTML) ----------
const livePages = () => active().filter((p) => !p.tooBig && p.live);
/** D16 : démo guidée comme Sandbox ; tous les scripts sont rejoués, sans choix. */
const liveOn = () => livePages().length > 0;
const liveScriptsCount = () => livePages().reduce((n, p) => n + p.live!.scripts.length, 0);
/** Une donnée personnelle de la copie figure-t-elle dans les réponses lues par la page ? */
const inResponses = (p: PendingHtmlPage, it: HtmlRemovedItem) => {
  const o = p.piiOriginals?.[it.id];
  const vals = (o ? ('original' in o ? [o.original] : o.texts) : []).filter((v) => v.trim().length >= 3);
  return (p.live?.responses ?? []).some((r) => vals.some((v) => r.body.includes(v.trim())));
};
/** Texte lisible de chaque copie (pour la détection des réponses, comme à l'envoi). */
const readableCache = new Map<number, string>();
const readableAll = () =>
  active()
    .map((x) => {
      if (!readableCache.has(x.order)) readableCache.set(x.order, readableText(x.html));
      return readableCache.get(x.order)!;
    })
    .join(' ');
/** Données remplacées dans les réponses d'une page, hors données gardées par l'auteur. */
function responsesReplaced(p: PendingHtmlPage): number {
  const keptPii = (p.removed ?? [])
    .filter((it) => it.group === 'pii' && kept.has(keyOf(p, it)))
    .map((it) => it.id);
  const raw = { ...p.live!, html: '', scripts: [] };
  return redactLive(
    raw,
    pairsOf(p.piiOriginals, new Set(keptPii)),
    readableAll(),
    keptValues(p.piiOriginals, new Set(keptPii)),
  ).piiReplaced;
}

/** Valeurs remplacées dans les données chargées par les pages gardées (0 hors enregistrement vivant). */
const dataReplaced = () => (liveOn() ? livePages().reduce((n, p) => n + responsesReplaced(p), 0) : 0);

/** Réponses du site : une ligne par page qui en a lu, sans action. */
function responseRows(): Row[] {
  return livePages()
    .filter((p) => p.live!.responses.length > 0)
    .map((p) => {
      const n = responsesReplaced(p);
      const read = plural(s.live.responsesRead_one, s.live.responsesRead_other, p.live!.responses.length);
      return {
        key: `live:${p.order}:responses`,
        icon: Server,
        name: fmt(s.pageN, { n: pageNo(p), title: pageTitle(p) }),
        mono: false,
        source: `${read} · ${n ? plural(s.live.dataReplaced_one, s.live.dataReplaced_other, n) : s.live.noData}`,
        status: s.live.replayed,
        tone: 'plain' as const,
        why: s.live.responsesWhy,
      };
    });
}

/**
 * D16 : page vivante, ses scripts sont rejoués. Ni « Scripts de la page », ni « Scripts de suivi », ni
 * « Éléments ajoutés par un script » (ils réapparaissent d'eux-mêmes à la lecture).
 */
const shows = (p: PendingHtmlPage, it: HtmlRemovedItem) =>
  !(
    liveOn() &&
    (it.reason === 'widgetThirdParty' || it.group === 'pageScripts' || it.group === 'trackingScripts')
  );
const itemsOf = (p: PendingHtmlPage, g: ReviewGroup) =>
  (p.removed ?? []).filter((it) => groupOf(it) === g && shows(p, it));

function rowsOf(g: GroupKey): Row[] {
  if (g === 'pages') return active().map(pageRow);
  if (g === 'responses') return responseRows();
  if (g === 'pii') return piiRows();
  return active().flatMap((p) => itemsOf(p, g).map((it) => itemRow(p, it)));
}

// ---------- Données personnelles : une ligne par colonne de tableau (spec vivant-repli §6) ----------
/**
 * Au-delà de 20 valeurs d'une même colonne de tableau, une seule ligne les présente, avec « Tout garder » ou
 * « Tout retirer » ; les autres données gardent leur ligne. Par défaut tout reste remplacé. La détection et
 * l'envoi ne changent pas : la ligne agit sur les mêmes choix (`kept`) que les lignes une à une.
 */
function piiRows(): Row[] {
  const all = active().flatMap((p) =>
    itemsOf(p, 'pii').map((it) => ({
      p,
      it,
      key: keyOf(p, it),
      // Seules les valeurs qu'on peut garder (texte d'origine mis de côté) entrent dans une ligne de colonne
      column: p.piiOriginals?.[it.id] ? p.piiColumns?.[it.id] : undefined,
    })),
  );
  const groups = columnGroups(all);
  const grouped = new Set([...groups.values()].flat());
  const byKey = new Map(all.map((x) => [x.key, x]));
  const rows: Row[] = [];
  for (const [column, keys] of groups) {
    const key = `col:${column}`;
    const n = nb(keys.length);
    const name = hasHeader(column) ? fmt(s.columnRow, { n, column }) : fmt(s.columnRowNoHead, { n });
    const keptN = keys.filter((k) => kept.has(k)).length;
    const pagesN = new Set(keys.map((k) => k.split(':')[0])).size;
    const every = keptN === keys.length;
    const setAll = (on: boolean) => {
      for (const k of keys) {
        if (on) kept.add(k);
        else kept.delete(k);
      }
      refresh('pii', key);
    };
    const removeAll = {
      label: s.columnRemoveAll,
      aria: fmt(s.columnRemoveAllOf, { name }),
      run: () => setAll(false),
    };
    const keepAll = {
      label: s.columnKeepAll,
      aria: fmt(s.columnKeepAllOf, { name }),
      // Des centaines de données possibles publiées d'un clic : confirmation (MODAL-01) ; retirer n'en demande pas
      run: () =>
        void ask(
          fmt(s.columnAskTitle, { n }),
          s.columnAskBody,
          fmt(s.columnAskOk, { n }),
          false,
          TriangleAlert,
        ).then((yes) => yes && setAll(true)),
    };
    rows.push({
      key,
      icon: Table,
      name,
      mono: false,
      source: pagesN === 1 ? s.columnOnePage : fmt(s.columnPages, { n: pagesN }),
      status: every
        ? s.columnKept
        : keptN
          ? fmt(isOne(keptN) ? s.columnPart_one : s.columnPart_other, { k: nb(keptN), n })
          : s.columnReplaced,
      tone: keptN ? 'kept' : 'plain',
      why: s.columnWhy,
      // VR-10a : « Tout garder » tant qu'il reste une valeur remplacée, « Tout retirer » dès qu'une valeur est
      // gardée ; en partie gardée, les deux, « Tout retirer » d'abord
      action: every ? removeAll : keepAll,
      ...(keptN && !every ? { before: removeAll } : {}),
      sub: {
        see: fmt(s.columnSee, { n }),
        hide: fmt(s.columnHide, { n }),
        found: (k) => fmt(isOne(k) ? s.columnFound_one : s.columnFound_other, { k: nb(k), n }),
        rows: keys.map((k) => itemRow(byKey.get(k)!.p, byKey.get(k)!.it)),
      },
    });
  }
  return [...rows, ...all.filter((x) => !grouped.has(x.key)).map((x) => itemRow(x.p, x.it))];
}
/** r083 : grands nombres groupés par une espace fine insécable (« 1 204 »). */
const nb = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
const countOf = (g: ReviewGroup) => active().reduce((n, p) => n + itemsOf(p, g).length, 0);
const keptIn = (g: ReviewGroup) =>
  active().reduce((n, p) => n + itemsOf(p, g).filter((it) => kept.has(keyOf(p, it))).length, 0);
/** Nombre de lignes d'un groupe (titre et présence du groupe). */
const sizeOf = (g: GroupKey) =>
  g === 'pages'
    ? active().length
    : g === 'responses'
      ? livePages().filter((p) => p.live!.responses.length > 0).length
      : countOf(g);
const titleOf = (g: GroupKey) =>
  g === 'responses' ? s.live.responses : g === 'frames' && liveOn() ? s.live.framesTitle : s.group[g];
function groupWhyOf(g: GroupKey): string {
  if (g === 'responses') return s.live.responsesWhy;
  if (liveOn() && g === 'forms') return s.live.whyForms;
  if (liveOn() && g === 'frames') return s.live.whyFrames;
  if (liveOn() && g === 'pii') return s.live.whyPii;
  return s.groupWhy[g as Exclude<GroupKey, 'pages' | 'responses'>];
}

function stateOf(g: GroupKey): string {
  if (g === 'responses') return s.live.responsesState;
  if (liveOn() && g === 'forms') return s.live.formsState;
  if (liveOn() && g === 'pii') {
    const k = keptIn(g);
    return k ? `${s.live.piiState} · ${plural(s.keptCount_one, s.keptCount_other, k)}` : s.live.piiState;
  }
  if (g === 'pages') {
    const heavy = active().filter((p) => p.tooBig).length;
    // Pages liées B : « Prêtes à l'envoi · dont k ajoutées depuis « Autres pages » »
    const k = linkedAdded();
    const ready = k ? `${s.pagesReady} · ${tr('rvCopiedFrom', { k })}` : s.pagesReady;
    // Pages quittées avant la fin de leur copie : le parcours a un trou, le bilan le dit
    const missing = active().filter((p) => p.skippedBefore).length;
    const said = [
      ...(heavy ? [plural(s.pagesHeavy_one, s.pagesHeavy_other, heavy)] : []),
      ...(missing ? [plural(s.pagesMissing_one, s.pagesMissing_other, missing)] : []),
    ];
    return said.length ? said.join(' · ') : ready;
  }
  // r083 : page vivante, un encadré remplace le contenu d'un autre site
  if (g === 'frames' && liveOn()) return s.live.framesState;
  if (g === 'frames') return plural(s.framesRemoved_one, s.framesRemoved_other, countOf(g));
  const k = keptIn(g);
  return k ? `${s.state[g]} · ${plural(s.keptCount_one, s.keptCount_other, k)}` : s.state[g];
}

// ---------- Groupes ----------
interface GroupView {
  key: GroupKey;
  root: HTMLElement;
  open: boolean;
  whyOpen: boolean;
  query: string;
  limit: number;
  /** Lignes dont le « Pourquoi ? » est déplié */
  whyRows: Set<string>;
  /** Lignes de colonne dont les valeurs sont dépliées */
  subRows: Set<string>;
}
const views = new Map<GroupKey, GroupView>();

function chip(row: Row): HTMLElement {
  const el = h('span', { class: `st2${row.tone === 'plain' || row.tone === 'done' ? '' : ' kp'}` });
  if (row.tone === 'kept' || row.tone === 'done') el.append(icon(Check, 14));
  if (row.tone === 'warn') el.append(icon(TriangleAlert, 14));
  el.append(row.status);
  return el;
}

function thumb(p: PendingHtmlPage): HTMLElement {
  const box = h('span', { class: 'pth', 'aria-hidden': 'true' });
  const frame = h('iframe', { sandbox: '', loading: 'lazy', tabindex: '-1', scrolling: 'no' });
  frame.srcdoc = p.html;
  box.append(frame);
  return box;
}

function renderRows(v: GroupView) {
  const list = v.root.querySelector<HTMLElement>('.rows');
  const foot = v.root.querySelector<HTMLElement>('.ft2');
  if (!list || !foot) return;
  const all = rowsOf(v.key);
  const q = v.query.trim().toLowerCase();
  const hit = (r: Row) => `${r.name} ${r.source}`.toLowerCase().includes(q);
  // VR-10b : le filtre cherche aussi dans les colonnes repliées ; une colonne où il trouve se déplie sur ses
  // seules valeurs trouvées
  const inside = new Map<string, Row[]>();
  if (q) for (const r of all) if (r.sub) inside.set(r.key, r.sub.rows.filter(hit));
  const found = q ? all.filter((r) => hit(r) || (inside.get(r.key)?.length ?? 0) > 0) : all;
  const shown = found.slice(0, v.limit);
  const kids: HTMLElement[] = [];
  /** Une ligne et, s'il est déplié, son « Pourquoi ? ». `nested` : valeur d'une colonne dépliée. */
  const build = (row: Row, nested = false): HTMLElement[] => {
    const out: HTMLElement[] = [];
    const whyId = `why-${v.key}-${row.key.replace(/\W/g, '-')}`;
    const open = v.whyRows.has(row.key);
    const why = h(
      'button',
      {
        type: 'button',
        class: 'wy',
        'aria-expanded': String(open),
        'aria-controls': whyId,
        'aria-label': fmt(s.whyOf, { name: row.name }),
        'data-key': `why:${row.key}`,
      },
      icon(CircleQuestionMark),
      s.why,
    );
    why.addEventListener('click', () => {
      if (open) v.whyRows.delete(row.key);
      else v.whyRows.add(row.key);
      renderRows(v);
      focusKey(`why:${row.key}`);
    });
    const name = h(row.mono ? 'code' : 'b', {}, row.name);
    const tx = h('div', { class: 'tx' }, name, h('span', { class: 'mu' }, row.source));
    // Ligne d'une colonne : « Voir les n valeurs » déplie ses valeurs une à une
    const subId = `sub-${row.key.replace(/\W/g, '-')}`;
    const matched = row.sub ? (inside.get(row.key) ?? []) : [];
    const subOpen = !!row.sub && (matched.length > 0 || v.subRows.has(row.key));
    if (row.sub && matched.length)
      tx.append(h('span', { class: 'mu col-found' }, row.sub.found(matched.length)));
    else if (row.sub) {
      const see = h(
        'button',
        {
          type: 'button',
          class: 'col-see',
          'aria-expanded': String(subOpen),
          'aria-controls': subId,
          'data-key': `sub:${row.key}`,
        },
        icon(subOpen ? ChevronUp : ChevronDown),
        subOpen ? row.sub.hide : row.sub.see,
      );
      see.addEventListener('click', () => {
        if (subOpen) v.subRows.delete(row.key);
        else v.subRows.add(row.key);
        renderRows(v);
        focusKey(`sub:${row.key}`);
      });
      tx.append(see);
    }
    const el = h(
      'li',
      { class: `el2 gr${row.thumb ? ' pgr' : ''}${nested ? ' col-val' : ''}` },
      row.thumb ? thumb(row.thumb) : h('span', { class: 'gi', 'aria-hidden': 'true' }, icon(row.icon)),
      tx,
      chip(row),
      why,
    );
    if (row.action) {
      const act = h(
        'button',
        { type: 'button', class: 'bt ac2', 'aria-label': row.action.aria, 'data-key': `act:${row.key}` },
        row.action.label,
      );
      act.addEventListener('click', row.action.run);
      if (row.before) {
        const first = h(
          'button',
          { type: 'button', class: 'bt ac2', 'aria-label': row.before.aria, 'data-key': `act0:${row.key}` },
          row.before.label,
        );
        first.addEventListener('click', row.before.run);
        el.classList.add('gr-two');
        el.append(h('span', { class: 'col-acts' }, first, act));
      } else el.append(act);
    }
    out.push(el);
    if (open) out.push(h('li', { class: 'why row-why', id: whyId }, icon(Info), h('p', {}, row.why)));
    if (row.sub && subOpen)
      out.push(
        h(
          'li',
          { class: 'col-sub', id: subId },
          h(
            'ul',
            { class: 'col-rows', role: 'list' },
            ...(matched.length ? matched : row.sub.rows).flatMap((r) => build(r, true)),
          ),
        ),
      );
    return out;
  };
  for (const row of shown) kids.push(...build(row));
  if (!found.length) kids.push(h('li', { class: 'none mu' }, s.noMatch));
  list.replaceChildren(...kids);
  foot.replaceChildren();
  // Les pages n'ont un pied que s'il en reste à afficher
  foot.hidden = true;
  if (v.key !== 'pages' || found.length > shown.length) {
    foot.hidden = false;
    foot.append(h('span', { class: 'mu' }, fmt(s.shown, { shown: shown.length, total: found.length })));
    if (found.length > shown.length) {
      const more = h('button', { type: 'button', class: 'bt', 'data-key': `more:${v.key}` }, s.more);
      more.addEventListener('click', () => {
        const from = v.limit;
        v.limit += PAGE_SIZE;
        renderRows(v);
        // Le focus va à la première ligne ajoutée
        list.querySelectorAll<HTMLElement>('li.el2')[from]?.querySelector<HTMLElement>('button')?.focus();
      });
      foot.append(more);
    }
  }
}

function renderGroup(v: GroupView) {
  const g = v.key;
  const title = titleOf(g);
  const count = sizeOf(g);
  const listId = `list-${g}`;
  const whyId = `gwhy-${g}`;
  const toggle = h(
    'button',
    {
      type: 'button',
      class: 'bt ac2',
      'aria-expanded': String(v.open),
      'aria-controls': listId,
      'aria-label': fmt(v.open ? s.hideOf : s.showOf, { name: title }),
      'data-key': `toggle:${g}`,
    },
    icon(v.open ? ChevronUp : ChevronDown),
    v.open ? s.hide : s.show,
  );
  toggle.addEventListener('click', () => {
    v.open = !v.open;
    renderGroup(v);
    focusKey(`toggle:${g}`);
  });
  let why: HTMLElement = h('span', {});
  if (g !== 'pages') {
    why = h(
      'button',
      {
        type: 'button',
        class: 'wy',
        'aria-expanded': String(v.whyOpen),
        'aria-controls': whyId,
        'aria-label': fmt(s.whyOf, { name: title }),
        'data-key': `gwhy:${g}`,
      },
      icon(CircleQuestionMark),
      s.why,
    );
    why.addEventListener('click', () => {
      v.whyOpen = !v.whyOpen;
      renderGroup(v);
      focusKey(`gwhy:${g}`);
    });
  }
  const inData = g === 'pii' ? dataReplaced() : 0;
  const kids: HTMLElement[] = [
    h(
      'div',
      { class: 'gh2 gr' },
      h('span', { class: 'gi', 'aria-hidden': 'true' }, icon(GROUP_ICON[g], 20)),
      h(
        'div',
        { class: 'tx' },
        h('h2', { id: `gt-${g}` }, title),
        h('span', { class: 'mu' }, stateOf(g)),
        ...(inData
          ? [
              h(
                'span',
                { class: 'mu', id: 'pii-data' },
                fmt(isOne(inData) ? s.live.dataLoaded_one : s.live.dataLoaded_other, { n: nb(inData) }),
              ),
            ]
          : []),
      ),
      h('span', { class: 'cnt' }, nb(count)),
      why,
      // Rien à déplier quand la carte ne porte que la ligne des données chargées
      count ? toggle : h('span', {}),
    ),
  ];
  if (g !== 'pages' && v.whyOpen)
    kids.push(h('div', { class: 'why', id: whyId }, icon(Info), h('p', {}, groupWhyOf(g))));
  if (v.open) {
    const lst = h('div', { class: 'lst', id: listId });
    if (g !== 'pages') {
      const input = h('input', {
        type: 'search',
        class: 'fi-input',
        placeholder: s.filter,
        'aria-label': fmt(s.filterOf, { group: title }),
      });
      input.value = v.query;
      input.addEventListener('input', () => {
        v.query = input.value;
        v.limit = PAGE_SIZE;
        renderRows(v);
      });
      lst.append(h('div', { class: 'lh2' }, h('label', { class: 'fi' }, icon(Search), input)));
    }
    lst.append(
      h('ul', { class: 'rows', role: 'list', 'aria-labelledby': `gt-${g}` }),
      h('div', { class: 'ft2' }),
    );
    kids.push(lst);
  }
  v.root.replaceChildren(...kids);
  if (v.open) renderRows(v);
}

function focusKey(key: string) {
  document.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus();
}

// ---------- Bilan ----------
function renderSummary() {
  $('intro').textContent = liveOn() ? s.live.intro : s.intro;
  if (liveOn()) {
    scheduleLiveKept();
    return renderLiveSummary();
  }
  // La tuile compte les scripts seuls ; les éléments ajoutés par un script sont nommés à part dans la note
  const pageOnly = countOf('pageScripts');
  const scripts = pageOnly + countOf('trackingScripts');
  // Éléments retirés de la copie (un élément gardé y reste)
  const elements = countOf('widgets') - keptIn('widgets');
  const prot = countOf('frames') + countOf('forms') + countOf('pii') + countOf('externalLinks');
  const keptN = REVIEW_GROUPS.reduce((n, g) => n + keptIn(g), 0);
  const cell = (label: string, n: number) =>
    h('div', {}, h('dt', { class: 'mu' }, label), h('dd', {}, String(n)));
  $('sumbar').classList.remove('sumbar--3');
  $('sumbar').replaceChildren(
    cell(s.sumPages, active().length),
    cell(s.sumScripts, scripts),
    cell(s.sumProtected, prot),
    cell(s.sumKept, keptN),
  );
  const note = $('note');
  note.hidden = scripts === 0 && elements === 0;
  const counts = { page: pageOnly, track: countOf('trackingScripts') };
  note.replaceChildren(
    icon(Info),
    h(
      'p',
      {},
      elements
        ? fmt(s.noteMix, {
            ...counts,
            scripts: plural(s.noteScripts_one, s.noteScripts_other, scripts),
            elements: plural(s.noteElements_one, s.noteElements_other, elements),
          })
        : plural(s.note_one, s.note_other, scripts, counts),
    ),
  );
}

/**
 * r083 (spec ext-038-retours) : trois cases, chacune un chiffre, un nom simple et une ligne d'explication (pages
 * copiées, scripts gardés et rejoués, données personnelles remplacées dans les copies et les réponses). Pas de note.
 */
/**
 * Pages qui partiront avec leur version vivante, sur celles qui en ont une, et leurs scripts. Le calcul est celui
 * de l'envoi (`toSend`), lourd sur une grosse capture : il est fait un instant après l'affichage et après chaque
 * « Garder » ou « Retirer », jamais pendant.
 */
let liveKept: { pages: number; total: number; scripts: number; masked: number; blurred: number } | null =
  null;
let liveKeptTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleLiveKept() {
  clearTimeout(liveKeptTimer);
  liveKeptTimer = setTimeout(() => {
    if (sent || !liveOn()) return;
    const sending = toSend();
    const going = sending.filter((p) => p.liveSend);
    const next = {
      // 0.4.31 : pages sans version rejouée parce qu'une donnée masquée figure dans le code du site
      masked: sending.filter((p) => p.liveSkip === 'masked' && !p.liveSkipImage).length,
      blurred: sending.filter((p) => p.liveSkip === 'masked' && p.liveSkipImage).length,
      pages: going.length,
      total: livePages().length,
      scripts: going.reduce((n, p) => n + p.liveSend!.scripts.length, 0),
    };
    const changed = JSON.stringify(next) !== JSON.stringify(liveKept);
    liveKept = next;
    if (changed) {
      renderLiveSummary();
      renderLiveMasked();
    }
  }, 300);
}

function renderLiveSummary() {
  // Décision UX du 20/12 : le chiffre ne compte que ce qui est visible dans les pages copiées. Les valeurs
  // remplacées dans les données chargées par la page (souvent des noms de catalogue) sont dites à part,
  // dans la carte « Données personnelles remplacées » ; le masquage, lui, ne change pas
  const replaced = countOf('pii') - keptIn('pii');
  const L = s.live;
  const tile = (n: number, one: string, other: string, dOne: string, dOther: string) =>
    h(
      'div',
      { class: 'xs' },
      h(
        'dt',
        { class: 'xs-n' },
        h('b', {}, nb(n)),
        '\u00a0',
        h('span', { class: 'xs-l' }, isOne(n) ? one : other),
      ),
      h('dd', { class: 'xs-d' }, isOne(n) ? dOne : dOther),
    );
  // Version vivante gardée pour une partie des pages seulement, ou pour aucune : la ligne le dit
  const partD =
    !liveKept?.pages || !liveKept.scripts
      ? L.tileScriptsNoneD
      : fmt(isOne(liveKept.pages) ? L.tileScriptsPartD_one : L.tileScriptsPartD_other, {
          kept: isOne(liveKept.scripts) ? L.tileScriptsKept_one : L.tileScriptsKept_other,
          k: liveKept.pages,
          n: liveKept.total,
        });
  // Tant que le calcul n'est pas fait, la case garde sa place mais ne dit rien (ni à l'écran ni aux lecteurs
  // d'écran) : pas de texte provisoire qui pourrait être faux. Ensuite : aucune page vivante ou aucun script,
  // une partie des pages, ou toutes (texte habituel).
  const usual = (n: number) =>
    tile(n, L.tileScripts_one, L.tileScripts_other, L.tileScriptsD_one, L.tileScriptsD_other);
  let scriptsTile: HTMLElement;
  if (!liveKept) {
    scriptsTile = usual(liveScriptsCount());
    scriptsTile.classList.add('xs--wait');
    scriptsTile.setAttribute('aria-hidden', 'true');
    // Revue du 31/12 (X2-04) : deux barres de chargement à la place du texte caché, pas une case blanche
    scriptsTile.append(h('span', { class: 'xs-skel' }, h('i', {}), h('i', {})));
  } else if (!liveKept.pages || !liveKept.scripts || liveKept.pages < liveKept.total)
    scriptsTile = tile(liveKept.scripts, L.tileScripts_one, L.tileScripts_other, partD, partD);
  else scriptsTile = usual(liveKept.scripts);
  $('sumbar').classList.add('sumbar--3');
  $('sumbar').replaceChildren(
    tile(active().length, L.tilePages_one, L.tilePages_other, L.tilePagesD_one, L.tilePagesD_other),
    // Pages qui garderont vraiment leur version vivante à l'envoi (calcul différé : `liveKept`)
    scriptsTile,
    tile(replaced, L.tilePii_one, L.tilePii_other, L.tilePiiD_one, L.tilePiiD_other),
  );
  $('note').hidden = true;
}

// ---------- Pages liées, variante B : pages du site non ajoutées ----------
let linkedSeries: Series | null = null;
const inDemo = (url: string) => active().some((p) => normUrl(p.url) === normUrl(url));
/** Pages ajoutées par « Autres pages » et toujours dans la démo. */
const linkedAdded = () => (linkedSeries?.added ?? []).filter((p) => inDemo(p.url)).length;
/** Décochées ou en échec (et pas capturées depuis), pour l'écran et pour le plan du Sandbox. */
function skippedPages(): Array<{ url: string; title: string; reason: 'unchecked' | '404' | 'timeout' }> {
  if (!linkedSeries) return [];
  const out = new Map<string, { url: string; title: string; reason: 'unchecked' | '404' | 'timeout' }>();
  for (const f of linkedSeries.failed)
    if (!inDemo(f.url)) out.set(f.url, { url: f.url, title: f.title, reason: f.reason });
  for (const u of linkedSeries.unchecked)
    if (!inDemo(u.url) && !out.has(u.url))
      out.set(u.url, { url: u.url, title: u.title, reason: 'unchecked' });
  return [...out.values()];
}
function notAddedSection(): HTMLElement | null {
  if (!(kind === 'sandbox' || liveOn())) return null;
  const skipped = skippedPages();
  // Les liens vers un autre site n'y sont pas (siteSummary) : ils restent dans « Liens externes »
  const ignored = siteSummary(active().map((p) => ({ url: p.url, links: p.links ?? [] }))).ignored;
  if (!skipped.length && !ignored.length) return null;
  // Spec du 30/11 : « Pages du site non ajoutées » seulement avec au moins une page ; sinon le groupe
  // s'intitule « Liens ignorés par sécurité » et compte les liens. Jamais de compteur à 0.
  const onlyLinks = !skipped.length;
  const names = {
    logout: strings.lkReason_logout,
    delete: strings.lkReason_delete,
    unsubscribe: strings.lkReason_unsubscribe,
    external: strings.lkReason_external,
    email: strings.lkReason_email,
    file: strings.lkReason_file,
  } as const;
  const rows: HTMLElement[] = skipped.map((p) =>
    h(
      'li',
      { class: 'na-row' },
      h('b', {}, p.title),
      h(
        'span',
        { class: 'mu' },
        p.reason === 'unchecked'
          ? strings.rvUnchecked
          : tr('rvFailed', { reason: p.reason === '404' ? strings.lkReason404 : strings.lkReasonTimeout }),
      ),
    ),
  );
  // Liens seuls : le titre du groupe les annonce déjà, on liste seulement les liens et leur raison
  if (onlyLinks)
    rows.push(
      ...ignored.map((i) =>
        h('li', { class: 'na-row' }, h('b', {}, i.title), h('span', { class: 'mu' }, names[i.reason])),
      ),
    );
  else if (ignored.length)
    rows.push(
      h(
        'li',
        { class: 'na-row' },
        h(
          'b',
          {},
          tr('lkIgnored', { n: ignored.length, reasons: reasonsOf(ignored, names) }, ignored.length),
        ),
        h('span', { class: 'mu' }, ignored.map((i) => `${i.title} (${names[i.reason]})`).join(' · ')),
      ),
    );
  return h(
    'section',
    { class: 'grp na', 'aria-labelledby': 'gt-notadded' },
    h(
      'div',
      { class: 'gh2 gr' },
      h('span', { class: 'gi', 'aria-hidden': 'true' }, icon(onlyLinks ? Shield : FileX, 20)),
      h(
        'div',
        { class: 'tx' },
        h('h2', { id: 'gt-notadded' }, onlyLinks ? strings.rvIgnoredOnly : strings.rvNotAdded),
        h('span', { class: 'mu' }, strings.rvNotAddedHelp),
      ),
      // Compteur : les pages (la ligne des liens ignorés garde son nombre), ou les liens s'il n'y a qu'eux ;
      // mêmes colonnes que les autres groupes (« Pourquoi ? » et bouton absents : cases vides)
      h('span', { class: 'cnt' }, String(onlyLinks ? ignored.length : skipped.length)),
      h('span', { 'aria-hidden': 'true' }),
      h('span', { 'aria-hidden': 'true' }),
    ),
    h('ul', { class: 'na-list' }, ...rows),
  );
}

// ---------- 0.4.26 : détails techniques ----------
/** Cartes repliées derrière « Détails techniques » ; « Pages copiées » et « Données personnelles » restent visibles. */
const TECH_GROUPS = new Set<GroupKey>(['responses', 'forms', 'frames', 'externalLinks']);
/** Replié à chaque ouverture de la page. */
let techOpen = false;
/** Liens et contenus d'autres sites désactivés que la personne peut garder (leur bouton est dans les détails). */
function renderTechNote() {
  const note = document.getElementById('tech-note');
  if (!note) return;
  const off = (g: ReviewGroup, can: (it: HtmlRemovedItem) => boolean) =>
    active().reduce((n, p) => n + itemsOf(p, g).filter((it) => can(it) && !kept.has(keyOf(p, it))).length, 0);
  const links = off('externalLinks', (it) => linkKeepable(it));
  const frames = off('frames', (it) => it.reason === 'widgetThirdParty');
  const parts = [
    links ? plural(s.techLinks_one, s.techLinks_other, links) : '',
    frames ? plural(s.techFrames_one, s.techFrames_other, frames) : '',
  ].filter(Boolean);
  note.hidden = !parts.length;
  if (!parts.length) return;
  const what = parts.length === 2 ? fmt(s.techAnd, { a: parts[0]!, b: parts[1]! }) : parts[0]!;
  note.textContent = fmt(isOne(links + frames) ? s.techOff_one : s.techOff_other, { what });
}

/**
 * 0.4.29 : fichiers de code du site qui ne sont pas dans l'enregistrement vivant (au-delà de la limite par page, ou
 * illisibles), toutes pages confondues. Dit en une ligne, sans alarme : la page peut alors ne pas redémarrer.
 */
function renderCodeLeft() {
  const line = document.getElementById('code-left');
  if (!line) return;
  const n = liveOn() ? active().reduce((sum, p) => sum + (p.live?.missing ?? 0), 0) : 0;
  line.hidden = !n;
  if (n) line.textContent = plural(s.codeLeft_one, s.codeLeft_other, n);
}

/**
 * 0.4.31 : pages qui partent sans version rejouée parce qu'une donnée masquée figure aussi dans le code du site
 * (règle du 25/12). La ligne dit pourquoi, et que « Garder » la donnée rend la page rejouable.
 */
function renderLiveMasked() {
  const line = document.getElementById('live-masked');
  if (!line) return;
  const n = liveOn() ? (liveKept?.masked ?? 0) : 0;
  line.hidden = !n;
  if (n) line.replaceChildren(icon(Info), plural(s.liveMasked_one, s.liveMasked_other, n));
  // Autre cause, autre phrase : une image floutée ne se « garde » pas
  const image = document.getElementById('live-blurred');
  if (!image) return;
  const b = liveOn() ? (liveKept?.blurred ?? 0) : 0;
  image.hidden = !b;
  if (b) image.replaceChildren(icon(Info), plural(s.liveBlurred_one, s.liveBlurred_other, b));
}

/** 0.4.34 : images qui n'ont pas pu être copiées ; information, rien de bloquant. */
function renderImagesMissing() {
  const line = document.getElementById('images-missing');
  if (!line) return;
  const n = active().reduce((sum, p) => sum + (p.tooBig ? 0 : (p.missingImages ?? 0)), 0);
  line.hidden = !n;
  if (n) line.replaceChildren(icon(ImageOff), plural(s.imagesMissing_one, s.imagesMissing_other, n));
}

/** 0.4.31 : pages dont la version rejouée a été abandonnée pour son poids ; elles partent en copie fixe. */
function renderLiveHeavy() {
  const line = document.getElementById('live-heavy');
  if (!line) return;
  const n = active().filter((p) => !p.tooBig && p.liveHeavy).length;
  line.hidden = !n;
  if (n) line.replaceChildren(icon(Info), plural(s.liveHeavy_one, s.liveHeavy_other, n));
}

/** Tout redessiner ; un groupe vide n'apparaît pas. */
function renderAll() {
  renderSummary();
  // r083 (spec ext-038-retours) : Pages copiées → Données personnelles → Réponses du site → Formulaires
  // → Contenus d'autres sites → Liens vers d'autres sites ; plus de groupe Scripts ni d'éléments ajoutés
  const order: GroupKey[] = liveOn()
    ? ['pages', 'pii', 'responses', 'forms', 'frames', 'externalLinks']
    : ['pages', ...REVIEW_GROUPS];
  const kids: HTMLElement[] = [];
  const tech: HTMLElement[] = [];
  for (const g of order) {
    // La carte des données personnelles reste là pour dire les valeurs remplacées dans les données chargées
    if (!sizeOf(g) && !(g === 'pii' && dataReplaced() > 0)) continue;
    let v = views.get(g);
    if (!v) {
      v = {
        key: g,
        root: h('section', { class: 'grp', 'aria-labelledby': `gt-${g}` }),
        // Les pages se déplient d'office si l'une d'elles est trop lourde
        open: g === 'pages' && pages.some((p) => p.tooBig),
        whyOpen: false,
        query: '',
        limit: PAGE_SIZE,
        whyRows: new Set(),
        subRows: new Set(),
      };
      views.set(g, v);
    }
    renderGroup(v);
    (TECH_GROUPS.has(g) ? tech : kids).push(v.root);
  }
  // Pages liées B : « Pages du site non ajoutées », juste après les pages
  const na = notAddedSection();
  if (na) kids.splice(kids.indexOf(views.get('pages')?.root as HTMLElement) + 1, 0, na);
  // 0.4.26 (P2-7) : les cartes techniques sont repliées derrière « Détails techniques »
  if (tech.length) {
    const box = h('div', { class: 'groups tech', id: 'tech' }, ...tech);
    box.hidden = !techOpen;
    const toggle = h(
      'button',
      { type: 'button', class: 'bt tech-btn', 'aria-expanded': String(techOpen), 'aria-controls': 'tech' },
      icon(ChevronDown),
      s.techDetails,
    );
    toggle.addEventListener('click', () => {
      techOpen = !techOpen;
      box.hidden = !techOpen;
      toggle.setAttribute('aria-expanded', String(techOpen));
    });
    kids.push(h('p', { class: 'mu tech-note', id: 'tech-note' }), toggle, box);
  }
  kids.push(
    h('p', { class: 'mu info-line', id: 'images-missing', hidden: '' }),
    h('p', { class: 'mu info-line', id: 'live-heavy', hidden: '' }),
    h('p', { class: 'mu info-line', id: 'live-masked', hidden: '' }),
    h('p', { class: 'mu info-line', id: 'live-blurred', hidden: '' }),
    h('p', { class: 'mu code-left', id: 'code-left', hidden: '' }),
  );
  $('groups').replaceChildren(...kids);
  renderTechNote();
  renderCodeLeft();
  renderImagesMissing();
  renderLiveHeavy();
  renderLiveMasked();
  renderAnchorNote();
  syncLimit();
  $<HTMLButtonElement>('send').disabled =
    sent || waitingSpace || overLimit || !active().some((p) => !p.tooBig);
}

/** Après « Garder » ou « Retirer » : le groupe et le bilan, le focus reste sur le bouton de la ligne. */
function refresh(g: GroupKey, key: string) {
  renderSummary();
  const v = views.get(g);
  if (v) renderGroup(v);
  renderTechNote();
  focusKey(`act:${key}`);
}

// ---------- Fenêtre de confirmation ----------
/**
 * Confirmation au gabarit MODAL-01 (docs/ux/composants.md §19, classes `fd-modal` du système de design) : tuile
 * d'icône, titre, Fermer ; corps ; pied teinté, « Annuler » puis l'action. Focus sur « Annuler », piégé dans la
 * fenêtre ; Échap, Fermer ou le voile annulent et rendent le focus au bouton d'origine.
 */
function ask(
  title: string,
  body: string,
  ok: string,
  danger = false,
  tile: IconNode = danger ? Trash2 : CircleQuestionMark,
): Promise<boolean> {
  const dlg = $<HTMLDialogElement>('dlg');
  dlg.classList.toggle('fd-modal--danger', danger);
  $('dlg-ic').replaceChildren(icon(tile, 18));
  $('dlg-t').textContent = title;
  $('dlg-b').textContent = body;
  $('dlg-no').textContent = s.cancel;
  const close = $('dlg-x');
  close.setAttribute('aria-label', s.dialogClose);
  close.replaceChildren(icon(X, 18));
  const yes = $('dlg-ok');
  yes.textContent = ok;
  yes.className = danger ? 'bt pr is-danger' : 'bt pr';
  const back = document.activeElement as HTMLElement | null;
  return new Promise((resolve) => {
    const done = (v: boolean) => {
      dlg.removeEventListener('close', onClose);
      yes.onclick = null;
      $('dlg-no').onclick = null;
      close.onclick = null;
      if (dlg.open) dlg.close();
      back?.focus();
      resolve(v);
    };
    const onClose = () => done(false);
    dlg.addEventListener('close', onClose);
    yes.onclick = () => done(true);
    $('dlg-no').onclick = () => done(false);
    close.onclick = () => done(false);
    dlg.showModal();
    $('dlg-no').focus();
  });
}
// Clic sur le voile : ferme
$<HTMLDialogElement>('dlg').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) (e.currentTarget as HTMLDialogElement).close();
});

// ---------- Retirer une page (annulable) ----------
let toastTimer: ReturnType<typeof setTimeout> | undefined;
function hideToast() {
  clearTimeout(toastTimer);
  $('toast').hidden = true;
  $('toast').replaceChildren();
}
function removePage(p: PendingHtmlPage) {
  gone.add(p.order);
  renderAll();
  const undo = h('button', { type: 'button', class: 'bt' }, s.undo);
  undo.addEventListener('click', () => {
    gone.delete(p.order);
    hideToast();
    renderAll();
    focusKey(`act:page:${p.order}`);
  });
  $('toast').replaceChildren(h('span', { class: 'tx' }, fmt(s.pageRemoved, { title: pageTitle(p) })), undo);
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 10000);
  // Le focus passe à la ligne suivante, sinon au bouton du groupe
  const next = active()[0];
  if (next && views.get('pages')?.open)
    focusKey(`act:page:${(active().find((x) => x.order > p.order) ?? next).order}`);
  else $('main').focus();
}

/**
 * Bandeau du haut. `act` : bouton d'action à la suite du texte (« Se reconnecter ») ; `info` : un fait, pas une
 * erreur (« Vous êtes reconnecté. »), annoncé sans urgence.
 */
function alertMsg(msg: string | null, o: { act?: { label: string; run: () => void }; info?: boolean } = {}) {
  const box = $('alert');
  box.replaceChildren(msg ?? '');
  if (msg && o.act) {
    const b = h('button', { type: 'button', class: 'bt' }, o.act.label);
    b.addEventListener('click', o.act.run);
    box.append(b);
  }
  box.classList.toggle('is-info', !!o.info);
  box.setAttribute('role', o.info ? 'status' : 'alert');
  box.hidden = !msg;
}
/** D2 : arrête l'attente du retour de la personne, après « Se reconnecter ». */
let stopBack: () => void = () => undefined;
// ===== D4 : limite d'étapes par démo de l'offre, connue avant l'envoi (lib/stepLimit.ts) =====
let limitMax: number | null = null;
/** Étapes déjà dans la démo visée par un ajout. */
let limitExisting = 0;
let overLimit = false;
/** Bandeau et compteur selon le dépassement ; à chaque page retirée ou remise, le compte se met à jour. */
function syncLimit() {
  const adding = active().length;
  const over = stepsOver(limitMax, limitExisting, adding);
  overLimit = over > 0;
  $('limit').hidden = !over;
  $('limit').textContent = over && limitMax !== null ? limitText(limitMax, limitExisting, adding) : '';
  $('limit-left').textContent = over ? limitLeft(over) : '';
  if (over) $('send').setAttribute('aria-describedby', 'limit');
  else if ($('send').getAttribute('aria-describedby') === 'limit')
    $('send').removeAttribute('aria-describedby');
}

/**
 * D3 et EC-01 : « Envoyer » attend le choix d'un autre espace, ou le retour de la connexion (un nouveau rendu de
 * la liste ne le réactive pas).
 */
let waitingSpace = false;

// ---------- Type ----------
let kind: HtmlDemoKind = 'guided';
/** E10 : contenu d'une carte de type (icône, nom, ce que fait le visiteur). */
const kindCard = (value: HtmlDemoKind): Node[] => [
  h('span', { class: 'show-ic', 'aria-hidden': 'true' }, icon(value === 'sandbox' ? Box : Route)),
  h('b', {}, value === 'sandbox' ? s.sandbox : s.guided),
  h('span', { class: 'mu show-d' }, value === 'sandbox' ? s.showSandbox : s.showGuided),
];
function renderKind() {
  const group = $('kind');
  const opts: HtmlDemoKind[] = ['guided', 'sandbox'];
  group.replaceChildren(
    ...opts.map((value) => {
      const b = h(
        'button',
        {
          type: 'button',
          class: 'show-card',
          role: 'radio',
          'aria-checked': String(kind === value),
          tabindex: kind === value ? '0' : '-1',
          'data-kind': value,
        },
        ...kindCard(value),
      );
      b.addEventListener('click', () => pick(value));
      return b;
    }),
  );
  // Une seule ligne, qui ne change pas avec le type : c'est la même capture
  $('kind-help').replaceChildren(icon(Files), s.showSame);
}
function pick(value: HtmlDemoKind) {
  kind = value;
  renderKind();
  // Le groupe « Sandbox vivant » n'existe que pour un Sandbox
  if (pages.length) renderAll();
  $('kind').querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
}
$('kind').addEventListener('keydown', (e) => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  pick(kind === 'guided' ? 'sandbox' : 'guided');
});

// ---------- Envoi ----------
let sent = false;
function titleError(show: boolean) {
  const input = $<HTMLInputElement>('vt');
  $('vt-err').hidden = !show;
  $('vt-err').textContent = show ? s.nameMissing : '';
  input.classList.toggle('er', show);
  if (show) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', 'vt-err');
  } else {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  }
}

/** Pages à envoyer, avec ce qui est gardé : données rétablies dans la copie, liens à réactiver. */
function toSend(): SendPage[] {
  // Texte lisible de toutes les copies (ce que la détection a laissé visible) ; D16 : toute capture est vivante
  const readable = active()
    .map((x) => readableText(x.html))
    .join(' ');
  // Valeurs masquées de TOUTE la capture (hors valeurs gardées sur leur page). Le lecteur réunit les réponses et
  // le code de toutes les pages d'une démo : chaque enregistrement est donc réécrit avec ces valeurs, pas
  // seulement avec celles de sa page, puis vérifié (lib/liveMasked.ts)
  const keptOf = (p: PendingHtmlPage) =>
    (p.removed ?? []).filter((it) => it.group === 'pii' && kept.has(keyOf(p, it))).map((it) => it.id);
  const masked = maskedValues(active().map((p) => ({ piiOriginals: p.piiOriginals, kept: keptOf(p) })));
  const seenPair = new Set<string>();
  const allPairs = active()
    .flatMap((p) => pairsOf(p.piiOriginals, new Set(keptOf(p))))
    .filter(([o]) => !seenPair.has(o) && !!seenPair.add(o))
    // Les plus longues d'abord : « Camille Durand » avant « Durand »
    .sort((a, b) => b[0].length - a[0].length);
  // Copie fixe de chaque page telle qu'elle sera envoyée : données gardées rétablies, tous les masquages appliqués
  const fixed = new Map(
    active()
      .filter((p) => !p.tooBig)
      .map((p) => {
        const mine = (p.removed ?? []).filter((it) => kept.has(keyOf(p, it)));
        const pii = mine.filter((it) => it.group === 'pii').map((it) => it.id);
        // Éléments ajoutés par un script, gardés dans la copie fixe ; D16 : sur une page vivante, ils
        // réapparaissent d'eux-mêmes à la lecture et sont retirés de la copie fixe
        const widgets = (p.live ? [] : mine.filter((it) => it.reason === 'widgetThirdParty')).map(
          (it) => it.id,
        );
        const restoredPii = restorePii(p.html, p.piiOriginals, pii);
        // Lot B : ajouts de scripts tiers retirés, sauf ceux gardés
        return [
          p,
          { mine, pii, restored: restoredPii.restored, html: applyWidgets(restoredPii.html, widgets) },
        ];
      }),
  );
  // Règle commune avec la publication (packages/core, décision du chef du 25/12) : une valeur lisible en clair
  // dans l'une des copies fixes est déjà montrée au visiteur ; elle ne coupe pas la page vivante des autres pages
  // et n'y est pas réécrite. La page où elle est masquée, elle, est toujours vérifiée avec ses propres valeurs.
  const protect = stillHidden(
    masked,
    [...fixed.values()].map((f) => f.html),
  );
  return active()
    .filter((p) => !p.tooBig)
    .map((p) => {
      const { mine, pii, restored, html } = fixed.get(p)!;
      const own = new Set(maskedValues([{ piiOriginals: p.piiOriginals, kept: pii }]));
      const guarded = new Set([...protect, ...own]);
      const pairs = allPairs.filter(([o]) => guarded.has(o.trim()));
      const { piiOriginals: _local, piiColumns: _columns, live: raw, ...page } = p;
      // Enregistrement vivant (D16 : toute capture, guidée comprise) : mêmes valeurs neutres que la copie, sauf
      // les données gardées ; tous les scripts gardés (le lecteur les exécute tous)
      const liveSend = raw
        ? (() => {
            const r = redactLive(raw, pairs, readable, keptValues(p.piiOriginals, new Set(pii)));
            const part = (x: typeof r) => ({
              html: x.html,
              scripts: x.scripts.map((sc) => ({ ...sc, keep: true })),
              // D16 : modules importés, servis depuis la capture à la lecture
              modules: x.modules,
              // L23 : scripts chargés à la demande (absent tant que le réglage est éteint)
              ...(x.chunks ? { chunks: x.chunks } : {}),
              responses: x.responses,
            });
            // L20 : cadres du même site. Même remplacement des données personnelles que la page, dans leur
            // enregistrement vivant ; leur copie fixe est tirée de celle de la page, déjà traitée
            const frames = (raw.frames ?? []).flatMap((f) => {
              const fixed = fixedFrame(html, f.box, f.css);
              const live =
                f.live && f.url
                  ? part(redactLive(f.live, pairs, readable, keptValues(p.piiOriginals, new Set(pii))))
                  : null;
              if (!live && !fixed) return [];
              return [
                {
                  id: f.id,
                  ...(f.url ? { url: f.url } : {}),
                  ...(f.el ? { el: f.el } : {}),
                  ...(live ? { live } : {}),
                  ...(fixed ? { fixed } : {}),
                },
              ];
            });
            return { url: r.url, ...part(r), ...(raw.frames ? { frames } : {}) };
          })()
        : undefined;
      // Une valeur masquée reste lisible dans l'enregistrement (code du site, autre page), ou une image est
      // floutée : il ne part pas, le lecteur montrera la copie fixe de cette page (lib/liveMasked.ts)
      const image = !!liveSend && blurredImage(html);
      const skip = image || (!!liveSend && liveHolds(JSON.stringify(liveSend), guarded) !== null);
      return {
        ...page,
        liveSend: skip ? undefined : liveSend,
        ...(skip ? { liveSkip: 'masked' as const } : {}),
        ...(image ? { liveSkipImage: true } : {}),
        html,
        security: { ...p.security, piiReplaced: Math.max(0, (p.security?.piiReplaced ?? 0) - restored) },
        keepLinks: mine
          .filter((it) => it.group === 'externalLinks' && linkKeepable(it))
          .map((it) => ({ sel: it.sel!, href: it.href!, label: itemName(it).name })),
      };
    });
}

async function main() {
  document.title = s.title;
  $('h1').textContent = s.title;
  $('intro').textContent = s.intro;
  $('vt-label').textContent = s.name;
  $('vk').textContent = s.showAs;
  $('server').textContent = s.server;
  $('delete').replaceChildren(icon(Trash2), s.delete);
  $('send').textContent = s.send;
  // E9 : le squelette est affiché (index.html) ; la zone lue le dit une fois
  $('progress').textContent = s.loading;
  /** E9 : le contenu est prêt (ou il n'y a rien à montrer) : le squelette laisse sa place, sans fondu. */
  const ready = () => {
    for (const el of document.querySelectorAll('[data-skel]')) el.remove();
    $('main').removeAttribute('aria-busy');
    if ($('progress').textContent === s.loading) $('progress').textContent = '';
    $<HTMLButtonElement>('delete').disabled = false;
  };

  // Capture d'un autre compte (navigateur partagé) : rien n'est montré ici
  pages = (await ownsCaptures()) ? (await htmlStore.all()).sort((a, b) => a.order - b.order) : [];
  linkedSeries =
    ((await browser.storage.local.get('fd.linkedSeries'))['fd.linkedSeries'] as Series | undefined) ?? null;
  const target = (await browser.storage.local.get('fd.htmlReview'))['fd.htmlReview'] as
    | {
        workspaceId: string;
        title: string;
        appendTo?: string;
        appendTitle?: string | null;
        toSandbox?: boolean;
        folderId?: string | null;
        addTo?: { demoId: string; title: string; after: { n: number; title: string } | null } | null;
        /** r013 : identifiant de la nouvelle démo, fixé au démarrage de la capture. */
        demoId?: string | null;
      }
    | undefined;
  const send = $<HTMLButtonElement>('send');
  if (!pages.length || !target) {
    alertMsg(s.nothing);
    send.disabled = true;
    $('vhead').hidden = true;
    $('sumbar').hidden = true;
    ready();
    return;
  }
  // E13, E14 : jauge d'envoi, message d'échec près du bouton
  const feedback = sendFeedback({
    bar: document.querySelector<HTMLElement>('.bar')!,
    err: $('send-err'),
    send,
    gaugeLabel: s.gaugeLabel,
    actClass: 'bt',
  });

  /** D4 : limite de l'espace visé, et étapes de la démo complétée. Illisible : aucun contrôle ici. */
  const loadLimit = async () => {
    limitMax = await stepLimit(target.workspaceId);
    const demo = target.addTo?.demoId ?? target.appendTo ?? null;
    limitExisting = limitMax !== null && demo ? await stepsInDemo(demo) : 0;
    // L'écran n'est dessiné (et « Envoyer » rendu actif) qu'une fois son titre, sa destination et son bouton
    // connus : arrivée avant, la limite est prise en compte par le premier dessin, plus bas
    if (drawn) renderAll();
  };
  let drawn = false;
  void loadLimit();

  /**
   * D3 : « Envoyer » attend le choix d'un autre espace. `text` : le refus, ou la règle « Captures HTML » de
   * l'espace choisi quand elle interdit cette capture. L'espace choisi, l'écran dit où la démo sera créée.
   */
  const pickSpace = (text: string, others: OtherSpace[]) => {
    waitingSpace = true;
    send.disabled = true;
    // E13 : le choix reste en haut ; la barre le dit près du bouton et y mène
    feedback.error(s.pickSpaceBar, {
      label: s.pickSpaceSee,
      run: () => {
        $('alert').scrollIntoView({ block: 'center' });
        $('alert').querySelector<HTMLElement>('button')?.focus();
      },
    });
    alertMsg(text, {
      act: {
        label: strings.sendPickSpace,
        run: () =>
          openSpacePicker($('alert').querySelector('button')!, others, (space) => {
            void (async () => {
              // Règle « Captures HTML » de l'espace choisi, comme au popup : dite avant l'envoi
              const rule = parseHtmlCapture(await htmlCaptureSetting(space.id));
              const refused = pages
                .map((p) => ({ host: hostOf(p.url), verdict: htmlCaptureVerdict(rule, hostOf(p.url)) }))
                .find((v) => v.verdict !== 'ok');
              if (refused) {
                const rest = others.filter((w) => w.id !== space.id);
                const what = (
                  refused.verdict === 'disabled' ? strings.sendHtmlOffSpace : strings.sendHtmlOffDomain
                )
                  .replace('{space}', space.name)
                  .replace('{domain}', refused.host);
                // « Choisissez un autre espace. » seulement s'il en existe un autre
                const why = `${what} ${rest.length ? strings.sendHtmlOffPick : strings.sendHtmlOffAsk}`;
                if (rest.length) return pickSpace(why, rest);
                feedback.error(null);
                return alertMsg(why);
              }
              await moveCapture('html', space.id);
              target.workspaceId = space.id;
              target.folderId = null;
              void loadLimit();
              alertMsg(strings.sendMoved.replace('{space}', space.name), { info: true });
              send.textContent = strings.sendInSpace.replace('{space}', space.name);
              waitingSpace = false;
              feedback.error(null);
              send.disabled = false;
            })();
          }),
      },
    });
  };

  // Titre : celui donné au départ, sinon « Capture du 23 nov. 2026 »
  const given = target.title && target.title !== 'Nouvelle démo' ? target.title : '';
  const date = shortDate(new Date());
  const title = $<HTMLInputElement>('vt');
  title.value = given || fmt(s.nameDefault, { date });
  title.addEventListener('input', () => title.value.trim() && titleError(false));

  // Type : choisi dans « Nouvelle démo » (métadonnées du compte) ; à défaut, Sandbox quand les pages
  // sont reliées entre elles
  const chosen = await supabase.auth
    .getUser()
    .then(({ data }) => data.user?.user_metadata?.content_type as unknown)
    .catch(() => null);
  const linked = pages.length > 2 && pages.filter((p) => p.clickSel).length < pages.length - 1;
  // EXT-02 §1.2 : « HTML guidée » ou « Sandbox » choisi dans le popup au démarrage, prioritaire
  const asked = (await browser.storage.local.get('fd.htmlKind'))['fd.htmlKind'] as unknown;
  kind =
    asked === 'sandbox' || asked === 'guided'
      ? asked
      : chosen === 'sandbox'
        ? 'sandbox'
        : chosen === 'html'
          ? 'guided'
          : linked
            ? 'sandbox'
            : 'guided';
  if (target.appendTo) {
    // Capture lancée depuis un Sandbox de l'app : les pages s'y ajoutent, ni titre ni type à choisir
    $('kind').hidden = true;
    $('kind-help').hidden = true;
    $('name-field').hidden = true;
    $('vhead').classList.add('is-append');
    let name = '';
    // Type de la démo visée : un Sandbox reçoit des pages, une démo HTML guidée des étapes
    let toSandbox = !!target.toSandbox || kind === 'sandbox';
    try {
      const { data } = await supabase
        .from('demos')
        .select('title, kind')
        .eq('id', target.appendTo)
        .maybeSingle();
      name = data?.title ?? target.appendTitle ?? '';
      if (typeof data?.kind === 'string') toSandbox = data.kind === 'sandbox';
    } catch {
      /* nom illisible : celui choisi dans le popup, sinon libellé sans nom */
      name = target.appendTitle ?? '';
    }
    // EXT-02 §8.4 : ajout à une démo ouverte dans l'éditeur : destination et « Ajouter n étapes »
    const add = target.addTo;
    // Décision UX du 19/12 : « Vérifier les étapes » ou « Vérifier les pages » ; le mot « Sandbox » ne
    // s'affiche que si la démo visée en est un
    const heading = toSandbox ? s.titlePages : s.titleSteps;
    document.title = heading;
    $('h1').textContent = heading;
    // Recette UX : pour un ajout, la ligne de destination reste seule (plus de libellé « Type ») et porte
    // l'icône du type de la démo d'arrivée
    $('vk').hidden = true;
    // E10 : le type est celui de la démo visée, en lecture seule (carte sans rond)
    $('kind-fixed').replaceChildren(
      h('span', { class: 'show-ic', 'aria-hidden': 'true' }, icon(toSandbox ? Box : Route)),
      h('b', {}, toSandbox ? s.sandbox : s.guided),
      h('span', { class: 'mu show-d' }, s.showFixed),
    );
    $('kind-fixed').hidden = false;
    $('kline').replaceChildren(
      icon(toSandbox ? Box : Code),
      add
        ? (add.after ? strings.addDestAfter : strings.addDestStart)
            .replace('{{demo}}', add.title)
            .replace('{{n}}', String(add.after?.n ?? ''))
            .replace('{{title}}', add.after?.title ?? '')
        : toSandbox
          ? name
            ? fmt(s.append, { name })
            : s.appendUnnamed
          : name
            ? fmt(s.appendSteps, { name })
            : s.appendStepsUnnamed,
    );
    $('kline').hidden = false;
    // Plus de « Envoyer » pour un ajout : « Ajouter n étapes », ou « Ajouter n pages » pour un Sandbox
    const label = () => {
      if (send.getAttribute('aria-busy') === 'true') return;
      const n = toSend().length;
      const one = toSandbox && !add ? s.addPages_one : strings.addSend_one;
      const other = toSandbox && !add ? s.addPages_other : strings.addSend_other;
      send.textContent = (isOne(n) ? one : other).replace('{{count}}', String(n));
    };
    label();
    // Une page retirée ou gardée change le nombre d'étapes ou de pages ajoutées
    document.addEventListener('click', () => requestAnimationFrame(label));
  } else renderKind();

  drawn = true;
  renderAll();
  ready();

  /**
   * r082 (spec ext-038-retours) : dès le clic, « Préparation… » avec un indicateur ; « Supprimer la capture »
   * indisponible.
   * 0.4.25 (spec extension-0425-nouvel-utilisateur, P2-8) : un seul texte, dans le bouton, « Préparation… » puis
   * « Envoi 1 sur 3… » (le compte commence à 1). La largeur du bouton est celle de son texte le plus long : il ne
   * change pas de taille et n'est jamais coupé. La zone `#progress` (lue, pas affichée) annonce les seuls
   * changements d'étape.
   */
  let label: Node[] = [];
  const spin = (text: string) =>
    send.replaceChildren(h('span', { class: 'send-spin' }, icon(LoaderCircle)), text);
  const live = (text: string) => {
    if ($('progress').textContent !== text) $('progress').textContent = text;
  };
  /**
   * E14 : largeur du bouton, celle de son texte le plus long (libellé du moment, « Préparation… », « Envoi n sur
   * n… », « Réessayer », « Envoyé ») : il ne change jamais de taille, du premier affichage au résultat.
   */
  function sizeSend(total: number) {
    const now = [...send.childNodes];
    send.style.minWidth = '';
    let widest = send.getBoundingClientRect().width;
    const tries: Array<() => void> = [
      () => spin(s.preparing),
      () => spin(fmt(s.sendingN, { n: total, total })),
      () => send.replaceChildren(feedback.retryLabel(strings.sendRetry)),
      () => send.replaceChildren(feedback.sentLabel(s.sent)),
    ];
    for (const show of tries) {
      show();
      widest = Math.max(widest, send.getBoundingClientRect().width);
    }
    send.replaceChildren(...now);
    send.style.minWidth = `${Math.ceil(widest)}px`;
  }
  sizeSend(toSend().length);
  function busy(on: boolean, total = 0) {
    if (on) {
      label = [...send.childNodes];
      sizeSend(total);
      spin(s.preparing);
      send.setAttribute('aria-busy', 'true');
      send.setAttribute('aria-disabled', 'true');
      live(s.livePreparing);
    } else {
      // La largeur mesurée reste : le résultat (« Réessayer », « Envoyé ») s'affiche à la même taille
      send.replaceChildren(...label);
      send.removeAttribute('aria-busy');
      send.removeAttribute('aria-disabled');
    }
    $<HTMLButtonElement>('delete').disabled = on;
  }

  send.addEventListener('click', async () => {
    if (send.getAttribute('aria-busy') === 'true' || sent) return;
    if (!target.appendTo && !title.value.trim()) {
      titleError(true);
      title.focus();
      return;
    }
    const batch = toSend();
    if (!batch.length) return alertMsg(s.noPageLeft);
    busy(true, batch.length);
    feedback.begin();
    hideToast();
    alertMsg(null);
    stopBack();
    try {
      // r013 : l'app qui montre la capture sait que l'envoi est en cours, coupé, ou fini
      await markSending();
      const { demoId, dropped, stepIds } = await sendHtml(
        batch,
        {
          workspaceId: target.workspaceId,
          title: title.value.trim(),
          kind: target.appendTo ? 'sandbox' : kind,
          appendTo: target.appendTo,
          folderId: target.folderId ?? null,
          demoId: target.demoId ?? null,
          skipped: kind === 'sandbox' || target.appendTo ? skippedPages() : undefined,
        },
        // `done` pages arrivées (0 : la préparation est finie) : la suivante est en cours d'envoi
        (done) => {
          spin(fmt(s.sendingN, { n: Math.min(done + 1, batch.length), total: batch.length }));
          feedback.progress(done, batch.length);
          live(s.liveSending);
        },
      );
      await markSent(demoId);
      await noteSent(demoId, title.value.trim() || (target.title ?? ''));
      await htmlStore.clear();
      await browser.storage.local.remove(['fd.htmlReview', 'fd.attach']);
      // L60 §3 : « ready » : toast « Démo prête » et étapes « Nouvelle » dans l'éditeur (nouvelle démo)
      const url = `${APP_URL.replace(/\/$/, '')}/#/demos/${demoId}/edit${target.addTo || target.appendTo ? '' : `?ready=${batch.length}`}`;
      void supabase
        .rpc('extension_report', { p_version: browser.runtime.getManifest().version, p_demo: demoId })
        .then(
          () => undefined,
          () => undefined,
        );
      // EXT-02 §8.4 : l'éditeur lit les étapes créées et les place ; l'extension lui rend la main
      let back: { windowId?: number } | null = null;
      if (target.addTo) {
        const t = (await browser.storage.local.get(ADD_KEY))[ADD_KEY] as AddTarget | undefined;
        if (t && t.demoId === demoId) {
          await browser.storage.local.set({ [ADD_KEY]: { ...t, state: 'sent', stepIds } });
          back =
            t.editorTabId !== null
              ? ((await browser.tabs.update(t.editorTabId, { active: true }).catch(() => null)) ?? null)
              : null;
        }
      }
      // E14 : l'état d'envoi dure au moins 800 ms, puis « Envoyé » se lit avant l'ouverture de la démo
      await feedback.settle();
      busy(false);
      $<HTMLButtonElement>('delete').disabled = true;
      sent = true;
      send.replaceChildren(feedback.sentLabel(s.sent));
      send.setAttribute('aria-disabled', 'true');
      live(s.liveSent);
      await feedback.sent();
      if (!dropped.length) {
        if (back) {
          if (back.windowId !== undefined)
            await browser.windows.update(back.windowId, { focused: true }).catch(() => undefined);
          const self = await browser.tabs.getCurrent();
          if (self?.id !== undefined) return void browser.tabs.remove(self.id);
        }
        location.href = url;
        return;
      }
      // §2.4 : le serveur a retiré un élément gardé ; on le dit avant d'ouvrir la démo
      send.disabled = true;
      $('progress').textContent = '';
      const open = h('a', { class: 'bt', href: url }, s.openDemo);
      $('srv').replaceChildren(
        icon(TriangleAlert, 20),
        h(
          'div',
          {},
          h('b', {}, plural(s.srv_one, s.srv_other, dropped.length)),
          ...dropped.map((d) => h('span', { class: 'mu' }, fmt(s.srvLink, { label: d.label, host: d.host }))),
        ),
        open,
      );
      $('srv').hidden = false;
      scrollTo({ top: 0 });
      open.focus();
    } catch (err) {
      await markStopped();
      // E14 : même après un échec immédiat, l'état d'envoi s'est vu (800 ms au moins)
      await feedback.settle();
      busy(false);
      feedback.failed();
      $('progress').textContent = '';
      // Refus que réessayer ne règle pas (session, droits, limite, poids) : sa cause, les captures restent.
      // D2 : session expirée, « Se reconnecter » ouvre la connexion ; au retour, l'écran propose de reprendre.
      // D6 : panne du serveur, réessayer peut marcher : le bouton le dit
      const offline = navigator.onLine === false;
      const kind = offline ? null : refusalKind(err);
      // D3 : droits retirés sur l'espace d'une nouvelle démo pas encore créée : elle peut aller dans un autre
      const movable = kind === 'forbidden' && !target.appendTo && !target.addTo && (await canMove('html'));
      const others = movable ? await otherSpaces(target.workspaceId) : [];
      const space = await spaceName(target.workspaceId);
      // D4, refus en cours d'envoi : ce qui est déjà dans la démo, ce qui reste ici, et « Ouvrir la démo »
      const plan = kind === 'planSteps' ? await loadHtmlPlan(batch.map((p) => p.order)) : null;
      const arrived = plan?.done.length ?? 0;
      const text = others.length
        ? refusalText('forbidden', space, false)
        : arrived > 0
          ? limitReached(arrived, batch.length)
          : sendFailure(err, strings.sendServer, !!target.appendTo, space);
      if (text === strings.sendServer) send.replaceChildren(feedback.retryLabel(strings.sendRetry));
      else send.textContent = s.send;
      // E13 : le message d'un envoi échoué s'affiche dans la barre du bas, à gauche du bouton
      if (kind === 'session') {
        feedback.error(text, { label: strings.sendReconnect, run: () => void openReconnect() });
        // EC-01 : l'envoi échouerait à coup sûr ; inactif, avec la raison, jusqu'au retour de la connexion
        waitingSpace = true;
        send.disabled = true;
        stopBack = watchReconnect(() => {
          feedback.error(null);
          alertMsg(strings.sendReconnected, { info: true });
          send.textContent = strings.sendResume;
          waitingSpace = false;
          send.disabled = false;
        });
      } else if (others.length) pickSpace(text, others);
      else if (arrived > 0 && plan)
        feedback.error(text, {
          label: strings.limitOpenDemo,
          run: () =>
            void browser.tabs.create({ url: `${APP_URL.replace(/\/$/, '')}/#/demos/${plan.demoId}/edit` }),
        });
      else feedback.error(text);
    }
  });

  $('delete').addEventListener('click', async () => {
    if (!(await ask(s.deleteTitle, s.deleteBody, s.deleteOk, true))) return;
    await htmlStore.clear();
    await browser.storage.local.remove('fd.htmlReview');
    window.close();
  });
}
void main();
