import { VIDEO_LOST_KEY } from '@/lib/videoDraft';
import { browser } from 'wxt/browser';
import { createIcons } from 'lucide';
import type { RecordingStatus } from '@/lib/messages';
import { stepsCaptured, strings } from '@/lib/i18n';
import { hasSession, sessionAlive } from '@/lib/popupData';
import { ADD_KEY, attachFor, liveTarget, type AddTarget, type PendingAttach } from '@/lib/external';
import { $, ICONS, send, show } from './base';
import { syncSent } from './demoEnvoyee';
import { createUnsentCard } from './nonEnvoye';
import { checkPage, error, problem, signedOutNow } from './bandeau';
import { htmlVerdict, renderModes, setPreferred, syncHtmlRule } from './modes';
import { syncAi } from './reglagesCapture';
import { loadWorkspaces, spaces, workspace } from './espaces';
import { loadDest, loadFills, setAddingTitle, syncDest } from './destination';
import { view } from './vues';
import { SIGNED_IN_KEY, connect, isLeaving, signedOut } from './session';

/**
 * Rendu du popup d'après l'état du service : capture en cours, ou accueil (espaces, capture non envoyée,
 * destination, cible posée par l'app). Rappelé après chaque action.
 */

// ===== Carte « Une capture n'a pas été envoyée » =====
let unsent!: ReturnType<typeof createUnsentCard>;

// ===== Rendu =====
let aliveChecked = false;
export async function render() {
  const status = await send<RecordingStatus>({ type: 'fd:status' });
  error(status.lastError, status.recording ? 'capture' : 'start');
  if (status.recording) {
    view('recording');
    $('count').textContent = stepsCaptured(status.steps);
    $('rec-label').textContent = status.paused ? strings.paused : strings.recording;
    $('rec-label').classList.toggle('paused', status.paused);
    // 0.4.25 (P1-1) : micro refusé ou bloqué par Chrome, la vidéo est enregistrée sans voix
    show('rec-mic', status.mode === 'video' && !!status.micDenied);
    $('pause-label').textContent = status.paused ? strings.resume : strings.pause;
    // EXT-02 §8.3 : capture lancée depuis l'éditeur : carte de cible, « Annuler l'ajout »
    const add = status.addTo;
    show('target', !!add);
    if (add) {
      $('target-title').textContent = (add.after ? strings.addCardAfter : strings.addCardStart)
        .replace('{{demo}}', add.title)
        .replace('{{n}}', String(add.after?.n ?? ''));
      $('target-after').textContent = add.after?.title ?? '';
    }
    $('cancel-label').textContent = add ? strings.addCancel : strings.cancel;
    const ico = $('pause').querySelector('svg');
    if (ico && ico.dataset.state !== String(status.paused)) {
      const fresh = document.createElement('i');
      fresh.setAttribute('data-lucide', status.paused ? 'play' : 'pause');
      ico.replaceWith(fresh);
      createIcons({
        icons: ICONS,
        attrs: {
          width: 16,
          height: 16,
          'stroke-width': 2,
          'aria-hidden': 'true',
          'data-state': String(status.paused),
        },
      });
    }
    return;
  }
  if (!(await hasSession())) {
    unsent.clear();
    return signedOut();
  }
  // Une fois par ouverture : la session vaut-elle encore ? (déconnexion faite dans l'app)
  if (!aliveChecked) {
    aliveChecked = true;
    if (!(await sessionAlive())) {
      unsent.clear();
      return signedOut();
    }
  }
  // Déconnexion voulue en cours : cet affichage de l'accueil est dépassé, l'écran de connexion arrive
  if (isLeaving()) return;
  connect.hide();
  void browser.storage.local.set({ [SIGNED_IN_KEY]: true });
  if ($('settings').hidden && $('dest').hidden) view('setup');
  await loadWorkspaces();
  // Capture gardée et pas encore envoyée : la carte passe avant tout le reste de l'accueil
  await unsent.sync();
  // 0.4.25 (P3-7) : la démo qui vient d'être envoyée
  await syncSent();
  await Promise.all([loadFills(), syncHtmlRule(), loadDest(), syncAi()]);
  await syncAttach();
  // Déconnexion faite pendant ces lectures : cet affichage de l'accueil est dépassé, l'écran de connexion est là
  if (signedOutNow()) return;
  await checkPage();
  if (signedOutNow()) return;
  // Vidéo interrompue qui n'a pas pu être retrouvée : dit une fois, après les autres bandeaux (jamais de silence)
  if ((await browser.storage.local.get(VIDEO_LOST_KEY))[VIDEO_LOST_KEY]) {
    await browser.storage.local.remove(VIDEO_LOST_KEY);
    problem({ text: strings.videoLost, tone: 'warn' });
  }
  // Fin du rendu de l'accueil : la carte « capture non envoyée » garde le focus, quel que soit l'ordre des rendus
  unsent.keepFocus();
}

/** EXT-CONNECT : onglet ouvert depuis un Sandbox de l'app : capture HTML et espace du Sandbox présélectionnés. */
export async function syncAttach() {
  const pendingAttach = (await browser.storage.local.get('fd.attach'))['fd.attach'] as
    PendingAttach | undefined;
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  const a = attachFor(pendingAttach, tab?.url, Date.now());
  // EXT-02 §8 : cible posée par l'éditeur, en attente du démarrage (accès au site à accorder)
  const add = liveTarget(
    (await browser.storage.local.get(ADD_KEY))[ADD_KEY] as AddTarget | undefined,
    Date.now(),
  );
  const adding = add?.state === 'pending' ? add : null;
  $('attach-note').textContent = adding
    ? strings.addNote.replace('{{demo}}', adding.title)
    : strings.attachNote;
  show('attach-note', !!a || !!adding);
  setAddingTitle(adding?.title ?? '');
  setPreferred(null);
  if (adding) {
    if (workspace.options().some((o) => o.value === adding.workspaceId))
      workspace.set(adding.workspaceId, true);
    // La cible de l'éditeur vaut pour les captures d'écran
    setPreferred('clicks');
  }
  if (a) {
    if (workspace.options().some((o) => o.value === a.workspaceId)) workspace.set(a.workspaceId, true);
    if (htmlVerdict === 'ok') setPreferred('sandbox');
  }
  syncDest();
  renderModes();
}

// ===== Mise en place =====
export function initHome() {
  unsent = createUnsentCard({
    spaceName: (id) => spaces.find((s) => s.id === id)?.name ?? '',
    onGone: () => void render(),
    // Même chemin que « Se déconnecter » du menu : une seule déconnexion dans le popup
    onSwitch: () => $('logout').click(),
  });
}
