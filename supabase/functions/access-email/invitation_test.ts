// L11 (INVITE-01 lot E) : e-mail d'invitation à une démo. Aucun envoi réel (doubles), données fictives.
import { assert, assertEquals, assertStringIncludes } from 'jsr:@std/assert@1';
import { handle, type Deps, type Reserve } from './lib.ts';
import { renderInvitation, type AccessMail } from './mail.ts';

const base = {
  to: 'lea.durand@globex.example',
  demoTitle: 'Démo CRM',
  workspace: 'Acme',
  inviter: 'Camille Martin',
  message: 'Bonjour Léa,\nvoici la démo du nouveau CRM.',
  url: 'https://auth.example/verify?token=abc',
  ttlSeconds: 3600,
  lang: 'fr' as const,
};
const flat = (s: string) => s.replace(/ /g, ' ');

Deno.test('recette 1 : invitant nommé (objet, titre, pied), message de 2 lignes, aucune « demande »', () => {
  const m = renderInvitation(base);
  assertEquals(flat(m.subject), 'Camille Martin vous invite à voir « Démo CRM »');
  assertEquals(m.senderName, 'Camille Martin via TutoClick');
  assertStringIncludes(m.html, 'Message de Camille Martin');
  assertStringIncludes(m.html, 'Bonjour Léa,<br>voici la démo du nouveau CRM.&#8203;');
  assertStringIncludes(flat(m.text), 'à la demande de Camille Martin');
  assertStringIncludes(
    flat(m.text),
    'Ce lien est personnel et valable 1 heure. Ne transférez pas cet e-mail : le lien',
  );
  assert(!/Vous avez demandé/.test(m.html + m.text));
  assert(!/ /.test(m.html + m.text + m.subject), 'aucune espace fine dans un e-mail');
});

Deno.test('recette 2 : sans message, aucun bloc', () => {
  const m = renderInvitation({ ...base, message: null });
  assert(!m.html.includes('em-quote" style'));
  assert(!m.html.includes('Message de'));
  assert(!m.text.includes('Message de'));
});

Deno.test('recette 3 : HTML échappé, aucun lien cliquable dans le message', () => {
  const m = renderInvitation({ ...base, message: '<b>x</b> https://example.com et www.evil.example' });
  assertStringIncludes(m.html, '&lt;b&gt;x&lt;/b&gt;');
  assert(!m.html.includes('<b>x</b>'));
  assert(!m.html.includes('https://example.com'), 'adresse coupée : pas reconnue comme lien');
  // Un seul lien dans tout l'e-mail : le bouton
  assertEquals(m.html.match(/<a /g)?.length, 1);
});

Deno.test('recette 5 : e-mail en anglais britannique, guillemets “ ”', () => {
  const m = renderInvitation({ ...base, lang: 'en' });
  assertEquals(m.subject, 'Camille Martin has invited you to view “Démo CRM”');
  assertStringIncludes(m.html, 'Message from Camille Martin');
  assertStringIncludes(m.text, 'This link is personal and valid for 1 hour.');
  assertStringIncludes(m.html, 'lang="en-GB"');
});

Deno.test('recette 7 : sans nom affiché, l’espace remplace l’invitant ; jamais une adresse', () => {
  const m = renderInvitation({ ...base, inviter: null });
  assertEquals(flat(m.subject), 'Acme vous invite à voir « Démo CRM »');
  assertStringIncludes(flat(m.text), 'L’espace Acme vous a donné accès');
  assert(!flat(m.text).includes('à la demande de'));
  assertEquals(m.senderName, 'Acme via TutoClick');
  assertStringIncludes(m.html, 'Message de l’espace Acme');
  assertStringIncludes(
    renderInvitation({ ...base, inviter: null, lang: 'en' }).html,
    'Message from the Acme workspace',
  );
});

Deno.test('recette UX : pied « cet espace » sans invitant nommé, « cette personne » sinon (FR et EN)', () => {
  assertStringIncludes(
    flat(renderInvitation({ ...base, inviter: null }).text),
    'Si vous ne connaissez pas cet espace,',
  );
  assertStringIncludes(
    renderInvitation({ ...base, inviter: null, lang: 'en' }).text,
    'If you do not know this workspace,',
  );
  assertStringIncludes(flat(renderInvitation(base).text), 'Si vous ne connaissez pas cette personne,');
  assertStringIncludes(renderInvitation({ ...base, lang: 'en' }).text, 'If you do not know this person,');
});

Deno.test('logo image sur son pavé blanc (README des e-mails), aucune autre image', () => {
  const m = renderInvitation(base);
  assertEquals(m.html.match(/<img /g)?.length, 1);
  assertStringIncludes(m.html, 'logo-tutoclick.png');
});

Deno.test('longueur : 500 caractères et 10 lignes au plus', () => {
  const m = renderInvitation({
    ...base,
    message: Array.from({ length: 12 }, (_, i) => `ligne ${i}`).join('\n'),
  });
  assertEquals(
    (m.text.split('Message de Camille Martin\n')[1] ?? '').split('\n\n')[0]!.split('\n').length,
    10,
  );
});

Deno.test(
  'invitation par un admin : la variante « invitation » part, une demande garde l’e-mail d’accès',
  async () => {
    const sent: AccessMail[] = [];
    const ok: Reserve = {
      ok: true,
      email: 'lea.durand@globex.example',
      demoTitle: 'Démo CRM',
      workspace: 'Acme',
      inviter: 'Camille Martin',
      message: 'Bonjour',
      lang: 'fr',
    };
    const deps: Deps = {
      playerUrl: 'https://demos.tutoclick.example',
      userOf: () => Promise.resolve({ id: 'u1' }),
      reserve: () => Promise.resolve(ok),
      linkCheck: () => Promise.resolve(ok),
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
    await handle({ action: 'invite', demoId, emails: ['lea.durand@globex.example'] }, 'jwt', null, deps);
    assertStringIncludes(flat(sent[0]!.subject), 'Camille Martin vous invite à voir');
    await handle({ action: 'request', demoId, email: 'lea.durand@globex.example' }, '', 'k'.repeat(32), deps);
    assertStringIncludes(flat(sent[1]!.subject), 'Votre lien d’accès');
  },
);
