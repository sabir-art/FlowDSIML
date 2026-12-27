/**
 * Lot 17 : cadres (iframes) du même site dans la copie HTML. Le nettoyage commun retire tout cadre : un
 * éditeur de texte, un graphique ou un formulaire qui vivent dans un cadre laissaient un trou dans la copie
 * (TinyMCE, ECharts, jQuery UI, W3Schools aux lots 15 et 16).
 *  1. Le cadre du même site est remplacé par un bloc de sa taille, avec son contenu.
 *  2. Ses styles s'appliquent, limités à lui : ils priment sur ceux de la page et ne débordent pas sur elle ;
 *     ceux de la page ne débordent pas dans le cadre.
 *  3. Une règle conditionnée à la largeur vaut pour la largeur du CADRE, pas celle de la page.
 *  4. Son contenu passe par les mêmes protections : donnée personnelle remplacée, image rangée dans la copie,
 *     case cochée gardée, aucun script.
 *  5. Un cadre écrit par un script (sans adresse) est recopié aussi.
 *  6. Un cadre d'un AUTRE site n'est pas recopié (comme avant), y compris s'il est niché dans le cadre du
 *     même site : il reste annoncé parmi les contenus retirés.
 * Le test sert son site (port libre choisi au lancement) et un autre site pour le cadre étranger (port libre choisi au lancement).
 * Usage : voir capture.e2e.cjs (build WXT_E2E=1).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const WS = '11111111-1111-1111-1111-111111111111';
// Port libre choisi au lancement (un port fixe peut être déjà pris sur la machine de la CI)
let SITE = '';
// Port libre choisi au lancement (un port fixe peut être déjà pris sur la machine de la CI)
let AUTRE = '';
// Pages écrites à la demande : l'adresse de l'autre site n'est connue qu'après son lancement
const PAGE = () => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fiche client</title>
<style>body{font-family:sans-serif;padding:24px} h2{color:rgb(200, 0, 0)} #hors{color:rgb(10, 10, 10)}
/* Règles fortes de la page (deux identifiants) et propriété que le cadre ne fixe pas */
#zone #interieur h2{font-size:11px;font-weight:400} p{letter-spacing:5px}</style></head>
<body><h1>Fiche client</h1><h2 id="hors">Titre de la page</h2>
<div id="zone"><div id="interieur"><iframe id="editeur" src="/sous/cadre.html" style="width:420px;height:220px;border:1px solid #99c;display:block"></iframe></div></div>
<iframe id="ecrit" style="width:300px;height:90px;border:0;display:block"></iframe>
<iframe id="autre" src="${AUTRE}/ailleurs" style="width:300px;height:90px;display:block"></iframe>
<script>
  const d = document.getElementById('ecrit').contentDocument;
  d.open(); d.write('<p id="parscript">Formulaire écrit par script</p>'); d.close();
</script></body></html>`;
const CADRE =
  () => `<!doctype html><html lang="fr" class="theme"><head><meta charset="utf-8"><title>Éditeur</title>
<link rel="stylesheet" href="cadre.css">
<style>.etroit,.large{display:none} @media (max-width:500px){.etroit{display:block}} @media (min-width:900px){.large{display:block}}</style></head>
<body class="mce"><h2 id="dedans">Texte de l’éditeur</h2>
<p class="note">Contact : camille.martin@exemple.example</p>
<p><img id="logo" src="img/logo.svg" width="40" height="40" alt="Logo"> <input type="checkbox" id="case"> Relire</p>
<iframe id="niche" src="${AUTRE}/niche" title="Vidéo du partenaire" width="200" height="40"></iframe>
<p class="etroit" id="etroit">Vue étroite</p><p class="large" id="large">Vue large</p>
<script>document.getElementById('case').checked = true; window.scriptDuCadre = 'ne-doit-pas-etre-copie';</script>
</body></html>`;
const FICHIERS = {
  '/sous/cadre.html': ['text/html', CADRE],
  '/sous/cadre.css': [
    'text/css',
    'body{margin:0;background:rgb(240, 240, 255)} h2{color:rgb(0, 120, 0)} html.theme body.mce{font-family:monospace}',
  ],
  '/sous/img/logo.svg': [
    'image/svg+xml',
    '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><title>LOGO-DU-CADRE</title><rect width="40" height="40" fill="#a3195b"/></svg>',
  ],
};
const site = require('http').createServer((req, res) => {
  const f = FICHIERS[req.url.split('?')[0]];
  res.writeHead(200, { 'content-type': f ? f[0] : 'text/html' });
  res.end(f ? (typeof f[1] === 'function' ? f[1]() : f[1]) : PAGE());
});
const autre = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    req.url.startsWith('/niche')
      ? '<!doctype html><html><body><p id="niche-texte">Contenu niché d’un autre site</p></body></html>'
      : '<!doctype html><html><body><button id="ailleurs">Bouton d’un autre site</button></body></html>',
  );
});

(async () => {
  await new Promise((r) => site.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
  await new Promise((r) => autre.listen(0, r));
  AUTRE = `http://localhost:${autre.address().port}`;
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.goto(`${SITE}/fiche`);
  await page.frameLocator('#editeur').locator('#dedans').waitFor();
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, SITE);
  await popup.evaluate(
    async (a) => {
      await chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true });
      return chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Fiche client',
        tabId: a.tabId,
        mode: 'html',
      });
    },
    { WS, tabId },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const fin = Date.now() + 15000;
  while (Date.now() < fin && ((await status()).steps ?? 0) < 1) await new Promise((r) => setTimeout(r, 200));
  ok((await status()).steps >= 1, 'la page est copiée');
  await page.waitForTimeout(1500);
  // Taille du cadre sur le site (bordure comprise) : le bloc de la copie doit la reprendre
  const surSite = await page.locator('#editeur').boundingBox();
  // Styles du titre et du paragraphe dans le vrai cadre : la copie doit donner les mêmes
  const dansLeCadre = await page
    .frameLocator('#editeur')
    .locator('body')
    .evaluate(() => {
      const t = getComputedStyle(document.getElementById('dedans'));
      return {
        taille: t.fontSize,
        graisse: t.fontWeight,
        espacement: getComputedStyle(document.querySelector('.note')).letterSpacing,
      };
    });
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 20000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send', { timeout: 15000 });
  const pages = await review.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('fd-html', 1);
        r.onsuccess = () => {
          const g = r.result.transaction('pages').objectStore('pages').getAll();
          g.onsuccess = () =>
            res(
              g.result
                .sort((a, b) => a.order - b.order)
                .map((p) => ({ html: p.html, retires: p.removed ?? [] })),
            );
        };
      }),
  );
  const copie = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-copie-')), 'copie.html');
  fs.writeFileSync(copie, pages[0]?.html ?? '');
  const relu = await ctx.newPage();
  await relu.route('**/*', (r) => (r.request().url().startsWith('file:') ? r.continue() : r.abort()));
  await relu.goto(`file://${copie}`);
  const vu = await relu.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const st = (s) => (q(s) ? getComputedStyle(q(s)) : null);
    const bloc = document.querySelector('[data-fd-frame]');
    const r = bloc?.getBoundingClientRect();
    return {
      cadres: document.querySelectorAll('iframe').length,
      blocs: document.querySelectorAll('[data-fd-frame]').length,
      taille: r ? [Math.round(r.width), Math.round(r.height)] : null,
      titre: q('#dedans')?.textContent ?? '',
      couleurTitre: st('#dedans')?.color,
      couleurHors: st('#hors')?.color,
      fond: st('[data-fd-fb]')?.backgroundColor,
      fondBloc: st('[data-fd-frame]')?.backgroundColor,
      police: st('#dedans')?.fontFamily,
      tailleTitre: st('#dedans')?.fontSize,
      graisseTitre: st('#dedans')?.fontWeight,
      espacement: st('.note')?.letterSpacing,
      etroit: st('#etroit')?.display,
      large: st('#large')?.display,
      logo: (q('#logo')?.getAttribute('src') ?? '').slice(0, 30),
      caseCochee: !!q('#case')?.hasAttribute('checked'),
      parScript: q('#parscript')?.textContent ?? '',
      scripts: document.querySelectorAll('script').length,
    };
  });
  const html = pages[0]?.html ?? '';
  // Cadres d'un autre site annoncés à l'écran de vérification (contenus retirés), avec leur titre
  const annonces = (pages[0]?.retires ?? []).filter((r) => r.reason === 'frameThirdParty');
  const logo =
    (/id="logo"[^>]*src="(data:[^"]+)"|src="(data:[^"]+)"[^>]*id="logo"/.exec(html) ?? [])
      .slice(1)
      .find(Boolean) ?? '';
  const logoTexte = /;base64,/.test(logo)
    ? Buffer.from(logo.slice(logo.indexOf(',') + 1), 'base64').toString()
    : decodeURIComponent(logo);
  await ctx.close();
  ok(
    vu.blocs === 2 &&
      vu.titre === 'Texte de l’éditeur' &&
      vu.taille?.[0] === Math.round(surSite.width) &&
      vu.taille?.[1] === Math.round(surSite.height),
    `le cadre du même site est remplacé par un bloc de sa taille, avec son contenu (${JSON.stringify({ blocs: vu.blocs, taille: vu.taille, surLeSite: [surSite.width, surSite.height], titre: vu.titre })})`,
  );
  ok(
    vu.couleurTitre === 'rgb(0, 120, 0)' &&
      vu.fond === 'rgb(240, 240, 255)' &&
      vu.fondBloc === 'rgb(240, 240, 255)' &&
      /monospace/.test(vu.police ?? ''),
    `les styles du cadre s’appliquent et priment sur ceux de la page (titre ${vu.couleurTitre}, fond ${vu.fond}, police ${vu.police})`,
  );
  ok(
    vu.tailleTitre === dansLeCadre.taille &&
      vu.graisseTitre === dansLeCadre.graisse &&
      vu.espacement === dansLeCadre.espacement &&
      vu.tailleTitre !== '11px' &&
      vu.espacement !== '5px',
    `les styles de la page ne débordent pas dans le cadre, même forts : mêmes valeurs que dans le vrai cadre (titre ${vu.tailleTitre} ${vu.graisseTitre}, espacement ${vu.espacement} ; cadre : ${JSON.stringify(dansLeCadre)})`,
  );
  ok(
    vu.couleurHors === 'rgb(10, 10, 10)',
    `les styles du cadre ne débordent pas sur la page (titre de la page ${vu.couleurHors})`,
  );
  ok(
    vu.etroit === 'block' && vu.large === 'none',
    `une règle conditionnée à la largeur vaut pour la largeur du cadre (étroit ${vu.etroit}, large ${vu.large})`,
  );
  ok(
    !html.includes('camille.martin@exemple.example'),
    'la donnée personnelle du cadre est remplacée dans la copie',
  );
  ok(
    /LOGO-DU-CADRE/.test(logoTexte),
    `l’image du cadre est rangée dans la copie, lue à la bonne adresse (« ${vu.logo}… »)`,
  );
  ok(vu.caseCochee, 'la case cochée par le script du cadre reste cochée');
  ok(
    vu.scripts === 0 && !html.includes('ne-doit-pas-etre-copie'),
    `aucun script du cadre n’est copié (${vu.scripts})`,
  );
  ok(
    vu.parScript === 'Formulaire écrit par script',
    `un cadre écrit par un script est recopié aussi (« ${vu.parScript} »)`,
  );
  ok(
    !html.includes('Bouton d’un autre site') && vu.cadres === 0,
    'le cadre d’un autre site n’est pas recopié',
  );
  ok(
    !html.includes('Contenu niché d’un autre site') &&
      annonces.some((r) => /Vidéo du partenaire/.test(r.name ?? r.label ?? r.title ?? JSON.stringify(r))),
    `un cadre d’un autre site niché DANS le cadre du même site n’est pas recopié, et il est annoncé comme avant (${annonces.length} cadres d’un autre site annoncés : ${JSON.stringify(annonces).slice(0, 220)})`,
  );
  autre.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
