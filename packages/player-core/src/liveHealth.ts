/**
 * r076 (retours du propriétaire du 16/12) : la page vivante a-t-elle rendu l'écran capturé ? Une application
 * protégée (session gardée dans le navigateur de l'auteur, jamais publiée) rejouée sans session montre une page
 * blanche ou sa page de connexion. Le lecteur garde alors la copie fixe.
 * La page envoie son état ({ t: 'health' }) toutes les 300 ms jusqu'à 6 s après son chargement : son texte, si elle
 * montre un champ de mot de passe, et si elle a quitté son adresse sans action du visiteur. Une redirection seule ne suffit pas (une application peut aller
 * de /app à /app/home sans rien perdre) : ce sont les mots affichés qui décident.
 * Recette UX r076 (P2) : le lecteur montre d'abord la copie fixe ; la page vivante, chargée dessous et invisible,
 * prend sa place dès qu'elle a rendu l'écran, sinon elle est retirée à 6 s (spec UX vivant-repli §2).
 */

/** Dernière mesure, en ms (la page a fini ses premiers appels et son rendu). */
export const LIVE_HEALTH_DELAY = 6000;
/** Temps laissé aux cadres d'une page vivante, en ms : un cadre capturé encore vide montre sa copie fixe. */
export const LIVE_CHILD_DELAY = 2500;
/** Intervalle des mesures, en ms. */
export const LIVE_HEALTH_EVERY = 300;

/**
 * Part minimale des mots de la copie fixe que la page vivante doit montrer. Banc de dix vrais sites (25/12) : 83 à 100 %
 * quand la page est juste, 0 à 66 % quand elle montre une erreur ou un autre écran (le menu commun suffit à passer 50 %).
 */
export const LIVE_MIN_SHARE = 0.8;

/** Texte comparé, au plus, en caractères : le même plafond des deux côtés, une longue page reste comparable. */
export const LIVE_TEXT_MAX = 200000;

/** En dessous de ce nombre de mots, la copie fixe est trop pauvre pour juger : la page vivante reste. */
export const LIVE_MIN_WORDS = 10;

/** Intervalle, en ms, entre deux contrôles de l'écran vide, tant que la page vivante est affichée. */
export const LIVE_BLANK_EVERY = 1000;

/**
 * Fonction (texte ES5, écrite dans LIVE_SHIM) : la page montre-t-elle quelque chose ? Vrai dès le premier texte ou média
 * visible, racines d'éléments personnalisés comprises. Le texte présent mais invisible ne compte pas : une application
 * qui montre sa page en démarrant laisse un écran blanc si un de ses morceaux manque.
 */
export const LIVE_VISIBLE = `function () {
  var MEDIA = /^(IMG|SVG|CANVAS|VIDEO|IFRAME|OBJECT|EMBED|INPUT|TEXTAREA|SELECT|HR)$/i, SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/i;
  var opts = { opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: false, checkOpacity: true, checkVisibilityCSS: true };
  function seen(el) { return !el.checkVisibility || el.checkVisibility(opts); }
  function sized(el) { var b = el.getBoundingClientRect(); return b.width >= 8 && b.height >= 8; }
  function look(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (var n = w.nextNode(); n; n = w.nextNode()) {
      if (n.nodeType === 3) {
        var p = n.parentElement;
        if (p && !SKIP.test(p.nodeName) && n.nodeValue.trim() && seen(p)) return true;
      } else if (n.shadowRoot) { if (look(n.shadowRoot)) return true; }
      // Racine fermée (élément personnalisé) : son contenu ne se lit pas, sa place suffit
      else if ((MEDIA.test(n.nodeName) || n.nodeName.indexOf('-') > 0) && seen(n) && sized(n)) return true;
    }
    return false;
  }
  try { return !document.body || look(document.body); } catch (e) { return true; }
}`;

/** Mots d'un texte : 3 lettres au moins, en minuscules, sans accents. */
export function words(text: string): Set<string> {
  const out = new Set<string>();
  const plain = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  for (const w of plain.split(/[^a-z0-9]+/)) if (w.length >= 3) out.add(w);
  return out;
}

/**
 * Texte lisible d'un document HTML (copie fixe), sans scripts ni styles. Un espace entre deux nœuds de texte, comme la
 * mesure de la page vivante (liveFrame.ts) : lu d'un bloc, « <td>Jean</td><td>Paul</td> » donnait un seul mot,
 * introuvable dans la page vivante, et une page au HTML compact restait sur sa copie fixe à tort.
 */
export function htmlText(html: string): string {
  const d = new DOMParser().parseFromString(html, 'text/html');
  for (const el of [...d.querySelectorAll('script, style, noscript, template')]) el.remove();
  if (!d.body) return '';
  const out: string[] = [];
  const walk = d.createTreeWalker(d.body, 4);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) out.push(n.nodeValue ?? '');
  return out.join(' ').slice(0, LIVE_TEXT_MAX);
}

/** Phrases des pages d'erreur courantes (sans accents), ou un code d'erreur en tête de page. */
const ERROR_PAGE =
  /^\s*(404|50[0-4])\b|something went wrong|unexpected (application )?error|(internal server|application) error|page not found|erreur (inattendue|interne|est survenue|s.est produite)|page introuvable/;
/** Au-delà, la page montre autre chose que son erreur (un message dans un écran complet). */
const ERROR_MAX_WORDS = 60;

/** La page vivante montre-t-elle sa propre page d'erreur, absente de l'écran capturé ? */
export function liveErrorPage(text: string, fixedText: string): boolean {
  const plain = (t: string) =>
    t
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  return (
    ERROR_PAGE.test(plain(text)) && !ERROR_PAGE.test(plain(fixedText)) && words(text).size <= ERROR_MAX_WORDS
  );
}

/**
 * Faut-il montrer la copie fixe ? Oui si l'écran est vide, ou si la page vivante ne montre pas assez des mots de la copie fixe (page
 * blanche, page de connexion, à la même adresse ou après une redirection). Copie fixe trop pauvre pour juger : la
 * redirection sans action du visiteur, ou une page d'erreur, décide seule.
 */
export function liveFailed(h: { away: boolean; text: string; blank?: boolean }, fixedText: string): boolean {
  if (h.blank) return true;
  const fixed = words(fixedText);
  if (fixed.size < LIVE_MIN_WORDS) return h.away || liveErrorPage(h.text, fixedText);
  const live = words(h.text);
  let seen = 0;
  for (const w of fixed) if (live.has(w)) seen++;
  return seen / fixed.size < LIVE_MIN_SHARE;
}

/**
 * Décision d'une mesure : « live » (la page vivante a rendu l'écran : elle prend la place), « fixed » (dernière
 * mesure ratée : on garde la copie fixe), « wait » (pas encore). Copie fixe trop pauvre pour juger : la page
 * vivante passe tant qu'elle n'a pas quitté son adresse sans action du visiteur.
 */
export function liveVerdict(
  h: { away: boolean; text: string; last?: boolean; blank?: boolean },
  fixedText: string,
): 'live' | 'fixed' | 'wait' {
  if (!liveFailed(h, fixedText)) return 'live';
  return h.last ? 'fixed' : 'wait';
}
