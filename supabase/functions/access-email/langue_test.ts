// E-mail de demande de lien d'un visiteur dans la langue de la démo (fr, en). Aucun envoi réel (doubles).
import { assert, assertEquals, assertStringIncludes } from 'jsr:@std/assert@1';
import { handle, type Deps, type Reserve } from './lib.ts';
import { renderAccess, renderInvitation, type AccessMail } from './mail.ts';

const args = {
  to: 'lea@nord.example',
  demoTitle: 'Démo CRM',
  workspace: 'Acme',
  url: 'https://demos.tutoclick.example/?acces=x#jeton',
  ttlSeconds: 3600,
};

Deno.test('demande de lien en anglais : textes, guillemets “ ”, durée, lang="en-GB"', () => {
  const m = renderAccess({ ...args, lang: 'en' });
  assertEquals(m.subject, 'Your access link to “Démo CRM”');
  for (const s of [
    'You asked to open the demo “Démo CRM” shared by Acme. This link is personal to you: don’t forward it.',
    'Open the demo',
    'The link is valid for 1 hour and can only be used once.',
    'Didn’t ask for this? Ignore this email: no one can open the demo with your address.',
    'Sent by TutoClick for Acme. This email follows your request on the demo page; you won’t receive anything else.',
  ]) {
    assertStringIncludes(m.text, s);
    assertStringIncludes(m.html, s);
  }
  assertStringIncludes(m.text, 'Open the demo: https://demos.tutoclick.example/');
  assertStringIncludes(m.html, 'lang="en-GB"');
  assertStringIncludes(renderAccess({ ...args, ttlSeconds: 1800, lang: 'en' }).text, 'valid for 30 minutes');
  assert(!/[\u00a0\u202f]/.test(m.html + m.text + m.subject), 'aucune espace insécable en anglais');
  assertEquals(m.senderName, 'Acme via TutoClick');
});

Deno.test('demande de lien sans langue : français, inchangé', () => {
  const m = renderAccess(args);
  assertStringIncludes(m.html, '<html lang="fr">');
  assertStringIncludes(m.subject, 'Votre lien d’accès');
  assertEquals(renderAccess({ ...args, lang: 'fr' }).html, m.html);
});

Deno.test('demande de lien : la langue rendue par la réservation choisit le modèle', async () => {
  const sent: AccessMail[] = [];
  let lang: 'fr' | 'en' = 'en';
  const reserve = (): Promise<Reserve> =>
    Promise.resolve({ ok: true, email: 'lea@nord.example', demoTitle: 'Démo CRM', workspace: 'Acme', lang });
  const deps: Deps = {
    playerUrl: 'https://demos.tutoclick.example',
    userOf: () => Promise.resolve(null),
    reserve,
    linkCheck: reserve,
    accountOf: () => Promise.resolve(null),
    invite: () => Promise.resolve('n1'),
    magicLink: () => Promise.resolve(true),
    markVisitor: () => Promise.resolve(),
    signLink: () => Promise.resolve(null),
    mailer: {
      ttlSeconds: 3600,
      link: () => Promise.resolve({ url: 'https://auth.example/v', userId: 'n1' }),
      send: (m) => {
        sent.push(m);
        return Promise.resolve(true);
      },
    },
  };
  const demoId = '00000000-0000-4000-8000-000000000001';
  await handle({ action: 'request', demoId, email: 'lea@nord.example' }, '', 'k'.repeat(32), deps);
  lang = 'fr';
  await handle({ action: 'request', demoId, email: 'lea@nord.example' }, '', 'k'.repeat(32), deps);
  assertEquals(sent.length, 2);
  assertEquals(sent[0]!.subject, 'Your access link to “Démo CRM”');
  assertStringIncludes(sent[1]!.subject, 'Votre lien d’accès');
});

Deno.test('anglais des e-mails (règle EN-01) : contractions, sans « please » ni forme pleine', () => {
  const inv = (inviter: string | null) => renderInvitation({ ...args, inviter, message: null, lang: 'en' });
  for (const m of [renderAccess({ ...args, lang: 'en' }), inv('Camille Martin'), inv(null)]) {
    assert(!/\bplease\b|\b(do|will|did) not\b/i.test(m.text + m.html), m.subject);
  }
  assertStringIncludes(inv('Camille Martin').text, 'Don’t forward this email');
});
