import { looksTechnical } from '@flowdsiml/core';
import type { ClickKind } from './geometry';

/**
 * L63 : texte du libellé d'un élément cliqué, commun aux trois captures (captures d'écran, vidéo, HTML).
 * Celui de l'élément s'il est interactif ou sans enfant ; pour un bloc plus grand (section, page), son
 * premier titre, sinon rien (« Cliquez ici »). innerText rend une ligne par bloc affiché : elementLabel
 * n'en garde que la première, jamais des textes collés.
 */
// `tabindex="-1"` seul ne fait pas un élément actif : c'est la marque d'un conteneur qu'un script peut
// viser (grille d'un tableur, fenêtre), et son texte entier devenait le nom du clic (lot 19, tableur dessiné).
export const INTERACTIVE =
  'a,button,input,select,textarea,label,[role],[onclick],[tabindex]:not([tabindex="-1"])';

export function labelText(el: Element): string {
  // Par le nom de la balise, pas par `instanceof` : un élément d'un cadre vient d'une autre fenêtre
  if (el.tagName === 'INPUT') {
    const input = el as HTMLInputElement;
    // Un bouton écrit en <input> porte son libellé dans `value` (« Login », « Envoyer ») : c'est le texte
    // du bouton, pas une saisie. Tout autre champ reste sans nom ici : jamais ce qu'on y a tapé.
    return ['submit', 'button', 'reset'].includes(input.type) ? input.value : '';
  }
  if (el.matches(INTERACTIVE) || !el.firstElementChild) {
    const text = (el as HTMLElement).innerText ?? el.textContent ?? '';
    const first = text.split(/[\r\n]+/).find((l) => l.trim()) ?? '';
    // Recette 277f878 §2 : des spans en ligne collent leurs textes (« Generate speechText to SpeechOpen ») ;
    // le premier morceau de texte (« Generate speech ») vaut mieux que « Cliquez ici »
    return looksTechnical(first.replace(/\s+/g, ' ').trim()) ? firstPiece(el) : text;
  }
  return el.querySelector('h1,h2,h3,h4,h5,h6')?.textContent ?? '';
}

/** Premier nœud de texte non vide de l'élément. */
function firstPiece(el: Element): string {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = (n.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (t) return t;
  }
  return '';
}

/**
 * Lot 15 (P4) : genre de l'élément cliqué (bouton, lien, champ, icône seule), pour nommer un clic sans
 * libellé. Lu par `closest` et par les noms de balises : vaut aussi pour un élément d'un cadre.
 */
export function clickKind(el: Element): ClickKind | undefined {
  if (el.closest('input:not([type=button],[type=submit],[type=reset],[type=image]),textarea,select'))
    return 'field';
  if (el.closest('[contenteditable=""],[contenteditable="true"],[role="textbox"],[role="searchbox"]'))
    return 'field';
  if (el.closest('button,input,[role="button"],summary')) return 'button';
  if (el.closest('a[href],[role="link"]')) return 'link';
  const tag = el.tagName.toLowerCase();
  if (tag === 'svg' || tag === 'img' || el.closest('svg')) return 'icon';
  return undefined;
}

/** Lot 15 (P4) : texte alternatif de l'élément, sinon de l'image qu'il contient (bouton à image seule). */
export function altText(el: Element): string | null {
  return el.getAttribute('alt') ?? el.querySelector('img[alt]')?.getAttribute('alt') ?? null;
}

/**
 * Texte affiché d'un élément : celui de `textContent`, sans le `<title>` ni le `<desc>` des icônes svg qu'il
 * contient (ils décrivent l'icône, ils ne s'affichent pas). Un lien « icône GitHub + GitHub » donnait le
 * libellé doublé « GitHub GitHub » dans les liens externes de l'éditeur (constat du lot 15, P8).
 */
export function shownText(el: Element): string {
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let out = '';
  for (let n = walker.nextNode(); n; n = walker.nextNode())
    if (!n.parentElement?.closest('svg title, svg desc, style, script')) out += n.textContent ?? '';
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Libellé d'un lien : son texte affiché ; sans texte (icône seule), son nom accessible, son `title`, le
 * titre de son icône svg, puis le texte alternatif de son image.
 */
export function linkLabel(el: Element): string {
  const named = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();
  return (
    shownText(el) ||
    named(el.getAttribute('aria-label')) ||
    named(el.getAttribute('title')) ||
    named(el.querySelector('svg title')?.textContent) ||
    named(altText(el))
  );
}

/**
 * Lot 18 (vrai CRM) : nom d'un élément actif qui n'affiche aucun texte, comme un lien de menu replié en
 * icônes (son libellé est dans la page, masqué). Dans l'ordre : nom accessible ou `title` d'un élément
 * qu'il contient, titre de son icône svg, puis son texte masqué s'il est court.
 */
export function hiddenName(el: Element): string | null {
  if (!el.matches(INTERACTIVE)) return null;
  const named = el.querySelector('[aria-label], [title]');
  const raw =
    named?.getAttribute('aria-label') ||
    named?.getAttribute('title') ||
    el.querySelector('svg title')?.textContent ||
    shownText(el);
  const name = (raw ?? '').replace(/\s+/g, ' ').trim();
  return name && name.length <= 60 ? name : null;
}

/**
 * Lot 19 (vrai agenda) : un texte sans aucune lettre (« 01:00 », « 12 ») sur un élément qui n'est pas actif
 * nomme mal le clic quand le bloc qui l'entoure porte un vrai nom (le rendez-vous « Point client » dont on a
 * cliqué l'heure). On remonte de trois niveaux au plus, vers un bloc court ; jamais dans une ligne de
 * tableau ou une liste, où le voisin est une autre donnée, pas le nom de celle-ci.
 */
const NOT_A_NAME_SCOPE = 'tr,td,th,table,tbody,ul,ol,li,body,[role="row"],[role="grid"],[role="gridcell"]';
export function nearbyName(el: Element): string | null {
  let up = el.parentElement;
  for (let level = 0; up && level < 3; level++, up = up.parentElement) {
    if (up.matches(NOT_A_NAME_SCOPE)) return null;
    const text = (up as HTMLElement).innerText ?? up.textContent ?? '';
    if (text.length > 80) return null;
    const line = text
      .split(/[\r\n]+/)
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .find((l) => /\p{L}{2}/u.test(l));
    if (line) return line;
  }
  return null;
}

/**
 * Lot 18 : texte qui ne nomme rien pour une personne. Un symbole seul (« ▼ », « × », « … ») ou un
 * identifiant technique (UUID, longue suite hexadécimale) ne fait pas un nom d'étape : on cherche un autre
 * nom, sinon la phrase de repli (« Cliquez sur ce bouton », « Clic 3 »).
 */
export function meaningless(text: string | null | undefined): boolean {
  const t = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return true;
  if (!/[\p{L}\p{N}]/u.test(t)) return true;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t)) return true;
  return /^[0-9a-f]{16,}$/i.test(t) && /\d/.test(t) && /[a-f]/i.test(t);
}
