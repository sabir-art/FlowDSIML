// Tests du paquet SCORM fabriqué par le serveur (L27 b) : faux accès, données fictives, zip relu avec fflate.
import { assert, assertEquals, assertRejects, assertStringIncludes } from 'jsr:@std/assert@1';
import { unzipSync } from 'npm:fflate@0.8.3';
import { js as offlineJs } from '../_shared/exports/offline.gen.js';
import type { Deps, Result, Ticket } from './lib.ts';
import {
  exportScorm,
  isImage,
  MAX_PACKAGE_BYTES,
  mediaOf,
  readScormOptions,
  safePath,
  zipSize,
} from './scorm.ts';

const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const TRACK = 'https://api.tutoclick.example/functions/v1/track';
const WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 4, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);
const VOICE = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4]);

const manifest = (steps: Array<Record<string, unknown>>) => ({
  schemaVersion: 1,
  demoId: DEMO,
  versionId: 'v-1',
  workspaceId: 'ws-1',
  workspaceName: 'Acme',
  title: 'Créer une fiche',
  locale: 'fr',
  publishedAt: '2026-11-10T09:00:00Z',
  theme: { primary: '#A3195B' },
  variables: [],
  steps,
});
const imageStep = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  kind: 'image',
  image: { url: `assets/${id}.webp`, width: 1000, height: 600 },
  hotspots: [{ id: `h-${id}`, x: 0.1, y: 0.1, w: 0.2, h: 0.1, title: 'Menu', body: 'Cliquez' }],
  ...extra,
});
const STEPS = [
  imageStep('s1'),
  imageStep('s2', { voice: { src: 'voices/s2.webm', durationMs: 2000, transcript: 'Ouvrez le menu.' } }),
];

function fake(
  opts: {
    ticket?: Ticket;
    steps?: Array<Record<string, unknown>>;
    asset?: (p: string) => Uint8Array | null;
    size?: (p: string) => number | null;
    head?: (p: string) => Uint8Array | null;
  } = {},
) {
  const calls = {
    published: 0,
    assets: [] as string[],
    done: [] as Array<[string, number]>,
    failed: [] as string[],
  };
  const json = new TextEncoder().encode(JSON.stringify(manifest(opts.steps ?? STEPS)));
  const file = (p: string) =>
    opts.asset ? opts.asset(p) : p === 'v3.json' ? json : p.startsWith('voices/') ? VOICE : WEBP;
  const deps: Deps = {
    ticket: () => Promise.resolve(opts.ticket ?? { ok: true, id: 'log-1' }),
    published: () => {
      calls.published++;
      return Promise.resolve({
        title: 'Fiche',
        versionId: 'ver-3',
        workspace: 'Acme',
        number: 3,
        manifest: {},
      });
    },
    asset: (_d, p) => {
      calls.assets.push(p);
      return Promise.resolve(file(p));
    },
    size: (_d, p) => Promise.resolve(opts.size ? opts.size(p) : (file(p)?.length ?? null)),
    head: (_d, p) => Promise.resolve(opts.head ? opts.head(p) : (file(p)?.subarray(0, 16) ?? null)),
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
const OPTIONS = { version: '2004', pass: { kind: 'quiz', min: 80 }, stats: true };
const body = (extra: Record<string, unknown> = {}) => ({
  demo: DEMO,
  format: 'scorm',
  options: OPTIONS,
  ...extra,
});

async function read(r: Result): Promise<Uint8Array> {
  assert(r.body instanceof ReadableStream, 'réponse en flux');
  return new Uint8Array(await new Response(r.body).arrayBuffer());
}
const json = (r: Result) => JSON.parse(typeof r.body === 'string' ? r.body : '{}');

Deno.test('entrée : démo, format et options obligatoires', async () => {
  const { deps, calls } = fake();
  assertEquals((await exportScorm({ format: 'scorm', options: OPTIONS }, deps, TRACK)).status, 400);
  assertEquals((await exportScorm(body({ format: 'html' }), deps, TRACK)).status, 400);
  assertEquals((await exportScorm(body({ options: { ...OPTIONS, version: '3' } }), deps, TRACK)).status, 400);
  assertEquals(readScormOptions({ ...OPTIONS, pass: { kind: 'quiz', min: 101 } }), null);
  assertEquals(readScormOptions({ ...OPTIONS, stats: 'oui' }), null);
  assertEquals(
    readScormOptions({ version: '1.2', pass: { kind: 'steps' }, stats: false })?.pass.kind,
    'steps',
  );
  assertEquals(calls.published, 0);
});

Deno.test('refus du ticket : rien n’est lu, aucune ligne touchée', async () => {
  const { deps, calls } = fake({ ticket: { ok: false, code: 'RATE_LIMIT', minutes: 7 } });
  const r = await exportScorm(body(), deps, TRACK);
  assertEquals([r.status, json(r)], [429, { error: 'RATE_LIMIT', minutes: 7 }]);
  assertEquals([calls.published, calls.assets.length, calls.failed.length], [0, 0, 0]);
});

Deno.test(
  'paquet complet en flux : lecteur, manifeste publié, captures, voix ; taille notée au journal',
  async () => {
    const { deps, calls } = fake();
    const r = await exportScorm(body(), deps, TRACK);
    assertEquals(r.status, 200);
    assertEquals(r.headers['content-type'], 'application/zip');
    assertStringIncludes(r.headers['content-disposition']!, 'creer-une-fiche-scorm2004.zip');
    assertEquals(
      [r.headers['x-export-id'], r.headers['x-export-version'], r.headers['x-export-version-id']],
      ['log-1', '3', 'ver-3'],
    );
    const bytes = await read(r);
    const files = unzipSync(bytes);
    assertEquals(Object.keys(files).sort(), [
      'assets/s1.webp',
      'assets/s2.webp',
      'imsmanifest.xml',
      'index.html',
      'package.js',
      'tutoclick.css',
      'tutoclick.js',
      'voices/s2.webm',
    ]);
    const t = (n: string) => new TextDecoder().decode(files[n]);
    assertEquals(t('tutoclick.js'), offlineJs);
    assertStringIncludes(t('package.js'), `"trackUrl":"${TRACK}"`);
    assertStringIncludes(t('package.js'), '"min":80');
    assertStringIncludes(t('imsmanifest.xml'), 'assets/s1.webp');
    assertEquals(files['assets/s1.webp'], WEBP);
    assertEquals(files['voices/s2.webm'], VOICE);
    // Captures d'abord (avancement de l'app), lecteur et textes à la fin ; taille réelle notée à la fin du flux
    assertEquals(
      [r.headers['x-export-images'], r.headers['x-export-images-size']],
      ['2', String(2 * WEBP.length)],
    );
    const order = [
      ...new TextDecoder('latin1').decode(bytes).matchAll(/(assets\/s\d\.webp|tutoclick\.js)/g),
    ].map((x) => x[1]);
    assertEquals(order.slice(0, 3), ['assets/s1.webp', 'assets/s2.webp', 'tutoclick.js']);
    assertEquals(calls.done, [['log-1', bytes.length]]);
    // Taille annoncée = taille exacte du zip (l'app compare les octets reçus)
    assertEquals(r.headers['x-export-size'], String(bytes.length));
    assertEquals(calls.failed, []);
  },
);

Deno.test('capture absente : 422 avec l’étape, ligne en « Échec », aucun flux', async () => {
  const { deps, calls } = fake({ size: (p) => (p === 'assets/s2.webp' ? null : 10) });
  const r = await exportScorm(body(), deps, TRACK);
  assertEquals([r.status, json(r)], [422, { error: 'IMAGE', step: 2, stepId: 's2' }]);
  assertEquals(calls.failed, ['log-1']);
  assertEquals(calls.done, []);
});

Deno.test('paquet trop lourd : 413 TOO_BIG avant tout téléchargement', async () => {
  const { deps, calls } = fake({ size: () => MAX_PACKAGE_BYTES / 2 + 1 });
  const r = await exportScorm(body(), deps, TRACK);
  assertEquals([r.status, json(r)], [413, { error: 'TOO_BIG' }]);
  assertEquals(calls.assets, ['v3.json']);
  assertEquals(calls.failed, ['log-1']);
});

Deno.test(
  'capture changée après le contrôle, illisible pendant le flux : flux coupé, ligne en « Échec »',
  async () => {
    const { deps, calls } = fake({
      // Premiers octets valides au contrôle, fichier remplacé ensuite (même taille contrôlée : celle du fichier lu)
      head: () => WEBP,
      asset: (p) =>
        p === 'v3.json'
          ? new TextEncoder().encode(JSON.stringify(manifest(STEPS)))
          : p === 'assets/s2.webp'
            ? new TextEncoder().encode('<html>pas une image</html>')
            : p.startsWith('voices/')
              ? VOICE
              : WEBP,
    });
    const r = await exportScorm(body(), deps, TRACK);
    assertEquals(r.status, 200);
    await assertRejects(() => read(r));
    assertEquals(calls.failed, ['log-1']);
    assertEquals(calls.done, []);
  },
);

Deno.test('téléchargement interrompu par le client : ligne en « Échec »', async () => {
  const { deps, calls } = fake();
  const r = await exportScorm(body(), deps, TRACK);
  assert(r.body instanceof ReadableStream);
  await r.body.cancel();
  assertEquals(calls.failed, ['log-1']);
  assertEquals(calls.done, []);
});

Deno.test('chemins des fichiers : ni adresse, ni « .. », ni chemin absolu ; captures puis voix', () => {
  for (const p of [
    '../x.webp',
    'a/../b.webp',
    '/abs.webp',
    'https://x.example/a.webp',
    'a\\b.webp',
    'a//b',
    '',
  ])
    assertEquals(safePath(p), false, p);
  assert(safePath('assets/s1.webp'));
  const m = mediaOf([
    { id: 'a', image: { url: 'assets/a.webp' }, voice: { src: 'voices/a.webm' } },
    { id: 'b', image: { url: '../secret.webp' }, beforeAfter: { before: { url: 'assets/a0.webp' } } },
    { id: 'c', image: { url: 'assets/a.webp' } },
  ]);
  assertEquals(
    m.map((x) => [x.path, x.step?.n ?? null]),
    [
      ['assets/a.webp', 1],
      ['assets/a0.webp', 2],
      ['voices/a.webm', null],
    ],
  );
});

Deno.test('capture lisible : PNG, JPEG, GIF, WebP d’après les premiers octets', () => {
  const pad = (h: number[]) => new Uint8Array([...h, ...new Array(16).fill(0)]);
  assert(isImage(pad([0x89, 0x50, 0x4e, 0x47])));
  assert(isImage(pad([0xff, 0xd8, 0xff])));
  assert(isImage(pad([0x47, 0x49, 0x46, 0x38])));
  assert(isImage(WEBP));
  assertEquals(isImage(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), false);
  assertEquals(isImage(new Uint8Array()), false);
});

Deno.test(
  'fichier changé depuis le contrôle : flux coupé, zip jamais fermé, ligne en « Échec »',
  async () => {
    const json = new TextEncoder().encode(JSON.stringify(manifest(STEPS)));
    const { deps, calls } = fake({
      asset: (p) =>
        p === 'v3.json'
          ? json
          : p === 'assets/s2.webp'
            ? new Uint8Array([...WEBP, 0, 0])
            : p.startsWith('voices/')
              ? VOICE
              : WEBP,
      size: (p) => (p.startsWith('voices/') ? VOICE.length : WEBP.length),
    });
    const r = await exportScorm(body(), deps, TRACK);
    assert(r.body instanceof ReadableStream);
    const got: number[] = [];
    const reader = r.body.getReader();
    await assertRejects(async () => {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        got.push(...value);
      }
    });
    // Les octets reçus n'atteignent pas la taille annoncée et ne contiennent pas la fin de répertoire du zip
    assert(got.length < Number(r.headers['x-export-size']));
    assertEquals(new TextDecoder('latin1').decode(new Uint8Array(got)).includes('PK\x05\x06'), false);
    assertEquals([calls.failed, calls.done], [['log-1'], []]);
  },
);

Deno.test('taille exacte du zip : calcul identique à la sortie de fflate', async () => {
  const { Zip, ZipPassThrough } = await import('npm:fflate@0.8.3');
  for (const entries of [
    [{ name: 'a.webp', bytes: 10 }],
    [
      { name: 'assets/s1.webp', bytes: 1000 },
      { name: 'é/ü.js', bytes: 5 },
    ],
    [{ name: 'vide', bytes: 0 }],
  ]) {
    const out = await new Promise<number>((res) => {
      const z = new Zip();
      let n = 0;
      z.ondata = (_e: unknown, c: Uint8Array, f: boolean) => {
        n += c.length;
        if (f) res(n);
      };
      for (const e of entries) {
        const f = new ZipPassThrough(e.name);
        z.add(f);
        f.push(new Uint8Array(e.bytes), true);
      }
      z.end();
    });
    assertEquals(zipSize(entries), out);
  }
});

Deno.test(
  'capture illisible (premiers octets) : 422 IMAGE_UNREADABLE avec l’étape, avant tout flux',
  async () => {
    const { deps, calls } = fake({
      head: (p) => (p === 'assets/s2.webp' ? new TextEncoder().encode('<html>pas une image</html>') : WEBP),
    });
    const r = await exportScorm(body(), deps, TRACK);
    assertEquals([r.status, json(r)], [422, { error: 'IMAGE_UNREADABLE', step: 2, stepId: 's2' }]);
    assertEquals(calls.assets, ['v3.json']);
    assertEquals([calls.failed, calls.done], [['log-1'], []]);
  },
);

Deno.test(
  'démo publiée avant l’application des masquages : le paquet ne porte pas les valeurs d’avant',
  async () => {
    const html = {
      url: 'assets/p.html',
      title: 'Titre d’origine',
      ops: [{ id: 'o', op: 'text', sel: '#nom', scope: 'step', value: 'Nouveau', before: 'Valeur d’avant' }],
      live: { url: 'assets/vivant.json' },
    };
    const { deps } = fake({ steps: [imageStep('s1'), { id: 'p', kind: 'html', title: 'Fiche', html }] });
    const files = unzipSync(await read(await exportScorm(body(), deps, TRACK)));
    const js = new TextDecoder().decode(files['package.js']);
    assertStringIncludes(js, 'Nouveau');
    assert(
      !/Valeur d’avant|Titre d’origine|vivant\.json/.test(js),
      'ni valeur d’avant, ni enregistrement vivant',
    );
  },
);
