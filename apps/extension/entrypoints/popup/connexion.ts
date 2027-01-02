import { browser } from 'wxt/browser';
import { CONNECT_KEY } from '@/lib/appConnect';
import { cancelConnect, connectState, startConnect } from '@/lib/appConnectFlow';
import { strings } from '@/lib/i18n';

/**
 * Écran de connexion du popup, partie « Se connecter avec TutoClick » (spec docs/ux/specs/
 * extension-connexion-app.md) : bouton principal en tête, puis l'attente (« Autorisez la connexion », dans
 * l'onglet de l'app) avec « Annuler ». Après 5 minutes, retour au formulaire avec « La demande a expiré ».
 * La connexion elle-même arrive par le service de fond : le popup le voit à la session rangée.
 */
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function createConnectView(opts: {
  /** Bouton montré seulement si la page de l'app existe (construction avec WXT_APP_CONNECT). */
  enabled: boolean;
  /** Bandeau du popup (texte, ou null pour l'effacer). */
  notice: (text: string | null) => void;
  /** Une session vient d'être rangée : le popup se redessine. */
  onSession: () => void;
}) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  $('connect-app').hidden = !opts.enabled;
  // Le bouton règle le cas des comptes créés avec Google : la ligne d'aide n'a plus lieu d'être
  $('google-hint').hidden = opts.enabled;
  // EXT-044-01 : un seul bouton principal plein dans la vue de connexion. Quand le bouton de l'app est là, le
  // « Se connecter » du formulaire passe en secondaire (contour) ; sans lui, il reste le bouton principal.
  document.querySelector('button[form="login"]')?.classList.toggle('btn-primary', !opts.enabled);

  // 0.4.25 (P2-3) : avec le bouton de l'app, il est le seul bouton principal et le formulaire est replié derrière
  // « Utiliser une autre adresse e‑mail ». Sans lui, le formulaire seul.
  let expanded = !opts.enabled;
  let waiting = false;
  const paintForm = () => {
    $('login-fields').hidden = !expanded;
    $('login-other-line').hidden = !opts.enabled || expanded;
    $('signup-first').hidden = !opts.enabled || expanded;
    $('connect-sep').hidden = !opts.enabled || !expanded;
    $('foot-login').hidden = waiting || !expanded;
  };
  const wait = (on: boolean) => {
    waiting = on;
    $('connect-wait').hidden = !on;
    $('login').hidden = on;
    paintForm();
  };
  $('login-other').addEventListener('click', () => {
    expanded = true;
    paintForm();
    $('email').focus();
  });

  /** À appeler quand le popup montre la connexion : attente en cours, expirée, ou formulaire. */
  async function sync(fresh = false) {
    clearTimeout(timer);
    // L'écran de connexion vient de s'afficher : le formulaire repart replié
    if (fresh) expanded = !opts.enabled;
    paintForm();
    if (!opts.enabled) return;
    const s = await connectState();
    wait(s.state === 'waiting');
    if (s.state === 'waiting') timer = setTimeout(() => void sync(), s.left + 50);
    else if (s.state === 'expired') opts.notice(strings.connectExpired);
  }

  $('connect-app').addEventListener('click', async () => {
    opts.notice(null);
    await startConnect();
    await sync();
  });
  $('connect-cancel').addEventListener('click', async () => {
    await cancelConnect();
    await sync();
    $('connect-app').focus();
  });
  browser.storage.onChanged.addListener((changes, area) => {
    // Session rangée par le service de fond (clé du client Supabase) : la personne est connectée
    if (
      area === 'local' &&
      Object.keys(changes).some((k) => /^sb-.*-auth-token$/.test(k) && changes[k].newValue)
    )
      opts.onSession();
    // Demande retirée ailleurs (refus, expiration vue par le service) pendant que l'attente est affichée
    if (area === 'session' && CONNECT_KEY in changes && !$('connect-wait').hidden) void sync();
  });

  return { sync, hide: () => wait(false) };
}
