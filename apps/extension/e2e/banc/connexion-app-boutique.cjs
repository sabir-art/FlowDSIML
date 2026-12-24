/**
 * Banc : « Se connecter avec TutoClick » avec la construction de la BOUTIQUE (sans crochet de test), bouton
 * activé (WXT_APP_CONNECT=1), contre le faux serveur. Rien de réel : la page de l'app est jouée par le banc, à
 * l'adresse que l'extension ouvre, et le code de connexion est fictif.
 *
 * Construction : WXT_APP_CONNECT=1 WXT_SUPABASE_URL=http://localhost:54400 WXT_SUPABASE_ANON_KEY=anon
 *                WXT_APP_URL=http://localhost:54400 pnpm build     (surtout pas WXT_E2E ni WXT_DEBUGGER)
 * Usage : node e2e/banc/connexion-app-boutique.cjs   (faux Supabase lancé). Hors CI : la CI joue le même
 * parcours sur la construction de test (e2e/connexion-app.e2e.cjs) ; ce banc sert avant de construire un paquet.
 *
 *  0. C'est bien la construction de la boutique : ni `debugger`, ni crochet de test, ni message technique écrit
 *     dans la console, canal ouvert à la seule app.
 *  1. Le bouton est là. Un clic ouvre la page de l'app avec un nonce et l'identifiant de l'extension ; le popup
 *     attend. La page de l'app contrôle la demande, la personne clique « Autoriser », l'extension échange le code
 *     contre SA session (une seule fois) et le popup passe seul au choix du mode.
 *  2. Aucun jeton dans l'adresse de la page, ni dans son stockage, ni dans ce que l'extension lui répond.
 *  3. « Autoriser » cliqué une seconde fois : refusé, aucun second échange.
 *  4. « Annuler » dans le popup : la page de l'app encore ouverte ne peut plus rien autoriser.
 *  5. Une page d'une autre origine n'a pas de canal vers l'extension.
 *  6. « Se déconnecter » ferme la session partout, une seule fois.
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const APP = 'http://localhost:54400';
// Code fictif, de la forme attendue (lettres, chiffres, tirets), composé ici pour ne ressembler à aucun secret
const CODE = ['code', 'fictif', 'banc', 'boutique', '0123456789'].join('-');
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');

/**
 * La page de l'app, jouée par le banc à l'adresse que l'extension ouvre. Elle fait ce que fait la vraie :
 * lire le nonce et l'identifiant dans l'adresse, contrôler la demande, puis, au clic sur « Autoriser »,
 * remettre le code à l'extension. Elle note ce que l'extension lui répond.
 */
const PAGE_APP = (
  code,
) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>TutoClick</title></head>
<body style="font-family:sans-serif;padding:24px"><h1>Autoriser l’extension TutoClick ?</h1>
<p id="etat">Contrôle…</p><button id="autoriser" disabled>Autoriser</button>
<script>
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const nonce = q.get('n'), id = q.get('ext');
  window.__reponses = [];
  const envoyer = (m) => new Promise((res) => {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) return res('pas de canal');
    chrome.runtime.sendMessage(id, m, (r) => res(chrome.runtime.lastError ? 'sans réponse' : r));
  });
  envoyer({ type: 'fd:connect-check', v: 1, nonce }).then((r) => {
    window.__reponses.push(r);
    document.getElementById('etat').textContent = r && r.ok ? 'Demande valable' : 'Demande refusée';
    document.getElementById('autoriser').disabled = false;
  });
  document.getElementById('autoriser').addEventListener('click', async () => {
    const r = await envoyer({ type: 'fd:connect', v: 1, nonce, code: ${JSON.stringify(code)} });
    window.__reponses.push(r);
    document.getElementById('etat').textContent = r && r.ok ? 'Extension connectée' : 'Refusé';
  });
</script></body></html>`;

(async () => {
  // ===== 0. La construction =====
  const manifest = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
  const fond = fs.readFileSync(path.join(ext, 'background.js'), 'utf8');
  const perms = [...(manifest.permissions ?? []), ...(manifest.optional_permissions ?? [])];
  ok(
    !perms.includes('debugger') && !fond.includes('fd.e2e.') && !fond.includes('fd-e2e-faux-flux'),
    `construction de la boutique : ni « debugger », ni crochet de test (version ${manifest.version})`,
  );
  // Lot 23 : rien de technique dans la console d'une construction de la boutique
  const construits = [];
  const lire = (d) => {
    for (const n of fs.readdirSync(d)) {
      const p = path.join(d, n);
      if (fs.statSync(p).isDirectory()) lire(p);
      else if (/\.js$/.test(n)) construits.push(fs.readFileSync(p, 'utf8'));
    }
  };
  lire(ext);
  ok(
    construits.length > 5 && !construits.some((t) => t.includes('erreur technique')),
    `aucun message technique écrit dans la console (${construits.length} fichiers construits lus)`,
  );
  ok(
    JSON.stringify(manifest.externally_connectable?.matches) === JSON.stringify([`${APP}/*`]),
    `le canal n’est ouvert qu’à l’app (${JSON.stringify(manifest.externally_connectable?.matches)})`,
  );

  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 360, height: 600 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const journal = async () => (await fetch(`${APP}/__log`)).json();
  const debut = (await journal()).length;
  // Seules les vraies demandes comptent (le navigateur envoie d'abord une demande de contrôle, OPTIONS)
  const appels = async (chemin) =>
    (await journal()).slice(debut).filter((l) => l.m === 'POST' && l.u.startsWith(chemin));

  const popup = await ctx.newPage();
  // « ?connect=0 » masque le bouton dans une construction de test : ici il ne doit rien faire
  await popup.goto(`chrome-extension://${extId}/popup.html?connect=0`);
  await popup.waitForSelector('#login:not([hidden])');
  ok(
    (await popup.locator('#connect-app').isVisible()) &&
      (await popup.locator('#connect-app').innerText()).trim() === 'Se connecter avec TutoClick',
    'le bouton « Se connecter avec TutoClick » est là, et le réglage de test « ?connect=0 » est sans effet',
  );
  const ouvrir = async () => {
    const ouvert = ctx.waitForEvent('page');
    await popup.click('#connect-app');
    const onglet = await ouvert;
    // Le faux serveur rend une page vide à cette adresse : le banc y pose la page de l'app. L'adresse (donc
    // l'origine, le nonce et l'identifiant) reste celle que l'extension a ouverte.
    await onglet.waitForLoadState('domcontentloaded');
    await onglet.setContent(PAGE_APP(CODE));
    await onglet.waitForSelector('#autoriser:not([disabled])', { timeout: 15000 });
    return onglet;
  };
  const reponses = (p) => p.evaluate(() => window.__reponses);

  // ===== 4. « Annuler » : la page de l'app restée ouverte ne peut plus rien autoriser =====
  const annulee = await ouvrir();
  await popup.bringToFront();
  await popup.waitForSelector('#connect-wait:not([hidden])');
  await popup.click('#connect-cancel');
  await popup.waitForSelector('#login:not([hidden])');
  await annulee.click('#autoriser');
  await annulee.waitForFunction(() => window.__reponses.length >= 2);
  const refusAnnule = (await reponses(annulee))[1];
  ok(
    refusAnnule?.ok === false &&
      refusAnnule.error === 'no-request' &&
      (await appels('/auth/v1/verify')).length === 0,
    `« Annuler » dans le popup : « Autoriser » est ensuite refusé, sans échange (${JSON.stringify(refusAnnule)})`,
  );
  await annulee.close();

  // ===== 1. Le parcours =====
  const app = await ouvrir();
  const adresse = app.url();
  ok(
    new RegExp(`^${APP}/#/extension/connexion\\?n=[0-9a-f]{32}&ext=${extId}$`).test(adresse),
    `la page de l’app s’ouvre avec un nonce de 128 bits et l’identifiant de l’extension (${adresse.replace(/n=[0-9a-f]+/, 'n=…')})`,
  );
  await popup.bringToFront();
  await popup.waitForSelector('#connect-wait:not([hidden])');
  const attente = (await popup.locator('#connect-wait').innerText()).replace(/\s+/g, ' ').trim();
  const controle = (await reponses(app))[0];
  ok(
    attente === 'Autorisez la connexion dans l’onglet TutoClick qui vient de s’ouvrir. Annuler' &&
      controle?.ok === true,
    `le popup attend, la page de l’app a contrôlé la demande (${JSON.stringify(controle)})`,
  );
  await app.click('#autoriser');
  await app.waitForFunction(() => window.__reponses.length >= 2);
  const accord = (await reponses(app))[1];
  const echanges = await appels('/auth/v1/verify');
  const corps = JSON.parse(echanges[0]?.body ?? '{}');
  ok(
    accord?.ok === true && echanges.length === 1 && corps.token_hash === CODE && corps.type === 'magiclink',
    `« Autoriser » : l’extension échange le code contre sa propre session, une seule fois (${echanges.length} échange, réponse ${JSON.stringify(accord)})`,
  );
  const passe = await popup
    .waitForSelector('#setup:not([hidden])', { timeout: 15000 })
    .then(() => true)
    .catch(() => false);
  ok(passe && (await popup.locator('#connect-wait').isHidden()), 'le popup passe seul au choix du mode');
  const session = await popup.evaluate(async () => {
    const l = await chrome.storage.local.get(null);
    const s = await chrome.storage.session.get(null);
    return { session: Object.keys(l).some((k) => /^sb-.*-auth-token$/.test(k)), demande: 'fd.connect' in s };
  });
  ok(
    session.session && !session.demande,
    'la session est rangée dans l’extension, la demande est effacée (usage unique)',
  );

  // ===== 2. Aucun jeton du côté de la page =====
  const cote = await app.evaluate(() => ({
    adresse: location.href,
    local: JSON.stringify(Object.entries(localStorage)),
    session: JSON.stringify(Object.entries(sessionStorage)),
    reponses: JSON.stringify(window.__reponses),
    cookies: document.cookie,
  }));
  const jeton = /access_token|refresh_token|"tok"|"ref"|bearer/i;
  ok(
    !jeton.test(cote.adresse) &&
      !jeton.test(cote.local) &&
      !jeton.test(cote.session) &&
      !jeton.test(cote.reponses) &&
      !jeton.test(cote.cookies),
    `aucun jeton dans l’adresse de la page, son stockage, ni ce que l’extension lui répond (${cote.reponses})`,
  );

  // ===== 3. Rejeu =====
  await app.click('#autoriser');
  await app.waitForFunction(() => window.__reponses.length >= 3);
  const rejeu = (await reponses(app))[2];
  ok(
    rejeu?.ok === false && rejeu.error === 'no-request' && (await appels('/auth/v1/verify')).length === 1,
    `« Autoriser » une seconde fois : refusé, aucun second échange (${JSON.stringify(rejeu)})`,
  );

  // ===== 5. Autre origine =====
  const ailleurs = await ctx.newPage();
  await ailleurs.goto('http://127.0.0.1:54400/page');
  const canal = await ailleurs.evaluate(
    (id) =>
      new Promise((res) => {
        if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return res('pas de canal');
        chrome.runtime.sendMessage(id, { type: 'fd:connect-check', v: 1, nonce: 'a'.repeat(32) }, (r) =>
          res(chrome.runtime.lastError ? 'sans réponse' : r),
        );
      }),
    extId,
  );
  ok(
    canal === 'pas de canal',
    `une page d’une autre origine n’a pas de canal vers l’extension (${JSON.stringify(canal)})`,
  );

  // ===== 6. Déconnexion globale =====
  await popup.bringToFront();
  await popup.click('#more');
  await popup.click('#logout');
  await popup.waitForSelector('#login:not([hidden])');
  const sorties = await appels('/auth/v1/logout');
  ok(
    sorties.length === 1 && !/scope=local/.test(sorties[0].u) && (await popup.locator('#error').isHidden()),
    `« Se déconnecter » ferme la session partout, une seule fois, sans bandeau (${sorties.map((l) => l.u).join(', ')})`,
  );
  await ctx.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
