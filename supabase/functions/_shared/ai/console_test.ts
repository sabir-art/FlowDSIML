// L41 étape 2 : actions de la Console sur les fournisseurs (dépendances simulées). Données fictives.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { consoleAction, keyShapeOk, providerStates, type ConsoleDeps, type ProviderRow } from './console.ts';
import { forgetKey } from './keys.ts';
import type { KeyTest } from './providers/anthropic.ts';
import { FUNCTIONS, cutFeatures, resolve, type Choice, type Fn } from './functions.ts';

const UID = '00000000-0000-0000-0000-0000000041a1';
const KEY = 'sk-fictive-console-0001';

function deps(over: Partial<ConsoleDeps> = {}, log: string[] = []) {
  const vault = new Map<string, string>();
  const chosen: Partial<Record<Fn, string>> = {};
  const cut: string[] = [];
  const labels: string[] = [];
  const rows: ProviderRow[] = [];
  const d: ConsoleDeps = {
    role: () => Promise.resolve({ uid: UID, admin: true }),
    vault: (p) => Promise.resolve(vault.get(p) ?? null),
    rows: () => Promise.resolve(rows),
    save: (p, key, _uid, ms) => {
      const replaced = vault.has(p);
      vault.set(p, key);
      rows.push({
        provider: p,
        added_at: '2026-11-12T10:00:00Z',
        last_test_at: '2026-11-12T10:00:00Z',
        last_test_ok: true,
        last_test_error: null,
        last_test_ms: ms,
      });
      log.push(`save ${p}`);
      return Promise.resolve({ replaced });
    },
    tested: (p, r) => {
      log.push(`tested ${p} ${r.ok ? 'ok' : r.cause}`);
      return Promise.resolve();
    },
    test: (_p, key) =>
      Promise.resolve<KeyTest>(
        key.includes('bonne')
          ? { ok: true, ms: 320 }
          : { ok: false, ms: 210, cause: 'KEY_REFUSED', status: 401 },
      ),
    env: (n) => (n === 'ELEVENLABS_API_KEY' ? 'xi-fictive-deploiement' : undefined),
    fnModels: () => Promise.resolve({ ...chosen }),
    setModel: (fn, model, _uid, label, was, next) => {
      labels.push(`${label} · ${was} → ${next}`);
      const old = chosen[fn] ?? null;
      if (model === null) delete chosen[fn];
      else chosen[fn] = model;
      log.push(`model ${fn} ${model}`);
      return Promise.resolve({ old });
    },
    setCut: (f) => {
      cut.splice(0, cut.length, ...f);
      return Promise.resolve();
    },
    ...over,
  };
  return { d, vault, log, chosen, cut, labels };
}
const noKey = (x: unknown, key: string) => assert(!JSON.stringify(x).includes(key), JSON.stringify(x));

Deno.test('hors de la plateforme : NOT_FOUND ; Lecture seule : lecture sans écriture', async () => {
  const out = await consoleAction(
    { action: 'console_providers' },
    deps({ role: () => Promise.resolve(null) }).d,
  );
  assertEquals(out.status, 404);
  const ro = deps({ role: () => Promise.resolve({ uid: UID, admin: false }) });
  assertEquals((await consoleAction({ action: 'console_providers' }, ro.d)).status, 200);
  assertEquals((await consoleAction({ action: 'console_catalog' }, ro.d)).status, 200);
  const w = await consoleAction(
    { action: 'console_key_save', provider: 'openai', key: 'sk-bonne-fictive-01' },
    ro.d,
  );
  assertEquals([w.status, w.body.error], [403, 'READ_ONLY']);
  assertEquals(ro.vault.size, 0);
});

Deno.test('états : manquante, définie au déploiement, connectée depuis la Console, refusée', async () => {
  for (const p of ['anthropic', 'openai', 'elevenlabs'] as const) forgetKey(p);
  const x = deps();
  const before = (await consoleAction({ action: 'console_providers' }, x.d)).body.result as Array<
    Record<string, unknown>
  >;
  assertEquals(
    before.map((s) => [s.provider, s.state, s.source]),
    [
      ['anthropic', 'missing', null],
      ['openai', 'missing', null],
      ['elevenlabs', 'connected', 'env'],
    ],
  );
  await consoleAction(
    { action: 'console_key_save', provider: 'anthropic', key: 'sk-bonne-fictive-0001' },
    x.d,
  );
  const after = (await consoleAction({ action: 'console_providers' }, x.d)).body.result as Array<
    Record<string, unknown>
  >;
  assertEquals(
    [after[0]!.state, after[0]!.source, after[0]!.addedAt],
    ['connected', 'vault', '2026-11-12T10:00:00Z'],
  );
  noKey(after, 'sk-bonne-fictive-0001');
  noKey(after, 'xi-fictive-deploiement');
  const refused = providerStates(
    [
      {
        provider: 'elevenlabs',
        added_at: null,
        last_test_at: '2026-11-20T09:00:00Z',
        last_test_ok: false,
        last_test_error: 'KEY_REFUSED',
        last_test_ms: 200,
      },
    ],
    { anthropic: null, openai: null, elevenlabs: 'env' },
  );
  assertEquals([refused[2]!.state, refused[2]!.lastTest?.cause], ['refused', 'KEY_REFUSED']);
});

Deno.test(
  'Tester et enregistrer : échec, rien n’est gardé ; succès, enregistrée ; jamais la clé en réponse',
  async () => {
    const x = deps();
    const bad = await consoleAction({ action: 'console_key_save', provider: 'openai', key: KEY }, x.d);
    assertEquals([bad.status, bad.body.error, bad.body.cause], [422, 'KEY_TEST', 'KEY_REFUSED']);
    assertEquals(x.vault.size, 0);
    assertEquals(x.log, []);
    noKey(bad, KEY);
    const good = await consoleAction(
      { action: 'console_key_save', provider: 'openai', key: 'sk-bonne-fictive-0002' },
      x.d,
    );
    assertEquals([good.status, (good.body.result as Record<string, unknown>).replaced], [200, false]);
    noKey(good, 'sk-bonne-fictive-0002');
    const again = await consoleAction(
      { action: 'console_key_save', provider: 'openai', key: 'sk-bonne-fictive-0003' },
      x.d,
    );
    assertEquals((again.body.result as Record<string, unknown>).replaced, true);
    assertEquals(x.log, ['save openai', 'save openai']);
  },
);

Deno.test('Tester une clé enregistrée : relit le coffre ; sans clé : MISSING', async () => {
  for (const p of ['anthropic', 'openai', 'elevenlabs'] as const) forgetKey(p);
  const x = deps();
  const none = await consoleAction({ action: 'console_key_test', provider: 'openai' }, x.d);
  assertEquals([none.status, none.body.error], [409, 'MISSING']);
  const env = await consoleAction({ action: 'console_key_test', provider: 'elevenlabs' }, x.d);
  assertEquals(env.body.result, { ok: false, ms: 210, cause: 'KEY_REFUSED', status: 401 });
  assertEquals(x.log, ['tested elevenlabs KEY_REFUSED']);
  x.vault.set('anthropic', 'sk-bonne-fictive-0004');
  const ok = await consoleAction({ action: 'console_key_test', provider: 'anthropic' }, x.d);
  assertEquals(ok.body.result, { ok: true, ms: 320 });
});

Deno.test('entrées refusées : fournisseur inconnu, clé mal formée, action inconnue', async () => {
  const { d } = deps();
  assertEquals(
    (await consoleAction({ action: 'console_key_test', provider: 'autre' }, d)).body.error,
    'BAD_PROVIDER',
  );
  for (const key of ['court', 'sk avec espace 0001', 'x'.repeat(501), 42])
    assertEquals(
      (await consoleAction({ action: 'console_key_save', provider: 'openai', key }, d)).body.error,
      'BAD_KEY',
    );
  assertEquals((await consoleAction({ action: 'console_autre' }, d)).status, 400);
  assert(keyShapeOk('sk-fictive-0123') && !keyShapeOk(' sk-fictive-0123'));
});

Deno.test('enregistrement impossible (coffre absent) : 503 NO_VAULT, sans la clé', async () => {
  const { d } = deps({ save: () => Promise.reject(new Error('NO_VAULT')) });
  const r = await consoleAction(
    { action: 'console_key_save', provider: 'openai', key: 'sk-bonne-fictive-0005' },
    d,
  );
  assertEquals([r.status, r.body.error], [503, 'NO_VAULT']);
  noKey(r, 'sk-bonne-fictive-0005');
});

// ===== L41 étape 3 : modèle par fonction =====
const def = (fn: Fn) => FUNCTIONS.find((f) => f.fn === fn)!;
const ALL = new Set(['anthropic', 'openai', 'elevenlabs'] as const);

Deno.test('résolution : défaut du code, choix, retiré → repli, clé manquante → coupée', () => {
  assertEquals(resolve(def('suggest'), null, ALL), {
    fn: 'suggest',
    chosen: 'claude-sonnet-5-5',
    explicit: false,
    status: 'active',
    model: 'claude-sonnet-5-5',
    provider: 'anthropic',
  });
  assertEquals(resolve(def('translate'), 'claude-opus-5-5', ALL).model, 'claude-opus-5-5');
  // Modèle inconnu du catalogue (retiré d'un déploiement) : premier modèle du même fournisseur
  // Décision du chef : repli sur le défaut de la fonction (Sonnet pour la traduction)
  const old = resolve(def('translate'), 'claude-ancien-4', ALL);
  assertEquals([old.status, old.model], ['fallback', 'claude-sonnet-5-5']);
  const cut = resolve(def('voice'), null, new Set(['anthropic'] as const));
  assertEquals([cut.status, cut.model, cut.provider], ['cut', null, 'elevenlabs']);
  assertEquals(resolve(def('assistant'), null, ALL).model, 'auto');
  assertEquals(resolve(def('assistant'), null, new Set(['elevenlabs'] as const)).status, 'cut');
  // Un modèle sans la capacité (texte pour la voix) : repli sur le défaut de la fonction
  const v = resolve(def('voice'), 'claude-haiku-5-5', ALL);
  assertEquals([v.status, v.model], ['fallback', 'eleven_multilingual_v2']);
  // Défaut indisponible (clé ElevenLabs absente) et aucun modèle de voix chez Anthropic : fonction coupée
  assertEquals(resolve(def('voice'), 'claude-haiku-5-5', new Set(['anthropic'] as const)).status, 'off');
});

Deno.test('fonctions coupées : fonctions de l’espace couvertes, sans doublon', () => {
  const rs = FUNCTIONS.map((f) => resolve(f, null, new Set(['elevenlabs'] as const)));
  assertEquals(cutFeatures(rs), [
    'assistant',
    'chart',
    'dataset',
    'generate',
    'suggest',
    'translate',
    'write',
  ]);
});

Deno.test('console_functions : états, choix proposés, fonctions coupées tenues à jour', async () => {
  for (const p of ['anthropic', 'openai', 'elevenlabs'] as const) forgetKey(p);
  const x = deps();
  const r = (await consoleAction({ action: 'console_functions' }, x.d)).body.result as Array<
    Record<string, unknown>
  >;
  assertEquals(
    r.map((f) => [f.fn, f.status]),
    [
      ['assistant', 'cut'],
      ['write', 'cut'],
      ['suggest', 'cut'],
      ['translate', 'cut'],
      ['voice', 'active'],
      ['captions', 'active'],
    ],
  );
  assertEquals(x.cut, ['assistant', 'chart', 'dataset', 'generate', 'suggest', 'translate', 'write']);
  const choices = (r[3]!.choices as Array<{ id: string; available: boolean }>).map(
    (c) => `${c.id}:${c.available}`,
  );
  assertEquals(choices, ['claude-haiku-5-5:false', 'claude-sonnet-5-5:false', 'claude-opus-5-5:false']);
  x.vault.set('anthropic', 'sk-bonne-fictive-0006');
  await consoleAction({ action: 'console_functions' }, x.d);
  assertEquals(x.cut, []);
  noKey(r, 'xi-fictive-deploiement');
});

Deno.test(
  'console_set_model : choix, retour au défaut, refus hors catalogue et en Lecture seule',
  async () => {
    const x = deps();
    const set = (fn: string, model: unknown) =>
      consoleAction({ action: 'console_set_model', fn, model }, x.d);
    const a = await set('translate', 'claude-opus-5-5');
    assertEquals([a.status, (a.body.result as Record<string, unknown>).old], [200, null]);
    assertEquals(x.chosen.translate, 'claude-opus-5-5');
    // Choisir le défaut revient à « défaut du code » (ligne retirée)
    const b = await set('translate', 'claude-sonnet-5-5');
    assertEquals(
      [(b.body.result as Record<string, unknown>).old, x.chosen.translate],
      ['claude-opus-5-5', undefined],
    );
    assertEquals(x.labels, [
      'Traduction · Claude Sonnet (défaut) → Claude Opus',
      'Traduction · Claude Opus → Claude Sonnet (défaut)',
    ]);
    assertEquals((await set('voice', 'claude-haiku-5-5')).body.error, 'BAD_MODEL');
    assertEquals((await set('autre', 'claude-haiku-5-5')).body.error, 'BAD_FUNCTION');
    const ro = deps({ role: () => Promise.resolve({ uid: UID, admin: false }) });
    assertEquals(
      (await consoleAction({ action: 'console_set_model', fn: 'write', model: 'claude-sonnet-5-5' }, ro.d))
        .status,
      403,
    );
  },
);

Deno.test(
  'r103 P3 : modèle compatible pour les fonctions de texte, sauf l’assistant ; supprimé → repli',
  async () => {
    for (const p of ['anthropic', 'openai', 'elevenlabs'] as const) forgetKey(p);
    const M = 'custom-00000000-0000-4000-8000-000000000001';
    const customs = [{ id: M, label: 'mistral-large', via: 'Mistral' }];
    const x = deps({ customs: () => Promise.resolve(customs) });
    const fns = async () =>
      (await consoleAction({ action: 'console_functions' }, x.d)).body.result as Array<{
        fn: string;
        status: string;
        model: string | null;
        choices: Array<Choice>;
      }>;
    let r = await fns();
    const of = (fn: string) => r.find((f) => f.fn === fn)!;
    assertEquals(
      of('write').choices.filter((c) => c.provider === 'custom'),
      [
        {
          id: M,
          label: 'mistral-large',
          provider: 'custom',
          speed: 0,
          cost: 0,
          available: true,
          via: 'Mistral',
        },
      ],
    );
    // Assistant (agent, règles d'Auto) et fonctions audio : jamais proposé ici
    for (const fn of ['assistant', 'voice', 'captions'])
      assert(!of(fn).choices.some((c) => c.provider === 'custom'), fn);
    // Choisi pour la rédaction : actif sans clé Anthropic, la fonction n'est plus coupée
    const set = await consoleAction({ action: 'console_set_model', fn: 'write', model: M }, x.d);
    assertEquals(set.status, 200);
    assertEquals(x.labels.at(-1), 'Rédaction automatique · Claude Haiku (défaut) → mistral-large (Mistral)');
    r = await fns();
    assertEquals([of('write').status, of('write').model], ['active', M]);
    assert(!x.cut.includes('write'));
    // Refusé pour l'assistant
    const bad = await consoleAction({ action: 'console_set_model', fn: 'assistant', model: M }, x.d);
    assertEquals([bad.status, bad.body.error], [400, 'BAD_MODEL']);
    // Fournisseur supprimé : repli sur le défaut de la fonction (coupée sans clé Anthropic, repli avec)
    customs.length = 0;
    r = await fns();
    assertEquals(of('write').status, 'cut');
    x.vault.set('anthropic', 'sk-bonne-fictive-0007');
    r = await fns();
    assertEquals([of('write').status, of('write').model], ['fallback', 'claude-haiku-5-5']);
  },
);
