// Garde : ce que l'extension enregistre pour une page capturée doit être accepté par la vraie base. Les faux serveurs des tests
// n'appliquent pas ses contraintes : une clé nouvelle de steps.html_meta passait partout, et l'envoi aurait échoué en vrai.
//
// Le vrai code d'envoi (apps/extension/lib/htmlUpload.ts) tourne ici avec une base et un serveur imités ; les étapes qu'il
// écrit deviennent le test pgTAP supabase/tests/extension_html_meta.test.sql, joué par la CI sur les migrations.
// `node scripts/build-extension-html-meta.mjs` régénère le test ; `--check` (lint, CI) échoue s'il n'est plus à jour, ou si
// htmlUpload.ts écrit dans html_meta une clé que les pages d'essai ci-dessous n'utilisent pas.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = 'apps/extension/lib/htmlUpload.ts';
const OUT = 'supabase/tests/extension_html_meta.test.sql';
const read = (f) => readFileSync(join(root, f), 'utf8');

// ===== Clés écrites par l'extension, lues dans son code =====
/** Clés d'un objet écrit sur place, y compris celles ajoutées sous condition : `...(a ? { b: 1 } : {})`. */
function keysOf(object) {
  const keys = [];
  const inside = (e) => {
    if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e)) return inside(e.expression);
    if (ts.isConditionalExpression(e)) {
      inside(e.whenTrue);
      return inside(e.whenFalse);
    }
    if (!ts.isObjectLiteralExpression(e))
      throw new Error(`html_meta : écriture non reconnue (${e.getText()})`);
    for (const p of e.properties) {
      if (ts.isSpreadAssignment(p)) inside(p.expression);
      else keys.push(p.name.getText().replace(/['"]/g, ''));
    }
  };
  inside(object);
  return keys;
}
export function writtenKeys(code) {
  const file = ts.createSourceFile('x.ts', code, ts.ScriptTarget.Latest, true);
  const found = [];
  const visit = (n) => {
    if (ts.isPropertyAssignment(n) && n.name.getText() === 'html_meta') found.push(n.initializer);
    ts.forEachChild(n, visit);
  };
  visit(file);
  return [...new Set(found.flatMap(keysOf))];
}

// ===== Envoi réel, base et serveur imités =====
async function sentSteps() {
  // Vite est une dépendance de l'app : on le charge depuis apps/web
  const req = createRequire(join(root, 'apps/web/package.json'));
  const { build } = await import(req.resolve('vite'));
  const entry = `
    export { sendHtml } from ${JSON.stringify(join(root, SOURCE))};
    export { pageScroll } from ${JSON.stringify(join(root, 'apps/extension/lib/htmlScroll.ts'))};`;
  const modules = {
    'virtual:envoi': entry,
    './supabase': 'export const supabase = globalThis.__supabase;',
    './config':
      "export const SUPABASE_URL = 'https://api.tutoclick.example'; export const SUPABASE_ANON_KEY = 'test';",
    // Rien n'est gardé d'un appel à l'autre : chaque envoi part de zéro
    'wxt/browser':
      'const vide = async () => ({}); export const browser = { storage: { local: { get: vide, set: vide, remove: vide } } };',
  };
  const out = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [
      {
        name: 'imitations',
        enforce: 'pre',
        resolveId: (id) => (id in modules ? `\0${id}` : null),
        load: (id) => modules[id.slice(1)] ?? null,
      },
    ],
    build: {
      write: false,
      minify: false,
      target: 'es2022',
      rollupOptions: { input: 'virtual:envoi', preserveEntrySignatures: 'strict', output: { format: 'es' } },
      modulePreload: false,
    },
  });
  const code = (Array.isArray(out) ? out[0] : out).output[0].code;

  const steps = [];
  const answer = (data) => {
    const q = { then: (ok) => ok({ data, error: null }) };
    for (const k of ['select', 'eq', 'in', 'order', 'limit', 'single']) q[k] = () => q;
    return q;
  };
  globalThis.__supabase = {
    auth: { getSession: async () => ({ data: { session: { access_token: 't', user: { id: 'u' } } } }) },
    from: (table) => ({
      select: () => answer([]),
      insert: (row) => {
        if (table === 'steps') steps.push(row);
        return answer(table === 'demos' ? { id: row.id } : null);
      },
    }),
  };
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    const card = (s) => ({
      id: s.id,
      source: s.source,
      category: s.category,
      keep: s.keep,
      bytes: s.code.length,
    });
    const reply = body.live
      ? {
          livePath: body.path.replace(/\.html$/, '.json'),
          // Fiches rendues par html-ingest (liveMeta)
          live: { scripts: body.live.scripts.map(card), responses: body.live.responses.length },
        }
      : { path: `${body.workspaceId}/${body.demoId}/${body.stepId}.html`, security: { blocked: [] } };
    return { ok: true, status: 200, json: async () => reply };
  };
  const { sendHtml, pageScroll } = await import(
    `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  );

  // ===== Pages d'essai : à elles toutes, chaque clé que l'extension sait écrire =====
  const id = (n) => `00000000-0000-0000-0000-0000000030${n}`;
  const page = (order, plus) => ({
    order,
    stepId: id(`e${order}`),
    html: '<!doctype html><html><body><h1>Page fictive</h1></body></html>',
    title: `Page ${order}`,
    heading: `Page ${order}`,
    url: `https://app.acme.example/page-${order}`,
    bytes: 1200,
    viewport: { w: 1280, h: 720 },
    links: [{ sel: '#suite', href: 'https://app.acme.example/page-2', label: 'Suite' }],
    blurred: 1,
    canvases: 1,
    security: { scripts: 1 },
    clickSel: '#suite',
    clickLabel: 'Suite',
    ...plus,
  });
  await sendHtml(
    [
      page(1, {
        scroll: pageScroll(12.4, 900.6),
        keepLinks: [{ sel: '#aide', href: 'https://aide.acme.example/', label: 'Aide' }],
        liveSend: {
          url: 'https://app.acme.example/page-1',
          html: '<!doctype html><html><body></body></html>',
          scripts: [{ id: 's1', code: 'var a = 1;', keep: true, source: 'page', category: 'page' }],
          responses: [],
        },
      }),
      // Défilement au plus loin que l'extension sache écrire ; page vivante retenue
      page(2, { scroll: pageScroll(1e12, 1e12), liveSkip: 'masked' }),
      // Page restée en haut
      page(3, { scroll: pageScroll(0, 0), links: [] }),
    ],
    { workspaceId: id('b1'), demoId: id('d1'), title: 'Démo fictive', kind: 'sandbox' },
    () => {},
  );
  return steps;
}

// ===== Test pgTAP =====
function sql(steps) {
  const q = (v) => `$j$${JSON.stringify(v)}$j$::jsonb`;
  const lines = steps.flatMap((s, i) => [
    `select is(public.html_meta_ok(${q(s.html_meta)}), true, 'page ${i + 1} : html_meta accepté');`,
    `select is(public.html_ops_ok(${q(s.html_ops)}), true, 'page ${i + 1} : html_ops accepté');`,
  ]);
  return `-- FICHIER GÉNÉRÉ par scripts/build-extension-html-meta.mjs depuis ${SOURCE} : ne pas éditer à la main.
-- Ce que l'extension enregistre pour une page capturée, passé aux vraies contraintes de la base. Un « not ok » ici veut dire
-- que l'envoi échouerait chez les utilisateurs : il faut une migration avant de diffuser l'extension.
begin;
set search_path = public, extensions;
select plan(${lines.length});

${lines.join('\n')}

select * from finish();
rollback;
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const elsewhere = execFileSync(
    'git',
    ['grep', '-lE', 'html_meta:', '--', 'apps/extension/lib', 'apps/extension/entrypoints'],
    { cwd: root, encoding: 'utf8' },
  )
    .split('\n')
    .filter((f) => f && f !== SOURCE && !f.endsWith('.test.ts'));
  if (elsewhere.length)
    throw new Error(`html_meta écrit aussi dans ${elsewhere.join(', ')} : à ajouter à ce garde`);
  const steps = await sentSteps();
  const used = new Set(steps.flatMap((s) => Object.keys(s.html_meta)));
  const missing = writtenKeys(read(SOURCE)).filter((k) => !used.has(k));
  if (missing.length) {
    console.error(
      `${SOURCE} écrit dans html_meta : ${missing.join(', ')}. À ajouter aux pages d'essai de ce script.`,
    );
    process.exit(1);
  }
  const want = sql(steps);
  if (process.argv.includes('--check')) {
    let have = '';
    try {
      have = read(OUT);
    } catch {
      /* jamais généré */
    }
    if (have !== want) {
      console.error(
        `${OUT} n'est plus à jour : node scripts/build-extension-html-meta.mjs, puis jouer les tests pgTAP.`,
      );
      process.exit(1);
    }
    console.log(
      `Pages envoyées par l'extension : ${steps.length} étapes, ${used.size} clés de html_meta, test pgTAP à jour.`,
    );
  } else {
    writeFileSync(join(root, OUT), want);
    console.log(`${OUT} écrit (${steps.length} étapes, clés : ${[...used].sort().join(', ')}).`);
  }
}
