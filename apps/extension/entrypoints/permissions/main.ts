import '@flowdsiml/ui/tokens.css';
import '@/lib/fonts.css';
import '../html-review/style.css';
import './style.css';
import { browser } from 'wxt/browser';
import { Check, Mic, TriangleAlert, Video, createElement as lucide, type IconNode } from 'lucide';
import { strings as s } from '@/lib/i18n';
import { deviceError, type DeviceState } from '@/lib/mediaAccess';
import { followAppearance } from '@/lib/appearance';

/**
 * P0 (vidéo : ni son ni caméra) : page de l'extension, ouverte dans un onglet quand le micro ou la webcam
 * n'est pas encore autorisé. Le document hors écran ne peut pas afficher la demande de Chrome ; cette page
 * le peut. Chaque périphérique est demandé à part. États (rapport de recette de l'UX, d977a85) :
 *  - à demander : « Autoriser » ; demande fermée sans réponse : on peut la rouvrir (ce n'est pas un refus) ;
 *  - bloqué : Chrome ne redemande plus ; « Ouvrir les réglages de Chrome », « Réessayer », « Continuer
 *    sans… » ; dès que l'accès est donné dans Chrome, la vidéo démarre seule ;
 *  - aucun périphérique, périphérique occupé : leur message, « Réessayer », « Continuer sans… » ;
 *  - accordé : pistes arrêtées aussitôt, la capture attendue repart et la page se ferme.
 */
followAppearance();
const q = new URLSearchParams(location.search);
type Kind = 'mic' | 'camera';
type Dev = DeviceState | 'idle' | 'dismissed';
const wanted: Kind[] = [
  ...(q.get('mic') === '1' ? (['mic'] as const) : []),
  ...(q.get('camera') === '1' ? (['camera'] as const) : []),
];
/** Ouverte depuis la barre pendant un enregistrement : rien à relancer. */
const later = q.get('later') === '1';
const state = new Map<Kind, Dev>(wanted.map((k) => [k, 'idle']));
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** Texte selon les périphériques concernés : micro seul, webcam seule, ou les deux. */
const pick = <T>(set: Kind[], mic: T, cam: T, both: T) =>
  set.length === 2 ? both : set[0] === 'mic' ? mic : cam;
const status = (t: string) => ($('status').textContent = t);
const hidden = (e: SVGElement) => (e.setAttribute('aria-hidden', 'true'), e);
const show = (id: string, on: boolean) => ($(id).hidden = !on);

function head(title: string, intro: string) {
  document.title = `${title} · TutoClick`;
  $('h1').textContent = title;
  $('intro').textContent = intro;
  // Chaque nouvel état est lu depuis son titre (lecteur d'écran, clavier)
  $('h1').focus();
}

function paintDevices() {
  $('devs').replaceChildren(
    ...wanted.map((k) => {
      const li = document.createElement('li');
      const ic = hidden(lucide((k === 'mic' ? Mic : Video) as IconNode));
      ic.setAttribute('data-icon', k === 'mic' ? 'mic' : 'video');
      const b = document.createElement('b');
      b.textContent = k === 'mic' ? s.permDevMic : s.permDevCam;
      const st = document.createElement('span');
      const v = state.get(k);
      const ko = v === 'denied' || v === 'notfound' || v === 'busy';
      st.className = `st${v === 'ok' ? ' is-ok' : ko ? ' is-ko' : ''}`;
      if (v === 'ok') st.append(hidden(lucide(Check as IconNode)));
      else if (ko) st.append(hidden(lucide(TriangleAlert as IconNode)));
      li.append(ic, b, st);
      return li;
    }),
  );
}

const not = (v: Dev) => wanted.filter((k) => state.get(k) === v);
/** Le micro est refusé par Chrome, et c'est la seule chose qui manque. */
const micOnlyRefused = () =>
  state.get('mic') === 'denied' && wanted.every((k) => k === 'mic' || state.get(k) === 'ok');
/** Ce qui n'est pas obtenu : « Continuer sans… » ne retire que cela. */
const missingNow = () => wanted.filter((k) => state.get(k) !== 'ok');

function buttons(o: { allow?: boolean; settings?: boolean; retry?: boolean; without?: boolean }) {
  show('allow', !!o.allow);
  show('settings', !!o.settings);
  show('retry', !!o.retry);
  show('without', !!o.without);
  const m = missingNow();
  $('without').textContent = pick(
    m.length ? m : wanted,
    s.permWithoutMic,
    s.permWithoutCam,
    s.permWithoutBoth,
  );
}

/** État « à demander » (à l'ouverture, ou après une demande fermée sans réponse). */
function paintAsk(dismissed = false) {
  head(
    pick(wanted, s.permTitleMic, s.permTitleCam, s.permTitleBoth),
    pick(wanted, s.permIntroMic, s.permIntroCam, s.permIntroBoth),
  );
  show('alert', false);
  status(dismissed ? s.permDismissed : '');
  buttons({ allow: true, without: true });
}

/** Bloqué, absent ou occupé : jamais un échec silencieux, jamais un « bloqué » à tort. */
function paintFailure() {
  const denied = not('denied');
  const other: string[] = [];
  for (const k of not('notfound')) other.push(k === 'mic' ? s.notFoundMic : s.notFoundCam);
  for (const k of not('busy')) other.push(k === 'mic' ? s.busyMic : s.busyCam);
  status('');
  if (denied.length) {
    head(
      pick(denied, s.blockedMic, s.blockedCam, s.blockedBoth),
      pick(denied, s.blockedIntroMic, s.blockedIntroCam, s.blockedIntroBoth),
    );
    $('alert-t').textContent = pick(denied, s.blockedHowMic, s.blockedHowCam, s.blockedHowBoth);
    $('alert-how').textContent = [
      pick(denied, s.blockedWhenMic, s.blockedWhenCam, s.blockedWhenBoth),
      ...other,
    ].join(' ');
    buttons({ settings: true, retry: true, without: true });
  } else {
    // Aucune demande n'aura lieu : le titre dit le problème, l'intro ce que devient la vidéo
    const ko = wanted.filter((x) => state.get(x) === 'notfound' || state.get(x) === 'busy');
    const busy = state.get(ko[0]) === 'busy';
    head(
      ko[0] === 'mic'
        ? busy
          ? s.busyTitleMic
          : s.notFoundTitleMic
        : busy
          ? s.busyTitleCam
          : s.notFoundTitleCam,
      pick(ko, s.withoutIntroMic, s.withoutIntroCam, s.withoutIntroBoth),
    );
    $('alert-t').textContent = other.shift() ?? '';
    $('alert-how').textContent = other.join(' ');
    buttons({ retry: true, without: true });
  }
  show('alert', true);
}

async function permState(k: Kind) {
  return navigator.permissions
    .query({ name: (k === 'mic' ? 'microphone' : 'camera') as PermissionName })
    .then((p) => p.state)
    .catch(() => 'prompt' as PermissionState);
}

async function ask(k: Kind): Promise<Dev> {
  try {
    const m = await navigator.mediaDevices.getUserMedia(k === 'mic' ? { audio: true } : { video: true });
    // Les pistes ouvertes par la page sont arrêtées aussitôt : aucun flux ne reste actif ici
    m.getTracks().forEach((t) => t.stop());
    return 'ok';
  } catch (e) {
    const why = deviceError((e as DOMException).name);
    if (why !== 'denied') return why;
    // Refus apparent : Chrome dit-il « bloqué », ou la demande a-t-elle seulement été fermée ?
    return (await permState(k)) === 'denied' ? 'denied' : 'dismissed';
  }
}

let running = false;
async function allow() {
  if (running) return;
  running = true;
  show('alert', false);
  status(s.permAsking);
  for (const k of wanted) if (state.get(k) !== 'ok') state.set(k, await ask(k));
  paintDevices();
  running = false;
  // 0.4.25 (P1-1) : Chrome refuse le micro, et rien d'autre ne manque : la vidéo démarre quand même, sans voix
  // (le popup et « Vérifier la vidéo » le disent). Le réglage « Micro » ne change pas.
  if (!later && micOnlyRefused()) {
    buttons({});
    status(s.permGranted);
    const r = (await browser.runtime
      .sendMessage({ type: 'fd:media-skip', mic: true, webcam: false, refused: true })
      .catch(() => null)) as { ok?: boolean } | null;
    if (r?.ok) return;
  }
  if (not('denied').length || not('notfound').length || not('busy').length) return paintFailure();
  if (not('dismissed').length) return paintAsk(true);
  // Accordé : plus de boutons, la capture repart sans second clic et le service ferme la page
  buttons({});
  $('h1').focus();
  if (later) {
    status(s.permGrantedLater);
    setTimeout(() => window.close(), 1000);
    return;
  }
  status(s.permGranted);
  const r = (await browser.runtime.sendMessage({ type: 'fd:media-ready' }).catch(() => null)) as {
    ok?: boolean;
  } | null;
  if (!r?.ok) status(s.permRelaunch);
}

$('allow').textContent = s.permAllow;
$('settings').textContent = s.permSettings;
$('retry').textContent = s.permRetry;
$('allow').addEventListener('click', () => void allow());
$('retry').addEventListener('click', () => void allow());
// Réglages de Chrome pour l'extension (Micro, Caméra) ; la vidéo démarre dès que l'accès y est donné
$('settings').addEventListener(
  'click',
  () =>
    void browser.tabs.create({
      url: `chrome://settings/content/siteDetails?site=${encodeURIComponent(location.origin)}`,
    }),
);
$('without').addEventListener('click', async () => {
  const m = missingNow();
  if (later) return window.close();
  const r = (await browser.runtime
    .sendMessage({ type: 'fd:media-skip', mic: m.includes('mic'), webcam: m.includes('camera') })
    .catch(() => null)) as { ok?: boolean } | null;
  if (!r?.ok) status(s.permRelaunch);
});

// Accès donné dans Chrome : la page le voit sans recharger et la vidéo démarre seule
for (const k of wanted)
  void navigator.permissions
    .query({ name: (k === 'mic' ? 'microphone' : 'camera') as PermissionName })
    .then((p) =>
      p.addEventListener('change', () => {
        if (p.state === 'granted' && state.get(k) !== 'ok') void allow();
      }),
    )
    .catch(() => {});
// Relecture au retour sur la page : on ne redemande que si Chrome dit maintenant « accordé »
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !not('denied').length) return;
  for (const k of not('denied')) if ((await permState(k)) === 'granted') return void allow();
});

paintAsk();
paintDevices();
// La demande de Chrome s'affiche dès l'ouverture ; « Autoriser » ou « Réessayer » la rouvre
void allow();
