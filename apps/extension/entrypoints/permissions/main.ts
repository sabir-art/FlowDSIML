import '@flowdsiml/ui/tokens.css';
import '@/lib/fonts.css';
import '../html-review/style.css';
import './style.css';
import { browser } from 'wxt/browser';
import { strings } from '@/lib/i18n';
import { PENDING_MEDIA_KEY } from '@/lib/mediaAccess';
import { followAppearance } from '@/lib/appearance';

/**
 * P0 (vidéo : ni son ni caméra) : page de l'extension, ouverte dans un onglet avant le premier
 * enregistrement avec micro ou webcam. Le document hors écran ne peut pas afficher la demande de Chrome ;
 * cette page le peut. Accordé : la capture attendue repart dans l'onglet capturé, et la page se ferme.
 * Refusé : message clair, comment l'autoriser dans Chrome, ou continuer sans.
 */
void followAppearance();
const q = new URLSearchParams(location.search);
const mic = q.get('mic') === '1';
const camera = q.get('camera') === '1';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const title = mic && camera ? strings.permTitleBoth : mic ? strings.permTitleMic : strings.permTitleCam;
document.title = `${title} · TutoClick`;
$('h1').textContent = title;
$('intro').textContent = strings.permIntro;
$('allow').textContent = strings.permAllow;
$('without').textContent = strings.permWithout;
$('close').textContent = strings.permClose;
const status = (t: string) => ($('status').textContent = t);

function blocked() {
  $('alert-t').textContent =
    mic && camera ? strings.bothBlocked : mic ? strings.micBlocked : strings.camBlocked;
  $('alert-how').textContent = strings.blockedHow;
  $('alert').hidden = false;
  $('without').hidden = false;
  status('');
}

async function allow() {
  $('alert').hidden = true;
  status(strings.permAsking);
  let s: MediaStream;
  try {
    s = await navigator.mediaDevices.getUserMedia({ audio: mic, video: camera });
  } catch {
    // Refus (ou demande fermée) : jamais un échec silencieux
    return blocked();
  }
  s.getTracks().forEach((t) => t.stop());
  status(strings.permStarting);
  const r = (await browser.runtime.sendMessage({ type: 'fd:media-ready' }).catch(() => null)) as {
    ok?: boolean;
  } | null;
  // Relancée, la capture ferme cette page ; sinon, la personne relance depuis la popup (accès gardé)
  if (!r?.ok) status(strings.permRelaunch);
}

$('allow').addEventListener('click', () => void allow());
$('without').addEventListener('click', async () => {
  const r = (await browser.runtime.sendMessage({ type: 'fd:media-skip' }).catch(() => null)) as {
    ok?: boolean;
  } | null;
  if (!r?.ok) status(strings.permRelaunch);
});
$('close').addEventListener('click', async () => {
  await browser.storage.local.remove(PENDING_MEDIA_KEY);
  window.close();
});
$<HTMLElement>('main').focus();
// La demande de Chrome s'affiche dès l'ouverture ; « Autoriser » la rouvre si elle a été fermée
void allow();
