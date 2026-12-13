import { assertEquals } from 'jsr:@std/assert@1';
import { signingKeys } from './signingSecret.ts';
import { signAccessLink, verifyAccessLinkWith } from './accessLink.ts';

// Valeurs fictives : aucune vraie clé dans le dépôt
const SERVICE = 'cle-de-service-factice';
const DEDIE = 'secret-dedie-factice';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const NOW_S = 1_800_000_000;
const env = (vars: Record<string, string>) => (name: string) => vars[name];

Deno.test(
  'sans ACCESS_SIGNING_SECRET : on signe et on vérifie avec la clé de service, comme avant',
  async () => {
    const k = signingKeys(env({ SUPABASE_SERVICE_ROLE_KEY: SERVICE }));
    assertEquals(k, { sign: SERVICE, verify: [SERVICE] });
    const t = await signAccessLink(k.sign!, DEMO, 'sami@nord.example', NOW_S);
    assertEquals(await verifyAccessLinkWith(k.verify, DEMO, t, NOW_S + 60), 'sami@nord.example');
  },
);

Deno.test('avec ACCESS_SIGNING_SECRET : on signe avec lui, un lien signé ainsi est accepté', async () => {
  const k = signingKeys(env({ SUPABASE_SERVICE_ROLE_KEY: SERVICE, ACCESS_SIGNING_SECRET: DEDIE }));
  assertEquals(k.sign, DEDIE);
  const t = await signAccessLink(k.sign!, DEMO, 'sami@nord.example', NOW_S);
  assertEquals(await verifyAccessLinkWith(k.verify, DEMO, t, NOW_S + 60), 'sami@nord.example');
  // Une rotation de la clé de service ne touche plus ce lien
  const apres = signingKeys(
    env({ SUPABASE_SERVICE_ROLE_KEY: 'nouvelle-cle-factice', ACCESS_SIGNING_SECRET: DEDIE }),
  );
  assertEquals(await verifyAccessLinkWith(apres.verify, DEMO, t, NOW_S + 60), 'sami@nord.example');
});

Deno.test(
  'transition : un lien signé avec l’ancienne clé reste accepté jusqu’à ACCESS_SIGNING_LEGACY_UNTIL',
  async () => {
    const ancien = await signAccessLink(SERVICE, DEMO, 'sami@nord.example', NOW_S);
    const vars = {
      SUPABASE_SERVICE_ROLE_KEY: SERVICE,
      ACCESS_SIGNING_SECRET: DEDIE,
      ACCESS_SIGNING_LEGACY_UNTIL: '2027-01-15T00:00:00Z',
    };
    const pendant = signingKeys(env(vars), Date.parse('2027-01-10T00:00:00Z'));
    assertEquals(pendant.verify, [DEDIE, SERVICE]);
    assertEquals(await verifyAccessLinkWith(pendant.verify, DEMO, ancien, NOW_S + 60), 'sami@nord.example');
    const apres = signingKeys(env(vars), Date.parse('2027-01-16T00:00:00Z'));
    assertEquals(apres.verify, [DEDIE]);
    assertEquals(await verifyAccessLinkWith(apres.verify, DEMO, ancien, NOW_S + 60), null);
  },
);

Deno.test(
  'transition sans date de fin : l’ancienne clé reste acceptée (jamais de lien cassé par oubli)',
  () => {
    const k = signingKeys(env({ SUPABASE_SERVICE_ROLE_KEY: SERVICE, ACCESS_SIGNING_SECRET: DEDIE }));
    assertEquals(k.verify, [DEDIE, SERVICE]);
  },
);

Deno.test('aucun secret : rien à signer ni à vérifier (la fonction refuse proprement)', () => {
  assertEquals(signingKeys(env({})), { sign: null, verify: [] });
  assertEquals(signingKeys(env({ ACCESS_SIGNING_SECRET: '  ' })), { sign: null, verify: [] });
});
