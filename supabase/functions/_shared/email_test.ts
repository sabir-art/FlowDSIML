// Envoi unique des e-mails (_shared/email.ts) : la requête envoyée au fournisseur, et les échecs.
import { assertEquals } from 'jsr:@std/assert@1';
import { BREVO_URL, sendMail } from './email.ts';

type Call = { url: string; init: RequestInit };
const recorder = (status = 201) => {
  const calls: Call[] = [];
  const fetcher = ((url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return Promise.resolve(new Response('{}', { status }));
  }) as typeof fetch;
  return { calls, fetcher };
};
const mail = { to: 'lea@acme.example', subject: 'Sujet', html: '<p>Bonjour</p>', text: 'Bonjour' };

Deno.test(
  'envoi : adresse du fournisseur, clé en en-tête seulement, expéditeur « TutoClick » par défaut',
  async () => {
    const { calls, fetcher } = recorder();
    assertEquals(await sendMail(mail, 'cle-fictive', 'noreply@tutoclick.example', fetcher), true);
    assertEquals(calls.length, 1);
    assertEquals(calls[0].url, BREVO_URL);
    assertEquals(calls[0].init.method, 'POST');
    assertEquals((calls[0].init.headers as Record<string, string>)['api-key'], 'cle-fictive');
    const body = String(calls[0].init.body);
    assertEquals(body.includes('cle-fictive'), false);
    assertEquals(JSON.parse(body), {
      sender: { name: 'TutoClick', email: 'noreply@tutoclick.example' },
      to: [{ email: 'lea@acme.example' }],
      subject: 'Sujet',
      htmlContent: '<p>Bonjour</p>',
      textContent: 'Bonjour',
    });
  },
);

Deno.test('envoi : nom d’expéditeur et en-têtes du message repris tels quels', async () => {
  const { calls, fetcher } = recorder();
  const headers = { 'List-Unsubscribe': '<https://api.tutoclick.example/u>' };
  await sendMail(
    { ...mail, senderName: 'Acme via TutoClick', headers },
    'k',
    'noreply@tutoclick.example',
    fetcher,
  );
  const body = JSON.parse(String(calls[0].init.body));
  assertEquals(body.sender, { name: 'Acme via TutoClick', email: 'noreply@tutoclick.example' });
  assertEquals(body.headers, headers);
});

Deno.test('envoi : refus du fournisseur ou erreur réseau, faux sans exception', async () => {
  assertEquals(await sendMail(mail, 'k', 'noreply@tutoclick.example', recorder(401).fetcher), false);
  const down = (() => Promise.reject(new Error('réseau'))) as unknown as typeof fetch;
  assertEquals(await sendMail(mail, 'k', 'noreply@tutoclick.example', down), false);
});
