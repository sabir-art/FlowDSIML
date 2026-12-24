import { autocompleteType, labelType, matchText } from '@flowdsiml/core';
import { elementLabel, typedShown, type TypedKind } from './geometry';
import { altText, labelText } from './labelText';

/**
 * r080 (retours du propriétaire du 16/12) : un texte tapé dans un champ donne une étape de saisie
 * (« Saisissez « song » »), plus un clic nommé d'après ce qu'on a tapé (« Cliquez sur « song » »).
 */

/** Types de champs où l'on tape du texte (un bouton, une case, une date n'en sont pas). */
const TEXT_INPUT = /^(|text|search|email|url|tel|number|password)$/;

/** Champ de saisie de texte qui contient `el`, ou null. */
export function textField(el: Element): HTMLElement | null {
  const f = el.closest(
    'input,textarea,[contenteditable=""],[contenteditable="true"],[role="textbox"],[role="searchbox"],[role="combobox"]',
  );
  // Par le nom de la balise, pas par `instanceof` : un champ d'un cadre vient d'une autre fenêtre
  if (!f) return null;
  if (f.tagName === 'INPUT' && !TEXT_INPUT.test((f.getAttribute('type') ?? '').toLowerCase())) return null;
  return f as HTMLElement;
}

/** Nom du champ (libellé accessible, texte indicatif), jamais son contenu. */
export function fieldName(f: HTMLElement): string {
  // Libellé lié au champ (label for, ou label qui l'entoure)
  const labels = 'labels' in f ? (f as HTMLInputElement).labels : null;
  return elementLabel({
    ariaLabel: f.getAttribute('aria-label') ?? labels?.[0]?.textContent ?? null,
    placeholder: f.getAttribute('placeholder') ?? f.getAttribute('aria-placeholder'),
    title: f.getAttribute('title'),
  });
}

/**
 * Lot 15 : nom d'un élément cliqué pour les captures d'écran et la vidéo. Un champ de texte prend son
 * libellé (« Username »), comme dans la capture HTML ; sans cela un champ au libellé séparé (Material UI)
 * donnait un repère vide et une bulle « Cliquez ici ».
 */
export function clickedLabel(el: Element): string {
  const field = textField(el);
  if (field) return fieldName(field);
  return elementLabel({
    text: labelText(el),
    ariaLabel: el.getAttribute('aria-label'),
    placeholder: el.getAttribute('placeholder'),
    title: el.getAttribute('title'),
    alt: altText(el),
  });
}

/**
 * Valeur tapée, telle qu'elle peut paraître dans la bulle, et le genre de donnée quand elle est cachée (recette UX
 * r080 du 16/12) : mot de passe, donnée personnelle (e-mail, téléphone, nom, adresse, date de naissance), ou autre.
 * search : champ de recherche sans nom (« dans la recherche »).
 */
export function typedInfo(f: HTMLElement): { typed: string; kind?: TypedKind } {
  const raw =
    f instanceof HTMLInputElement || f instanceof HTMLTextAreaElement
      ? f.value
      : (f.innerText ?? f.textContent ?? '');
  const name = fieldName(f);
  const ac = f.getAttribute('autocomplete');
  if ((f instanceof HTMLInputElement && f.type === 'password') || /password/i.test(ac ?? ''))
    return { typed: '', kind: 'password' };
  const field = autocompleteType(ac) ?? labelType(name);
  if (field) return { typed: '', kind: personalKind(field) };
  const found = matchText(raw, name)[0];
  if (found) return { typed: '', kind: personalKind(found.type) };
  const typed = typedShown(raw, { sensitive: false, personal: false });
  if (!typed) return { typed: '', kind: 'other' };
  const search =
    (f instanceof HTMLInputElement && f.type === 'search') || f.getAttribute('role') === 'searchbox';
  return !name && search ? { typed, kind: 'search' } : { typed };
}

/** Genre de donnée personnelle, pour la phrase de la bulle (« Saisissez votre adresse e-mail… »). */
function personalKind(t: string): TypedKind {
  return t === 'email' || t === 'phone' || t === 'name' || t === 'address' || t === 'birthdate' ? t : 'other';
}

/** Valeur tapée, telle qu'elle peut paraître dans la bulle ('' : à ne pas montrer). */
export function typedValue(f: HTMLElement): string {
  return typedInfo(f).typed;
}
