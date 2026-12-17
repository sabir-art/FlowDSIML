// E-mail du lien d'accès à une démo « Sur invitation » ou « Par domaine e-mail » (retours client du 24/11
// §8, maquette retours-2411/email-acces-*). Charte des e-mails : tableaux, 600 px, une colonne, mode
// sombre, aucun pixel de suivi, aucune image distante hors de la marque. Envoi par l'API HTTP de Brevo ;
// la clé ne sort jamais de sendAccessMail : ni dans les réponses, ni dans les journaux.

import { BREVO_URL, sendMail } from '../_shared/email.ts';

export { BREVO_URL };
// La validité du lien vit dans ttl.ts : un test de l'app la lit, et ce fichier-ci ne se compile que sous Deno.
export { DEFAULT_TTL_SECONDS } from './ttl.ts';

export interface AccessMail {
  to: string;
  /** Nom d'expéditeur : « {Espace} via TutoClick ». */
  senderName: string;
  subject: string;
  html: string;
  text: string;
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** Texte venu de l'espace (nom, titre) : une ligne, sans caractère de contrôle, longueur bornée. */
export const oneLine = (s: string, max = 120) =>
  // deno-lint-ignore no-control-regex
  s
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

/** « 1 heure », « 2 heures », « 30 minutes » : la durée réelle du lien, jamais un texte figé. */
export function ttlText(seconds: number): string {
  const min = Math.max(1, Math.round(seconds / 60));
  if (min % 60 === 0) {
    const h = min / 60;
    return h === 1 ? '1 heure' : `${h} heures`;
  }
  return min === 1 ? '1 minute' : `${min} minutes`;
}

const FONT = "font-family:'Segoe UI', Arial, Helvetica, sans-serif;";
/** Logo sur son pavé blanc, lisible quand la messagerie inverse les couleurs (docs/ux/emails/README.md). */
const LOGO = 'https://sabir-art.github.io/FlowDSIML/email/logo-tutoclick.png';

/** Textes de l'e-mail de demande de lien (retours 24/11 §8), dans la langue de la démo (fr, en). */
const ACCESS_TEXTS = {
  fr: {
    fallbackDemo: 'Démo',
    subject: (demo: string) => `Votre lien d’accès à « ${demo} »`,
    lead: (demo: string, ws: string) =>
      `Vous avez demandé à ouvrir la démo « ${demo} » partagée par ${ws}. Ce lien vous est personnel : ne le transférez pas.`,
    valid: (ttl: number) => `Le lien est valable ${ttlText(ttl)} et ne sert qu’une fois.`,
    ignore:
      'Vous n’avez rien demandé ? Ignorez cet e-mail : personne n’aura accès à la démo avec votre adresse.',
    foot: (ws: string) =>
      `Envoyé par TutoClick pour ${ws}. Cet e-mail suit votre demande sur la page de la démo ; vous ne recevrez rien d’autre.`,
    cta: 'Ouvrir la démo',
    ctaText: (cta: string, url: string) => `${cta} : ${url}`,
  },
  en: {
    fallbackDemo: 'Demo',
    subject: (demo: string) => `Your access link to “${demo}”`,
    lead: (demo: string, ws: string) =>
      `You asked to open the demo “${demo}” shared by ${ws}. This link is personal to you: please do not forward it.`,
    valid: (ttl: number) => `The link is valid for ${ttlTextEn(ttl)} and can only be used once.`,
    ignore: 'Did not ask for this? Ignore this email: nobody will get access to the demo with your address.',
    foot: (ws: string) =>
      `Sent by TutoClick for ${ws}. This email follows your request on the demo page; you will not receive anything else.`,
    cta: 'Open the demo',
    ctaText: (cta: string, url: string) => `${cta}: ${url}`,
  },
};

export function renderAccess(a: {
  to: string;
  demoTitle: string;
  workspace: string;
  url: string;
  ttlSeconds: number;
  /** Langue de la démo ; français par défaut. */
  lang?: 'fr' | 'en';
}): AccessMail {
  const lang = a.lang === 'en' ? 'en' : 'fr';
  const T = ACCESS_TEXTS[lang];
  const ws = oneLine(a.workspace, 60) || 'TutoClick';
  const demo = oneLine(a.demoTitle) || T.fallbackDemo;
  const subject = T.subject(demo);
  const lead = T.lead(demo, ws);
  const valid = T.valid(a.ttlSeconds);
  const ignore = T.ignore;
  const foot = T.foot(ws);
  const cta = T.cta;
  const initial = esc([...ws][0]!.toUpperCase());
  const html = `<!DOCTYPE html>
<html lang="${lang === 'en' ? 'en-GB' : 'fr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${esc(subject)}</title>
<style>
  body { margin: 0; padding: 0; width: 100% !important; }
  table { border-collapse: collapse; }
  @media (max-width: 620px) { .em-wrap { width: 100% !important; } .em-pad { padding-left: 24px !important; padding-right: 24px !important; } }
  @media (prefers-color-scheme: dark) {
    .em-bg { background-color: #0B0D10 !important; } .em-card { background-color: #15191F !important; border-color: #272E37 !important; }
    .em-text { color: #F3F5F8 !important; } .em-muted { color: #A9B3BF !important; }
  }
  [data-ogsc] .em-text { color: #F3F5F8 !important; }
  [data-ogsc] .em-muted { color: #A9B3BF !important; }
  [data-ogsb] .em-bg { background-color: #0B0D10 !important; }
  [data-ogsb] .em-card { background-color: #15191F !important; }
</style></head>
<body class="em-bg" style="margin:0;padding:0;background-color:#EEF2F6;">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${esc(lead)}</div>
<table role="presentation" class="em-bg" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#EEF2F6;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" class="em-wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;">
  <tr><td class="em-card em-pad" style="background-color:#FFFFFF;border:1px solid #E2E8EF;border-radius:16px;padding:32px 40px;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;"><tr>
      <td width="40" height="40" align="center" valign="middle" bgcolor="#A3195B" style="width:40px;height:40px;border-radius:10px;background-color:#A3195B;${FONT}font-size:18px;line-height:40px;font-weight:700;color:#FFFFFF;">${initial}</td>
      <td class="em-text" style="padding-left:12px;${FONT}font-size:16px;line-height:24px;font-weight:700;color:#080808;">${esc(ws)}</td>
    </tr></table>
    <h1 class="em-text" style="margin:0 0 16px;${FONT}font-size:24px;line-height:32px;font-weight:700;color:#080808;">${esc(subject)}</h1>
    <p class="em-text" style="margin:0 0 24px;${FONT}font-size:16px;line-height:24px;color:#080808;">${esc(lead)}</p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;">
      <tr><td align="center" bgcolor="#A3195B" style="border-radius:999px;background-color:#A3195B;">
        <a href="${esc(a.url)}" style="display:inline-block;padding:14px 28px;${FONT}font-size:16px;line-height:20px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:999px;background-color:#A3195B;">${esc(cta)}</a>
      </td></tr>
    </table>
    <p class="em-muted" style="margin:0 0 8px;${FONT}font-size:14px;line-height:20px;color:#4F5966;">${esc(valid)}</p>
    <p class="em-muted" style="margin:0;${FONT}font-size:14px;line-height:20px;color:#4F5966;">${esc(ignore)}</p>
  </td></tr>
  <tr><td class="em-pad" style="padding:24px 40px 0;">
    <p class="em-muted" style="margin:0;${FONT}font-size:12px;line-height:18px;color:#4F5966;">${esc(foot)}</p>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
  const text = [subject, '', lead, '', T.ctaText(cta, a.url), '', valid, ignore, '', foot].join('\n');
  return { to: a.to, senderName: `${ws} via TutoClick`, subject, html, text };
}

/** « 1 hour », « 2 hours », « 30 minutes » (L11 §2.2). */
export function ttlTextEn(seconds: number): string {
  const min = Math.max(1, Math.round(seconds / 60));
  if (min % 60 === 0) {
    const h = min / 60;
    return h === 1 ? '1 hour' : `${h} hours`;
  }
  return min === 1 ? '1 minute' : `${min} minutes`;
}

/** Message de l'invitant (L11 §3) : texte brut, 500 caractères et 10 lignes au plus. */
export function cleanMessage(raw: string | null | undefined): string | null {
  const lines = (raw ?? '')
    .replace(/\r\n?/g, '\n')
    // deno-lint-ignore no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .split('\n')
    .slice(0, 10);
  const text = lines.join('\n').trim().slice(0, 500);
  return text || null;
}

const NB = ' ';
/** Textes de l'e-mail d'invitation (L11 §2), espaces insécables U+00A0 seulement (règle des e-mails). */
const INVITE_TEXTS = {
  fr: {
    subject: (who: string, demo: string) => `${who} vous invite à voir «${NB}${demo}${NB}»`,
    intro: (who: string, ws: string, named: boolean) =>
      `${named ? `${who}, de l’espace ${ws},` : `L’espace ${ws}`} vous a donné accès à cette démo interactive. Elle s’ouvre dans votre navigateur, sans rien installer.`,
    label: (who: string, named: boolean) => (named ? `Message de ${who}` : `Message de l’espace ${who}`),
    cta: 'Ouvrir la démo',
    raw: (url: string) => `Ou copiez ce lien${NB}: ${url}`,
    valid: (ttl: number) =>
      `Ce lien est personnel et valable ${ttlText(ttl)}. Ne transférez pas cet e-mail${NB}: le lien ouvre la démo avec votre adresse.`,
    foot: (who: string, ws: string, named: boolean) =>
      `Envoyé par TutoClick pour ${ws}${named ? `, à la demande de ${who}` : ''}. Vous recevez cet e-mail parce qu’on vous a invité à voir cette démo${NB}; vous ne recevrez rien d’autre. Si vous ne connaissez pas ${named ? 'cette personne' : 'cet espace'}, ignorez cet e-mail.`,
  },
  en: {
    subject: (who: string, demo: string) => `${who} has invited you to view “${demo}”`,
    intro: (who: string, ws: string, named: boolean) =>
      `${named ? `${who}, from the ${ws} workspace,` : `The ${ws} workspace`} has given you access to this interactive demo. It opens in your browser; there is nothing to install.`,
    label: (who: string, named: boolean) =>
      named ? `Message from ${who}` : `Message from the ${who} workspace`,
    cta: 'Open the demo',
    raw: (url: string) => `Or copy this link: ${url}`,
    valid: (ttl: number) =>
      `This link is personal and valid for ${ttlTextEn(ttl)}. Please do not forward this email: the link opens the demo with your address.`,
    foot: (who: string, ws: string, named: boolean) =>
      `Sent by TutoClick for ${ws}${named ? `, on behalf of ${who}` : ''}. You are receiving this email because you were invited to view this demo; you will not receive anything else. If you do not know ${named ? 'this person' : 'this workspace'}, please ignore this email.`,
  },
};

/**
 * L11 : e-mail d'invitation à une démo (un membre invite depuis Partager › Accès). L'invitant est nommé
 * (jamais son adresse) ; sans nom, l'espace le remplace. Son message, facultatif, est un bloc cité en texte
 * brut : tout le HTML est échappé et aucun lien n'est rendu cliquable.
 */
export function renderInvitation(a: {
  to: string;
  demoTitle: string;
  workspace: string;
  inviter: string | null;
  message: string | null;
  url: string;
  ttlSeconds: number;
  lang: 'fr' | 'en';
}): AccessMail {
  const T = INVITE_TEXTS[a.lang];
  const ws = oneLine(a.workspace, 60) || 'TutoClick';
  const demo = oneLine(a.demoTitle) || (a.lang === 'en' ? 'Demo' : 'Démo');
  const name = oneLine(a.inviter ?? '', 80);
  const named = !!name;
  const who = name || ws;
  const msg = cleanMessage(a.message);
  const subject = T.subject(who, demo);
  const intro = T.intro(who, ws, named);
  const valid = T.valid(a.ttlSeconds);
  const foot = T.foot(who, ws, named);
  const raw = T.raw(a.url);
  // Le message garde ses retours à la ligne ; une adresse web y reste du texte (pas de lien)
  const msgHtml = msg
    ? esc(msg)
        .split('\n')
        .map((l) => l.replace(/(https?):\/\//gi, '$1:&#8203;//').replace(/\./g, '.&#8203;'))
        .join('<br>')
    : '';
  const block = msg
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;"><tr>
      <td class="em-quote" style="border-left:3px solid #CBD3DD;background-color:#F6F8FA;border-radius:0 8px 8px 0;padding:12px 16px;">
        <p class="em-muted" style="margin:0 0 4px;${FONT}font-size:12px;line-height:16px;color:#4F5966;">${esc(T.label(who, named))}</p>
        <p class="em-text" style="margin:0;${FONT}font-size:15px;line-height:22px;color:#080808;">${msgHtml}</p>
      </td></tr></table>`
    : '';
  const html = `<!DOCTYPE html>
<html lang="${a.lang === 'en' ? 'en-GB' : 'fr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${esc(subject)}</title>
<style>
  body { margin: 0; padding: 0; width: 100% !important; }
  table { border-collapse: collapse; }
  @media (max-width: 620px) { .em-wrap { width: 100% !important; } .em-pad { padding-left: 24px !important; padding-right: 24px !important; } }
  @media (prefers-color-scheme: dark) {
    .em-bg { background-color: #0B0D10 !important; } .em-card { background-color: #15191F !important; border-color: #272E37 !important; }
    .em-text { color: #F3F5F8 !important; } .em-muted { color: #A9B3BF !important; }
    .em-quote { background-color: #1C2128 !important; border-left-color: #3A424D !important; }
  }
  [data-ogsc] .em-text { color: #F3F5F8 !important; }
  [data-ogsc] .em-muted { color: #A9B3BF !important; }
  [data-ogsb] .em-bg { background-color: #0B0D10 !important; }
  [data-ogsb] .em-card { background-color: #15191F !important; }
  [data-ogsb] .em-quote { background-color: #1C2128 !important; }
</style></head>
<body class="em-bg" style="margin:0;padding:0;background-color:#EEF2F6;">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${esc(intro)}</div>
<table role="presentation" class="em-bg" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#EEF2F6;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" class="em-wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;">
  <tr><td class="em-card em-pad" style="background-color:#FFFFFF;border:1px solid #E2E8EF;border-radius:16px;padding:32px 40px;">
    <img src="${LOGO}" width="400" height="129" alt="TutoClick" style="display:block;width:400px;max-width:100%;height:auto;margin:0 0 24px;${FONT}font-size:20px;font-weight:bold;color:#A3195B;">
    <h1 class="em-text" style="margin:0 0 16px;${FONT}font-size:24px;line-height:32px;font-weight:700;color:#080808;">${esc(subject)}</h1>
    <p class="em-text" style="margin:0 0 24px;${FONT}font-size:16px;line-height:24px;color:#080808;">${esc(intro)}</p>
    ${block}
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;">
      <tr><td align="center" bgcolor="#A3195B" style="border-radius:999px;background-color:#A3195B;">
        <a href="${esc(a.url)}" style="display:inline-block;padding:14px 28px;${FONT}font-size:16px;line-height:20px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:999px;background-color:#A3195B;">${esc(T.cta)}</a>
      </td></tr>
    </table>
    <p class="em-muted" style="margin:0 0 16px;${FONT}font-size:13px;line-height:20px;color:#4F5966;word-break:break-all;">${esc(raw)}</p>
    <p class="em-muted" style="margin:0;${FONT}font-size:14px;line-height:20px;color:#4F5966;">${esc(valid)}</p>
  </td></tr>
  <tr><td class="em-pad" style="padding:24px 40px 0;">
    <p class="em-muted" style="margin:0;${FONT}font-size:12px;line-height:18px;color:#4F5966;">${esc(foot)}</p>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
  const text = [
    subject,
    '',
    intro,
    // Même règle en texte brut : ni adresse web ni domaine reconnu comme lien
    ...(msg
      ? ['', T.label(who, named), msg.replace(/(https?):\/\//gi, '$1:\u200b//').replace(/\./g, '.\u200b')]
      : []),
    '',
    `${T.cta} : ${a.url}`,
    '',
    valid,
    '',
    foot,
  ].join('\n');
  return { to: a.to, senderName: `${who} via TutoClick`, subject, html, text };
}

/** Appel de l'API transactionnelle de Brevo. Ni la clé, ni le lien, ni la réponse ne sont journalisés. */
export function sendAccessMail(
  mail: AccessMail,
  key: string,
  from: string,
  fetcher: typeof fetch = fetch,
  url = BREVO_URL,
): Promise<boolean> {
  return sendMail(mail, key, from, fetcher, url);
}
