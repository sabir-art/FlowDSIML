import { browser } from 'wxt/browser';
import { APP_CONNECT } from '@/lib/config';
import { strings } from '@/lib/i18n';
import { resendConfirmation, signIn, signOut } from '@/lib/popupData';
import { errorText } from '@/lib/errorText';
import { maskEmail } from '@/lib/maskEmail';
import { $, app, send } from './base';
import { createConnectView } from './connexion';
import { error, problem } from './bandeau';
import { view } from './vues';
import { render } from './accueil';
import { asking } from './enCours';

/** Session du compte dans le popup : connexion, « Se connecter avec TutoClick », déconnexion, session fermée ailleurs. */

// ===== Ce qui suit le compte, écran de connexion =====
export let connect!: ReturnType<typeof createConnectView>;
/**
 * Ce qui est lié au compte et n'a plus lieu d'être après « Se déconnecter » (revue de sécurité du 24/12) :
 * cible d'un ajout depuis l'éditeur, rattachement à un Sandbox, série de pages liées, dernier espace choisi.
 * Une capture gardée n'est PAS effacée : elle reste pour son compte, cachée aux autres (lib/unsent.ts).
 */
export const ACCOUNT_KEYS = ['fd.addTarget', 'fd.attach', 'fd.linkedSeries', 'fd.lastWorkspace'];

/** Vrai tant que l'extension se sait connectée : sert à dire « Votre session TutoClick a été fermée » une seule fois. */
export const SIGNED_IN_KEY = 'fd.signedIn';
// ===== Déconnexion voulue =====
let leaving = false;
/**
 * Vrai pendant « Se déconnecter ». Un affichage de l'accueil encore en cours (session rafraîchie au même moment)
 * s'arrête là : sinon il reposerait le repère « connecté », et le popup dirait à tort « Votre session TutoClick
 * a été fermée ».
 */
export const isLeaving = () => leaving;
/** Déconnexion voulue : repère et réglages du compte retirés, session fermée partout, écran de connexion. */
async function leave() {
  leaving = true;
  try {
    await browser.storage.local.remove([SIGNED_IN_KEY, ...ACCOUNT_KEYS]);
    await browser.storage.session.remove(['fd.connect', 'fd.sendState']);
    await signOut();
  } finally {
    leaving = false;
  }
  await render();
}

/** 0.4.25 (P2-3) : erreur d'un champ de la connexion, sous le champ ; `null` l'efface. */
function fieldError(input: HTMLInputElement, text: string | null) {
  const err = $(`${input.id}-err`);
  err.textContent = text ?? '';
  err.hidden = !text;
  if (text) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', err.id);
  } else {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  }
}

/** Écran de connexion ; si la session a disparu sans « Se déconnecter » ici, on le dit. */
export async function signedOut() {
  view('login');
  await connect.sync(true);
  const was = (await browser.storage.local.get(SIGNED_IN_KEY))[SIGNED_IN_KEY] === true;
  if (!was) return;
  await browser.storage.local.remove(SIGNED_IN_KEY);
  // Information, pas une erreur ; le focus va à la première commande de la connexion (0.4.25 : le bouton de
  // l'app quand le formulaire est replié, sinon le premier champ)
  problem({ text: strings.signedOutElsewhere, tone: 'info' });
  ($('login-fields').hidden ? $('connect-app') : $('email')).focus();
}

// ===== Mise en place : liens, connexion par l'app, renvoi de l'e-mail, formulaire, déconnexion =====
export function initSession() {
  $<HTMLInputElement>('email').placeholder = strings.emailPlaceholder;
  $('size-1440').setAttribute('aria-label', strings.size1440Name);
  $<HTMLAnchorElement>('signup-link').href = `${app}/#/signup`;
  $<HTMLAnchorElement>('signup-link-first').href = `${app}/#/signup`;
  // EXT-043-01 : sans mot de passe (compte créé avec Google) ou mot de passe oublié, l'issue est dans l'app
  $<HTMLAnchorElement>('forgot-link').href = `${app}/#/forgot-password`;
  $<HTMLAnchorElement>('profile-link').href = `${app}/#/settings/profile`;
  // Second temps d'EXT-043-01 : l'accord se donne dans l'app, l'extension reçoit sa propre session
  // e2e seulement (build WXT_E2E=1) : « ?connect=0 » montre le popup tel qu'il est sans la page de l'app
  const connectOff =
    import.meta.env.WXT_E2E === '1' && new URLSearchParams(location.search).get('connect') === '0';
  connect = createConnectView({
    enabled: APP_CONNECT && !connectOff,
    // Demande expirée : attention (ambre), le focus revient sur le bouton
    notice: (text) => {
      problem(text ? { text, tone: 'warn' } : null);
      if (text) $('connect-app').focus();
    },
    onSession: () => void render(),
  });
  // EXT-043-04 : ce que veut dire « Vérification avant l’envoi »
  $('verified').title = strings.verifiedHelp;
  $('verified').setAttribute('aria-label', `${strings.verified}. ${strings.verifiedHelp}`);

  // EXT-043-02 : renvoyer l'e-mail de confirmation. Le bandeau le dit 60 s, bouton désactivé pendant ce temps.
  const RESEND_WAIT = 60_000;
  let resendTimer: ReturnType<typeof setTimeout> | undefined;
  $('error-resend').addEventListener('click', async () => {
    const button = $<HTMLButtonElement>('error-resend');
    const email = $<HTMLInputElement>('email').value.trim();
    if (!email || button.disabled) return;
    button.disabled = true;
    const err = await resendConfirmation(email);
    if (err) {
      button.disabled = false;
      return problem({ ...errorText(err, 'login'), resend: true });
    }
    const sent = strings.resentTo.replace('{{email}}', maskEmail(email));
    problem({ text: sent, resend: true, tone: 'good' });
    clearTimeout(resendTimer);
    resendTimer = setTimeout(() => {
      button.disabled = false;
      // Le bandeau dit encore « E-mail renvoyé » : le message d'origine revient, l'e-mail peut être renvoyé
      if (!$('error').hidden && $('error-text').textContent?.trim() === sent)
        error('Email not confirmed', 'login');
    }, RESEND_WAIT);
  });

  // L'erreur d'un champ s'efface dès qu'on le corrige
  for (const id of ['email', 'password'])
    $<HTMLInputElement>(id).addEventListener('input', (e) =>
      fieldError(e.currentTarget as HTMLInputElement, null),
    );
  $('login').addEventListener('submit', async (e) => {
    e.preventDefault();
    error(null);
    const form = e.currentTarget as HTMLFormElement;
    // 0.4.25 (P2-3) : l'erreur est dite sous son champ, reliée à lui (aria-describedby, aria-invalid)
    const fields = [...form.querySelectorAll<HTMLInputElement>('input')];
    for (const i of fields) fieldError(i, null);
    const invalid = fields.find((i) => !i.checkValidity());
    if (invalid) {
      fieldError(
        invalid,
        invalid.type !== 'email'
          ? strings.passwordEmpty
          : invalid.value.trim()
            ? strings.emailIncomplete
            : strings.emailEmpty,
      );
      invalid.focus();
      return;
    }
    const err = await signIn($<HTMLInputElement>('email').value, $<HTMLInputElement>('password').value);
    if (err) return error(err, 'login');
    await render();
  });

  $('logout').addEventListener('click', async () => {
    // L64 §1 : pendant une capture, la déconnexion demande une confirmation
    if (!$('recording').hidden) {
      asking('logout-ask', true);
      $('logout-no').focus();
      return;
    }
    await leave();
  });
  $('logout-no').addEventListener('click', () => asking('logout-ask', false));
  $('logout-yes').addEventListener('click', async () => {
    asking('logout-ask', false);
    await send({ type: 'fd:cancel' });
    await leave();
  });
}
