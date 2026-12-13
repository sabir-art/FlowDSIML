import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { APP_NAME } from '@flowdsiml/core';
// L33 : socle des textes (connexion, coquille, tableau de bord) ; le reste est chargé avec les autres pages
import fr from 'virtual:locale-fr-core';

// D5 (12/12) : l'outil est 100 % français. L'ancien choix « English » (fd.locale, profiles.locale) est ignoré ;
// en.json reste dans le dépôt (facultatif), il n'est plus chargé par l'interface.

let restLoaded: Promise<void> | null = null;
/** Suite des textes français (vite.locales.ts). Attendue par les pages et boîtes chargées à la demande. */
export function loadRestLocale(): Promise<void> {
  restLoaded ??= import('virtual:locale-fr-rest').then((m) => {
    i18n.addResourceBundle('fr', 'translation', m.default, true, false);
  });
  return restLoaded;
}

/** Importe un morceau de code en attendant aussi la suite des textes. */
export function withRestLocale<T>(load: () => Promise<T>): Promise<T> {
  return Promise.all([load(), loadRestLocale()]).then(([m]) => m);
}

void i18n.use(initReactI18next).init({
  resources: { fr: { translation: fr } },
  lng: 'fr',
  fallbackLng: 'fr',
  // {{app}} : nom du produit (constante unique, packages/core/src/brand.ts)
  interpolation: { escapeValue: false, defaultVariables: { app: APP_NAME } },
  // L33 : en dev, une clé absente du socle mais présente dans la suite (affichée trop tôt) lève une erreur,
  // détectée par les tests e2e (« aucune erreur JS ») : le découpage de vite.locales.ts l'a manquée.
  ...(import.meta.env.DEV && import.meta.env.MODE !== 'test'
    ? {
        saveMissing: true,
        missingKeyHandler: (_lngs: readonly string[], _ns: string, key: string) => {
          void loadRestLocale().then(() => {
            if (i18n.exists(key))
              setTimeout(() => {
                throw new Error(`L33 : texte « ${key} » affiché avant la suite des textes (vite.locales.ts)`);
              });
          });
        },
      }
    : {}),
});

// <html lang> : toujours le français, y compris hors connexion
document.documentElement.lang = 'fr';

export default i18n;
