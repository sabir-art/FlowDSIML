import { colors, radius, type ColorToken } from './tokens';

/**
 * Motifs communs des surfaces de l'extension rendues en Shadow DOM (barre de capture, panneau « Autres
 * pages », carte « Étape capturée », enregistreur) : elles ne chargent pas base.css, mais doivent suivre
 * les mêmes règles que l'app. Une seule source, tirée des jetons :
 * - focus clavier FIELD-01 : trait intérieur prune de 2 px sur les boutons, outline prune de 2 px décalé
 *   de 2 px sur les cases ;
 * - bouton désactivé : gris (fond et texte désactivés), opacité 1, jamais la couleur de marque pâlie ;
 * - case à cocher dessinée COMP-01 de 18 px : bord fort, cochée en prune ; jamais de case native (blanche
 *   pleine en sombre).
 * `--fdb-selection` : sélection d'un objet (même valeur que --fd-color-selection dans les pages).
 * Les variables `--fdb-*` se posent avec le thème de la surface (sombre par défaut, clair au besoin).
 */
const mark = (stroke: string) =>
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3.5 8.5l3 3 6-6.5' fill='none' stroke='${encodeURIComponent(stroke)}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`;

const vars = (c: Record<ColorToken, string>, scheme: 'light' | 'dark') =>
  `color-scheme:${scheme};--fdb-focus:${c.focus};--fdb-selection:${c.selection};--fdb-disabled-bg:${c.border};` +
  `--fdb-disabled-fg:${c['text-disabled']};--fdb-border-strong:${c['border-strong']};` +
  `--fdb-check-on:${c.primary};--fdb-check-mark:${mark(c['on-primary'])}`;

/** Variables du thème sombre (défaut de la barre). */
export const SHADOW_VARS_DARK = vars(colors.dark, 'dark');
/** Variables du thème clair. */
export const SHADOW_VARS_LIGHT = vars(colors.light, 'light');

/** Règles communes, limitées au sélecteur `scope` (ex. `.lk`, `.bar`). */
export const shadowControlsCss = (scope: string) => `
  ${scope} button:focus-visible{outline:none;box-shadow:inset 0 0 0 2px var(--fdb-focus)}
  ${scope} button:disabled,${scope} button[aria-disabled=true]{background:var(--fdb-disabled-bg);
    color:var(--fdb-disabled-fg);opacity:1;cursor:not-allowed}
  ${scope} input[type=checkbox]{appearance:none;-webkit-appearance:none;box-sizing:border-box;width:18px;height:18px;
    margin:0;flex:none;border:1.5px solid var(--fdb-border-strong);border-radius:${radius.detail};
    background:transparent center/14px no-repeat;cursor:pointer}
  ${scope} input[type=checkbox]:checked{border-color:var(--fdb-check-on);background-color:var(--fdb-check-on);
    background-image:var(--fdb-check-mark)}
  ${scope} input[type=checkbox]:focus-visible{outline:2px solid var(--fdb-focus);outline-offset:2px}
`;
