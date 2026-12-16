import { autocompleteType, labelType, matchText } from '@flowdsiml/core';
import { elementLabel, typedShown } from './geometry';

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
  if (!(f instanceof HTMLElement)) return null;
  if (f instanceof HTMLInputElement && !TEXT_INPUT.test((f.getAttribute('type') ?? '').toLowerCase()))
    return null;
  return f;
}

/** Nom du champ (libellé accessible, texte indicatif), jamais son contenu. */
export function fieldName(f: HTMLElement): string {
  // Libellé lié au champ (label for, ou label qui l'entoure)
  const labels = f instanceof HTMLInputElement || f instanceof HTMLTextAreaElement ? f.labels : null;
  return elementLabel({
    ariaLabel: f.getAttribute('aria-label') ?? labels?.[0]?.textContent ?? null,
    placeholder: f.getAttribute('placeholder') ?? f.getAttribute('aria-placeholder'),
    title: f.getAttribute('title'),
  });
}

/** Valeur tapée, telle qu'elle peut paraître dans la bulle ('' : à ne pas montrer). */
export function typedValue(f: HTMLElement): string {
  const raw =
    f instanceof HTMLInputElement || f instanceof HTMLTextAreaElement
      ? f.value
      : (f.innerText ?? f.textContent ?? '');
  const name = fieldName(f);
  // Mot de passe, ou champ d'une donnée personnelle (e-mail, nom, téléphone…) : la valeur n'est jamais montrée
  const sensitive =
    (f instanceof HTMLInputElement && f.type === 'password') ||
    !!autocompleteType(f.getAttribute('autocomplete')) ||
    !!labelType(name);
  return typedShown(raw, { sensitive, personal: matchText(raw, name).length > 0 });
}
