/**
 * Scripts posés dans les pages HTML rejouées (packages/player-core : FRAME_RUNTIME, LIVE_SHIM…) : ils sont écrits en texte, le
 * compilateur ne peut donc pas en retirer les commentaires. Ce greffon enlève les lignes qui ne sont qu'un commentaire et
 * les retraits, en développement comme à la compilation : les tests jouent le même code que le lecteur publié.
 */
import type { Plugin } from 'vite';

const FILES = /packages\/player-core\/src\/(live\w*|htmlFrame|frameNames)\.ts$/;

/** Lignes de commentaire « // » entières et retraits. Un « // » en cours de ligne (adresse) reste. */
export const slim = (code: string) => code.replace(/^[ \t]*\/\/.*\r?\n/gm, '').replace(/^[ \t]+/gm, '');

export function slimScripts(): Plugin {
  return {
    name: 'scripts-sans-commentaires',
    enforce: 'pre',
    transform: (code, id) => (FILES.test(id.split('?')[0]!) ? { code: slim(code), map: null } : undefined),
  };
}
