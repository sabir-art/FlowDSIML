import { openExternal } from './openExternal';
import { mediaPublicUrl } from './config';
import type { ComponentChildren } from 'preact';
import { Info, MousePointerClick, Plus } from 'lucide-preact';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { hasHtmlMask } from '@flowdsiml/core';
import type { Rect, SandboxSettings, Step } from '@flowdsiml/manifest';
import {
  FRAME_SANDBOX,
  buildLiveHost,
  htmlText,
  liveErrorPage,
  liveVerdict,
  buildSrcdoc,
  mergeChunks,
  mergeFrames,
  mergeResponses,
  pageKey,
  scrollZonesOf,
  parseFromFrame,
  type FrameOp,
  type LivePage,
  type ToFrame,
} from '@flowdsiml/player-core';
import { fmt, type Dict } from './i18n';
import { VideoButton } from './VideoButton';
import { useHtmlPan } from './htmlPan';
import { VideoLayer } from './VideoLayer';

/** Hauteur du bouton d'un encart vidéo dans la page, et la plus petite acceptée à l'écran (spec vivant-video §7). */
const NOTE_BUTTON = 44;
const NOTE_BUTTON_MIN = 32;

/** L49 §4 : seules les adresses https peuvent être ouvertes (même règle que l'éditeur et la base). */
const EXTLINK_RE = /^https:\/\/[^\s"'<>]+$/;

/**
 * A8 (L20) : étape HTML. La page capturée est rendue en iframe srcdoc sandbox (origine opaque, CSP
 * stricte, notre seul script) à la taille capturée, mise à l'échelle du lecteur. Elle reste du vrai
 * texte, lisible par un lecteur d'écran ; les éléments masqués sont retirés du rendu.
 * Démo guidée : la page prend la scène des captures (même cadre, même largeur, bulle de l'étape posée
 * par le lecteur) ; liens vers une étape. Sandbox : navigation libre entre les pages reliées, avec sa
 * barre (pages clés, « Zones cliquables »).
 * EXT-02 §3 : la bascule « Zones cliquables » (touche H) entoure en bleu les éléments reliés ; un clic à
 * côté les illumine un instant et affiche « Aucun lien à cet endroit » avec leur nombre.
 */
/**
 * Sandbox v2 : enregistrements vivants déjà lus (une fois par adresse signée, pour toute la visite). Un
 * enregistrement illisible est retiré du cache : la page reste inerte.
 */
const liveCache = new Map<string, Promise<LivePage>>();
function loadLive(url: string): Promise<LivePage> {
  let p = liveCache.get(url);
  if (!p) {
    p = fetch(url).then((r) =>
      r.ok ? (r.json() as Promise<LivePage>) : Promise.reject(new Error(String(r.status))),
    );
    liveCache.set(url, p);
    p.catch(() => liveCache.delete(url));
  }
  return p;
}

/** Choix « Zones cliquables » gardé dans le navigateur (par personne). */
const ZONES_KEY = 'tc.player.zones';
const readZones = () => {
  try {
    return localStorage.getItem(ZONES_KEY) === '1';
  } catch {
    return false;
  }
};
/** La ligne « telle qu'à la capture » a été annoncée : une fois par visite, pas à chaque page. */
let asisSaid = false;

export function HtmlStep({
  step,
  t,
  sub,
  sandbox,
  onGo,
  status,
  target = null,
  onHit,
  overlay,
  onAddZone,
  chrome,
  livePages = [],
  onMiss,
  phone = false,
  full = false,
  onUnfull,
}: {
  step: Step;
  t: Dict;
  sub: (s: string) => string;
  /** Réglages du Sandbox (null : démo guidée). */
  sandbox: SandboxSettings | null;
  onGo: (stepId: string) => void;
  /** Sandbox : « n pages clés vues sur N ». */
  status?: string;
  /** A8 guide : zone visée par la bulle courante (sélecteur unique, sinon rect de secours). */
  target?: { sel: string | null; rect: Rect } | null;
  /** A8 guide : clic du visiteur dans la zone visée. */
  onHit?: () => void;
  /**
   * A8 guide : calque posé sur la page, avec la zone visée en fractions du cadre (null : pas encore
   * située) et found (false : sélecteur introuvable, la zone est le rect de secours).
   */
  overlay?: (box: Rect | null, found: boolean) => ComponentChildren;
  /**
   * EXT-02 §3.3, aperçu de l'éditeur seulement : « Ajouter une zone » quand la page n'a aucune zone
   * cliquable. Absent dans le lecteur public (l'encart n'y apparaît jamais).
   */
  onAddZone?: () => void;
  /**
   * Lot B (recette UX §3.4) : Sandbox, cadre du navigateur au-dessus de la page, avec l'adresse de la
   * page courante (absent : sans cadre).
   */
  chrome?: { style: 'light' | 'dark' | 'minimal'; dots: boolean; address: string | null };
  /**
   * Sandbox v2 : pages vivantes de la démo (étape et adresse de son enregistrement). Sert aux réponses
   * rejouées (celles de toute la démo) et à la navigation par adresse.
   */
  livePages?: Array<{ id: string; url: string }>;
  /**
   * Démo HTML guidée (spec html-guidee-copie-fixe) : clic hors de l'élément montré. Aucun message : le lecteur
   * rappelle la bulle de l'étape.
   */
  onMiss?: () => void;
  /** VT-01 : petit écran, la page est agrandie et se déplace au doigt. */
  phone?: boolean;
  /** « Voir tout l'écran » : la page entière, réduite à la largeur (démo guidée). */
  full?: boolean;
  /** Deux doigts sur la page entière : elle s'agrandit, « Voir tout l'écran » revient. */
  onUnfull?: () => void;
}) {
  const h = step.html!;
  const ht = t.html;
  const frame = useRef<HTMLIFrameElement | null>(null);
  /**
   * Recette UX r076 (P2) : la copie fixe s'affiche tout de suite ; la page vivante se charge dessous, invisible et
   * inerte (probe), et prend la place dès qu'elle a rendu l'écran ; sinon elle est retirée à 6 s (spec vivant-repli §2).
   */
  const probe = useRef<HTMLIFrameElement | null>(null);
  const [liveDoc, setLiveDoc] = useState<string | null>(null);
  /** trial : la page vivante est à l'essai sous la copie fixe ; live : elle a pris la place. */
  /** La page vivante reste à l'écran le temps que sa copie fixe se charge, cachée : aucun écran blanc entre les deux. */
  const [swap, setSwap] = useState(false);
  const [phase, setPhase] = useState<'fixed' | 'trial' | 'live'>('fixed');
  const phaseRef = useRef<'fixed' | 'trial' | 'live'>('fixed');
  const probeZones = useRef<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  /** Sandbox v2 : adresse d'une page capturée → étape ; une navigation vers la page elle-même la recharge. */
  const navMap = useRef(new Map<string, string>());
  const [reload, setReload] = useState(0);
  /** Page rejouée avec ses scripts (pas de « zone cliquable » à ajouter : la page réagit elle-même). */
  const [isLive, setIsLive] = useState(false);
  const isLiveRef = useRef(false);
  /**
   * r076 : la page vivante n'a pas rendu l'écran capturé (page blanche, page de connexion : sa session n'est
   * jamais publiée ; erreur du site) ; la copie fixe reste, avec une ligne neutre sous la scène (vivant-repli §3).
   */
  const [fellBack, setFellBack] = useState(false);
  const fellBackRef = useRef(false);
  /** Le visiteur était dans la page (clavier) quand sa copie fixe l'a remplacée : il y reste. */
  const keepFocus = useRef(false);
  /** Copie fixe de l'étape, lue une seule fois (repli, ou page sans enregistrement vivant). */
  const fixedRef = useRef<Promise<string> | null>(null);
  /** Texte de la copie fixe, comparé à chaque mesure de la page vivante : lu une seule fois. */
  const fixedTextRef = useRef<Promise<string> | null>(null);
  // Seul le Sandbox lit l'enregistrement vivant (D16). Une démo HTML guidée montre la copie fixe de chaque étape,
  // celle de la capture, même si l'enregistrement existe : déjà publiées comprises (spec html-guidee-copie-fixe)
  // Un contenu masqué dans l'éditeur l'est dans la copie fixe : la page garde sa copie fixe
  const live = sandbox && !hasHtmlMask(h.ops) ? (h.live ?? null) : null;
  const liveKey = livePages.map((p) => `${p.id}:${p.url}`).join('|');
  const [toast, setToast] = useState<string | null>(null);
  /** EXT-02 §3 : nombre de zones cliquables de la page (null : pas encore compté), bascule, message. */
  const [zones, setZones] = useState<number | null>(null);
  const [zonesOn, setZonesOn] = useState(readZones);
  const [miss, setMiss] = useState(false);
  const missTimer = useRef(0);
  /** Étapes dont la page a quitté son document : le visiteur n'est prévenu qu'une fois. */
  const leftSteps = useRef(new Set<string>());
  /** EXT-02 §3.3 : « Continuer sans zone » referme l'encart pour cette étape. */
  const [noZoneClosed, setNoZoneClosed] = useState(false);
  const toggleZones = useCallback((on?: boolean) => {
    setZonesOn((cur) => {
      const next = on ?? !cur;
      try {
        localStorage.setItem(ZONES_KEY, next ? '1' : '0');
      } catch {
        /* préférence non gardée */
      }
      return next;
    });
    setMiss(false);
  }, []);
  /** L49 §4 : lien externe autorisé en attente de confirmation (adresse de l'opération). */
  const [leave, setLeave] = useState<string | null>(null);
  /** Vidéo lue par-dessus la page (identifiant contrôlé par parseFromFrame). */
  const [video, setVideo] = useState<string | null>(null);
  /** Vidéos visibles de la page vivante, dans son ordre ; celles de l'essai attendent qu'elle se montre. */
  const [videos, setVideos] = useState<string[]>([]);
  const probeVideos = useRef<string[]>([]);
  /** Bouton du lecteur qui a ouvert la vidéo ; null : l'encart de la page. */
  const videoFrom = useRef<HTMLElement | null>(null);
  const openVideo = useCallback((id: string, from: HTMLElement | null) => {
    videoFrom.current = from;
    setVideo(id);
  }, []);
  const closeVideo = useCallback(() => {
    setVideo(null);
    if (videoFrom.current?.isConnected) return videoFrom.current.focus();
    // Le focus revient à la page (la scène), puis au bouton de l'encart, que la page retrouve
    frame.current?.focus();
    frame.current?.contentWindow?.postMessage({ fd: 1, t: 'video-focus' } satisfies ToFrame, '*');
  }, []);
  const [scale, setScale] = useState(1);
  const [ready, setReady] = useState(false);
  /** A8 guide : zone visée, en px de la page (avant mise à l'échelle) ; found : élément trouvé. */
  const [spot, setSpot] = useState<{ rect: Rect; found: boolean; font?: number } | null>(null);
  const [boxW, setBoxW] = useState(0);
  const vw = h.viewport?.w ?? 1280;
  const vh = h.viewport?.h ?? 800;
  /** Démo guidée : la page tient dans la scène des captures (taille donnée par la feuille de style). */
  const guided = !sandbox;
  /** VT-01 : page agrandie dans un cadre de hauteur libre (sinon, réduite pour tenir dans la scène). */
  const zoomed = phone && !(guided && full);
  const [view, setView] = useState({ w: 0, h: 0 });
  const targetKey = target ? JSON.stringify(target) : '';
  const pan = useHtmlPan({
    on: zoomed,
    view,
    spot,
    free: !guided,
    fit: scale,
    page: { w: vw, h: vh },
    key: `${step.id}|${targetKey}`,
  });
  const { pinch, reset: resetPan } = pan;
  const fullRef = useRef(onUnfull);
  fullRef.current = zoomed ? undefined : onUnfull;
  useEffect(() => {
    if (full) resetPan();
  }, [full, resetPan]);
  /** Dernier rappel de bulle reçu (l'écouteur des messages n'est pas recréé à chaque rendu). */
  const onMissRef = useRef(onMiss);
  onMissRef.current = onMiss;

  /** Copie fixe de l'étape (HTML), lue une seule fois par étape. */
  const fixedHtml = useCallback(
    () =>
      (fixedRef.current ??= fetch(h.url).then((r) =>
        r.ok ? r.text() : Promise.reject(new Error(String(r.status))),
      )),
    [h.url],
  );
  /** r076 : la page vivante n'a pas rendu l'écran capturé ; elle est retirée, la copie fixe reste. */
  const fallBack = useCallback((keep = false) => {
    if (fellBackRef.current) return;
    setSwap(keep);
    fellBackRef.current = true;
    keepFocus.current = phaseRef.current === 'live' && document.activeElement === frame.current;
    phaseRef.current = 'fixed';
    isLiveRef.current = false;
    setPhase('fixed');
    setIsLive(false);
    if (!keep) setLiveDoc(null);
    setVideos([]);
    setFellBack(true);
    // Encarts vidéo de passage : gris, puisque la copie fixe reste
    frame.current?.contentWindow?.postMessage({ fd: 1, t: 'stay' } satisfies ToFrame, '*');
  }, []);
  /** Copie fixe prête : elle remplace la page vivante. */
  const endSwap = useCallback(() => {
    setSwap(false);
    setLiveDoc(null);
  }, []);
  // Copie fixe lente à se charger : la page vivante, figée ou vide, ne reste pas plus longtemps
  useEffect(() => {
    if (!swap) return;
    const timer = window.setTimeout(endSwap, 3000);
    return () => window.clearTimeout(timer);
  }, [swap, endSwap]);
  useLayoutEffect(() => {
    if (phase !== 'fixed' || swap || !keepFocus.current) return;
    keepFocus.current = false;
    frame.current?.focus({ preventScroll: true });
  }, [phase, swap]);
  /** r076 : la page vivante a rendu l'écran : elle prend la place de la copie fixe, sans recharger. */
  const goLive = useCallback(() => {
    if (phaseRef.current !== 'trial') return;
    phaseRef.current = 'live';
    isLiveRef.current = true;
    setPhase('live');
    setIsLive(true);
    setMiss(false);
    setZones(probeZones.current);
    setVideos(probeVideos.current);
  }, []);

  useEffect(() => {
    let alive = true;
    setDoc(null);
    setReady(false);
    setFailed(false);
    setZones(null);
    setMiss(false);
    setVideo(null);
    setVideos([]);
    probeVideos.current = [];
    setSwap(false);
    setFellBack(false);
    fellBackRef.current = false;
    isLiveRef.current = false;
    fixedRef.current = null;
    fixedTextRef.current = null;
    setLiveDoc(null);
    phaseRef.current = 'fixed';
    setPhase('fixed');
    probeZones.current = null;
    // Page vivante : rejouée avec ses scripts et les réponses de toute la démo ; sinon copie fixe
    const vivante = async () => {
      const list = (
        await Promise.all(
          livePages.map((p) =>
            loadLive(p.url)
              .then((page) => ({ id: p.id, page }))
              .catch(() => null),
          ),
        )
      ).filter((x): x is { id: string; page: LivePage } => !!x);
      const own = list.find((x) => x.id === step.id);
      if (!live || !own) throw new Error('LIVE_MISSING');
      navMap.current = new Map(list.map((x) => [pageKey(x.page.url), x.id]));
      const pages = list.map((x) => x.page);
      // D16 : tous les scripts de la page s'exécutent (la liste « gardés » n'est plus lue)
      return buildLiveHost({
        ...own.page,
        responses: mergeResponses(own.page, pages),
        chunks: mergeChunks(own.page, pages),
        frames: mergeFrames<LivePage, LivePage>(own.page, pages),
      });
    };
    setIsLive(false);
    // r076 (P2) : copie fixe d'abord ; la page vivante à l'essai dessous. Sans copie fixe lisible, la page vivante
    // s'affiche directement (comme avant).
    const fixed = fixedHtml().catch(() => null);
    const liveD = live ? vivante().catch(() => null) : Promise.resolve(null);
    void Promise.all([fixed, liveD]).then(async ([html, l]) => {
      const f = html === null ? null : await buildSrcdoc(html, !!l);
      if (!alive) return;
      if (f && l) {
        setDoc(f);
        setLiveDoc(l);
        phaseRef.current = 'trial';
        setPhase('trial');
      } else if (l) {
        setDoc(l);
        isLiveRef.current = true;
        setIsLive(true);
        phaseRef.current = 'live';
        setPhase('live');
      } else if (f) setDoc(f);
      else setFailed(true);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.url, live?.url, live?.keep.join(','), liveKey]);

  // Mise à l'échelle : la page garde sa largeur capturée et tient dans la scène, en largeur comme en
  // hauteur (comme les captures image) ; sinon elle débordait sur la barre du haut et les contrôles
  useEffect(() => {
    const el = box.current;
    // Lot B : en Sandbox, la page peut être dans un cadre de navigateur ; la mesure se fait sur l'étape
    const step = el?.closest<HTMLElement>('.p-html-step') ?? el?.parentElement;
    if (!el || !step) return;
    if (guided) {
      // La scène a déjà sa taille (proportions de la page capturée) : la page la remplit
      const fit = new ResizeObserver(() => {
        const w = el.clientWidth;
        if (!w) return;
        setScale(w / vw);
        setBoxW(w);
        setView({ w, h: el.clientHeight });
      });
      fit.observe(el);
      return () => fit.disconnect();
    }
    const wrap = el.closest<HTMLElement>('.p-stage-wrap');
    const ro = new ResizeObserver(() => {
      const full = step.clientWidth;
      let availH = Infinity;
      if (wrap) {
        const cs = getComputedStyle(wrap);
        // Hauteur de la scène, moins ce qui accompagne le cadre (repère « page interactive »)
        availH =
          wrap.clientHeight -
          parseFloat(cs.paddingTop) -
          parseFloat(cs.paddingBottom) -
          (step.offsetHeight - el.offsetHeight);
      }
      if (phone) setView({ w: full, h: Number.isFinite(availH) ? Math.max(200, Math.floor(availH)) : vh });
      const s = Math.min(1, full / vw, availH > 0 ? availH / vh : 1);
      setScale(s);
      setBoxW(Math.min(full, Math.floor(vw * s)));
    });
    ro.observe(step);
    if (wrap) ro.observe(wrap);
    return () => ro.disconnect();
  }, [vw, vh, guided, phone, zoomed]);

  /** Opérations envoyées à la page : variables résolues, images https ou data:image seulement. */
  const ops = useMemo<FrameOp[]>(
    () =>
      h.ops
        // L28 051 : image remplacée prise dans la médiathèque de l'espace (fichier public)
        .map((o) =>
          o.op === 'image' && typeof o.value === 'string' && /^[0-9a-f-]{36}\//.test(o.value)
            ? { ...o, value: mediaPublicUrl(o.value) }
            : o,
        )
        .filter(
          (o) => o.op !== 'image' || (typeof o.value === 'string' && /^(https:|data:image\/)/.test(o.value)),
        )
        // L49 §4 : lien externe autorisé seulement vers une adresse https
        .filter((o) => o.op !== 'extlink' || (typeof o.value === 'string' && EXTLINK_RE.test(o.value)))
        .map((o) => ({
          id: o.id,
          sel: o.sel,
          op: o.op,
          ...(o.sels ? { sels: o.sels } : {}),
          ...(o.fit ? { fit: o.fit } : {}),
          // Style et graphique : objets revalidés dans la page (liste blanche, valeurs numériques)
          value: o.op === 'text' ? sub(typeof o.value === 'string' ? o.value : '') : o.value,
        })),
    [h.ops, sub],
  );

  useEffect(() => {
    const initMsg = (): ToFrame => ({
      fd: 1,
      t: 'init',
      mode: 'player',
      ops,
      autoLinks: sandbox?.autoLink ? h.links : [],
      unlinked: sandbox ? sandbox.unlinked : 'toast',
      ...(phone ? { pan: true } : {}),
      ...(h.scroll ? { at: h.scroll } : {}),
    });
    function onMessage(e: MessageEvent) {
      // r076 (P2) : page vivante à l'essai, invisible : seuls comptent son départ, ses zones et ses mesures
      const pw = probe.current?.contentWindow;
      if (pw && e.source === pw && phaseRef.current === 'trial') {
        const m = parseFromFrame(e.data);
        if (m?.t === 'ready')
          // Zones internes remises en place pendant l'essai, avant que la page se montre
          void fixedHtml()
            .then(scrollZonesOf)
            .catch(() => [])
            .then((scroll) => pw.postMessage({ ...initMsg(), scroll }, '*'));
        else if (m?.t === 'zones') probeZones.current = m.n;
        else if (m?.t === 'videos') probeVideos.current = m.ids;
        else if (m?.t === 'gone') fallBack();
        else if (m?.t === 'health')
          void (fixedTextRef.current ??= fixedHtml().then(htmlText))
            .then((text) => {
              if (phaseRef.current !== 'trial') return;
              const v = liveVerdict(m, text);
              if (v === 'live') goLive();
              else if (v === 'fixed') fallBack();
            })
            .catch(() => goLive());
        return;
      }
      const win = frame.current?.contentWindow;
      if (!win || e.source !== win) return;
      const m = parseFromFrame(e.data);
      if (!m) return;
      if (m.t === 'ready') {
        // Origine opaque : seule la cible « * » est possible ; aucun secret n'est transmis
        win.postMessage(initMsg(), '*');
        if (fellBackRef.current) win.postMessage({ fd: 1, t: 'stay' } satisfies ToFrame, '*');
        setReady(true);
      } else if (m.t === 'gone') {
        // La page vivante a quitté son document : sa copie fixe la remplace (erreur affichée si elle est illisible)
        if (phaseRef.current !== 'live') return;
        fallBack();
        fixedHtml().then(
          () => {
            // Spec vivant-cadres §2 : une seule fois par étape, 6 s
            if (leftSteps.current.has(step.id)) return;
            leftSteps.current.add(step.id);
            setMiss(false);
            setToast(ht.left);
            window.setTimeout(() => setToast((x) => (x === ht.left ? null : x)), 6000);
          },
          () => {
            setDoc(null);
            setFailed(true);
          },
        );
      } else if (m.t === 'blank' || m.t === 'stuck') {
        // Écran vide, ou geste qui attend un script absent de la capture : jamais un cadre blanc ni figé
        if (phaseRef.current === 'live') fallBack(true);
      } else if (m.t === 'health') {
        // Page montrée trop tôt : l'application a remplacé l'écran capturé par une erreur avant tout geste du visiteur
        // (sa page d'erreur : tout de suite ; un autre écran : à la dernière mesure, il peut être de passage)
        if (phaseRef.current !== 'live' || m.touched) return;
        void fixedTextRef.current?.then((text) => {
          const last = m.last || liveErrorPage(m.text, text);
          if (phaseRef.current === 'live' && liveVerdict({ ...m, last }, text) === 'fixed') fallBack(true);
        });
      } else if (m.t === 'video') {
        // Jamais sans geste : un clic dans un cadre active aussi le lecteur qui le contient, un script seul non
        if (isLiveRef.current && navigator.userActivation?.isActive) openVideo(m.id, null);
      } else if (m.t === 'videos') setVideos(m.ids);
      else if (m.t === 'target') setSpot({ rect: m.rect, found: m.found, font: m.font });
      else if (m.t === 'pinch') {
        pinch(m);
        if (!m.start) fullRef.current?.();
      } else if (m.t === 'hit') onHit?.();
      else if (m.t === 'go') onGo(m.step);
      else if (m.t === 'nav') {
        // r076 : la page est remplacée par sa copie fixe, sa redirection (vers la connexion) ne mène nulle part
        if (fellBackRef.current) return;
        // Démo guidée : le parcours fait avancer, pas les liens de la page
        if (!sandbox) return;
        // Sandbox v2 : page capturée de même adresse ; elle-même : rechargée (stockage neuf)
        const id = navMap.current.get(pageKey(m.url));
        if (id === step.id) setReload((n) => n + 1);
        else if (id) onGo(id);
        // r076 : redirection au chargement vers une page non capturée (connexion) : pas de « Aucun lien »
        else if (sandbox?.unlinked !== 'none' && !m.auto) {
          setToast(null);
          setMiss(true);
          window.clearTimeout(missTimer.current);
          missTimer.current = window.setTimeout(() => setMiss(false), 5000);
        }
      } else if (m.t === 'zones') setZones(m.n);
      else if (m.t === 'zones-key') toggleZones();
      else if (m.t === 'unlinked' && m.ext) {
        setMiss(false);
        setToast(ht.outside);
        window.setTimeout(() => setToast(null), 3000);
      } else if (m.t === 'unlinked' && guided) {
        // Démo guidée : un clic à côté ne mène nulle part, sans message ; la bulle se rappelle
        onMissRef.current?.();
      } else if (m.t === 'unlinked') {
        // EXT-02 §3.2 : « Aucun lien à cet endroit », 5 s ou jusqu'au clic suivant
        setToast(null);
        setMiss(true);
        window.clearTimeout(missTimer.current);
        missTimer.current = window.setTimeout(() => setMiss(false), 5000);
      } else if (m.t === 'ext') {
        // L'adresse vient de l'opération publiée, jamais de la page
        const o = ops.find((x) => x.op === 'extlink' && x.id === m.id);
        if (o && typeof o.value === 'string') setLeave(o.value);
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [
    ops,
    sandbox,
    guided,
    h.links,
    onGo,
    ht,
    onHit,
    toggleZones,
    step.id,
    fallBack,
    fixedHtml,
    goLive,
    openVideo,
    phone,
    pinch,
  ]);

  // EXT-02 §3.1 : cadres des zones, aux couleurs du thème du lecteur
  useEffect(() => {
    const win = frame.current?.contentWindow;
    if (!win || !ready) return;
    const dark = !!box.current?.closest('.is-dark');
    const msg: ToFrame = { fd: 1, t: 'zones', show: zonesOn && (zones ?? 0) > 0, dark };
    win.postMessage(msg, '*');
  }, [ready, zonesOn, zones, phase]);
  // Touche H (hors champ de saisie) ; dans la page capturée, la touche est relayée par le cadre
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== 'h' || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if ((zones ?? 0) > 0) toggleZones();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zones, toggleZones]);
  // Le message disparaît au clic suivant, où qu'il soit
  useEffect(() => {
    if (!miss) return;
    const off = (e: MouseEvent) => {
      if (!(e.target as Element | null)?.closest?.('.p-html-miss')) setMiss(false);
    };
    window.addEventListener('click', off);
    return () => window.removeEventListener('click', off);
  }, [miss]);
  useEffect(() => () => window.clearTimeout(missTimer.current), []);

  // A8 guide : la page suit la zone visée et renvoie sa position (défilement, taille)
  useEffect(() => {
    const win = frame.current?.contentWindow;
    setSpot(null);
    if (!win || !ready) return;
    const msg: ToFrame = target
      ? { fd: 1, t: 'target', sel: target.sel, rect: target.rect, ...(phone ? { vh } : {}) }
      : { fd: 1, t: 'target', clear: true };
    win.postMessage(msg, '*');
  }, [ready, targetKey, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Spec vivant-repli §3 et §8 : page vivante qui n'a pas démarré, ou copie fixe imposée (contenu masqué)
  const asis = !guided && !swap && (fellBack || !!h.fixed || hasHtmlMask(h.ops));
  const asisRole = useRef(asisSaid ? undefined : ('status' as const));
  useEffect(() => {
    if (asis) asisSaid = true;
  }, [asis]);

  // Titre de la page d'origine : aperçu et versions d'avant ; une fois publiée, l'étape porte le nom donné par l'auteur
  const title = h.title || step.title || '';
  const frameName = fmt(ht as unknown as Record<string, string>, 'frame', { title }).replace(/\s*:\s*$/, '');
  /** Taille de la page (avant mise à l'échelle) et échelle affichées. */
  const shown = zoomed ? pan.page : { w: Math.max(vw, boxW / scale), h: vh };
  const k = zoomed ? pan.scale : scale;
  const frameStyle = { width: `${shown.w}px`, height: `${shown.h}px`, transform: `scale(${k})` };
  // Page agrandie : cachée le temps de trouver l'élément à montrer, pour ne pas la voir se déplacer
  const placing = zoomed && guided && !!target && ready && !spot;
  /** Cadre de l'élément et bulle : ils suivent la page agrandie ; sinon ils sont posés sur la scène, comme pour une capture. */
  const marks = overlay?.(
    spot && boxW > 0
      ? {
          x: spot.rect.x / shown.w,
          y: spot.rect.y / shown.h,
          w: spot.rect.w / shown.w,
          h: spot.rect.h / shown.h,
        }
      : null,
    spot?.found ?? true,
  );
  const page = (
    <>
      <div
        class={`${guided ? 'p-stage ' : ''}p-html-frame${zoomed ? ' is-pan' : ''}${zoomed && guided ? ' is-tall' : ''}`}
        ref={box}
        // r076 : copie fixe montrée à la place de la page vivante (repère des tests et de l'aperçu de l'éditeur)
        data-fd-fixed={fellBack ? '' : undefined}
        style={
          guided
            ? { '--ratio': String(vw / vh), ...(zoomed ? { '--tall-h': '9999px' } : {}) }
            : zoomed
              ? { height: `${view.h}px`, width: view.w ? `${view.w}px` : '100%' }
              : { height: `${Math.round(vh * scale)}px`, width: boxW ? `${boxW}px` : '100%' }
        }
      >
        {/* VT-01 : cadre qui défile et page à sa taille affichée ; sans effet hors du téléphone (display: contents) */}
        <div
          class="p-html-pan"
          ref={pan.box}
          // Zone qui défile : au clavier aussi
          {...(zoomed
            ? {
                tabIndex: 0,
                role: 'group',
                'aria-label': frameName,
              }
            : {})}
        >
          <div
            class={`p-html-page${placing ? ' is-placing' : ''}`}
            style={zoomed ? { width: `${shown.w * k}px`, height: `${shown.h * k}px` } : undefined}
          >
            {doc ? (
              <>
                {/* r076 (P2) : copie fixe (ou page seule), retirée quand la page vivante prend sa place */}
                {!(phase === 'live' && liveDoc) && (
                  <iframe
                    ref={(el) => {
                      if (el) frame.current = el;
                    }}
                    key={`${step.id}:${reload}`}
                    srcdoc={doc}
                    class={swap ? 'p-html-probe' : undefined}
                    onLoad={swap ? endSwap : undefined}
                    sandbox={FRAME_SANDBOX}
                    referrerpolicy="no-referrer"
                    title={frameName}
                    // Plus large que la capture : la page occupe toute la largeur (elle se réorganise)
                    style={frameStyle}
                  />
                )}
                {/* r076 (P2) : page vivante à l'essai, invisible et inerte, puis à la place de la copie fixe */}
                {liveDoc && (
                  <iframe
                    ref={(el) => {
                      if (!el) return;
                      if (phase === 'live') frame.current = el;
                      else probe.current = el;
                    }}
                    key={`live:${step.id}:${reload}`}
                    srcdoc={liveDoc}
                    sandbox={FRAME_SANDBOX}
                    referrerpolicy="no-referrer"
                    title={frameName}
                    class={phase === 'trial' ? 'p-html-probe' : undefined}
                    data-fd-probe={phase === 'trial' ? '' : undefined}
                    aria-hidden={phase === 'trial' ? 'true' : undefined}
                    tabIndex={phase === 'trial' ? -1 : undefined}
                    inert={phase === 'trial'}
                    style={frameStyle}
                  />
                )}
              </>
            ) : (
              <p class="p-html-state" role={failed ? 'alert' : 'status'}>
                {failed ? ht.error : ht.loading}
              </p>
            )}
            {zoomed && marks}
          </div>
        </div>
        {!zoomed && marks}
        <div class="p-html-toast" role="status" aria-live="polite">
          {toast ?? ''}
        </div>
        {/* Démo guidée : une bulle posée sur un élément fait avancer au clic, ce n'est pas une impasse */}
        {onAddZone && ready && zones === 0 && !isLive && !(target && !sandbox) && !noZoneClosed && (
          <div class="p-html-nozone" role="status">
            <Info aria-hidden="true" />
            <div class="p-html-nozone-tx">
              <b>{sandbox ? ht.noZoneTitleSandbox : ht.noZoneTitle}</b>
              <p>{sandbox ? ht.noZoneSandbox : ht.noZoneGuided}</p>
              <div class="p-html-nozone-acts">
                <button type="button" class="p-btn p-btn-primary" onClick={onAddZone}>
                  <Plus aria-hidden="true" />
                  {ht.addZone}
                </button>
                <button type="button" class="p-btn p-btn-secondary" onClick={() => setNoZoneClosed(true)}>
                  {ht.continueNoZone}
                </button>
              </div>
            </div>
          </div>
        )}
        <div class="p-html-miss" role="status" aria-live="polite">
          {miss && (
            <>
              <MousePointerClick aria-hidden="true" />
              <p class="p-html-miss-tx">
                <b>{ht.noLink}</b>
                <span>
                  {(zones ?? 0) === 0
                    ? ht.zonesNone
                    : zones === 1
                      ? ht.zonesOne
                      : fmt(ht as unknown as Record<string, string>, 'zonesMany', { n: String(zones) })}
                </span>
              </p>
              {(zones ?? 0) > 0 && !zonesOn && (
                <button type="button" class="p-html-miss-bt" onClick={() => toggleZones(true)}>
                  {ht.showZones}
                </button>
              )}
            </>
          )}
        </div>
      </div>
      {leave && <LeaveDialog url={leave} ht={ht} onClose={() => setLeave(null)} />}
      {video && <VideoLayer id={video} ht={ht} onClose={closeVideo} />}
    </>
  );
  // Démo guidée : ni titre ni barre sous la page (ils relèvent du Sandbox), comme une capture
  if (guided) return page;
  return (
    <div class="p-html-step">
      {chrome ? (
        // Cadre du navigateur collé à la page, pastilles de fenêtre à 6 px : écarts voulus (dessin du
        // cadre), exclus du contrôle des espacements §18.6
        <div class={`p-win p-win--${chrome.style} p-win--sb`} data-gap-exempt="">
          <div class="p-chrome" aria-hidden="true">
            <div class="p-tabs p-tabs--addr">
              {chrome.dots && chrome.style !== 'minimal' && (
                <span class="p-tabs-dots" data-gap-exempt="">
                  <i />
                  <i />
                  <i />
                </span>
              )}
              {chrome.address !== null && <span class="p-addr">{chrome.address}</span>}
            </div>
          </div>
          {page}
        </div>
      ) : (
        page
      )}
      <div class="p-html-bar">
        {/* Sandbox : le repère des pages clés tient la place du titre de l'étape */}
        {status ? (
          <p class="p-html-key" aria-live="polite">
            {status}
          </p>
        ) : (
          <span class="p-html-title" />
        )}
        {asis && (
          <p class="p-html-asis" role={asisRole.current}>
            <span title={ht.asCapturedWhy}>
              <Info aria-hidden="true" />
            </span>
            {ht.asCaptured}
          </p>
        )}
        {isLive && videos.length > 0 && scale * NOTE_BUTTON < NOTE_BUTTON_MIN && (
          <VideoButton ids={videos} ht={ht} onOpen={openVideo} />
        )}
        {/* Recette UX de l'étape 3 : une page vivante réagit elle-même, « Zones cliquables 0 » tromperait */}
        {/* VR-11a : copie fixe sans zone cliquable, la ligne ci-dessus suffit */}
        {!isLive && !swap && !(asis && !zones) && (
          <button
            type="button"
            class={`p-html-zones${zonesOn && (zones ?? 0) > 0 ? ' is-on' : ''}`}
            aria-pressed={zonesOn && (zones ?? 0) > 0}
            aria-keyshortcuts="H"
            disabled={(zones ?? 0) === 0}
            onClick={() => toggleZones()}
          >
            <MousePointerClick aria-hidden="true" />
            {ht.zones}
            <span class="p-html-zones-n">{zones ?? 0}</span>
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * L49 §4 : « Vous quittez la démo ». Le domaine affiché est celui de l'adresse réelle, jamais le texte
 * du lien (protection contre l'hameçonnage). « Rester dans la démo » a le focus ; « Ouvrir » ouvre un
 * nouvel onglet depuis le lecteur, sans opener ni referrer (la page capturée garde son sandbox).
 */
function LeaveDialog({ url, ht, onClose }: { url: string; ht: Dict['html']; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const stay = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    stay.current?.focus();
  }, []);
  let domain = '';
  try {
    domain = new URL(url).hostname;
  } catch {
    /* adresse déjà validée (https) */
  }
  return (
    <dialog
      ref={ref}
      class="p-leave"
      aria-labelledby="p-leave-t"
      aria-describedby="p-leave-b"
      onClose={onClose}
    >
      <h2 id="p-leave-t">{ht.leaveTitle}</h2>
      <p id="p-leave-b">
        {ht.leaveBody} <strong>{domain}</strong>
      </p>
      <div class="p-leave-acts">
        <button ref={stay} type="button" class="p-btn p-btn-secondary" onClick={() => ref.current?.close()}>
          {ht.leaveStay}
        </button>
        <button
          type="button"
          class="p-btn p-btn-primary"
          onClick={() => {
            openExternal(url, '_blank');
            ref.current?.close();
          }}
        >
          {ht.leaveOpen}
        </button>
      </div>
    </dialog>
  );
}
