/**
 * 0.4.33 (spec ext-verification-une-capture, ajout du 28/12 au soir) : zones de la vérification des captures.
 *  1. Page immobile : deux adresses e-mail sur deux lignes qui se touchent font UNE zone, une seule ligne dans la
 *     liste avec les deux extraits ; rien n'est dit « agrandi » ; le téléphone (écrit en rouge) est masqué dans
 *     l'image envoyée.
 *  2. Page qui défile pendant la capture : la liste dit « Zone agrandie : la page bougeait pendant la capture. »,
 *     et « Elle couvre l’élément cliqué : réduisez-la si besoin. » pour la zone qui passe sur le bouton cliqué.
 *     Aucun bouton ne devine la place de la donnée : l'auteur réduit la zone à la main, par les coins ou par
 *     Maj + flèches (4 points, 16 avec Alt). La mention devient « Zone réduite à la main… », et « Rétablir la zone
 *     agrandie » apparaît alors seulement ; il rend la taille d'origine.
 *  3. L'image envoyée suit la zone réduite : réduite à presque rien, elle laisse voir le rouge.
 * Le test sert lui-même son site. Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
// L'image attend que l'affichage soit posé : prise juste après un changement de taille de la fenêtre, elle montrait
// l'en-tête une seconde fois à la place de la barre du bas (défaut de prise de vue, pas de l'écran)
const SHOT = async (p, nom) => {
  if (!process.env.SHOTS_DIR) return;
  await p.waitForTimeout(600);
  await p.screenshot({
    path: `${process.env.SHOTS_DIR}/${nom}-${process.env.THEME === 'dark' ? 'sombre' : 'clair'}.png`,
  });
};
let SITE = '';
const ext = path.resolve(__dirname, '../.output/chrome-mv3');
const PAGE = (bouge) =>
  '<html lang="fr"><head><meta charset="utf-8"><title>Annuaire</title></head>' +
  '<body style="font-family:sans-serif;padding:24px;margin:0"><h1>Annuaire</h1>' +
  '<p><button id="a" style="font-size:18px;padding:10px;width:320px">Trier</button></p>' +
  '<p>Tél. <span style="color:#f00">06 12 34 56 78</span></p>' +
  // Deux adresses sur deux lignes serrées : leurs boîtes se touchent
  '<p style="line-height:1;margin-top:140px">camille.martin@exemple.example<br>paul.durand@exemple.example</p>' +
  '<div style="height:1600px"></div>' +
  (bouge
    ? `<script>addEventListener('pointerdown', () => { let n = 0; const f = () => { scrollBy(0, 6); if (n++ < 12) requestAnimationFrame(f); }; requestAnimationFrame(f); }, true);</script>`
    : '') +
  '</body></html>';
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(PAGE(req.url.startsWith('/bouge')));
});
const until = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
};

/** Une capture d'un clic, jusqu'à l'écran de vérification. */
async function verifier(bouge) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    // Images pour la revue d'interface : SHOTS_DIR pour le dossier, THEME=dark pour le sombre
    colorScheme: process.env.THEME === 'dark' ? 'dark' : 'light',
    viewport: { width: 1280, height: 720 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.goto(`${SITE}/${bouge ? 'bouge' : 'fixe'}`);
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
    (a) =>
      chrome.runtime.sendMessage({ type: 'fd:start', workspaceId: a.WS, title: 'Catalogue', tabId: a.tabId }),
    { WS, tabId },
  );
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  await page.bringToFront();
  await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
  await page.waitForTimeout(800);
  const n = (await status()).steps;
  await page.mouse.click(60, 110, { delay: 80 });
  ok(
    await until(async () => (await status()).steps > n, 10000),
    `${bouge ? 'page qui défile' : 'page immobile'} : étape capturée`,
  );
  await page.waitForTimeout(600);
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.setViewportSize({ width: 1440, height: 900 });
  await review.waitForSelector('#state.is-done');
  await review.waitForSelector('#stage .rv-zone');
  const lire = () =>
    review.evaluate(() => {
      const texte = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
      const stage = document.getElementById('stage').getBoundingClientRect();
      return {
        lignes: [...document.querySelectorAll('#zones .rv-row')].map((r) => ({
          type: r.dataset.type,
          extrait: texte(r.querySelector('.rv-row__excerpt')),
          agrandie: texte(r.querySelector('.rv-row__grown')),
          masque: r.querySelector('[data-toggle]')?.getAttribute('aria-checked') === 'true',
          retablir: (r.querySelector('[data-restore]')?.getAttribute('aria-label') ?? '').replace(
            /\s+/g,
            ' ',
          ),
          decrit:
            !!r.querySelector('[data-toggle]')?.getAttribute('aria-describedby') &&
            r.querySelector('[data-toggle]').getAttribute('aria-describedby') ===
              r.querySelector('.rv-row__grown')?.id,
          deviner: [...r.querySelectorAll('button')].filter((b) => !b.matches('[data-toggle],[data-restore]'))
            .length,
        })),
        poignees: document.querySelectorAll('#stage [data-handle]').length,
        aide: texte(document.getElementById('add-hint')),
        zones: [...document.querySelectorAll('#stage .rv-zone')].map((z) => {
          const b = z.getBoundingClientRect();
          return {
            y: (b.top - stage.top) / stage.height,
            h: b.height / stage.height,
            dedans: b.top >= stage.top - 1 && b.bottom <= stage.bottom + 1,
          };
        }),
      };
    });
  const vu = await lire();
  await SHOT(review, bouge ? 'verif-zones-agrandies' : 'verif-zones-reunies');
  const etapes = {};
  if (bouge) {
    const tel = vu.lignes.findIndex((l) => l.type === 'phone');
    // Zone sélectionnée par sa ligne : les poignées apparaissent
    await review.locator('#zones .rv-row[data-type=phone] .rv-row__type').click();
    etapes.choisie = await lire();
    await SHOT(review, 'verif-zone-agrandie-selectionnee');
    // Clavier : Maj + flèche haut (4 points), puis Maj + Alt + flèche haut (16 points), le bas de la zone remonte
    await review.locator('#stage .rv-zone').nth(tel).focus();
    await review.keyboard.press('Shift+ArrowUp');
    etapes.quatre = await lire();
    await review.keyboard.press('Shift+Alt+ArrowUp');
    etapes.seize = await lire();
    await SHOT(review, 'verif-zone-reduite-a-la-main');
    etapes.hauteurAperçu = await review.evaluate(
      () => document.getElementById('stage').getBoundingClientRect().height,
    );
    await review.locator('#zones [data-restore]').click();
    etapes.retablie = await lire();
    // Souris : le coin bas droit ramené tout près du coin haut gauche, la zone ne couvre presque plus rien
    await review.locator('#zones .rv-row[data-type=phone] .rv-row__type').click();
    const nw = await review.locator('#stage [data-handle=nw]').boundingBox();
    const se = await review.locator('#stage [data-handle=se]').boundingBox();
    // Un simple appui sur une poignée, puis le glissé : ni l'un ni l'autre ne bascule le masque
    await review.mouse.click(nw.x + nw.width / 2, nw.y + nw.height / 2);
    etapes.appui = await lire();
    await review.mouse.move(se.x + se.width / 2, se.y + se.height / 2);
    await review.mouse.down();
    await review.mouse.move(nw.x + 40, nw.y + 30, { steps: 5 });
    await review.mouse.move(nw.x + 10, nw.y + 10, { steps: 5 });
    await review.mouse.up();
    await review.waitForTimeout(200);
    etapes.tiree = await lire();
  }
  // Envoi : combien de points rouges (le téléphone) restent lisibles dans l'image reçue par le serveur ?
  await fetch('http://localhost:54400/__image');
  await review.click('#send');
  let image = null;
  for (let i = 0; i < 60 && !image; i++) {
    await new Promise((r) => setTimeout(r, 200));
    image = (await (await fetch('http://localhost:54400/__image')).json()).image;
  }
  const rouges = image
    ? await popup.evaluate(async (b64) => {
        const b = await createImageBitmap(await (await fetch(`data:image/webp;base64,${b64}`)).blob());
        const g = new OffscreenCanvas(b.width, b.height).getContext('2d');
        g.drawImage(b, 0, 0);
        const { data } = g.getImageData(0, 0, b.width, b.height);
        let n = 0;
        for (let i = 0; i < data.length; i += 4)
          if (data[i] - data[i + 1] > 90 && data[i] - data[i + 2] > 90) n++;
        return n;
      }, image)
    : -1;
  await ctx.close();
  return { vu, etapes, rouges };
}

(async () => {
  await new Promise((r) => site.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
  // ===== Page immobile : zones qui se touchent réunies =====
  const f = await verifier(false);
  const mails = f.vu.lignes.filter((l) => l.type === 'email');
  ok(
    f.vu.lignes.length === 2 && mails.length === 1 && mails[0].extrait.split(' · ').length === 2,
    `deux adresses qui se touchent : une seule zone, les deux extraits sur sa ligne (${JSON.stringify(f.vu.lignes.map((l) => [l.type, l.extrait]))})`,
  );
  ok(
    f.vu.lignes.every((l) => l.agrandie === '' && l.retablir === '') && f.vu.poignees === 0,
    'page immobile : aucune zone n’est dite agrandie, ni bouton ni poignée',
  );
  ok(
    f.rouges === 0,
    `page immobile : le téléphone est masqué dans l’image envoyée (${f.rouges} point rouge)`,
  );
  // ===== Page qui défile pendant la capture =====
  const b = await verifier(true);
  const tel = b.vu.lignes.findIndex((l) => l.type === 'phone');
  const mail = b.vu.lignes.findIndex((l) => l.type === 'email');
  const AGRANDIE = 'Zone agrandie : la page bougeait pendant la capture.';
  ok(
    b.vu.lignes.length === 2 &&
      b.vu.lignes[tel]?.agrandie === `${AGRANDIE} Elle couvre l’élément cliqué : réduisez-la si besoin.` &&
      b.vu.lignes[mail]?.agrandie === AGRANDIE &&
      b.vu.lignes.every((l) => l.decrit),
    `page qui défile : chaque zone est dite agrandie, celle qui passe sur le bouton cliqué le dit, et la mention est lue avec la ligne (${JSON.stringify(b.vu.lignes.map((l) => [l.type, l.agrandie]))})`,
  );
  ok(
    b.vu.lignes.every((l) => l.deviner === 0 && l.retablir === '') && b.vu.poignees === 0,
    'aucun bouton ne devine la place de la donnée ; « Rétablir » et les poignées n’apparaissent pas d’office',
  );
  const e = b.etapes;
  ok(
    e.choisie.poignees === 4 &&
      /Maj \+ flèches/.test(e.choisie.aide) &&
      /^Glissez sur la capture/.test(e.choisie.aide),
    `zone agrandie sélectionnée : quatre poignées, et l’aide de l’aperçu annonce les gestes (${e.choisie.poignees} ; « ${e.choisie.aide} »)`,
  );
  const px = (a, c) => Math.round((a.zones[tel].h - c.zones[tel].h) * e.hauteurAperçu);
  ok(
    px(b.vu, e.quatre) === 4 &&
      px(e.quatre, e.seize) === 16 &&
      Math.abs(e.seize.zones[tel].y - b.vu.zones[tel].y) < 0.0005,
    `clavier : Maj + flèche réduit de 4 points, Maj + Alt + flèche de 16, le bord opposé ne bouge pas (${px(b.vu, e.quatre)} puis ${px(e.quatre, e.seize)})`,
  );
  ok(
    e.quatre.lignes[tel].agrandie === 'Zone réduite à la main : vérifiez que la donnée reste couverte.' &&
      e.quatre.lignes[tel].retablir === 'Rétablir la zone agrandie : Téléphone' &&
      e.quatre.lignes[mail].retablir === '',
    `zone réduite : la mention change et « Rétablir la zone agrandie » apparaît, pour elle seule (« ${e.quatre.lignes[tel].agrandie} », « ${e.quatre.lignes[tel].retablir} »)`,
  );
  ok(
    Math.abs(e.retablie.zones[tel].h - b.vu.zones[tel].h) < 0.0005 &&
      e.retablie.lignes[tel].retablir === '' &&
      e.retablie.lignes[tel].agrandie.startsWith(AGRANDIE),
    '« Rétablir la zone agrandie » : taille d’origine, mention d’origine, le bouton disparaît',
  );
  ok(
    e.tiree.zones[tel].h < b.vu.zones[tel].h * 0.4 &&
      e.tiree.zones[tel].dedans &&
      e.tiree.lignes[tel].retablir !== '',
    `souris : un coin tiré réduit la zone (${e.tiree.zones[tel].h.toFixed(3)} contre ${b.vu.zones[tel].h.toFixed(3)})`,
  );
  ok(
    b.vu.lignes[tel].masque &&
      e.appui.lignes[tel].masque &&
      e.tiree.lignes[tel].masque &&
      e.appui.poignees === 4,
    `un appui ou un glissé sur une poignée ne bascule jamais le masque (avant : ${b.vu.lignes[tel].masque}, appui : ${e.appui.lignes[tel].masque}, glissé : ${e.tiree.lignes[tel].masque})`,
  );
  ok(
    b.rouges > 20,
    `l’image envoyée suit la zone réduite : réduite à presque rien, le téléphone y est lisible (${b.rouges} points rouges ; ${f.rouges} sans réduction)`,
  );
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
