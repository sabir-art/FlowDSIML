// Garde : ce que l'extension enregistre pour une page capturée doit être accepté par la vraie base. Les faux serveurs des tests
// n'appliquent pas ses contraintes : une clé nouvelle de steps.html_meta passait partout, et l'envoi aurait échoué en vrai.
//
// Le vrai code d'envoi (apps/extension/lib/htmlUpload.ts) tourne ici avec une base et un serveur imités ; les étapes qu'il
// écrit, et la démo Sandbox qui les porte, deviennent le test pgTAP supabase/tests/extension_html_meta.test.sql, joué par la CI sur les migrations.
// `node scripts/build-extension-html-meta.mjs` régénère le test ; `--check` (lint, CI) échoue s'il n'est plus à jour, ou si
// htmlUpload.ts écrit dans html_meta ou dans sandbox une clé que l'envoi d'essai ci-dessous n'utilise pas.
//
// Les faux serveurs rejouent ces contraintes (apps/web/e2e/_formes-base.cjs) : les mêmes cas limites leur sont passés ici, et à
// la base par le test pgTAP. Les deux ne peuvent donc pas diverger sur ces cas.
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
    if (e.kind === ts.SyntaxKind.NullKeyword) return;
    if (!ts.isObjectLiteralExpression(e))
      throw new Error(`html_meta, sandbox : écriture non reconnue (${e.getText()})`);
    for (const p of e.properties) {
      if (ts.isSpreadAssignment(p)) inside(p.expression);
      else keys.push(p.name.getText().replace(/['"]/g, ''));
    }
  };
  inside(object);
  return keys;
}
export function writtenKeys(code, column = 'html_meta') {
  const file = ts.createSourceFile('x.ts', code, ts.ScriptTarget.Latest, true);
  const found = [];
  const visit = (n) => {
    if (ts.isPropertyAssignment(n) && n.name.getText() === column) found.push(n.initializer);
    ts.forEachChild(n, visit);
  };
  visit(file);
  return [...new Set(found.flatMap(keysOf))];
}

// ===== Envoi réel, base et serveur imités =====
async function sent() {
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
  const demos = [];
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
        if (table === 'demos') demos.push(row);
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
      // Valeurs hors limites relevées sur de vrais sites : la page doit partir, avec les seuls liens que la base accepte
      page(4, {
        title: 'Titre très long '.repeat(20),
        url: `https://app.acme.example/page-4?q=${'x'.repeat(2100)}`,
        links: [
          // À la capture, un lien e-mail est relevé sans son adresse
          { sel: '#ecrire', href: 'mailto:', label: 'Nous écrire' },
          {
            sel: '#recherche',
            href: `https://app.acme.example/recherche?q=${'x'.repeat(2100)}`,
            label: 'Long',
          },
          {
            sel: `#a${' > div'.repeat(100)}`,
            href: 'https://app.acme.example/page-1',
            label: 'Sélecteur long',
          },
          { sel: '', href: 'https://app.acme.example/page-1', label: 'Sans sélecteur' },
          { sel: '#accueil', href: 'https://app.acme.example/page-1', label: 'Libellé long '.repeat(20) },
          ...Array.from({ length: 320 }, (_, n) => ({
            sel: `#l${n}`,
            href: 'https://app.acme.example/',
            label: '',
          })),
        ],
      }),
    ],
    {
      workspaceId: id('b1'),
      demoId: id('d1'),
      title: 'Démo fictive',
      kind: 'sandbox',
      // Pages du site non ajoutées : les trois raisons
      skipped: [
        { url: 'https://app.acme.example/aide', title: 'Aide', reason: 'unchecked' },
        { url: 'https://app.acme.example/perdue', title: 'Perdue', reason: '404' },
        { url: 'https://app.acme.example/lente', title: 'Lente', reason: 'timeout' },
      ],
    },
    () => {},
  );
  // Un lien e-mail peut partir (la base l'accepte), selon la version de l'extension
  if (steps[3].html_meta.links.find((l) => l.href !== 'mailto:')?.sel !== '#accueil')
    throw new Error("Page 4 : le lien valable n'est pas parti, ou un lien hors forme est parti avant lui");
  return { steps, demos };
}

// ===== Cas limites, passés à la base et aux faux serveurs =====
const lien = (plus) => ({ links: [{ sel: '#a', href: 'https://app.acme.example/', label: 'A', ...plus }] });
const nonAjoutee = (plus) => ({
  skipped: [{ url: 'https://app.acme.example/', title: 'A', reason: '404', ...plus }],
});
const adresse = (n) => 'https://app.acme.example/'.padEnd(n, 'x');
const fois = (n, v) => Array.from({ length: n }, () => v);
const UUID = '00000000-0000-4000-8000-0000000000a1';
/** [fonction, valeur, acceptée, libellé] */
const CASES = [
  ['html_meta_ok', lien({ href: 'mailto:' }), true, 'lien e-mail sans adresse'],
  ['html_meta_ok', lien({ href: 'mailto:contact@acme.example' }), false, 'lien e-mail avec une adresse'],
  ['html_meta_ok', lien({ href: 'tel:0100000000' }), false, 'lien de téléphone'],
  ['html_meta_ok', lien({ href: adresse(2000) }), true, 'lien de 2000 caractères'],
  ['html_meta_ok', lien({ href: adresse(2001) }), false, 'lien de 2001 caractères'],
  ['html_meta_ok', lien({ sel: 'a'.repeat(500) }), true, 'sélecteur de 500 caractères'],
  ['html_meta_ok', lien({ sel: 'a'.repeat(501) }), false, 'sélecteur de 501 caractères'],
  ['html_meta_ok', lien({ sel: '' }), false, 'sélecteur vide'],
  ['html_meta_ok', lien({ label: '🙂'.repeat(120) }), true, 'libellé de 120 caractères'],
  ['html_meta_ok', lien({ label: 'a'.repeat(121) }), false, 'libellé de 121 caractères'],
  ['html_meta_ok', lien({ note: 'x' }), false, 'lien : clé en trop'],
  ['html_meta_ok', { links: fois(300, { sel: 'a', href: 'http://a' }) }, true, '300 liens'],
  ['html_meta_ok', { links: fois(301, { sel: 'a', href: 'http://a' }) }, false, '301 liens'],
  ['html_meta_ok', { title: 'a'.repeat(201) }, false, 'titre de 201 caractères'],
  ['html_meta_ok', { url: adresse(2001) }, false, 'adresse de page de 2001 caractères'],
  ['html_meta_ok', { bytes: 10485761 }, false, 'page trop lourde'],
  ['html_meta_ok', { security: { scripts: 1, autre: 1 } }, false, 'bilan de sécurité : clé inconnue'],
  ['html_meta_ok', { live: { responses: 301 } }, false, 'page vivante : 301 réponses'],
  ['html_meta_ok', { liveSkip: 'autre' }, false, 'page vivante retenue : raison inconnue'],
  ['html_meta_ok', { scroll: { x: 0, y: 10000000 } }, false, 'défilement trop grand'],
  ['html_meta_ok', { autre: 1 }, false, 'page : clé inconnue'],
  [
    'sandbox_ok',
    { start: null, unlinked: 'none', guideSteps: [{ page: UUID, hotspot: UUID }] },
    true,
    'Sandbox',
  ],
  ['sandbox_ok', { start: 's1' }, false, 'Sandbox : départ qui n’est pas un UUID'],
  ['sandbox_ok', { unlinked: 'autre' }, false, 'Sandbox : réglage des liens inconnu'],
  [
    'sandbox_ok',
    { ignoredLinks: [{ url: 'mailto:a@acme.example', from: UUID }] },
    false,
    'lien laissé : e-mail',
  ],
  ['sandbox_ok', { autre: 1 }, false, 'Sandbox : clé inconnue'],
  ['sandbox_ok', nonAjoutee({}), true, 'page non ajoutée'],
  ['sandbox_ok', nonAjoutee({ url: 'mailto:contact@acme.example' }), false, 'page non ajoutée : e-mail'],
  ['sandbox_ok', nonAjoutee({ url: adresse(2000) }), true, 'page non ajoutée : 2000 caractères'],
  ['sandbox_ok', nonAjoutee({ url: adresse(2001) }), false, 'page non ajoutée : 2001 caractères'],
  ['sandbox_ok', nonAjoutee({ title: 'a'.repeat(201) }), false, 'page non ajoutée : titre de 201 caractères'],
  ['sandbox_ok', nonAjoutee({ reason: 'autre' }), false, 'page non ajoutée : raison inconnue'],
  ['sandbox_ok', { skipped: fois(200, nonAjoutee({}).skipped[0]) }, true, '200 pages non ajoutées'],
  ['sandbox_ok', { skipped: fois(201, nonAjoutee({}).skipped[0]) }, false, '201 pages non ajoutées'],
];
/** Cas où le faux serveur ne répond pas comme la base. */
function gaps() {
  const { sandboxOk, htmlMetaOk } = createRequire(import.meta.url)('../apps/web/e2e/_formes-base.cjs');
  const fake = { sandbox_ok: (v) => sandboxOk(v, { uuid: true }), html_meta_ok: htmlMetaOk };
  return CASES.filter(([fn, v, ok]) => fake[fn](v) !== ok).map(([fn, , , label]) => `${fn}, ${label}`);
}

// ===== Test pgTAP =====
function sql({ steps, demos }) {
  const q = (v) => `$j$${JSON.stringify(v)}$j$::jsonb`;
  const lines = steps.flatMap((s, i) => [
    `select is(public.html_meta_ok(${q(s.html_meta)}), true, 'page ${i + 1} : html_meta accepté');`,
    `select is(public.html_ops_ok(${q(s.html_ops)}), true, 'page ${i + 1} : html_ops accepté');`,
  ]);
  for (const d of demos)
    lines.push(`select is(public.sandbox_ok(${q(d.sandbox)}), true, 'démo : sandbox accepté');`);
  for (const [fn, v, ok, label] of CASES)
    lines.push(`select is(public.${fn}(${q(v)}), ${ok}, '${label} : ${ok ? 'accepté' : 'refusé'}');`);
  return `-- FICHIER GÉNÉRÉ par scripts/build-extension-html-meta.mjs depuis ${SOURCE} : ne pas éditer à la main.
-- Ce que l'extension enregistre pour une démo et ses pages capturées, passé aux vraies contraintes de la base. Un « not ok » ici veut dire
-- que l'envoi échouerait chez les utilisateurs : il faut une migration avant de diffuser l'extension.
-- Les cas limites de la fin sont aussi passés aux faux serveurs des tests (apps/web/e2e/_formes-base.cjs).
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
  const gone = await sent();
  const { steps, demos } = gone;
  const used = new Set(steps.flatMap((s) => Object.keys(s.html_meta)));
  const missing = writtenKeys(read(SOURCE)).filter((k) => !used.has(k));
  if (missing.length) {
    console.error(
      `${SOURCE} écrit dans html_meta : ${missing.join(', ')}. À ajouter aux pages d'essai de ce script.`,
    );
    process.exit(1);
  }
  const inSandbox = new Set(demos.flatMap((d) => Object.keys(d.sandbox ?? {})));
  const forgotten = writtenKeys(read(SOURCE), 'sandbox').filter((k) => !inSandbox.has(k));
  if (forgotten.length) {
    console.error(
      `${SOURCE} écrit dans sandbox : ${forgotten.join(', ')}. À ajouter à l'envoi d'essai de ce script.`,
    );
    process.exit(1);
  }
  const wrong = gaps();
  if (wrong.length) {
    console.error(`apps/web/e2e/_formes-base.cjs ne répond pas comme la base : ${wrong.join(' ; ')}.`);
    process.exit(1);
  }
  const want = sql(gone);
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
      `Pages envoyées par l'extension : ${steps.length} étapes, ${used.size} clés de html_meta, ${inSandbox.size} de sandbox, ${CASES.length} cas limites, test pgTAP à jour.`,
    );
  } else {
    writeFileSync(join(root, OUT), want);
    console.log(`${OUT} écrit (${steps.length} étapes, clés : ${[...used].sort().join(', ')}).`);
  }
}
