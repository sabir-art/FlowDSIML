/**
 * Scripts posés dans les pages HTML rejouées (packages/player-core : FRAME_RUNTIME, LIVE_SHIM…) : ils sont écrits en texte, le
 * compilateur ne peut donc pas en retirer les commentaires. Ce greffon enlève les lignes qui ne sont qu'un commentaire et
 * les retraits, en développement comme à la compilation : les tests jouent le même code que le lecteur publié.
 */
import type { Plugin } from 'vite';

/**
 * LazyHtmlStep.tsx : remplace `@@html-step@@` par le fichier du rendu des pages HTML (nom avec empreinte au build), pour que le
 * second essai puisse le redemander à une autre adresse. Un build où il manque s'arrête.
 */
export function htmlStepFile(): Plugin {
  const MARK = '@@html-step@@';
  return {
    name: 'fichier-html-step',
    transform(code, id) {
      if (this.environment?.mode === 'build' || !id.split('?')[0]!.endsWith('/LazyHtmlStep.tsx')) return;
      return { code: code.replace(MARK, './HtmlStep.tsx'), map: null };
    },
    generateBundle(_, bundle) {
      const chunks = Object.values(bundle).filter((c) => c.type === 'chunk');
      const step = chunks.find((c) => c.facadeModuleId?.endsWith('/HtmlStep.tsx'));
      const users = chunks.filter((c) => c.code.includes(MARK));
      if (!step || users.length !== 1)
        this.error('second essai du rendu HTML : fichier HtmlStep introuvable');
      users[0]!.code = users[0]!.code.replace(MARK, `./${step.fileName.split('/').pop()}`);
    },
  };
}

const FILES = /packages\/player-core\/src\/(live\w*|htmlFrame|frameNames)\.ts$/;

/** Lignes de commentaire entières (« // » ou « /** … *\/ ») et retraits. Un « // » en cours de ligne (adresse) reste. */
export const slim = (code: string) =>
  code.replace(/^[ \t]*(\/\/.*|\/\*((?!\*\/).)*\*\/[ \t]*)\r?\n/gm, '').replace(/^[ \t]+/gm, '');

export function slimScripts(): Plugin {
  return {
    name: 'scripts-sans-commentaires',
    enforce: 'pre',
    transform: (code, id) => (FILES.test(id.split('?')[0]!) ? { code: slim(code), map: null } : undefined),
  };
}
