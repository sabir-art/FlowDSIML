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
 * le peut. Chaque périphérique est demandé à part : un refus partiel ne bloque que celui-là. Accordé : les
 * pistes sont arrêtées aussitôt, la capture attendue repart dans son onglet et la page se ferme. Refusé,
 * absent ou occupé : le message qui correspond, « Réessayer » et « Continuer sans… ».
 */
followAppearance();
const q = new URLSearchParams(location.search);
type Kind = 'mic' | 'camera';
const wanted: Kind[] = [
  ...(q.get('mic') === '1' ? (['mic'] as const) : []),
  ...(q.get('camera') === '1' ? (['camera'] as const) : []),
];
/** Ouverte depuis la barre pendant un enregistrement : rien à relancer. */
const later = q.get('later') === '1';
const state = new Map<Kind, DeviceState | 'idle'>(wanted.map((k) => [k, 'idle']));
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const both = wanted.length === 2;
const one = <T>(mic: T, cam: T, two: T) => (both ? two : wanted[0] === 'mic' ? mic : cam);

const title = one(s.permTitleMic, s.permTitleCam, s.permTitleBoth);
document.title = `${title} · TutoClick`;
$('h1').textContent = title;
$('intro').textContent = s.permIntro;
$('allow').textContent = s.permAllow;
$('retry').textContent = s.permRetry;
const status = (t: string) => ($('status').textContent = t);

const hidden = (e: SVGElement) => (e.setAttribute('aria-hidden', 'true'), e);
function paintDevices() {
  const ul = $('devs');
  ul.replaceChildren(
    ...wanted.map((k) => {
      const li = document.createElement('li');
      const ic = lucide((k === 'mic' ? Mic : Video) as IconNode);
      ic.setAttribute('data-icon', k === 'mic' ? 'mic' : 'video');
      ic.setAttribute('aria-hidden', 'true');
      li.append(ic);
      const b = document.createElement('b');
      b.textContent = k === 'mic' ? s.permDevMic : s.permDevCam;
      const st = document.createElement('span');
      const v = state.get(k);
      st.className = `st${v === 'ok' ? ' is-ok' : v && v !== 'idle' ? ' is-ko' : ''}`;
      if (v === 'ok') st.append(hidden(lucide(Check as IconNode)));
      else if (v && v !== 'idle') st.append(hidden(lucide(TriangleAlert as IconNode)));
      li.append(b, st);
      return li;
    }),
  );
}

/** Les périphériques qui ont échoué, et pourquoi. */
const failing = () => wanted.filter((k) => state.get(k) !== 'ok' && state.get(k) !== 'idle');

function paintFailure() {
  const f = failing();
  const denied = f.filter((k) => state.get(k) === 'denied');
  const lines: string[] = [];
  let head = '';
  if (denied.length) {
    head = denied.length === 2 ? s.blockedBoth : denied[0] === 'mic' ? s.blockedMic : s.blockedCam;
    lines.push(
      denied.length === 2 ? s.blockedHowBoth : denied[0] === 'mic' ? s.blockedHowMic : s.blockedHowCam,
    );
  }
  for (const k of f) {
    const v = state.get(k);
    if (v === 'notfound') lines.push(k === 'mic' ? s.notFoundMic : s.notFoundCam);
    if (v === 'busy') lines.push(k === 'mic' ? s.busyMic : s.busyCam);
  }
  // Pas de « bloqué » à tort : sans refus, le titre est le message de l'appareil absent ou occupé
  $('alert-t').textContent = head || lines.shift() || '';
  $('alert-how').textContent = lines.join(' ');
  $('alert').hidden = false;
  const w = $('without');
  w.textContent = f.length === 2 ? s.permWithoutBoth : f[0] === 'mic' ? s.permWithoutMic : s.permWithoutCam;
  w.hidden = false;
  $('retry').hidden = false;
  $('allow').hidden = true;
  status('');
}

async function ask(k: Kind): Promise<DeviceState> {
  try {
    const m = await navigator.mediaDevices.getUserMedia(k === 'mic' ? { audio: true } : { video: true });
    // Les pistes ouvertes par la page sont arrêtées aussitôt : aucun flux ne reste actif ici
    m.getTracks().forEach((t) => t.stop());
    return 'ok';
  } catch (e) {
    return deviceError((e as DOMException).name);
  }
}

let busy = false;
async function allow() {
  if (busy) return;
  busy = true;
  $('alert').hidden = true;
  status(s.permAsking);
  for (const k of wanted) if (state.get(k) !== 'ok') state.set(k, await ask(k));
  paintDevices();
  busy = false;
  if (failing().length) return paintFailure();
  // Accordé : la capture repart sans second clic, et le service ferme la page
  $('retry').hidden = true;
  $('without').hidden = true;
  $('allow').hidden = true;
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

$('allow').addEventListener('click', () => void allow());
$('retry').addEventListener('click', () => void allow());
$('without').addEventListener('click', async () => {
  const f = failing();
  if (later) return window.close();
  const r = (await browser.runtime
    .sendMessage({ type: 'fd:media-skip', mic: f.includes('mic'), webcam: f.includes('camera') })
    .catch(() => null)) as { ok?: boolean } | null;
  if (!r?.ok) status(s.permRelaunch);
});

// Autorisation rendue dans Chrome (icône de l'adresse) : la page passe en « Accordé » sans recharger
for (const k of wanted)
  void navigator.permissions
    .query({ name: (k === 'mic' ? 'microphone' : 'camera') as PermissionName })
    .then((p) =>
      p.addEventListener('change', () => {
        if (p.state === 'granted' && failing().includes(k)) void allow();
      }),
    )
    .catch(() => {});
// Relecture au retour sur la page : on ne redemande que si Chrome dit maintenant « accordé »
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !failing().length) return;
  for (const k of failing()) {
    const p = await navigator.permissions
      .query({ name: (k === 'mic' ? 'microphone' : 'camera') as PermissionName })
      .catch(() => null);
    if (p?.state === 'granted') return void allow();
  }
});

paintDevices();
$('allow').focus();
// La demande de Chrome s'affiche dès l'ouverture ; « Autoriser » ou « Réessayer » la rouvre
void allow();
