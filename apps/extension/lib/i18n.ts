/** Chaînes de l'extension (formulations de docs/ux/i18n, clés extension.*). D5 et D22 (16/12) : l'extension est en français seul, quelle que soit la langue du navigateur. */
import { fr } from './frStrings';

export type Strings = typeof fr;
export const strings: Strings = fr;
/** Langue de l'interface : toujours le français (le type garde 'en' pour les fonctions communes à deux langues). */
export const lang: 'fr' | 'en' = 'fr';

export function stepsCaptured(n: number): string {
  // En français, 0 s'accorde au singulier (« 0 étape capturée ») ; en anglais, au pluriel
  const one = n === 1 || (n === 0 && lang === 'fr');
  return (one ? strings.stepsCaptured_one : strings.stepsCaptured_other).replace('{{count}}', String(n));
}

/** L25-01 : puce de l'onglet suivi dans la barre d'enregistrement, et son annonce. */
export function tabChip(n: number, title: string): { label: string; announce: string } {
  const t = title.slice(0, 40);
  const fill = (x: string) => x.replace('{{n}}', String(n)).replace('{{title}}', t);
  return { label: fill(strings.tabChip), announce: fill(strings.tabAnnounce) };
}

/**
 * L26-04 : prochaine étape à capturer, dans la barre. `label` : « 1 / 2 · Se connecter » (le compteur d'abord,
 * c'est le titre qui se coupe) ; `full` : nom accessible, infobulle et annonce (« Étape à capturer : … »).
 */
export function guideChip(g: { title: string; n: number; total: number }): { label: string; full: string } {
  const fill = (x: string) =>
    x
      .replace('{{title}}', g.title.slice(0, 60))
      .replace('{{n}}', String(g.n))
      .replace('{{total}}', String(g.total));
  return { label: fill(strings.guideChip), full: fill(strings.guideChipFull) };
}

/** L60 §2 : pastille de la barre (« 3 étapes », « 1 page », « 2 clics » ; `clicksFull` : son nom accessible). */
export function barCount(kind: 'steps' | 'pages' | 'clicks' | 'clicksFull', n: number): string {
  const key =
    kind === 'steps'
      ? 'barSteps'
      : kind === 'pages'
        ? 'barPages'
        : kind === 'clicks'
          ? 'barClicks'
          : 'barClicksFull';
  const one = n === 1 || (n === 0 && lang === 'fr');
  return strings[`${key}_${one ? 'one' : 'other'}` as keyof typeof strings].replace('{{n}}', String(n));
}

/** Remplit un texte (« {{n}} », « {{title}} »…) ; pluriel par la clé `_one` / `_other` si `count` est donné. */
export function tr(key: string, vars: Record<string, string | number> = {}, count?: number): string {
  const one = count === undefined ? null : count === 1 || (count === 0 && lang === 'fr');
  const k = (one === null ? key : `${key}_${one ? 'one' : 'other'}`) as keyof Strings;
  return Object.entries(vars).reduce(
    (t, [v, x]) => t.split(`{{${v}}}`).join(String(x)),
    strings[k] as string,
  );
}
