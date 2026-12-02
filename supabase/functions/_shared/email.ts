// Envoi des e-mails : le SEUL endroit qui connaît le fournisseur (Brevo aujourd'hui, API transactionnelle).
// Pour changer de fournisseur, c'est ce fichier qu'on remplace : notify-email, access-email et invite-email
// composent leur message et appellent sendMail. Ni la clé, ni le contenu, ni la réponse ne sont journalisés.
export const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

export interface OutgoingMail {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Nom affiché de l'expéditeur ; « TutoClick » par défaut. */
  senderName?: string;
  /** En-têtes ajoutés au message (désinscription à un clic, par exemple). */
  headers?: Record<string, string>;
}

/** Envoie un message. Vrai si le fournisseur l'a accepté ; faux sur refus, délai de 10 s dépassé ou erreur réseau. */
export async function sendMail(
  mail: OutgoingMail,
  key: string,
  from: string,
  fetcher: typeof fetch = fetch,
  url = BREVO_URL,
): Promise<boolean> {
  try {
    const r = await fetcher(url, {
      method: 'POST',
      headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: mail.senderName ?? 'TutoClick', email: from },
        to: [{ email: mail.to }],
        subject: mail.subject,
        htmlContent: mail.html,
        textContent: mail.text,
        headers: mail.headers,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    await r.body?.cancel();
    return r.ok;
  } catch {
    return false;
  }
}
