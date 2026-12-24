import { looksTechnical } from '@flowdsiml/core';
import type { ClickKind } from './geometry';

/**
 * L63 : texte du libellé d'un élément cliqué, commun aux trois captures (captures d'écran, vidéo, HTML).
 * Celui de l'élément s'il est interactif ou sans enfant ; pour un bloc plus grand (section, page), son
 * premier titre, sinon rien (« Cliquez ici »). innerText rend une ligne par bloc affiché : elementLabel
 * n'en garde que la première, jamais des textes collés.
 */
export const INTERACTIVE = 'a,button,input,select,textarea,label,[role],[onclick],[tabindex]';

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
