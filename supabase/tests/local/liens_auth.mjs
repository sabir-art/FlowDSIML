#!/usr/bin/env node
/**
 * « Se connecter avec TutoClick » (docs/tech/extension-connexion-app.md) : effet réel, sur un vrai GoTrue LOCAL, d'un
 * code créé par extension-connect sur les liens d'Auth en attente de la même personne, et inversement. Vérifie aussi
 * l'usage unique et l'indépendance des deux sessions. Adresses fictives, faux serveur d'e-mail dans ce script.
 * Contrôle surtout la vraie fonction extension_connect_reserve sur la vraie table d'Auth : un lien en attente fait
 * refuser le code, donc n'est jamais annulé.
 * Refuse toute adresse qui n'est pas locale. Lancé par liens_auth.sh, qui prépare la base et GoTrue ; PSQL est la
 * commande psql de cette base (mots séparés par des espaces).
 */
import { createHash, createHmac } from 'node:crypto';
import { createServer } from 'node:net';
import { execFileSync } from 'node:child_process';

const URL_ = process.env.AUTH_URL ?? 'http://127.0.0.1:9998';
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(URL_)) throw new Error('banc local seulement');
const SECRET = process.env.AUTH_JWT_SECRET;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const head = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role: 'service_role', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}`;
const SERVICE = `${head}.${createHmac('sha256', SECRET).update(head).digest('base64url')}`;

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
async function call(path, body, jwt, method = 'POST') {
  const r = await fetch(`${URL_}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(jwt ? { authorization: `Bearer ${jwt}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : null };
}

// ===== Faux serveur d'e-mail : garde le dernier message reçu =====
let mail = '';
const smtp = createServer((s) => {
  let data = false;
  let buf = '';
  s.write('220 banc\r\n');
  s.on('error', () => {});
  s.on('data', (d) => {
    buf += d;
    if (data) {
      const end = buf.indexOf('\r\n.\r\n');
      if (end < 0) return;
      mail = buf.slice(0, end).replace(/=\r\n/g, '').replace(/=3D/g, '=');
      buf = buf.slice(end + 5);
      data = false;
      s.write('250 ok\r\n');
    }
    let i;
    while (!data && (i = buf.indexOf('\r\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 2);
      if (/^DATA/i.test(line)) {
        data = true;
        s.write('354 go\r\n');
      } else if (/^QUIT/i.test(line)) s.end('221 bye\r\n');
      else s.write('250 ok\r\n');
    }
  });
});
await new Promise((r) => smtp.listen(Number(process.env.SMTP_PORT ?? 2525), '127.0.0.1', r));
const mailed = async (send) => {
  mail = '';
  const r = await send();
  if (r.status >= 300) throw new Error(`envoi refusé (${r.status}) ${JSON.stringify(r.body)}`);
  for (let i = 0; i < 50 && !mail; i++) await new Promise((f) => setTimeout(f, 100));
  const m = /[?&](?:amp;)?token=([^&\s"]+)&(?:amp;)?type=(\w+)/.exec(mail);
  if (!m) throw new Error('lien absent de l’e-mail');
  return { token: m[1], type: m[2] };
};

let n = 0;
const PASS = 'mot-de-passe-fictif-1';
/** Personne confirmée et connectée à l'app. */
async function person() {
  const email = `banc-${Date.now()}-${++n}@acme.example`;
  const u = await call('/admin/users', { email, password: PASS, email_confirm: true }, SERVICE);
  const s = await call('/token?grant_type=password', { email, password: PASS });
  return { email, id: u.body.id, session: s.body };
}
const [psql, ...psqlArgs] = process.env.PSQL.split(' ');
/** Appel au rôle de service, comme la fonction Edge. */
const sql = (q) =>
  execFileSync(psql, [...psqlArgs, '-qtAX', '-v', 'ON_ERROR_STOP=1', '-c', `set role service_role; ${q}`], {
    encoding: 'utf8',
  }).trim();
const reserve = (p) => sql(`select public.extension_connect_reserve('${p.id}', 3600)`);
const digest = (s) => createHash('sha256').update(s).digest('hex');
const link = async (type, email) => {
  const r = await call('/admin/generate_link', { type, email }, SERVICE);
  return { token: r.body.hashed_token, type: r.body.verification_type };
};
/** Exactement ce que fait extension-connect. */
const code = (email) => link('magiclink', email);
const open = async (l) => (await call('/verify', { type: l.type, token_hash: l.token })).body;
// Changement d'adresse : Auth demande deux confirmations, la première répond sans session. Un refus n'est jamais 2xx.
const works = async (l) => (await call('/verify', { type: l.type, token_hash: l.token })).status < 300;
const alive = async (s) => (await call('/user', null, s.access_token, 'GET')).status === 200;

// ===== Code : usage unique, sessions indépendantes =====
{
  const p = await person();
  const c = await code(p.email);
  const ext = await open(c);
  ok(!!ext?.access_token && ext.user.id === p.id, 'le code ouvre une session de la même personne');
  ok(!(await works(c)), 'le code ne sert qu’une fois');
  const sid = (s) => JSON.parse(Buffer.from(s.access_token.split('.')[1], 'base64url')).session_id;
  ok(sid(ext) !== sid(p.session), 'deux sessions distinctes');
  await call('/logout?scope=local', null, ext.access_token);
  ok((await alive(p.session)) && !(await alive(ext)), 'déconnexion « local » : seule l’extension est fermée');
  const c2 = await open(await code(p.email));
  await call('/logout?scope=global', null, p.session.access_token);
  ok(
    !(await alive(c2)),
    'constat : déconnexion « global » (défaut de supabase-js) : l’extension est fermée aussi',
  );
}

// ===== Notre fonction, dans l'ordre d'extension-connect =====
{
  const p = await person();
  ok(reserve(p) === 'ok', 'aucun lien en attente : la place est prise');
  const c = await code(p.email);
  ok(
    sql(`select public.extension_connect_issued('${p.id}', '${digest(c.token)}')`) === 't',
    'empreinte du code gardée',
  );
  ok(reserve(p) === 'ok', 'notre code jamais utilisé n’est pas pris pour un lien reçu');
  const c2 = await code(p.email);
  sql(`select public.extension_connect_issued('${p.id}', '${digest(c2.token)}')`);
  ok(await works(c2), 'le second code marche');
  ok(reserve(p) === 'ok', 'code utilisé : une nouvelle demande est possible');
}

// ===== Liens en attente =====
const KINDS = {
  'lien de connexion ou d’accès à une démo (signInWithOtp)': (p) =>
    mailed(() => call('/otp', { email: p.email, create_user: false })),
  'lien d’accès à une démo (generateLink, e-mail de l’espace)': (p) => link('magiclink', p.email),
  'mot de passe oublié': (p) => mailed(() => call('/recover', { email: p.email })),
  'changement d’adresse': (p) =>
    mailed(() => call('/user', { email: `neuf-${p.email}` }, p.session.access_token, 'PUT')),
};
const found = [];
for (const [name, make] of Object.entries(KINDS)) {
  const fresh = await person();
  ok(await works(await make(fresh)), `témoin : sans code, ce lien marche (${name})`);
  const r = await person();
  const lr = await make(r);
  ok(reserve(r) === 'pending', `en attente : le code est refusé (${name})`);
  ok(await works(lr), `et le lien marche encore (${name})`);
  const a = await person();
  const la = await make(a);
  await code(a.email);
  const created = await works(la);
  const b = await person();
  const lb = await make(b);
  await works(await code(b.email));
  const used = await works(lb);
  const c = await person();
  const cc = await code(c.email);
  await make(c);
  const mine = await works(cc);
  found.push({ name, created, used, mine });
  console.log(
    `constat sans ce refus - ${name} : après création du code ${created ? 'VALABLE' : 'ANNULÉ'} ; après usage du code ` +
      `${used ? 'VALABLE' : 'ANNULÉ'} ; code encore valable si ce lien est demandé ensuite : ${mine ? 'oui' : 'non'}`,
  );
}
if (process.env.JSON) console.log(JSON.stringify(found));
smtp.close();
smtp.unref();
