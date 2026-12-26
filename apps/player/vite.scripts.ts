/** Greffons de compilation du lecteur pour les pages HTML : fichier du rendu, et scripts posés dans les pages. */
import { fileURLToPath } from 'node:url';
import { build, runnerImport, transformWithEsbuild, type Plugin, type Rollup } from 'vite';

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

/** Scripts posés dans les pages HTML rejouées : constante et fichier de packages/player-core. */
const SCRIPTS = { FRAME_RUNTIME: 'htmlFrame.ts', LIVE_SHIM: 'liveFrame.ts' } as const;
const SRC = fileURLToPath(new URL('../../packages/player-core/src/', import.meta.url));

/** Même code, sans commentaires ni noms longs. */
export const compact = async (script: string) =>
  (
    await transformWithEsbuild(script, 'script.js', { minify: true, target: 'es2020', sourcemap: false })
  ).code.trim();

/** Le mode du script de cadre (htmlFrame.ts) : le lecteur n'ouvre jamais une page en mode éditeur. */
const MODE = ["var mode = 'player';", "mode = m.mode === 'editor' ? 'editor' : 'player';"] as const;

/**
 * Script de cadre pour le lecteur : le mode y est fixe, le compilateur retire donc les outils de l'éditeur (survol, sélection,
 * graphiques). null si le script ne règle plus son mode ainsi.
 */
export async function playerOnly(script: string): Promise<string | null> {
  if (MODE.some((m) => script.split(m).length !== 2)) return null;
  const out = (await build({
    configFile: false,
    logLevel: 'error',
    build: {
      write: false,
      minify: false,
      target: 'es2020',
      lib: { entry: 'cadre', formats: ['es'], fileName: () => 'cadre.js' },
    },
    plugins: [
      {
        name: 'cadre',
        enforce: 'pre',
        resolveId: (id) => (id.endsWith('cadre') ? '\0cadre' : null),
        load: (id) => (id === '\0cadre' ? script.replace(MODE[1], '') : null),
      },
    ],
  })) as Rollup.RollupOutput[];
  // Un module est strict d'office, sa directive est donc retirée : le script de la page, lui, en a besoin
  return `'use strict';\n${out[0]!.output[0].code}`;
}

/** Textes composés à partir d'autres : lus par les scripts ci-dessus, donc inutiles une fois ceux-ci réduits. */
const TEXTS = /\/(live\w*|htmlFrame|frameNames)\.ts$/;

/**
 * Ces scripts sont écrits en texte : le compilateur ne les réduit pas. Ce greffon remplace le texte de la constante par sa
 * version réduite, en développement comme à la compilation : les tests jouent le même code que le lecteur publié. Une
 * constante introuvable arrête la compilation. Les textes qui les composent sont marqués sans effet : le compilateur retire
 * ceux que plus rien ne lit.
 */
export function compactScripts(): Plugin {
  return {
    name: 'scripts-reduits',
    // Après TypeScript : il reste du JavaScript, lisible par parse()
    enforce: 'post',
    async transform(code, id) {
      const file = id.split('?')[0]!;
      if (!file.startsWith(SRC) || !TEXTS.test(file)) return;
      const name = (Object.keys(SCRIPTS) as (keyof typeof SCRIPTS)[]).find((n) => file === SRC + SCRIPTS[n]);
      const consts = this.parse(code)
        .body.map((n) => (n.type === 'ExportNamedDeclaration' ? n.declaration : n))
        .flatMap((n) => (n?.type === 'VariableDeclaration' ? n.declarations : []))
        .flatMap((d) =>
          d.id.type === 'Identifier' && d.init?.type === 'TemplateLiteral'
            ? [{ name: d.id.name, ...(d.init as unknown as { start: number; end: number }) }]
            : [],
        );
      let script: string | null = null;
      if (name) {
        const { module } = await runnerImport<Record<string, string>>(file, {
          configFile: false,
          logLevel: 'error',
        });
        if (!module[name] || !consts.some((c) => c.name === name))
          return this.error(`script ${name} introuvable dans ${file}`);
        const source = name === 'FRAME_RUNTIME' ? await playerOnly(module[name]) : module[name];
        if (!source) return this.error(`${name} : le réglage du mode a changé (MODE, vite.scripts.ts)`);
        script = JSON.stringify(await compact(source));
      }
      // De la fin vers le début : les places suivantes ne bougent pas
      let out = code;
      for (const c of consts.reverse()) {
        const text = c.name === name ? script : `/* @__PURE__ */ (() => ${code.slice(c.start, c.end)})()`;
        out = out.slice(0, c.start) + text + out.slice(c.end);
      }
      return { code: out, map: null };
    },
  };
}
