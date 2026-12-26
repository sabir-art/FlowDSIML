import { liveHolds } from '@flowdsiml/core';
import { pairsOf } from './liveCapture';
import type { LiveSend } from './htmlUpload';

/**
 * Page vivante interdite quand une valeur masquée y reste lisible (décision du chef, 25 décembre).
 *
 * L'enregistrement vivant réécrit le document, les scripts écrits dans la page et les réponses, mais pas les
 * fichiers de code du site (scripts externes, modules, scripts à la demande) : une valeur masquée dans la copie
 * fixe, écrite aussi dans ce code, réapparaîtrait à la relecture. Avant l'envoi, les valeurs masquées de TOUTE la
 * capture sont donc cherchées dans l'enregistrement de CHAQUE page (le lecteur réunit les réponses, les scripts
 * à la demande et les cadres de toutes les pages d'une démo). Une seule trouvée : l'enregistrement de cette page
 * ne part pas, le lecteur montre sa copie fixe. Dans le doute, la copie fixe.
 *
 * Assouplissement (même décision, règle écrite dans `packages/core` : `stillHidden`) : une valeur lisible en clair
 * dans une copie fixe de la capture est déjà montrée au visiteur ; elle ne coupe pas la page vivante des autres
 * pages. La page où elle est masquée reste vérifiée avec ses propres valeurs. L'appelant fait ce tri.
 *
 * Rien ne sort d'ici : ni la valeur, ni le fichier, ni l'adresse. Seulement oui ou non.
 */

// ===== Valeurs à chercher =====
/** Longueur minimale d'une valeur cherchée : la même que le remplacement dans le texte (`redactText`). */
const MIN = 3;

/**
 * Valeurs masquées de toute la capture, sans celles que l'auteur garde sur leur page (`kept` : leurs
 * identifiants). Une valeur gardée sur une page et masquée sur une autre reste cherchée.
 */
export function maskedValues(
  pages: ReadonlyArray<{ piiOriginals?: Parameters<typeof pairsOf>[0]; kept: readonly string[] }>,
): string[] {
  const out = new Set<string>();
  for (const p of pages)
    for (const [original] of pairsOf(p.piiOriginals, new Set(p.kept))) {
      const v = original.trim();
      if (v.length >= MIN) out.add(v);
    }
  return [...out];
}

// ===== Recherche =====
/**
 * Vrai si une des valeurs reste lisible dans l'enregistrement prêt à l'envoi (déjà passé par `redactLive`), cadres
 * compris, sous sa forme brute ou échappée. La recherche elle-même est celle de `packages/core` (`liveHolds`),
 * commune à la publication : mot entier, échappements de code et entités HTML décodés.
 */
export function hasMasked(live: LiveSend, values: readonly string[]): boolean {
  const wanted = new Set(values.map((v) => v.trim()).filter((v) => v.length >= MIN));
  return liveHolds(JSON.stringify(live), wanted) !== null;
}

// ===== Images floutées =====
/**
 * Vrai si la copie fixe floute une image (ou un élément qui en contient ou en porte une) : la page vivante la
 * rechargerait nette.
 */
export function blurredImage(html: string): boolean {
  if (!html.includes('data-fd-blurred')) return false;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const media = 'img, picture, svg, canvas, video';
  return [...doc.querySelectorAll('[data-fd-blurred]')].some(
    (el) =>
      el.matches(media) ||
      !!el.querySelector(media) ||
      /url\(/i.test(
        `${el.getAttribute('style') ?? ''} ${[...el.querySelectorAll('[style]')].map((x) => x.getAttribute('style')).join(' ')}`,
      ),
  );
}

// ===== Base pas encore à jour =====
/**
 * Vrai si la base a refusé l'étape à cause de la marque `liveSkip` (contrainte `steps_html_ok` d'une base qui ne
 * la connaît pas encore). L'appelant renvoie alors l'étape sans la marque : la page part en copie fixe, la capture
 * n'est pas perdue.
 */
export function markRefused(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && error.code === '23514' && /steps_html_ok/.test(error.message ?? '');
}
