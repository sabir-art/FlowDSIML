import { elementLabel, toRelRect, type PxRect, type RelRect, type Viewport } from './geometry';
import { INTERACTIVE, labelText } from './labelText';
import { inlineLabelValue, matchText } from './pii';

/**
 * AGENT-01 (docs/tech/agent-01-elements-capture.md) : éléments désignables d'une capture image. Au clic, les éléments
 * interactifs visibles dans la fenêtre sont relevés (boîte, libellé, rôle) ; à l'envoi, ceux sous un flou ou dont le
 * libellé contient une donnée personnelle sont retirés, et 60 au plus sont gardés dans `element_meta.targets`.
 * Aucune permission en plus : même script et même accès au DOM que l'élément cliqué.
 */

export const TARGET_ROLES = [
  'link',
  'button',
  'textbox',
  'checkbox',
  'radio',
  'combobox',
  'tab',
  'menuitem',
  'switch',
  'other',
] as const;
export type TargetRole = (typeof TARGET_ROLES)[number];

/** Élément relevé au clic, en pixels CSS de la fenêtre (reste dans le navigateur jusqu'à l'envoi). */
export interface RawTarget {
  rect: PxRect;
  label: string;
  role: TargetRole;
}

/** Cible enregistrée : boîte relative à la fenêtre capturée (0 à 1), libellé et rôle. */
export interface Target {
  id: string;
  rect: RelRect;
  label: string;
  role: TargetRole;
}

export const MAX_TARGETS = 60;
/** Relevé au clic : borne du message envoyé au service de l'extension. */
const MAX_RAW = 300;
const MAX_LABEL = 80;

// ----- Relevé dans la page (script de capture) -----

const ROLE_OF: Record<string, TargetRole> = {
  a: 'link',
  button: 'button',
  select: 'combobox',
  textarea: 'textbox',
  summary: 'button',
};

/** Rôle d'un élément : `role` explicite s'il est connu, sinon déduit de la balise. */
export function roleOf(el: Element): TargetRole {
  const explicit = (el.getAttribute('role') ?? '').trim().toLowerCase();
  if ((TARGET_ROLES as readonly string[]).includes(explicit)) return explicit as TargetRole;
  if (explicit === 'menuitemcheckbox' || explicit === 'menuitemradio') return 'menuitem';
  const tag = el.tagName.toLowerCase();
  if (tag === 'input') {
    const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
    if (type === 'checkbox') return 'checkbox';
    if (type === 'radio') return 'radio';
    if (['button', 'submit', 'reset', 'image'].includes(type)) return 'button';
    return 'textbox';
  }
  return ROLE_OF[tag] ?? 'other';
}

/** Libellé d'un élément, même calcul que l'élément cliqué (jamais la valeur d'un champ). */
function labelOf(el: Element): string {
  return elementLabel({
    text: labelText(el),
    ariaLabel: el.getAttribute('aria-label'),
    placeholder: el.getAttribute('placeholder'),
    title: el.getAttribute('title'),
    alt: el.getAttribute('alt'),
  });
}

/** Éléments interactifs visibles dans la fenêtre, au moment du clic. */
export function collectTargets(root: ParentNode = document): RawTarget[] {
  const vw = innerWidth;
  const vh = innerHeight;
  const out: RawTarget[] = [];
  for (const el of root.querySelectorAll(INTERACTIVE)) {
    if (out.length >= MAX_RAW) break;
    if (el.closest('[data-fd-ui],[aria-hidden="true"],[hidden],[inert]')) continue;
    // Un libellé englobant un champ est relevé par le champ lui-même
    if (el.tagName === 'LABEL' && el.querySelector('input,select,textarea')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.bottom <= 0 || r.right <= 0 || r.top >= vh || r.left >= vw) continue;
    const style = getComputedStyle(el);
    if (
      style.visibility === 'hidden' ||
      style.display === 'none' ||
      (style.opacity !== '' && Number(style.opacity) === 0)
    )
      continue;
    const label = labelOf(el);
    if (!label) continue;
    // Boîte coupée aux bords de la fenêtre : elle doit correspondre à l'image capturée
    const left = Math.max(0, r.left);
    const top = Math.max(0, r.top);
    const rect = { left, top, width: Math.min(vw, r.right) - left, height: Math.min(vh, r.bottom) - top };
    out.push({ rect, label: label.slice(0, MAX_LABEL), role: roleOf(el) });
  }
  return out;
}

// ----- Envoi : filtrage (flous, données personnelles), dédoublonnage, plafond -----

const overlaps = (a: RelRect, b: RelRect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const sameBox = (a: RelRect, b: RelRect) =>
  Math.abs(a.x - b.x) < 0.01 &&
  Math.abs(a.y - b.y) < 0.01 &&
  Math.abs(a.w - b.w) < 0.01 &&
  Math.abs(a.h - b.h) < 0.01;

/** Libellé contenant une donnée personnelle (e-mail, téléphone, IBAN, carte…) : la cible n'est pas gardée. */
export function personalLabel(label: string): boolean {
  return matchText(label).length > 0 || inlineLabelValue(label) !== null;
}

/**
 * Cibles enregistrées avec l'étape : relatives à la fenêtre, jamais sous une zone floutée ni avec une donnée
 * personnelle dans le libellé, sans doublon ; les plus grandes d'abord, 60 au plus, puis dans l'ordre de lecture.
 */
export function prepareTargets(
  raw: RawTarget[] | undefined,
  viewport: Viewport,
  blurred: RelRect[],
): Target[] {
  const kept: Array<Omit<Target, 'id'>> = [];
  for (const t of raw ?? []) {
    const rect = toRelRect(t.rect, viewport);
    const label = t.label.replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL);
    if (!rect || !label) continue;
    if (blurred.some((z) => overlaps(rect, z))) continue;
    if (personalLabel(label)) continue;
    if (kept.some((k) => sameBox(k.rect, rect))) continue;
    kept.push({ rect, label, role: (TARGET_ROLES as readonly string[]).includes(t.role) ? t.role : 'other' });
  }
  return kept
    .map((t, i) => ({ t, i, area: t.rect.w * t.rect.h }))
    .sort((a, b) => b.area - a.area || a.i - b.i)
    .slice(0, MAX_TARGETS)
    .sort((a, b) => a.t.rect.y - b.t.rect.y || a.t.rect.x - b.t.rect.x)
    .map(({ t }, i) => ({ id: `t${i + 1}`, ...t }));
}
