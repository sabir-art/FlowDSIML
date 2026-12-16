// Tests de la fabrication par le serveur de la version accessible (L27 b) : faux accès, données fictives.
import { assert, assertEquals, assertStringIncludes } from 'jsr:@std/assert@1';
import {
  exportHtml,
  fill,
  MAX_IMAGES_BYTES,
  mimeOf,
  readTexts,
  type Deps,
  type Result,
  type Ticket,
} from './lib.ts';

const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const TEXTS = {
  skip: 'Aller au contenu',
  toc: 'Sommaire',
  step: 'Étape {{n}} · {{title}}',
  altCapture: 'Capture d’écran : {{title}}.',
  altTarget: 'La zone à cliquer est entourée.',
  altVideo: 'Vidéo : {{title}}.',
  transcript: 'Transcription',
  quiz: 'Questions du quiz',
  noChapter: 'Autres étapes',
  allSteps: 'Étapes',
  generated: 'Version {{version}}, créée avec TutoClick',
};
const manifest = (steps: Array<Record<string, unknown>>) => ({
  schemaVersion: 1,
  demoId: DEMO,
  versionId: 'v-1',
  workspaceId: 'ws-1',
  workspaceName: 'Acme',
  title: 'Créer une fiche <script>alert(1)</script>',
  locale: 'fr',
  publishedAt: '2026-11-10T09:00:00Z',
  theme: { primary: '#A3195B' },
  variables: [],
  steps,
});
const imageStep = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id,
  kind: 'image',
  image: { url: `assets/${id}.webp`, width: 1000, height: 600 },
  hotspots: [{ id: `h-${id}`, x: 0.1, y: 0.1, w: 0.2, h: 0.1, title, body: `Cliquez sur ${title}` }],
  ...extra,
});

function fake(opts: { ticket?: Ticket; manifest?: unknown; asset?: (p: string) => Uint8Array | null } = {}) {
  const calls = { published: 0, done: [] as Array<[string, number]>, failed: [] as string[] };
  const deps: Deps = {
    ticket: () => Promise.resolve(opts.ticket ?? { ok: true, id: 'log-1' }),
    published: () => {
      calls.published++;
      return Promise.resolve({
        title: 'Créer une fiche',
        versionId: 'v-1',
        workspace: 'Acme',
        number: 3,
        manifest: opts.manifest ?? manifest([imageStep('s1', 'Ouvrir le menu')]),
      });
    },
    asset: (_d, p) => Promise.resolve(opts.asset ? opts.asset(p) : new Uint8Array([1, 2, 3])),
    size: () => Promise.resolve(3),
    head: () => Promise.resolve(null),
    done: (id, size) => {
      calls.done.push([id, size]);
      return Promise.resolve();
    },
    failed: (id) => {
      calls.failed.push(id);
      return Promise.resolve();
    },
  };
  return { deps, calls };
}
const body = (extra: Record<string, unknown> = {}) => ({
  demo: DEMO,
  format: 'html',
  texts: TEXTS,
  ...extra,
});
const text = (b: Result['body']) =>
  typeof b === 'string' ? b : b instanceof Uint8Array ? new TextDecoder().decode(b) : '';

Deno.test('entrée : démo, format et textes obligatoires ; textes plafonnés', async () => {
  const { deps } = fake();
  assertEquals((await exportHtml({ format: 'html', texts: TEXTS }, deps)).status, 400);
  assertEquals((await exportHtml(body({ format: 'pdf' }), deps)).status, 400);
  assertEquals((await exportHtml(body({ texts: { ...TEXTS, skip: 'x'.repeat(301) } }), deps)).status, 400);
  assertEquals(readTexts({ ...TEXTS, toc: 3 }), null);
});

Deno.test('refus du ticket : code et statut, rien n’est lu avec la clé de service', async () => {
  for (const [ticket, status] of [
    [{ ok: false, code: 'RULE_EXPORTS' }, 403],
    [{ ok: false, code: 'FORBIDDEN' }, 403],
    [{ ok: false, code: 'NOT_PUBLISHED' }, 409],
    [{ ok: false, code: 'RATE_LIMIT', minutes: 12 }, 429],
  ] as Array<[Ticket, number]>) {
    const { deps, calls } = fake({ ticket });
    const r = await exportHtml(body(), deps);
    assertEquals(r.status, status);
    const out = JSON.parse(text(r.body));
    assertEquals(out.error, (ticket as { code: string }).code);
    if ((ticket as { code: string }).code === 'RATE_LIMIT') assertEquals(out.minutes, 12);
    assertEquals(calls.published, 0);
  }
});

Deno.test(
  'fichier fabriqué : HTML échappé, captures intégrées, journal « serveur » avec la taille',
  async () => {
    const { deps, calls } = fake({
      manifest: manifest([
        imageStep('s1', 'Ouvrir <img src=x onerror=alert(1)>'),
        imageStep('s2', 'Recadrée', { options: { crop: { x: 0.25, y: 0, w: 0.5, h: 1 } } }),
      ]),
    });
    const r = await exportHtml(body({ texts: { ...TEXTS, step: '<b>{{n}}</b> {{title}}' } }), deps);
    assertEquals(r.status, 200);
    const html = text(r.body);
    assert(
      !/<script>alert/.test(html) && !/<img src=x/.test(html),
      'aucune balise venue des données ou des textes',
    );
    assertStringIncludes(html, '&lt;script&gt;');
    assertStringIncludes(html, '&lt;b&gt;1&lt;/b&gt;');
    assertStringIncludes(html, 'src="data:image/webp;base64,AQID"');
    assertStringIncludes(html, 'class="crop"');
    assertStringIncludes(html, 'Version 3, créée avec TutoClick');
    assertEquals(calls.done, [['log-1', (r.body as Uint8Array).length]]);
    assertEquals(calls.failed, []);
    assertStringIncludes(r.headers['content-disposition']!, 'accessible.html');
    assertEquals(r.headers['x-export-id'], 'log-1');
  },
);

Deno.test('sans les captures : aucune image lue ; étape vidéo : pas de vignette', async () => {
  const read: string[] = [];
  const { deps } = fake({
    manifest: manifest([
      imageStep('s1', 'Menu'),
      {
        id: 'v1',
        kind: 'video',
        video: { url: 'assets/v1.webm', durationMs: 4000, width: 1280, height: 720 },
      },
    ]),
    asset: (p) => {
      read.push(p);
      return new Uint8Array([1]);
    },
  });
  const r1 = await exportHtml(body({ images: false }), deps);
  assertEquals([r1.status, read.length], [200, 0]);
  const r2 = await exportHtml(body(), deps);
  assertEquals(r2.status, 200);
  assertEquals(read, ['assets/s1.webp']);
});

Deno.test('chemin hors du dossier de la démo : jamais lu, étape sans capture (dette du 16/12)', async () => {
  const read: string[] = [];
  const { deps } = fake({
    manifest: manifest([
      { ...imageStep('s1', 'Menu'), image: { url: '../autre-demo/secret.webp', width: 1000, height: 600 } },
      { ...imageStep('s2', 'Fiche'), image: { url: '/abs/secret.webp', width: 1000, height: 600 } },
      imageStep('s3', 'Valider'),
    ]),
    asset: (p) => {
      read.push(p);
      return new Uint8Array([1]);
    },
  });
  const r = await exportHtml(body(), deps);
  assertEquals(r.status, 200);
  assertEquals(read, ['assets/s3.webp']);
});

Deno.test('trop lourd ou capture illisible : refus, ligne en « Échec », aucun fichier', async () => {
  const big = fake({ asset: () => new Uint8Array(MAX_IMAGES_BYTES + 1) });
  const r1 = await exportHtml(body(), big.deps);
  assertEquals([r1.status, JSON.parse(text(r1.body)).error], [413, 'TOO_BIG']);
  assertEquals(big.calls.failed, ['log-1']);
  assertEquals(big.calls.done, []);
  const lost = fake({ asset: () => null });
  const r2 = await exportHtml(body(), lost.deps);
  assertEquals([r2.status, JSON.parse(text(r2.body)).error], [500, 'FAILED']);
  assertEquals(lost.calls.failed, ['log-1']);
});

Deno.test('outils : modèles et types d’image', () => {
  assertEquals(fill('Étape {{n}} · {{title}} {{x}}', { n: 2, title: 'A' }), 'Étape 2 · A {{x}}');
  assertEquals(mimeOf('assets/a.webp'), 'image/webp');
  assertEquals(mimeOf('assets/a.svg'), null);
  assertEquals(mimeOf('assets/a.html'), null);
});
