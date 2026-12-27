/**
 * « Masquer en direct » sur de VRAIS sites publics : pendant un enregistrement vidéo, chaque donnée repérée
 * doit être un aplat gris uni dans l'image de l'onglet, même quand la page a ses propres styles.
 * Pour chaque page : démarrage réel d'une vidéo avec « Masquer en direct » (faux flux d'onglet), puis mesure
 * dans l'image de l'onglet de chaque élément masqué et de chaque portion de texte surlignée (amenés à l'écran un
 * par un, 30 au plus de chaque), et enfin arrêt (la page doit retrouver ses styles).
 *
 * HORS CI : ce banc dépend du réseau et de sites qui changent. Il produit un tableau de chiffres à lire. Rien
 * de ces sites n'est gardé : ni image, ni texte (le dépôt est public).
 *
 * Prérequis : node e2e/mock-supabase.cjs, build WXT_E2E=1 (voir e2e/README de l'app).
 * Usage : node e2e/banc/direct-vrais-sites.cjs [URLS=https://…,https://…] [RAPPORT=fichier.json hors dépôt]
 *   VOIR=dossier hors dépôt : garde l'image des boîtes qui ne sont pas un aplat uni, pour les regarder.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');

const WS = '11111111-1111-1111-1111-111111111111';
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const VIEW = { width: 1280, height: 800 };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 10000) => {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (await fn().catch(() => false)) return true;
    await pause(200);
  }
  return false;
};

// Pages publiques qui affichent des coordonnées (e-mail, téléphone) ou des noms : contenu, documentation,
// boutique de démonstration, média, pages « contact » d'organismes publics.
const URLS = (
  process.env.URLS ||
  [
    'https://fr.wikipedia.org/wiki/Navigateur_web',
    'https://developer.mozilla.org/fr/docs/Web/HTML/Reference/Elements/input/email',
    'https://www.saucedemo.com/',
    'https://www.20minutes.fr/',
    'https://www.w3.org/contact/',
    'https://www.ietf.org/contact/',
    'https://www.service-public.fr/particuliers/vosdroits/F1342',
    'https://www.python.org/about/help/',
  ].join(',')
)
  .split(',')
  .filter(Boolean);

/** Au plus : éléments masqués et portions de texte mesurés par page. */
const MAX = 30;

/**
 * Joué dans la page : amène à l'écran la cible de rang `i` (élément masqué, ou portion de texte surlignée) et
 * rend sa boîte et ses styles ; null s'il n'y en a plus.
 */
const cible = ([sorte, i]) => {
  const boiteDe = (r) => ({
    x: Math.ceil(r.left) + 1,
    y: Math.ceil(r.top) + 1,
    w: Math.floor(r.width) - 2,
    h: Math.floor(r.height) - 2,
  });
  const dansFenetre = (r) => r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
  if (sorte === 'element') {
    const el = document.querySelectorAll('[data-fd-masked]')[i];
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const dessus = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      balise: el.tagName.toLowerCase(),
      filtre: cs.filter,
      fond: cs.backgroundColor,
      visible: r.width >= 6 && r.height >= 6 && cs.visibility !== 'hidden',
      mesurable: dansFenetre(r) && !!dessus && (dessus === el || el.contains(dessus)),
      // Un élément en ligne coupé sur plusieurs lignes a plusieurs boîtes : la première est mesurée
      morceaux: el.getClientRects().length,
      dessus: dessus ? dessus.tagName.toLowerCase() : 'rien',
      boite: boiteDe(el.getClientRects()[0] ?? r),
    };
  }
  const plages = [...(globalThis.CSS?.highlights?.get('fd-mask') ?? [])];
  const plage = plages[i];
  if (!plage) return null;
  const parent = plage.startContainer.parentElement;
  parent?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  const r = plage.getClientRects()[0];
  if (!r) return { balise: 'texte', visible: false, mesurable: false, boite: { x: 0, y: 0, w: 0, h: 0 } };
  const dessus = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return {
    balise: 'texte',
    visible: r.width >= 6 && r.height >= 6,
    mesurable: dansFenetre(r) && !!dessus && !!parent && (dessus === parent || parent.contains(dessus)),
    boite: boiteDe(r),
  };
};

/** Joué dans la page : compteurs de la page et pastille de la barre. */
const compte = () => {
  const hote = [...document.querySelectorAll('[data-fd-ui]')].find((h) =>
    h.shadowRoot?.querySelector('.msk'),
  );
  const pastille = hote?.shadowRoot.querySelector('.msk');
  return {
    elements: document.querySelectorAll('[data-fd-masked]').length,
    portions: globalThis.CSS?.highlights?.get('fd-mask')?.size ?? 0,
    pastille: pastille && !pastille.hidden ? pastille.textContent.trim() : '',
  };
};

/** Écart entre pixels et gris de chaque boîte, lus dans l'image de l'onglet (joué dans une page vide). */
const lire = async ([png, boites]) => {
  const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  return boites.map((b) => {
    if (b.w < 2 || b.h < 2) return null;
    const d = g.getImageData(b.x, b.y, b.w, b.h).data;
    let clair = 0;
    let sombre = 255;
    for (let i = 0; i < d.length; i += 4)
      for (let k = 0; k < 3; k++) {
        clair = Math.max(clair, d[i + k]);
        sombre = Math.min(sombre, d[i + k]);
      }
    // Cœur de la boîte (3 px de retrait de plus) : distingue un bord flou d'un contenu resté visible
    let ecartCoeur = null;
    if (b.w > 8 && b.h > 8) {
      const e = g.getImageData(b.x + 3, b.y + 3, b.w - 6, b.h - 6).data;
      let c2 = 0;
      let s2 = 255;
      for (let i = 0; i < e.length; i += 4)
        for (let k = 0; k < 3; k++) {
          c2 = Math.max(c2, e[i + k]);
          s2 = Math.min(s2, e[i + k]);
        }
      ecartCoeur = c2 - s2;
    }
    return { ecart: clair - sombre, ecartCoeur, gris: d[0] };
  });
};

async function mesurer(url) {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-direct-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: VIEW,
    deviceScaleFactor: 1,
    ...(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {}),
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  ctx.setDefaultTimeout(20000);
  const out = { hote: new URL(url).hostname, etapes: [] };
  try {
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await pause(2500);
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${sw.url().split('/')[2]}/popup.html`);
    await popup.waitForSelector('#login:not([hidden]), #setup:not([hidden])');
    if (await popup.locator('#login').isVisible()) {
      await popup
        .locator('#login-other:visible')
        .click({ timeout: 3000 })
        .catch(() => undefined);
      await popup.fill('#email', 'a@b.c');
      await popup.fill('#password', 'x');
      await popup.click('button[form=login]');
    }
    await popup.waitForSelector('#setup:not([hidden])');
    const tabId = await popup.evaluate(
      async (u) => (await chrome.tabs.query({})).find((t) => t.url?.startsWith(u))?.id,
      new URL(page.url()).origin,
    );
    await page.bringToFront();
    await popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Direct',
          tabId: a.tabId,
          mode: 'video',
          streamId: 'fd-e2e-faux-flux',
          liveMask: true,
        }),
      { WS, tabId },
    );
    const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
    const parti = await until(async () => {
      const s = await status();
      return (
        s.recording &&
        !s.countdown &&
        !(await page.evaluate(() => !!document.querySelector('[data-fd-countdown]')))
      );
    }, 20000);
    out.demarre = parti;
    if (!parti) return out;
    await pause(1500);
    const banc = await ctx.newPage();
    await page.bringToFront();
    out.compte = await page.evaluate(compte);
    for (const sorte of ['element', 'portion']) {
      const bilan = { sorte, vus: 0, mesures: 0, unis: 0, regleGagne: 0, ecarts: [], caches: {} };
      for (let i = 0; i < MAX; i++) {
        const c = await page.evaluate(cible, [sorte, i]);
        if (!c) break;
        if (!c.visible) continue;
        bilan.vus++;
        if (sorte === 'element' && c.filtre.startsWith('contrast(0)') && c.fond === 'rgb(143, 143, 143)')
          bilan.regleGagne++;
        // La page peut encore bouger (défilement doux du site, image chargée, bandeau) : la boîte est relue
        // jusqu'à ce qu'elle ne bouge plus, juste avant l'image
        let c2 = c;
        for (let essai = 0; essai < 8; essai++) {
          await pause(200);
          const c3 = await page.evaluate(cible, [sorte, i]);
          const fixe = c3 && c2 && JSON.stringify(c3.boite) === JSON.stringify(c2.boite);
          c2 = c3;
          if (fixe) break;
        }
        if (!c2?.mesurable) {
          bilan.caches[c2?.dessus ?? 'hors fenêtre'] = (bilan.caches[c2?.dessus ?? 'hors fenêtre'] ?? 0) + 1;
          continue;
        }
        const png = (await page.screenshot()).toString('base64');
        const [m] = await banc.evaluate(lire, [png, [c2.boite]]);
        await page.bringToFront();
        if (!m) continue;
        bilan.mesures++;
        if (m.ecart === 0 && m.gris === 143) bilan.unis++;
        // Ce qui n'est pas un aplat uni : seulement des chiffres et le type de balise, jamais le contenu
        else {
          if (bilan.ecarts.length < 6) bilan.ecarts.push({ balise: c2.balise, morceaux: c2.morceaux, ...m });
          // VOIR=dossier HORS DÉPÔT : garde l'image de la boîte en écart, pour la regarder (jamais versée)
          if (process.env.VOIR)
            fs.writeFileSync(
              path.join(process.env.VOIR, `${out.hote}-${sorte}-${i}.png`),
              await page.screenshot({
                clip: {
                  x: Math.max(0, c2.boite.x - 40),
                  y: Math.max(0, c2.boite.y - 30),
                  width: c2.boite.w + 80,
                  height: c2.boite.h + 60,
                },
              }),
            );
        }
      }
      out.etapes.push(bilan);
    }
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));
    out.rendu = await until(() => page.evaluate(() => !document.querySelector('[data-fd-masked]')), 10000);
  } catch (e) {
    out.erreur = String(e.message).split('\n')[0].slice(0, 120);
  } finally {
    await ctx.close().catch(() => undefined);
  }
  return out;
}

(async () => {
  const tout = [];
  for (const url of URLS) {
    const r = await mesurer(url);
    tout.push(r);
    console.log(
      `\n${r.hote}${r.erreur ? ` — erreur : ${r.erreur}` : ''}${r.demarre === false ? ' — vidéo non démarrée' : ''}`,
    );
    if (r.compte)
      console.log(
        `  ${r.compte.elements} éléments masqués, ${r.compte.portions} portions de texte, pastille « ${r.compte.pastille} »`,
      );
    for (const e of r.etapes)
      console.log(
        `  ${e.sorte === 'element' ? 'éléments' : 'portions de texte'} : ${e.vus} visibles` +
          (e.sorte === 'element' ? `, règle appliquée sur ${e.regleGagne}` : '') +
          ` ; mesurés ${e.mesures}, aplats unis au gris 143 : ${e.unis}` +
          (Object.keys(e.caches).length
            ? ` ; non mesurés (recouverts par) : ${JSON.stringify(e.caches)}`
            : '') +
          (e.ecarts.length ? ` ; écarts : ${JSON.stringify(e.ecarts)}` : ''),
      );
    if (r.rendu !== undefined)
      console.log(`  arrêt : ${r.rendu ? 'plus aucun masque dans la page' : 'DES MASQUES RESTENT'}`);
  }
  if (process.env.RAPPORT) fs.writeFileSync(process.env.RAPPORT, JSON.stringify(tout, null, 1));
})();
