/**
 * LECT-01 §1 : `<html lang>` vaut la langue des textes de l'interface, sur chaque écran du lecteur (page publique,
 * porte, Centre, formation, lecteur). Un contenu rédigé dans une autre langue porte un `lang` local sur son élément,
 * seulement quand cette langue est connue (langue de la démo).
 */
import { useEffect } from 'preact/hooks';

/** Langue de l'interface (le lecteur n'a que le français et l'anglais). */
export const uiLang = (locale: string | null | undefined): 'fr' | 'en' =>
  locale?.toLowerCase().startsWith('en') ? 'en' : 'fr';

/** Pose la langue de l'interface sur `<html>` tant que l'écran est affiché. */
export function useDocLang(lang: 'fr' | 'en') {
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
}

/** `lang` local d'un contenu : sa langue si elle est connue et différente de l'interface, sinon rien. */
export function contentLang(content: string | null | undefined, ui: 'fr' | 'en'): string | undefined {
  if (!content) return undefined;
  return content.toLowerCase().split('-')[0] === ui ? undefined : content;
}
