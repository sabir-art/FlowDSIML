/**
 * Champ de mot de passe et son œil : le cœur commun (docs/ux/composants.md §20, EXT-02 §7.1 à 7.4).
 * Une seule logique, en JavaScript sans framework, pour l'app (React, `PasswordInput`), le lecteur
 * (Preact) et l'extension (popup, sans framework). Mêmes règles, mêmes textes, même CSS (password.css).
 *
 * EXT-02 §7.1 (sécurité, retour client du 24/11) : l'œil ne révèle jamais une valeur que la personne n'a
 * pas saisie elle-même. Il n'apparaît qu'après une frappe (clavier, collage, dépôt) dans un champ parti
 * de vide. Une valeur arrivée autrement (remplissage automatique du navigateur, gestionnaire de mots de
 * passe, valeur posée par le code) reste masquée et sans œil jusqu'à ce que le champ soit vidé puis
 * ressaisi. Quitter le champ et envoyer le formulaire remasquent. Un œil par champ.
 *  - `noEye` : jamais d'œil (mot de passe actuel) ;
 *  - `guard` : champ en lecture seule tant qu'il n'a pas le focus, pour que le navigateur ne le
 *    préremplisse pas à l'affichage ;
 *  - `secret` : variante « clé » (Console) : pas de remplissage automatique ni de correcteur, textes
 *    « Afficher la clé » ; la clé enregistrée n'est jamais renvoyée au navigateur (règle du coffre) ;
 *  - `allow(value)` : exception écrite de l'accès protégé (§20.3, n° 10) : une valeur générée par
 *    TutoClick à la demande de l'auteur peut être affichée : l'œil est proposé, sans frappe.
 */

export type PasswordLang = 'fr' | 'en';
export interface PasswordOptions {
  noEye?: boolean;
  guard?: boolean;
  secret?: boolean;
  lang?: PasswordLang;
}

/** Textes du bouton : nom accessible fixe (Afficher…) avec aria-pressed ; Masquer… sert d'infobulle. */
export const PASSWORD_TEXTS = {
  fr: {
    show: 'Afficher le mot de passe',
    hide: 'Masquer le mot de passe',
    showSecret: 'Afficher la clé',
    hideSecret: 'Masquer la clé',
  },
  en: { show: 'Show password', hide: 'Hide password', showSecret: 'Show key', hideSecret: 'Hide key' },
} as const;

/** État de l'œil. `own` : la valeur vient de la frappe ; `foreign` : une valeur est arrivée autrement. */
export interface EyeState {
  own: boolean;
  foreign: boolean;
  shown: boolean;
}
export const EYE_START: EyeState = { own: false, foreign: false, shown: false };

/**
 * Logique pure de l'œil (testée seule) : nouvelle valeur du champ, saisie par la personne (`typed`) ou
 * non. Un champ vidé repart de zéro ; une valeur étrangère reste étrangère jusqu'au vidage.
 */
export function eyeOnValue(s: EyeState, value: string, typed: boolean): EyeState {
  if (value === '') return EYE_START;
  if (typed && !s.foreign) return { ...s, own: true };
  return { own: false, foreign: true, shown: false };
}
/** L'œil est-il proposé ? */
export const eyeVisible = (s: EyeState, o: Pick<PasswordOptions, 'noEye'>) => !o.noEye && s.own;

const SVG = (paths: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
/** Icônes Lucide Eye et EyeOff (ISC), en ligne : le cœur ne dépend d'aucune bibliothèque d'icônes. */
const EYE = SVG(
  '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
);
const EYE_OFF = SVG(
  '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
);

export interface PasswordHandle {
  /** À appeler après un rendu (React, Preact) : détecte une valeur posée par le code. */
  sync(): void;
  /** Exception de l'accès protégé : `value`, générée par TutoClick, peut être montrée. */
  allow(value: string): void;
  /** Remasque. */
  hide(): void;
  /** Change les options (noEye, langue…). */
  update(o: PasswordOptions): void;
  destroy(): void;
}

/**
 * Pose l'œil sur `input`. Le cadre `.fd-pw` et le bouton `.fd-pw__eye` sont pris dans la page s'ils
 * existent (rendus par React ou Preact), sinon créés autour du champ (extension).
 */
export function enhancePassword(input: HTMLInputElement, opts: PasswordOptions = {}): PasswordHandle {
  let o = { ...opts };
  let s: EyeState = EYE_START;
  let gesture = false;
  // Le geste ne vaut que pour l'événement input de la même tâche : un beforeinput sans modification
  // (Suppr en fin de champ, frappe refusée) ne doit pas faire passer une valeur posée ensuite pour une frappe
  let gestureEnd: ReturnType<typeof setTimeout> | undefined;
  // Remise du curseur différée (changement de type) : annulée dès que la personne agit ou quitte le champ,
  // sinon elle écraserait une sélection faite entre-temps (Ctrl+A, ou sortie puis retour dans le champ)
  let caretFrame = 0;
  const dropCaret = () => {
    if (caretFrame) cancelAnimationFrame(caretFrame);
    caretFrame = 0;
  };
  let seen = input.value;
  const doc = input.ownerDocument;

  let box = input.closest<HTMLElement>('.fd-pw');
  if (!box) {
    box = doc.createElement('span');
    box.className = 'fd-pw';
    input.replaceWith(box);
    box.append(input);
  }
  box.setAttribute('data-align-zone', '');
  input.classList.add('fd-pw__input');
  input.type = 'password';
  if (o.secret) {
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('autocapitalize', 'off');
    input.setAttribute('autocorrect', 'off');
  }
  let eye = box.querySelector<HTMLButtonElement>(':scope > .fd-pw__eye');
  if (!eye) {
    eye = doc.createElement('button');
    eye.className = 'fd-pw__eye';
    input.after(eye);
  }
  eye.type = 'button';
  const btn = eye;
  if (o.guard && !input.readOnly) {
    input.readOnly = true;
    input.dataset.fdGuard = '';
  }
  const arm = () => {
    if (input.dataset.fdGuard === undefined) return;
    delete input.dataset.fdGuard;
    input.readOnly = false;
  };

  const paint = () => {
    const visible = eyeVisible(s, o);
    const shown = visible && s.shown;
    if (!visible && s.shown) s = { ...s, shown: false };
    // Changer le type remet la sélection à zéro dans Chromium : le curseur est remis à sa place
    const want = shown ? 'text' : 'password';
    if (input.type !== want) {
      const start = doc.activeElement === input ? input.selectionStart : null;
      const end = input.selectionEnd ?? start;
      input.type = want;
      dropCaret();
      if (start !== null) {
        const put = () => doc.activeElement === input && input.setSelectionRange(start, end);
        put();
        caretFrame = requestAnimationFrame(() => {
          caretFrame = 0;
          put();
        });
      }
    }
    btn.hidden = !visible;
    const t = PASSWORD_TEXTS[o.lang ?? (doc.documentElement.lang.startsWith('en') ? 'en' : 'fr')];
    // EXT-02 §7.1 : nom fixe, seul aria-pressed dit l'état ; l'infobulle dit l'action du clic
    btn.setAttribute('aria-label', o.secret ? t.showSecret : t.show);
    const tip = o.secret ? (shown ? t.hideSecret : t.showSecret) : shown ? t.hide : t.show;
    // `data-tip` : infobulles de l'app et du lecteur (tooltip.ts) ; `title` : ailleurs (popup)
    btn.dataset.tip = tip;
    btn.title = tip;
    btn.setAttribute('aria-pressed', String(shown));
    btn.innerHTML = shown ? EYE_OFF : EYE;
  };
  const settle = (value: string, typed: boolean) => {
    seen = value;
    s = eyeOnValue(s, value, typed);
    paint();
  };
  const hide = () => {
    if (!s.shown) return;
    s = { ...s, shown: false };
    paint();
  };

  // Gestes de la personne (frappe, effacement, collage, dépôt, saisie composée, clavier virtuel) : le
  // navigateur les annonce par `beforeinput`. Un remplissage automatique n'en envoie pas, ou l'annonce
  // comme un remplacement de texte.
  const onBefore = (e: Event) => {
    const type = (e as InputEvent).inputType ?? '';
    gesture = /^(insert(Text|CompositionText|FromPaste|FromDrop|FromYank)|delete)/.test(type);
    clearTimeout(gestureEnd);
    if (gesture)
      gestureEnd = setTimeout(() => {
        gesture = false;
      }, 0);
  };
  const onInput = () => {
    const typed = gesture;
    gesture = false;
    clearTimeout(gestureEnd);
    settle(input.value, typed);
  };
  const onDown = (e: Event) => e.preventDefault(); // le clic garde le focus et le curseur dans le champ
  const onClick = () => {
    if (!eyeVisible(s, o)) return;
    s = { ...s, shown: !s.shown };
    paint();
  };
  // Quitter le champ (et son œil) remasque
  const onOut = (e: FocusEvent) => {
    if (!box!.contains(e.relatedTarget as Node | null)) hide();
  };
  const form = input.form;
  // Capture : avant les écouteurs du framework (Preact rend entre deux écouteurs du même événement)
  input.addEventListener('beforeinput', onBefore, true);
  input.addEventListener('input', onInput, true);
  input.addEventListener('focus', arm);
  input.addEventListener('pointerdown', arm);
  input.addEventListener('keydown', dropCaret, true);
  input.addEventListener('pointerdown', dropCaret, true);
  input.addEventListener('blur', dropCaret);
  btn.addEventListener('mousedown', onDown);
  btn.addEventListener('click', onClick);
  box.addEventListener('focusout', onOut);
  form?.addEventListener('submit', hide);
  if (seen) s = { own: false, foreign: true, shown: false };
  paint();

  return {
    sync() {
      if (input.value === seen) return;
      // Rendu déclenché pendant une frappe, avant notre écouteur : c'est la frappe
      const typed = gesture;
      gesture = false;
      clearTimeout(gestureEnd);
      settle(input.value, typed);
    },
    allow(value) {
      seen = value;
      s = value ? { own: true, foreign: false, shown: false } : EYE_START;
      paint();
    },
    hide,
    update(n) {
      o = { ...o, ...n };
      paint();
    },
    destroy() {
      input.removeEventListener('beforeinput', onBefore, true);
      input.removeEventListener('input', onInput, true);
      input.removeEventListener('focus', arm);
      input.removeEventListener('pointerdown', arm);
      input.removeEventListener('keydown', dropCaret, true);
      input.removeEventListener('pointerdown', dropCaret, true);
      input.removeEventListener('blur', dropCaret);
      dropCaret();
      clearTimeout(gestureEnd);
      btn.removeEventListener('mousedown', onDown);
      btn.removeEventListener('click', onClick);
      box!.removeEventListener('focusout', onOut);
      form?.removeEventListener('submit', hide);
    },
  };
}
