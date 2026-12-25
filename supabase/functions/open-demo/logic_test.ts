// `open-demo` est déployée sans vérification de jeton (visiteurs anonymes) : ces tests fixent ce qu'elle
// refuse, ce qu'elle signe, et le délai identique des refus.
import { assertEquals } from 'jsr:@std/assert@1';
import { fixedWhenMasked, MAX_BODY, MAX_TOKEN, openDemo, SIGN_TTL, type Deps, type Gate } from './logic.ts';
import { signAccessLink } from '../_shared/accessLink.ts';

const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const WS = '0b5c1f0e-0000-4000-8000-0000000000aa';
const manifest = {
  workspaceId: WS,
  logo: 'https://cdn.tutoclick.example/branding/logo.svg',
  steps: [
    { image: 'assets/step-1.png' },
    { image: 'assets/../../autre/latest.json' },
    { image: '/assets/x.png' },
  ],
};

function deps(over: Partial<Deps> = {}) {
  const log = { pauses: 0, gate: [] as unknown[], signed: [] as string[][], link: 0, session: 0, read: 0 };
  const d: Deps = {
    linkEmail: () => (log.link++, Promise.resolve('lea@acme.example')),
    sessionEmail: () => (log.session++, Promise.resolve('max@acme.example')),
    gate: (args) => (log.gate.push(args), Promise.resolve({ status: 'ok', grant: 'g1' } as Gate)),
    clientKey: () => Promise.resolve('empreinte'),
    manifest: () => (log.read++, Promise.resolve(JSON.stringify(manifest))),
    sign: (paths, ttl) => {
      assertEquals(ttl, SIGN_TTL);
      log.signed.push(paths);
      return Promise.resolve(paths.map((p) => ({ path: p, signedUrl: `https://signe.example/${p}?t=1` })));
    },
    workspace: () => Promise.resolve({ visit_measure: true }),
    pause: () => (log.pauses++, Promise.resolve()),
    ...over,
  };
  return { d, log };
}
const ask = (o: Record<string, unknown>) => JSON.stringify({ demoId: DEMO, ...o });

Deno.test(
  'ouverture acceptée : manifeste rendu, seules les ressources « assets/… » de la démo sont signées',
  async () => {
    const { d, log } = deps();
    const r = await openDemo(ask({}), d);
    assertEquals(r.status, 200);
    const body = r.body as {
      status: string;
      grant: string;
      visitMeasure: boolean;
      manifest: typeof manifest;
    };
    assertEquals([body.status, body.grant, body.visitMeasure], ['ok', 'g1', true]);
    // un seul chemin signé, dans le dossier de cette démo ; ni chemin remontant, ni chemin absolu
    assertEquals(log.signed, [[`${DEMO}/assets/step-1.png`]]);
    assertEquals(body.manifest.steps[0].image, `https://signe.example/${DEMO}/assets/step-1.png?t=1`);
    assertEquals(body.manifest.steps[1].image, 'assets/../../autre/latest.json');
    assertEquals(body.manifest.steps[2].image, '/assets/x.png');
    assertEquals(body.manifest.logo, 'https://cdn.tutoclick.example/branding/logo.svg');
    assertEquals(log.pauses, 0);
  },
);

Deno.test('corps trop gros ou JSON invalide : refusés avant tout appel', async () => {
  const { d, log } = deps();
  assertEquals((await openDemo('x'.repeat(MAX_BODY + 1), d)).status, 413);
  assertEquals(await openDemo('{pas du json', d), { status: 400, body: { error: 'bad_json' } });
  assertEquals(log.gate.length, 0);
});

Deno.test(
  'jeton d’accès le plus long : lu, jamais refusé pour la taille du corps (dette du 02/12)',
  async () => {
    // Jeton de 4 096 caractères : le corps passe sous MAX_BODY et le jeton est lu
    const big = deps();
    const r = await openDemo(ask({ accessToken: 's'.repeat(MAX_TOKEN) }), big.d);
    assertEquals(r.status, 200);
    assertEquals(big.log.session, 1);
    // Un caractère de plus : le jeton est ignoré, comme avant, sans refuser la demande
    const over = deps();
    assertEquals((await openDemo(ask({ accessToken: 's'.repeat(MAX_TOKEN + 1) }), over.d)).status, 200);
    assertEquals(over.log.session, 0);
    // Au-delà de MAX_BODY : toujours refusé avant tout appel
    const huge = deps();
    assertEquals((await openDemo(ask({ accessToken: 's'.repeat(MAX_BODY) }), huge.d)).status, 413);
    assertEquals(huge.log.gate.length, 0);
  },
);

Deno.test(
  'corps JSON qui n’est pas un objet (null, nombre, texte, liste) : 400, sans aucun appel',
  async () => {
    for (const text of ['null', '42', '"démo"', '[]', 'true']) {
      const { d, log } = deps();
      assertEquals(await openDemo(text, d), { status: 400, body: { error: 'bad_json' } }, text);
      assertEquals(log.gate.length, 0, text);
    }
  },
);

Deno.test(
  'identifiant de démo absent ou mal formé : « not_found » après le délai, sans interroger la base',
  async () => {
    for (const body of ['{}', '{"demoId":"../latest"}', '{"demoId":42}']) {
      const { d, log } = deps();
      assertEquals(await openDemo(body, d), { status: 200, body: { status: 'not_found' } });
      assertEquals([log.pauses, log.gate.length, log.read], [1, 0, 0]);
    }
  },
);

Deno.test(
  'refus de la base (mot de passe, expiré, introuvable…) : statut seul, après le délai, rien n’est lu ni signé',
  async () => {
    for (const status of ['password_required', 'wrong_password', 'expired', 'not_found', 'locked']) {
      const { d, log } = deps({ gate: () => Promise.resolve({ status }) });
      assertEquals(await openDemo(ask({ password: 'x' }), d), { status: 200, body: { status } });
      assertEquals([log.pauses, log.read, log.signed.length], [1, 0, 0]);
    }
  },
);

Deno.test('base injoignable : 500, rien n’est ouvert par défaut', async () => {
  const { d, log } = deps({ gate: () => Promise.resolve(null) });
  assertEquals(await openDemo(ask({}), d), { status: 500, body: { error: 'gate_failed' } });
  assertEquals(log.read, 0);
});

Deno.test('manifeste introuvable ou illisible : « not_found », rien n’est signé', async () => {
  const a = deps({ manifest: () => Promise.resolve(null) });
  assertEquals(await openDemo(ask({}), a.d), { status: 200, body: { status: 'not_found' } });
  assertEquals(a.log.pauses, 1);
  const b = deps({ manifest: () => Promise.resolve('{cassé') });
  assertEquals(await openDemo(ask({}), b.d), { status: 200, body: { status: 'not_found' } });
  assertEquals(b.log.signed.length, 0);
});

Deno.test(
  'mot de passe et accès : tronqués, transmis à la base avec l’empreinte de l’appelant, jamais l’IP',
  async () => {
    const { d, log } = deps();
    await openDemo(ask({ password: 'p'.repeat(300), grant: 'g'.repeat(150) }), d);
    const args = log.gate[0] as Record<string, string | null>;
    assertEquals([args.p_demo, args.p_client, args.p_email], [DEMO, 'empreinte', null]);
    assertEquals([args.p_password?.length, args.p_grant?.length], [200, 100]);
  },
);

Deno.test(
  'adresse prouvée : lien copié vérifié par sa signature, jeton de session sinon ; autre chose qu\u2019un texte, ignoré',
  async () => {
    const link = await signAccessLink('secret-fictif', DEMO, 'lea@acme.example');
    const a = deps();
    await openDemo(ask({ accessToken: link }), a.d);
    assertEquals([a.log.link, a.log.session], [1, 0]);
    assertEquals((a.log.gate[0] as { p_email: string }).p_email, 'lea@acme.example');
    const b = deps();
    await openDemo(ask({ accessToken: 'jeton.de.session' }), b.d);
    assertEquals([b.log.link, b.log.session], [0, 1]);
    assertEquals((b.log.gate[0] as { p_email: string }).p_email, 'max@acme.example');
    const c = deps();
    await openDemo(ask({ accessToken: 42 }), c.d);
    assertEquals([c.log.link, c.log.session], [0, 0]);
    assertEquals((c.log.gate[0] as { p_email: null }).p_email, null);
  },
);

Deno.test('mesure des visites : coupée seulement si l’espace l’a désactivée', async () => {
  const off = deps({ workspace: () => Promise.resolve({ visit_measure: false }) });
  assertEquals(((await openDemo(ask({}), off.d)).body as { visitMeasure: boolean }).visitMeasure, false);
  const none = deps({ workspace: () => Promise.resolve(null) });
  assertEquals(((await openDemo(ask({}), none.d)).body as { visitMeasure: boolean }).visitMeasure, true);
});

Deno.test(
  'page dont un contenu est masqué : copie fixe seule, son enregistrement n’est jamais signé',
  async () => {
    const page = (id: string, ops: unknown[]) => ({
      html: { url: `assets/${id}.html`, ops, live: { url: `assets/${id}.json` } },
    });
    const publie = {
      workspaceId: WS,
      steps: [
        page('flou', [{ op: 'blur', sel: 'p', before: 'Texte' }]),
        page('masque', [{ op: 'mask', sel: 'img' }]),
        page('cache', [{ op: 'hide', sel: 'p' }]),
        page('retire', [{ op: 'remove', sel: 'p' }]),
        page('texte', [{ op: 'text', sel: 'p', value: 'Nouveau', before: 'Texte' }]),
        page('libre', [{ op: 'link', sel: 'a', value: 'x', before: 'Texte' }]),
        { html: null },
        null,
      ],
    };
    const { d, log } = deps({ manifest: () => Promise.resolve(JSON.stringify(publie)) });
    const r = await openDemo(ask({}), d);
    assertEquals(
      log.signed[0].filter((p) => p.endsWith('.json')),
      [`${DEMO}/assets/libre.json`],
    );
    assertEquals(log.signed[0].filter((p) => p.endsWith('.html')).length, 6);
    const texte = JSON.stringify(r.body);
    assertEquals([texte.includes('before'), texte.includes('Nouveau')], [false, true]);
  },
);

Deno.test('manifeste sans page HTML, ou de forme inattendue : inchangé', () => {
  for (const m of [{}, { steps: 'x' }, { steps: [{ html: { ops: 'x', live: { url: 'a' } } }] }]) {
    const avant = JSON.stringify(m);
    fixedWhenMasked(m);
    assertEquals(JSON.stringify(m), avant);
  }
});
