import { watchFrames } from '@/lib/frames';
import { MENU_NOTE_KEY, SAME_SCREEN_KEY, captureFlag, setCaptureFlag } from '@/lib/captureFlags';
import { WAIT_COUNT_MS, WAIT_CSS, waitBubble } from '@/lib/htmlWait';
import { hiddenWhy } from '@/lib/anchor';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { browser } from 'wxt/browser';
import { GONE_CSS, goneText, showGone, watchExtension } from '@/lib/barGone';
import { themeHost } from '@/lib/appearance';
import { readPref } from '@/lib/pagePrefs';
import { stableSelector } from '@flowdsiml/core';
import { pageEmpty, watchScripts } from '@/lib/pendingScripts';
import { defaultHotspotTitle, hotspotRect, type TypedKind } from '@/lib/geometry';
import { clickKind } from '@/lib/labelText';
import { clickedLabel, fieldName, textField, typedInfo } from '@/lib/typedField';
import { captureHtml, documentUrl, pageSource } from '@/lib/htmlCapture';
import { fetchAssetTimed } from '@/lib/assetFetch';
import type { AssetKind } from '@/lib/assetPolicy';
import { collectLive, earlierReads, loadedCode, listenLive, usedResources } from '@/lib/liveCapture';
import { laterScripts } from '@/lib/liveChunks';
import { backdropFrames, collectFrames, liveWeight, pickFrames, type CopiedFrame } from '@/lib/liveFrames';
import { OVERLAY_RATIO, isVisible, mainHeading, menuShown, screenChangeParts } from '@/lib/screenChange';
import type { HtmlBarRequest } from '@/lib/messages';
import { barCount, lang, strings } from '@/lib/i18n';
import {
  BAR_CSS,
  CARD_CSS,
  barIcon,
  barMarkup,
  cardMarkup,
  ring,
  togglePause,
  errorIcon,
  wireBar,
  wireCard,
} from '@/lib/captureBar';
import { LINKED_CSS, wireLinked } from '@/lib/linkedPanel';
import { Box, CircleCheck, Code, Info, LoaderCircle } from 'lucide';

/**
 * A8 (L20) : barre de la capture HTML. Chaque page est copiée (DOM assaini, données remplacées) au
 * chargement après un clic qui navigue. Dans une application à page unique (routeur côté client, sans
 * rechargement), la page est copiée dès que l'adresse change après un clic, ou que l'écran change sans
 * changement d'adresse (lib/screenChange.ts), une fois l'affichage stabilisé. « Capturer cette page »
 * (Alt + Maj + M) reste disponible pour un état passager (menu ouvert, fenêtre). Le clic qui mène à la
 * page suivante devient un lien proposé.
 */
/** Après un clic : durée pendant laquelle un changement d'adresse sans rechargement est guetté. */
const WATCH_MS = 8000;
/**
 * Affichage stable : aucune modification du DOM pendant ce délai et aucune demande de la page en cours (au plus
 * SETTLE_MAX_MS d'attente).
 */
const SETTLE_MS = 500;
const SETTLE_MAX_MS = 5000;
/** r077 : la bulle « Capture de la page… » reste au moins ce temps (pas de clignotement sur une page rapide). */
const BUSY_MIN_MS = 600;
/** r079 : un clic est sans effet si rien ne bouge pendant ce délai ; sa carte reste NO_CHANGE_MS. */
const NO_CHANGE_WAIT_MS = 1500;
const NO_CHANGE_MS = 5000;
/** r079 : champs et contrôles de formulaire : un clic n'y change souvent rien de visible (focus, case cochée). */
const formControl = (el: Element) =>
  !!el.closest('input,textarea,select,label,option,[contenteditable=""],[contenteditable="true"]');
/** r079 : changement venu de l'extension (barre, anneau du clic), pas de la page. */
const fdUi = (n: Node | null) => !!(n instanceof Element ? n : n?.parentElement)?.closest('[data-fd-ui]');
const ours = (m: MutationRecord) =>
  fdUi(m.target) ||
  (m.type === 'childList' &&
    [...m.addedNodes, ...m.removedNodes].length > 0 &&
    [...m.addedNodes, ...m.removedNodes].every(fdUi));
/** Lot 15 (P2) : durée de la bulle « Même écran ». */
const SAME_SCREEN_MS = 6000;
/** r077 : « Prête » reste ce temps, puis disparaît. */
const READY_MS = 3000;
/** Sandbox v2 : document de l'enregistrement vivant, 10 Mo au plus (comme la copie). */
const LIVE_HTML_MAX = 10 * 1024 * 1024;

export default defineContentScript({
  matches: ['<all_urls>'],
  registration: 'runtime',
  main() {
    const w = window as unknown as { __fdHtmlBar?: boolean };
    if (w.__fdHtmlBar) return;
    w.__fdHtmlBar = true;
    const s = strings;
    const send = <T>(m: HtmlBarRequest) =>
      browser.runtime.sendMessage(m).catch(() => null) as Promise<T | null>;

    const host = document.createElement('div');
    host.setAttribute('data-fd-ui', '');
    // width:max-content : sans elle, « left:50% » limite la barre à la moitié de la fenêtre (contrôles superposés)
    host.style.cssText =
      'position:fixed;z-index:2147483647;left:50%;bottom:20px;transform:translateX(-50%);width:max-content';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        ${BAR_CSS}
        ${CARD_CSS}
        ${GONE_CSS}
        ${LINKED_CSS}
        .card{position:absolute;bottom:56px;left:50%;transform:translateX(-50%)}
        .cap:disabled{opacity:.6;cursor:progress}
        .toast{position:absolute;bottom:56px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:8px 14px;
          border-radius:10px;background:var(--fdb-bg);color:var(--fdb-fg);box-shadow:var(--fdb-shadow);
          font:500 13px system-ui,sans-serif}
        /* L64 §4 : la bulle (« Prête », information, erreur) suit l'apparence de la barre */
        /* Erreur : classe commune .fdb-err (BAR_CSS), avec son icône */
        /* r077 : bulle à deux lignes (titre, consigne), avec un indicateur de chargement ou une coche */
        .toast.xt{display:flex;align-items:center;gap:10px;text-align:left;white-space:nowrap;padding:10px 14px;
          max-width:min(420px,calc(100vw - 32px))}
        .toast.xt b{display:block;font:600 13px/1.3 system-ui,sans-serif}
        .toast.xt small{display:block;font:400 12px/1.4 system-ui,sans-serif;opacity:.85}
        .xtl{display:grid;place-items:center;width:28px;height:28px;border-radius:50%;flex:none}
        .xtl svg{width:16px;height:16px}
        .xbusy2{background:#fdf0dc;color:#9a5b00}
        .xbusy2 svg{animation:fd-spin 1s linear infinite}
        @keyframes fd-spin{to{transform:rotate(360deg)}}
        @media (prefers-reduced-motion:reduce){.xbusy2 svg{animation:none}}
        .xok2{background:#e3f2e1;color:#2f7d32}
        .cap[aria-disabled=true]{opacity:.5;cursor:progress}
        .bar.is-busy .dot{background:#c77700}
        /* Barre repliée (fit-1, posée par fitBar quand le contenu dépasse) : la phrase d'aide disparaît et
           « Autres pages » garde son icône et son compteur. Sous 600 px, la règle de LINKED_CSS réduit la barre
           au point, « Autres pages », Pause et Terminer. */
        .bar.fit-1 .mnote{display:none}
        .bar.fit-1 .lk-btn .lb{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
        ${WAIT_CSS}
        [hidden]{display:none!important}
      </style>
      <div class="toast" role="status" hidden></div>
      ${cardMarkup()}
      ${barMarkup({
        label: s.htmlBar,
        name: s.barHtml,
        middle: `<span class="note mnote">${s.barHtmlNote}</span>
          <button type="button" class="cap" title="${s.htmlShortcutCapture}">${s.barAddPage}</button>
          <span class="note chip tgt" hidden></span>`,
      })}`;
    document.documentElement.appendChild(host);
    // L64 §4 : apparence de la barre (Système, Clair, Sombre)
    themeHost(host);
    const $ = <T extends Element>(q: string) => root.querySelector(q) as T;
    const tgt = $<HTMLSpanElement>('.tgt');
    // L60 §2 : barre commune (état, pastille « 2 pages », Pause, Terminer, déplacement)
    const ui = wireBar(root, {
      name: s.barHtml,
      icon: Code,
      mover: host,
      onPause: togglePause,
      onStop: () => void send({ type: 'fd:html-stop' }),
      shortcut: true,
    });
    // Pages liées, variante B : dans le Sandbox, « Autres pages » prend la place de la phrase de la barre
    let linked: ReturnType<typeof wireLinked> | null = null;
    void readPref<string | null>('fd.htmlKind').then((kind) => {
      if (kind !== 'sandbox') return;
      ui.setName(s.barSandbox, s.barLabelSandbox, Box);
      const slot = $<HTMLSpanElement>('.mnote');
      slot.className = 'lk-slot';
      linked = wireLinked(root, {
        slot,
        send: (m) => send(m as HtmlBarRequest),
        onReview: () => void send({ type: 'fd:html-stop' }),
      });
      void linked.refresh();
    });
    // L60 §2 : carte « Étape n capturée » ; « Annuler » retire la dernière page
    const card = wireCard(root, {
      // CB-01 : une seule carte ou bulle à la fois au-dessus de la barre, la nouvelle remplace l'ancienne
      onShow: () => {
        clearTimeout(toastTimer);
        toast.hidden = true;
      },
      onUndo: (c) =>
        browser.runtime
          .sendMessage({ type: 'fd:undo-step', n: c.n })
          .then((st: unknown) => setCount((st as { steps?: number } | null)?.steps ?? pages))
          .catch(() => undefined),
    });
    void browser.runtime
      .sendMessage({ type: 'fd:status' })
      .then((st: unknown) => ui.setPaused(!!(st as { paused?: boolean } | null)?.paused))
      .catch(() => undefined);
    const capBtn = $<HTMLButtonElement>('.cap');
    const toast = $<HTMLDivElement>('.toast');
    // EXT-02 §8 : cible d'un ajout (« Démo CRM · après l'étape 3 »), à la suite du nombre de pages
    let target: string | null = null;
    let pages = 0;
    const setCount = (n: number) => {
      pages = n;
      ui.setCount(barCount('pages', n));
      tgt.textContent = target ?? '';
      tgt.title = target ?? '';
      tgt.hidden = !target;
    };
    setCount(0);
    let toastTimer = 0;
    function flash(text: string, err = false) {
      clearTimeout(toastTimer);
      card.hide();
      toast.className = err ? 'toast err fdb-err' : 'toast';
      toast.replaceChildren(...(err ? [errorIcon(), text] : [text]));
      toast.hidden = false;
      toastTimer = window.setTimeout(() => (toast.hidden = true), 3000);
    }
    /**
     * r077 : bulle de la capture en cours (« Capture de la page… » ou « Ajout de la page… »), qui reste tant que
     * la page se capture ; puis « Prête », 3 s. Pendant la capture : point orange, « Ajouter cette page »
     * indisponible.
     */
    function bubble(kind: 'busy' | 'add' | 'ready', waited = 0) {
      // 0.4.29 : la bulle d'attente compte le temps après 3 s, propose d'annuler après 20 s (lib/htmlWait.ts)
      if (kind !== 'ready') return wait.start(kind === 'add' ? s.htmlAdding : s.htmlCapturing);
      wait.stop();
      clearTimeout(toastTimer);
      card.hide();
      // Après une attente affichée (3 s et plus) : « Page copiée. Vous pouvez cliquer. »
      const long = waited >= WAIT_COUNT_MS;
      toast.className = 'toast xt';
      const ic = document.createElement('span');
      ic.className = 'xtl xok2';
      ic.append(barIcon(CircleCheck));
      const tx = document.createElement('span');
      tx.append(
        Object.assign(document.createElement('b'), {
          textContent: long ? s.htmlCopied : s.htmlReady,
        }),
        Object.assign(document.createElement('small'), {
          textContent: long ? s.htmlCopiedHint : s.htmlReadyHint,
        }),
      );
      toast.replaceChildren(ic, tx);
      toast.hidden = false;
      toastTimer = window.setTimeout(() => (toast.hidden = true), READY_MS);
    }
    /** Bulle d'information (icône info, titre, ligne), affichée `ms` millisecondes. */
    function infoNote(title: string, sub: string, ms: number) {
      if (ui.paused) return;
      clearTimeout(toastTimer);
      card.hide();
      toast.className = 'toast xt';
      const ic = document.createElement('span');
      ic.className = 'xtl';
      ic.append(barIcon(Info));
      const tx = document.createElement('span');
      tx.append(
        Object.assign(document.createElement('b'), { textContent: title }),
        Object.assign(document.createElement('small'), { textContent: sub }),
      );
      toast.replaceChildren(ic, tx);
      toast.hidden = false;
      toastTimer = window.setTimeout(() => (toast.hidden = true), ms);
    }
    /** Lot 14 : le focus entre dans un cadre, ses clics ne deviennent pas des étapes (une fois par cadre). */
    const frameNote = () => infoNote(s.frameTitle, s.frameSubHtml, 8000);
    /**
     * Lot 15 (P2) : la première fois qu'un clic change la page sans créer d'étape (onglet, menu, volet),
     * la barre l'explique : « Même écran : rien de nouveau à copier. ». Une seule fois par capture, pages
     * suivantes comprises (voir captureFlags).
     */
    async function sameScreenNote(menu = false) {
      // 0.4.29 (P2-1) : un menu ouvert par le clic a son propre message, lui aussi une fois par capture
      const key = menu ? MENU_NOTE_KEY : SAME_SCREEN_KEY;
      if (busy || ui.paused || (await captureFlag(key))) return;
      setCaptureFlag(key, true);
      if (menu) infoNote(s.htmlMenuOpen, s.htmlMenuOpenHint, SAME_SCREEN_MS);
      else infoNote(s.htmlSameScreen, s.htmlSameScreenHint, SAME_SCREEN_MS);
    }
    // ===== 0.4.29 : attente d'une copie qui dure, annulation, échec (spec extension-spa-0428-retours, P1-2) =====
    /** Numéro de la copie abandonnée (annulée, ou trop longue) : son résultat n'est pas gardé. */
    let dropped = 0;
    /** « Réessayer » demandé pendant qu'une copie abandonnée se termine encore. */
    let retry = false;
    /**
     * La personne a annulé la copie de cette page (ou elle a échoué) : aucune copie automatique ne repart d'elle-même
     * (fin du chargement, page mise en attente). Un clic dans la page ou « Ajouter cette page » lève l'arrêt.
     */
    let stopped = false;
    const failed = () =>
      card.info({
        title: s.htmlCopyFailed,
        sub: s.htmlCopyFailedHint,
        button: s.htmlRetry,
        onButton: () => void capture(true),
        ms: 0,
        alert: true,
        sticky: true,
      });
    const abandon = (tell: boolean) => {
      // Copie en cours : son résultat ne sera pas gardé. Copie de départ encore en attente du chargement : elle
      // ne partira pas.
      stopped = true;
      retry = false;
      if (busy) dropped = captureNo;
      else if (initial) {
        initial = false;
        copyNow = null;
      }
      setBusy(false);
      toast.hidden = true;
      if (tell) failed();
    };
    const wait = waitBubble({
      toast,
      icon: () => barIcon(LoaderCircle),
      strings: {
        wait: s.htmlWait,
        waitShort: s.htmlWaitShort,
        long: s.htmlWaitLong,
        cancel: s.htmlWaitCancel,
        seconds: s.htmlWaitSeconds,
      },
      clear: () => {
        clearTimeout(toastTimer);
        card.hide();
      },
      onCancel: () => abandon(false),
      onTimeout: () => abandon(true),
      times: (window as unknown as { __fdWaitTimes?: { count: number; long: number; max: number } })
        .__fdWaitTimes,
    });
    watchFrames({ outside: frameNote });
    function setBusy(on: boolean) {
      if (on) capBtn.setAttribute('aria-disabled', 'true');
      else capBtn.removeAttribute('aria-disabled');
      ui.bar.classList.toggle('is-busy', on);
    }

    // L49 §6 : mention d'autorisation au lancement (avant la première page), lisible 10 s

    // Réponses relevées par l'enregistreur de la page (nom d'évènement posé par le service)
    const liveEvent = (window as unknown as { __fdLiveEvent?: string }).__fdLiveEvent;
    const live = liveEvent ? listenLive(liveEvent) : null;
    const liveChunks = (window as unknown as { __fdLiveChunks?: boolean }).__fdLiveChunks === true;
    const liveFrames = (window as unknown as { __fdLiveFrames?: boolean }).__fdLiveFrames === true;
    const liveEmbeds = (window as unknown as { __fdLiveEmbeds?: boolean }).__fdLiveEmbeds === true;
    // Essais seulement : copie puis enregistrement, l'un après l'autre (ordre d'avant la 0.4.28), pour comparer
    const liveInTurn = (window as unknown as { __fdLiveInTurn?: boolean }).__fdLiveInTurn === true;

    /** Ligne de la carte « Étape n capturée » : ce qui a mené à cette page (r079 : écran changé, saisie). */
    function cardLabel(st: { label?: string; typed?: string; typedKind?: TypedKind }, screen: boolean) {
      if (screen && st.typed === undefined)
        return st.label ? s.htmlScreenChanged.replace('{{label}}', st.label) : s.htmlScreenChangedNoLabel;
      // Saisie d'un texte ordinaire : la valeur est montrée à l'auteur ; mot de passe ou donnée personnelle : la
      // phrase de l'étape, sans la valeur tapée
      if (st.typed && (!st.typedKind || st.typedKind === 'search'))
        return st.label
          ? s.htmlTypedIn.replace('{{value}}', st.typed).replace('{{field}}', st.label)
          : s.htmlTyped.replace('{{value}}', st.typed);
      return st.label || st.typed !== undefined
        ? defaultHotspotTitle(st.label ?? '', lang, st.typed, st.typedKind)
        : '';
    }
    let busy = false;
    /** Une page est arrivée pendant une copie : à copier ensuite (une seule en attente). */
    let queued = false;
    let captureNo = 0;
    /**
     * `added` : « Ajouter cette page » (bouton ou Alt + Maj + M) ; sinon page de départ ou page suivante.
     * `screen` : r079, l'écran a changé après un clic, sans changer d'adresse.
     */
    async function capture(added = false, screen = false): Promise<number | undefined> {
      // En pause, aucune page n'est ajoutée (L60 §2)
      if (ui.paused) return undefined;
      // 0.4.29 : copie annulée par la personne : rien ne repart sans elle
      if (added) stopped = false;
      else if (stopped && !screen) return undefined;
      if (busy) {
        // Lot 15 (D14) : la personne est arrivée sur une autre page pendant qu'une copie se terminait.
        // Cette page n'est plus perdue : elle est copiée dès que la copie en cours est finie.
        if (!added && !screen) queued = true;
        // 0.4.29 : « Ajouter cette page » pendant qu'une copie abandonnée se termine encore : la demande est prise
        // tout de suite (la bulle le montre) et la copie part dès que l'autre a fini
        else if (added && dropped === captureNo) {
          retry = true;
          setBusy(true);
          bubble('add');
        }
        return undefined;
      }
      busy = true;
      const no = ++captureNo;
      setBusy(true);
      bubble(added ? 'add' : 'busy');
      const since = Date.now();
      // r077 : la fin s'affiche après 600 ms au moins, sans retenir la capture suivante (une nouvelle capture
      // partie entre-temps garde sa propre bulle)
      const end = (show: () => void) =>
        setTimeout(
          () => {
            if (no !== captureNo) return;
            setBusy(false);
            show();
          },
          Math.max(0, since + BUSY_MIN_MS - Date.now()),
        );
      try {
        // Lot 16 (D15) : une image ou une police est d'abord relue depuis la page elle-même, comme le site
        // le fait : la demande porte sa provenance. Relue par le service de fond, sans provenance, une tuile
        // de carte revenait remplacée par l'image « accès bloqué » du serveur de tuiles. En cas de refus (site
        // qui n'autorise pas la lecture), le service de fond prend le relais. Chaque ressource n'est lue
        // qu'une fois par copie : la copie fixe et l'enregistrement vivant partagent le résultat.
        const read = new Map<string, Promise<string | null>>();
        const asset = (url: string, kind: AssetKind): Promise<string | null> => {
          const key = `${kind} ${url}`;
          let got = read.get(key);
          if (!got) {
            got = (async () => {
              const own =
                kind === 'image' || kind === 'font' ? await fetchAssetTimed(url, kind, location.href) : null;
              if (own?.data) return own.data;
              // 0.4.34 (P1-2) : serveur trop lent pour cette image ou cette police. Le service de fond attendrait
              // autant : la copie continue sans elle, au lieu de doubler l'attente
              if (own?.slow) return null;
              return (await send<string>({ type: 'fd:fetch-asset', url, kind })) ?? null;
            })();
            read.set(key, got);
          }
          return got;
        };
        let copied: CopiedFrame[] = [];
        // Enregistrement vivant à côté de la copie, démos guidées comprises (D16) ; sans source lisible, la copie
        // reste seule. `late` : les réponses du site sont relevées à la fin de la copie fixe, comme toujours.
        let copyDone: () => void = () => undefined;
        const afterCopy = new Promise<void>((r) => (copyDone = r));
        const record = async (picked: ReturnType<typeof pickFrames>, late: boolean) => {
          if (!live) return null;
          const rec = live;
          return collectLive({
            marks: picked.flatMap((f) => (f.url && f.src ? [{ id: f.id, src: f.src }] : [])),
            // 0.4.5 : vidéos et cartes admises écrites dans la page (seulement si le service l'a demandé)
            embeds: liveEmbeds,
            // Vidéos de fond (§9) : décidées ici, sur la page affichée ; le document source ne dit rien du rendu
            backdrops: liveEmbeds ? backdropFrames(document, location.href).map((f) => f.key) : undefined,
            // Route d'une application à page unique : source du document chargé (D16)
            source: await pageSource(documentUrl()),
            pageUrl: location.href,
            recorded: late ? () => afterCopy.then(() => rec.take()) : rec.take(),
            earlier: late ? () => earlierReads() : earlierReads(),
            loaded: loadedCode(),
            used: usedResources(),
            // L23 : scripts chargés à la demande, seulement si le service l'a demandé (réglage du build)
            later: liveChunks ? laterScripts(rec.takeScripts()) : undefined,
            get: asset,
          }).catch(() => null);
        };
        // 0.4.28 : l'enregistrement part en même temps que la copie fixe (il lit le document source et les mêmes
        // fichiers, pas la page affichée) au lieu d'attendre sa fin. L'ordre d'avant est gardé quand il dépend de
        // la copie : cadres du même site (L20) et scripts chargés à la demande (L23).
        const together = !!live && !liveFrames && !liveChunks && !liveInTurn;
        const early = together ? record([], true) : null;
        let c: Awaited<ReturnType<typeof captureHtml>>;
        try {
          c = await captureHtml(asset, {
            // r081 : capture de l'onglet, pour l'image des vidéos d'un autre site
            shot: () => send<string | null>({ type: 'fd:html-shot' }),
            // L20 : cadres du même site que la copie a recopiés (seulement si le service l'a demandé)
            onFrames: liveFrames ? (f) => (copied = f) : undefined,
          });
        } finally {
          copyDone();
        }
        // Copie annulée ou abandonnée entre-temps : son résultat n'est pas gardé
        if (dropped === no) return undefined;
        if (c.tooBig) {
          wait.stop();
          end(() => flash(s.htmlTooBig, true));
          return undefined;
        }
        if (live) {
          const picked = liveFrames ? pickFrames(copied, location.href) : [];
          const raw = await (early ?? record(picked, false));
          // L20 : chaque cadre à adresse est enregistré comme une page (un seul niveau), dans les totaux de la page
          if (raw && picked.length)
            raw.frames = await collectFrames({
              picked,
              used: liveWeight(raw),
              collect: async (f) => {
                const win = f.frame.contentWindow;
                const doc = f.frame.contentDocument;
                if (!win || !doc) return null;
                return collectLive({
                  source: await pageSource(f.url),
                  pageUrl: f.url,
                  recorded: [],
                  earlier: earlierReads(win.performance),
                  later: liveChunks ? laterScripts([], doc, win.performance) : undefined,
                  get: asset,
                });
              },
            });
          // Limite de poids du document vivant (un essai peut l'abaisser : `fd.e2e.liveMax`)
          const liveMax = (window as unknown as { __fdLiveMax?: number }).__fdLiveMax ?? LIVE_HTML_MAX;
          if (raw && raw.html.length <= liveMax) c.live = raw;
          // 0.4.31 : trop lourd pour être gardé ; la vérification le dira (la page part en copie fixe)
          else if (raw) c.liveHeavy = true;
        }
        if (dropped === no) return undefined;
        const waited = wait.elapsed();
        wait.stop();
        const st = await send<{ steps: number; label?: string; typed?: string; typedKind?: TypedKind }>({
          type: 'fd:html-page',
          capture: c,
        });
        setCount(st?.steps ?? 0);
        // Nouvelle page : ses liens enrichissent « Autres pages »
        void linked?.refresh();
        remember();
        end(() => {
          toast.hidden = true;
          // r077 : la première page finie, la barre dit « Prête » ; les suivantes ont leur carte « Étape n capturée »
          const tell = tellSkipped;
          tellSkipped = null;
          // Une page manque avant celle-ci : cette alerte passe avant la carte « Étape n capturée »
          if (tell) tell();
          else if (st?.steps === 1) bubble('ready', waited);
          else if (st?.steps) card.show({ n: st.steps, label: cardLabel(st, screen) });
        });
        return st?.steps;
      } catch {
        if (dropped === no) return undefined;
        wait.stop();
        end(() => {
          toast.hidden = true;
          failed();
        });
        return undefined;
      } finally {
        busy = false;
        if (retry) {
          retry = false;
          queued = false;
          void capture(true);
        } else if (queued) {
          queued = false;
          void capture();
        }
      }
    }
    capBtn.onclick = () => void capture(true);

    // Application à page unique : l'adresse change sans rechargement (history.pushState, ancre). Le script
    // de contenu ne voit pas les appels de la page : l'adresse est relue après chaque clic.
    // La page charge encore : des demandes sont en cours, un fichier de code n'est pas arrivé, ou elle n'affiche
    // encore rien (son application n'a pas démarré)
    const scriptsLoading = watchScripts(document);
    const loading = () => !!live?.busy() || scriptsLoading() || pageEmpty(document);
    const settled = () =>
      new Promise<void>((resolve) => {
        // Page calme ET plus rien en route (demande, fichier de code) : une application qui charge ses données
        // montre souvent un indicateur animé en CSS, sans rien changer au DOM. La fin relance l'attente du rendu.
        const calm = () => {
          if (loading()) quiet = setTimeout(calm, 100);
          else done();
        };
        let quiet = setTimeout(calm, SETTLE_MS);
        const max = setTimeout(done, SETTLE_MAX_MS);
        const mo = new MutationObserver((list) => {
          // Les changements de notre barre ne comptent pas
          if (list.every((m) => host.contains(m.target))) return;
          clearTimeout(quiet);
          quiet = setTimeout(calm, SETTLE_MS);
        });
        function done() {
          clearTimeout(quiet);
          clearTimeout(max);
          mo.disconnect();
          resolve();
        }
        mo.observe(document.documentElement, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
        });
      });
    // Éléments visibles dans la dernière copie : un clic sur un élément apparu depuis (entrée d'un menu
    // ouvert après coup) ne peut pas servir de lien, il n'existe pas dans la page copiée
    let seen: WeakSet<Element> | null = null;
    /**
     * 0.4.30 : grands blocs posés par-dessus la page au moment de la dernière copie (voile, fenêtre). Si l'un d'eux
     * a disparu depuis sans nouvelle copie (fermé au clavier), ce qu'il couvrait est caché dans la page copiée :
     * la bulle d'un clic fait dessus serait posée sous le voile (lib/anchor.ts, « Bulle à placer »).
     */
    let veils: Array<{ el: Element; box: DOMRect }> = [];
    function remember() {
      seen = new WeakSet();
      veils = [];
      const big = OVERLAY_RATIO * innerWidth * innerHeight;
      for (const el of document.body.querySelectorAll('*')) {
        if (!isVisible(el)) continue;
        seen.add(el);
        const box = el.getBoundingClientRect();
        if (box.width * box.height < big || host.contains(el)) continue;
        const pos = getComputedStyle(el).position;
        if (pos === 'fixed' || pos === 'absolute') veils.push({ el, box });
      }
    }
    /** La cible était sous un bloc de la dernière copie qui n'est plus là : couverte dans la page copiée. */
    function coveredInCopy(el: Element): boolean {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      return veils.some(
        (v) =>
          (!v.el.isConnected || !isVisible(v.el)) &&
          !v.el.contains(el) &&
          x >= v.box.left &&
          x <= v.box.right &&
          y >= v.box.top &&
          y <= v.box.bottom,
      );
    }

    /** 0.4.29 : ce qui a fait le dernier écran copié sans changement d'adresse (fenêtre, volet), et sur quelle adresse. */
    let opened: { at: string; parts: Element[] } = { at: '', parts: [] };

    /** À dire une fois la copie de cette page finie : la page d'avant n'a pas été copiée. */
    let tellSkipped: (() => void) | null = null;
    const showSkipped = (address: string) =>
      card.info({
        title: s.htmlSkippedTitle,
        sub: s.htmlSkippedSub,
        note: address,
        button: s.noticeOk,
        onButton: () => undefined,
        ms: 0,
        alert: true,
        assertive: true,
      });
    let initial = false;
    /** Copie de départ pas encore prise (page tout juste arrivée, ou qui charge encore) : la prendre maintenant. */
    let copyNow: (() => void) | null = null;
    let watch: ReturnType<typeof setInterval> | undefined;
    let clickNo = 0;
    function watchClick(el: Element) {
      const no = ++clickNo;
      const from = location.href;
      const heading = mainHeading(document);
      const expanded = el.getAttribute('aria-expanded');
      // L60 : un onglet choisi remplace un panneau sans changer d'adresse ni de titre : c'est un écran
      const tab = el.closest('[role="tab"]');
      const tabWas = tab?.getAttribute('aria-selected') ?? null;
      const until = Date.now() + WATCH_MS;
      // 1. L'adresse change sans rechargement
      clearInterval(watch);
      // Copie faite pour ce clic parce que l'écran avait changé (cas 2), et son numéro d'étape
      let transition: Promise<number | undefined> | null = null;
      watch = setInterval(() => {
        if (location.href !== from) {
          clearInterval(watch);
          if (initial) return;
          void settled().then(async () => {
            // Lot 15 (vrai site d'administration) : après « Se connecter », l'écran bouge d'abord (bouton
            // qui tourne), puis l'adresse change quand le serveur a répondu. La copie de l'état d'attente
            // n'est pas une étape : elle est retirée, et la page d'arrivée est copiée à sa place.
            const n = await transition;
            if (n && no === clickNo)
              await browser.runtime.sendMessage({ type: 'fd:undo-step', n }).catch(() => undefined);
            return capture();
          });
        } else if (Date.now() > until) clearInterval(watch);
      }, 150);
      // 2. L'écran change sans changement d'adresse : éléments ajoutés ou rendus visibles depuis le clic
      const appeared = new Set<Element>();
      const mo = new MutationObserver((list) => {
        for (const m of list) {
          if (host.contains(m.target)) continue;
          if (m.type === 'childList') {
            for (const n of m.addedNodes) if (n instanceof Element) appeared.add(n);
          } else if (m.target instanceof Element && !seen?.has(m.target)) appeared.add(m.target);
        }
      });
      mo.observe(document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['hidden', 'class', 'style', 'aria-hidden'],
      });
      // r079 : clic sans effet. Rien ne bouge dans la page pendant 1,5 s (ni ajout, ni attribut, ni texte), la
      // même adresse : pas d'étape, une carte le dit, avec « Ajouter quand même ». Pas pour un champ de saisie.
      // La page a bougé depuis le clic (suivi hors champ de saisie seulement)
      let moved = false;
      if (!formControl(el)) {
        const any = new MutationObserver((list) => {
          if (list.some((m) => !ours(m))) moved = true;
        });
        any.observe(document.documentElement, {
          subtree: true,
          childList: true,
          attributes: true,
          characterData: true,
        });
        const startNo = captureNo;
        setTimeout(() => {
          any.disconnect();
          if (moved || no !== clickNo || location.href !== from || captureNo !== startNo || busy || ui.paused)
            return;
          card.info({
            title: s.htmlNoChange,
            sub: s.htmlNoStep,
            button: s.htmlAddAnyway,
            onButton: () => void capture(true),
            ms: NO_CHANGE_MS,
          });
        }, NO_CHANGE_WAIT_MS);
      }
      // État lisible de l'extérieur (tests) : un clic est en cours d'examen
      host.setAttribute('data-fd-watching', '');
      void settled().then(() => {
        mo.disconnect();
        if (no === clickNo) host.removeAttribute('data-fd-watching');
        // Un clic plus récent a pris le relais ; ou l'adresse a changé (cas 1) ; ou capture de départ en attente
        if (no !== clickNo || location.href !== from || initial) return;
        // Le clic a ouvert ou fermé un menu, une liste, un volet : état passager de la même page
        if (el.isConnected && el.getAttribute('aria-expanded') !== expanded)
          return void sameScreenNote(el.getAttribute('aria-expanded') === 'true');
        const tabChosen =
          !!tab && tab.isConnected && tabWas !== 'true' && tab.getAttribute('aria-selected') === 'true';
        const parts = screenChangeParts(document, appeared, heading, { w: innerWidth, h: innerHeight });
        if (tabChosen || parts) {
          opened = { at: from, parts: parts ?? [] };
          // L'adresse reste surveillée : elle peut encore changer après cet état (réponse du serveur)
          transition = capture(false, true);
        } else if (
          opened.at === from &&
          opened.parts.length &&
          opened.parts.every((x) => !x.isConnected || !isVisible(x))
        ) {
          // 0.4.29 : ce qui avait fait le dernier écran (une fenêtre) a disparu, sans rien montrer d'autre : la page
          // d'avant est de nouveau à l'écran, c'est une étape. Sinon le clic suivant serait rattaché à la copie
          // « fenêtre ouverte », sur un élément caché sous son voile.
          opened = { at: '', parts: [] };
          transition = capture(false, true);
        } else if (moved) void sameScreenNote(menuShown(appeared));
      });
    }

    // Clic sur un élément de la page : lien proposé vers la page suivante
    function onClick(e: MouseEvent) {
      const t = e.target as Element | null;
      if (!t || t.closest('[data-fd-ui]') || e.composedPath().includes(host) || ui.paused) return;
      const field = textField(t);
      // Un clic ailleurs (« Envoyer », un résultat de recherche) l'emporte sur la saisie qui le précède
      if (field !== typingIn) {
        typingIn = null;
        typedMsg = null;
      }
      const el =
        field ??
        t.closest(
          'a,button,[role="button"],[role="link"],[role="tab"],[role="menuitem"],input[type="submit"]',
        ) ??
        t;
      // r080 : un champ de texte est nommé par son libellé, jamais par ce qu'on y a tapé
      const label = clickedLabel(el);
      // Clic fait pendant que la copie de cette page attend la fin de son chargement : elle est prise tout de
      // suite, avant que la page ne parte (elle se voit déjà assez pour qu'on y clique). Seulement pour un clic
      // de la personne : une application émet parfois elle-même des clics à son démarrage (vu sur un vrai site),
      // et la copie partait alors avant l'affichage.
      if (e.isTrusted) copyNow?.();
      // Un clic dans la page lève l'arrêt posé par « Annuler la copie de cette page »
      stopped = false;
      void send({
        type: 'fd:html-click',
        url: location.href,
        sel: stableSelector(el),
        label,
        kind: clickKind(el),
        transient: !!seen && !seen.has(el),
        // 0.4.30 : cible cachée (invisible, couverte, hors de l'écran) : l'étape gardera sa bulle sans position
        anchorWhy: field ? undefined : (hiddenWhy(el) ?? (coveredInCopy(el) ? 'covered' : undefined)),
        rect: (() => {
          const r = el.getBoundingClientRect();
          const box = { left: r.left, top: r.top, width: r.width, height: r.height };
          return hotspotRect({ x: e.clientX, y: e.clientY }, box, { width: innerWidth, height: innerHeight });
        })(),
      });
      ring(e.clientX, e.clientY);
      watchClick(el);
    }
    document.addEventListener('click', onClick, true);

    // r080, r079 : texte tapé dans un champ : étape de saisie (« Saisissez « song » »). Elle devient une étape quand
    // on quitte le champ (Tab, clic ailleurs dans la page) ou qu'on appuie sur Entrée ; un clic sur un autre
    // élément actif (« Envoyer », un résultat) l'emporte, comme avant.
    let typingIn: HTMLElement | null = null;
    let typedMsg: HtmlBarRequest | null = null;
    let downAt = 0;
    let downOn: Element | null = null;
    function onInput(e: Event) {
      const t = e.target as Element | null;
      if (
        !t ||
        !(t instanceof Element) ||
        t.closest('[data-fd-ui]') ||
        e.composedPath().includes(host) ||
        ui.paused
      )
        return;
      const f = textField(t);
      if (!f) return;
      typingIn = f;
      // Lu à la frappe : un envoi de formulaire peut remplacer la page (et le champ) avant la fin de la pause
      const r = f.getBoundingClientRect();
      const box = { left: r.left, top: r.top, width: r.width, height: r.height };
      const msg = {
        type: 'fd:html-click' as const,
        sel: stableSelector(f),
        label: fieldName(f),
        ...(() => {
          const x = typedInfo(f);
          return { typed: x.typed, ...(x.kind ? { typedKind: x.kind } : {}) };
        })(),
        rect: hotspotRect({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, box, {
          width: innerWidth,
          height: innerHeight,
        }),
      };
      typedMsg = msg;
    }
    document.addEventListener('input', onInput, true);
    const ACTIVE =
      'a,button,[role="button"],[role="link"],[role="tab"],[role="menuitem"],input[type="submit"]';
    function onDown(e: PointerEvent) {
      downAt = Date.now();
      downOn = e.composedPath().includes(host) ? host : (e.target as Element | null);
    }
    /** La saisie devient une étape : lien proposé sur le champ, puis copie de la page remplie. */
    function commitTyping(capturePage: boolean) {
      const msg = typedMsg;
      const f = typingIn;
      typingIn = null;
      typedMsg = null;
      if (!msg || !f || ui.paused) return;
      void send(msg).then(() => {
        if (capturePage) void capture();
      });
      if (!capturePage) watchClick(f);
    }
    function onLeave(e: FocusEvent) {
      if (!typingIn || e.target !== typingIn) return;
      // Clic sur un autre élément actif de la page : ce clic l'emporte (onClick annule la saisie)
      const viaClick = Date.now() - downAt < 500 && downOn !== host && !!downOn?.closest(ACTIVE);
      if (viaClick) return;
      commitTyping(true);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Enter' || !typingIn || e.target !== typingIn) return;
      // Entrée : l'envoi du formulaire ou la recherche qui suit montre le résultat ; la page suivante est l'étape
      commitTyping(false);
    }
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('focusout', onLeave, true);
    document.addEventListener('keydown', onKey, true);

    const onMsg = (msg: unknown) => {
      const type = (msg as { type?: string })?.type;
      if (type === 'fd:html-capture') void capture(true);
      if (type === 'fd:paused') ui.setPaused(!!(msg as { paused?: boolean }).paused);
      if (type === 'fd:recorder-stop') {
        detach();
        browser.runtime.onMessage.removeListener(onMsg);
        host.remove();
        w.__fdHtmlBar = false;
      }
    };
    browser.runtime.onMessage.addListener(onMsg);
    /** Plus rien n'est écouté dans la page (fin de la capture, ou lien perdu avec l'extension). */
    const detach = () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('focusout', onLeave, true);
      document.removeEventListener('keydown', onKey, true);
      clearInterval(watch);
      stopGone();
    };
    // Extension mise à jour pendant la capture : la barre, devenue sans effet, laisse la place à une carte
    const stopGone = watchExtension(() => {
      detach();
      showGone(host, card, goneText(pages));
    });

    // Au chargement : capture si la page suit un clic (ou au démarrage)
    // Code HTTP de la page (pages liées : une page introuvable de la série n'est pas capturée)
    const status = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)
      ?.responseStatus;
    void send<{ capture: boolean; pages: number; target?: string | null; skipped?: string }>({
      type: 'fd:html-ready',
      status,
    }).then((r) => {
      target = r?.target ?? null;
      // Pages liées : le service a pu changer la série à ce chargement (page introuvable : en échec)
      void linked?.refresh();
      setCount(r?.pages ?? pages);
      // L60 §1 : l'avertissement HTML s'affiche une fois, dans le popup, et ne recouvre plus la page
      // La page d'avant a été quittée avant la fin de sa copie : elle manque au parcours, on le dit tout de suite
      // (carte d'alerte, jusqu'à « Compris »). Le clic de la personne n'a pas été retenu.
      const missing = r?.skipped;
      if (missing !== undefined) tellSkipped = () => showSkipped(missing);
      if (r?.capture) {
        // Capture de départ en attente : un clic fait entre-temps ne doit pas produire un doublon
        initial = true;
        const go = () => {
          if (!initial) return;
          initial = false;
          copyNow = null;
          void capture();
        };
        // Dès l'arrivée : un clic de la personne avant la copie la déclenche tout de suite (voir onClick), et la
        // barre dit sans attendre « Capture de la page… Attendez la fin avant de cliquer »
        copyNow = go;
        setBusy(true);
        bubble('busy');
        setTimeout(() => {
          // La page charge encore son code ou ses données (gabarit brut, indicateur d'attente) : la copie attend
          if (!initial || !loading()) return go();
          void settled().then(go);
        }, 600);
      }
    });
  },
});
