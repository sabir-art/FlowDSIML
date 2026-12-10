import type { TFunction } from 'i18next';

/**
 * AGENT-01 (b) · textes d'un élément visé (spec agent-01-elements.md §1, §5) : « Sur : bouton « Exporter » » et la
 * position en mots (« En haut à droite de l'écran »). Un rôle sans nom traduit (autre, case d'option, interrupteur)
 * est omis : « Sur : « Tableau de bord » ».
 */
const NAMED_ROLES = ['button', 'link', 'textbox', 'checkbox', 'combobox', 'tab', 'menuitem'];

/** `|el|<rôle>|<libellé>` (ligne d'aperçu de add_hotspot) → « Sur : bouton « Exporter » ». */
export function targetText(t: TFunction, encoded: string): string {
  const [, , role = 'other', ...rest] = encoded.split('|');
  const label = rest.join('|');
  return NAMED_ROLES.includes(role)
    ? t('agent.target.on', { role: t(`agent.target.role.${role}`), label })
    : t('agent.target.onBare', { label });
}

/** `<v>|<h>` → « En haut à droite de l’écran » ; milieu et centre : « Au centre de l’écran ». */
export function whereText(t: TFunction, encoded: string): string {
  const [v = 'middle', h = 'center'] = encoded.split('|');
  if (v === 'middle' && h === 'center') return t('agent.target.whereCenter');
  return t('agent.target.where', { v: t(`agent.target.v.${v}`), h: t(`agent.target.h.${h}`) });
}

/**
 * Alt de la vignette : « Étape 3, bulle posée sur le bouton « Exporter », en haut à droite de l’écran ». La cible
 * entière vient d'une clé par rôle (jamais un article collé à la main) ; l'élément cliqué garde son libellé propre.
 */
export function spotAlt(t: TFunction, step: number, on: string, where: string): string {
  let target: string;
  if (on === '|clicked') target = t('agent.spot.clicked');
  else {
    const [, , role = 'other', ...rest] = on.split('|');
    const key = NAMED_ROLES.includes(role) ? role : 'other';
    target = t(`agent.target.the.${key}`, { label: rest.join('|') });
  }
  const w = whereText(t, where);
  return t('agent.spot.altOn', { n: step, target, where: w.charAt(0).toLowerCase() + w.slice(1) });
}
