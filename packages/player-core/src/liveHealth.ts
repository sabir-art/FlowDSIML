/**
 * r076 (retours du propriétaire du 16/12) : la page vivante a-t-elle rendu l'écran capturé ? Une application
 * protégée (session gardée dans le navigateur de l'auteur, jamais publiée) rejouée sans session montre une page
 * blanche ou sa page de connexion. Le lecteur montre alors la copie fixe, en silence pour le visiteur.
 * La page envoie son état ({ t: 'health' }) environ 2,5 s après son chargement : son texte, et si elle a quitté son
 * adresse sans action du visiteur. Une redirection seule ne suffit pas (une application peut aller de /app à
 * /app/home sans rien perdre) : ce sont les mots affichés qui décident.
 */

/** Délai avant la mesure, en ms (la page a fini ses premiers appels et son rendu). */
export const LIVE_HEALTH_DELAY = 2500;

/** Part minimale des mots de la copie fixe que la page vivante doit montrer. */
export const LIVE_MIN_SHARE = 0.5;

/** En dessous de ce nombre de mots, la copie fixe est trop pauvre pour juger : la page vivante reste. */
export const LIVE_MIN_WORDS = 10;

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

/** Texte lisible d'un document HTML (copie fixe), sans scripts ni styles. */
export function htmlText(html: string): string {
  const d = new DOMParser().parseFromString(html, 'text/html');
  for (const el of [...d.querySelectorAll('script, style, noscript, template')]) el.remove();
  return d.body?.textContent ?? '';
}

/**
 * Faut-il montrer la copie fixe ? Oui si la page vivante montre moins de la moitié des mots de la copie fixe (page
 * blanche, page de connexion, à la même adresse ou après une redirection). Copie fixe trop pauvre pour juger : la
 * redirection sans action du visiteur décide seule.
 */
export function liveFailed(h: { away: boolean; text: string }, fixedText: string): boolean {
  const fixed = words(fixedText);
  if (fixed.size < LIVE_MIN_WORDS) return h.away;
  const live = words(h.text);
  let seen = 0;
  for (const w of fixed) if (live.has(w)) seen++;
  return seen / fixed.size < LIVE_MIN_SHARE;
}
