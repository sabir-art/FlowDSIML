/**
 * Menu ⋯ du popup, nombre de membres d'un espace juste après la connexion. À la connexion par le formulaire,
 * le popup se redessine deux fois presque en même temps (le formulaire a répondu, et la session vient d'être
 * rangée). Les deux chargements des espaces se chevauchaient et comptaient les membres dans la même liste :
 * « 2 membres » pour un espace d'un seul membre, « 6 membres » pour trois, jusqu'à la réouverture du popup.
 * Attendu : le bon nombre dès la connexion, même si la réponse du serveur tarde. Contre le faux Supabase.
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
const MOCK = 'http://localhost:54400';
const membres = (list) => fetch(`${MOCK}/__members`, { method: 'POST', body: JSON.stringify(list) });

(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  for (const cas of [
    { n: 1, attendu: '1 membre · Propriétaire' },
    { n: 3, attendu: '3 membres · Propriétaire' },
  ]) {
    await membres([
      { id: '11111111-1111-1111-1111-111111111111', name: 'Acme', role: 'owner', count: cas.n },
    ]);
    const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
      headless: true,
      locale: 'fr-FR',
      channel: 'chromium',
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const extId = sw.url().split('/')[2];
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${extId}/popup.html?connect=0`);
    // Le serveur met 0,6 s à compter les membres : les deux chargements se chevauchent à coup sûr
    let comptages = 0;
    await popup.route('**/rest/v1/members?select=workspace_id**', async (r) => {
      comptages += 1;
      await new Promise((f) => setTimeout(f, 600));
      await r.continue();
    });
    await popup
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await popup.fill('#email', 'a@b.c');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');
    await popup.waitForTimeout(2500);
    await popup.click('#more');
    const lu = (await popup.locator('#ws-items [data-ws] small').first().innerText()).trim();
    ok(
      lu === cas.attendu,
      `juste après la connexion, espace de ${cas.n} membre(s) : « ${cas.attendu} » (lu « ${lu} », ${comptages} comptage(s) demandé(s))`,
    );
    // Popup rouvert : toujours le bon nombre
    await popup.unroute('**/rest/v1/members?select=workspace_id**');
    await popup.reload();
    await popup.waitForSelector('#setup:not([hidden])');
    await popup.waitForTimeout(1200);
    await popup.click('#more');
    const relu = (await popup.locator('#ws-items [data-ws] small').first().innerText()).trim();
    ok(relu === cas.attendu, `popup rouvert : « ${cas.attendu} » (lu « ${relu} »)`);
    ok(
      await popup.locator('#ws-line').isHidden(),
      'un seul espace : pas de ligne « Espace : … » sur l’accueil',
    );
    await ctx.close();
  }

  // Douze espaces, dont des noms longs : le menu tient dans la fenêtre du popup (600 px au plus dans Chrome), la
  // liste des espaces défile, et « Se déconnecter » reste accessible
  const noms = [
    'Acme',
    'Agence Lumière et Compagnie, communication digitale',
    'Formation interne',
    'Support client niveau 2 (Europe, Moyen-Orient et Afrique)',
    ...Array.from({ length: 8 }, (_, i) => `Espace ${i + 5}`),
  ];
  await membres(
    noms.map((name, i) => ({
      id: `${String(i + 1).padStart(8, '0')}-1111-1111-1111-111111111111`,
      name,
      role: 'owner',
      count: 2,
    })),
  );
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 360, height: 600 });
  await popup.goto(`chrome-extension://${sw.url().split('/')[2]}/popup.html`);
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  await popup.waitForTimeout(1500);
  // A2 : l'accueil dit quel espace est actif ; la ligne ouvre le choix de l'espace, sur l'espace actif
  const ligne = await popup.evaluate(() => {
    const b = document.querySelector('#ws-line');
    return {
      vue: !b.hidden && b.getBoundingClientRect().height > 0,
      texte: b.innerText.replace(/\s+/g, ' ').trim(),
      nom: b.getAttribute('aria-label').replace(/\u00a0/g, ' '),
      icone: !!b.querySelector('svg.lucide-building-2'),
      // A2-b : un chevron montre que la ligne s'ouvre
      chevron: !!b.querySelector('svg.lucide-chevron-down'),
    };
  });
  ok(
    ligne.vue &&
      ligne.texte === 'Espace : Acme' &&
      ligne.nom === 'Espace actif : Acme. Changer d’espace' &&
      ligne.icone &&
      ligne.chevron,
    `A2, plusieurs espaces : l’accueil montre « Espace : Acme », bouton nommé, icône building-2 (${JSON.stringify(ligne)})`,
  );
  await popup.click('#ws-line');
  await popup.waitForTimeout(300);
  const ouvert = await popup.evaluate(() => ({
    menu: !document.querySelector('#more-menu').hidden,
    focus: document.activeElement?.getAttribute('aria-checked') === 'true',
  }));
  ok(
    ouvert.menu && ouvert.focus,
    `A2 : la ligne ouvre le menu, focus sur l’espace actif (${JSON.stringify(ouvert)})`,
  );
  // A3 : un nom long tient sur une ligne, entier dans l'infobulle et dans le nom lu
  const long = await popup.evaluate(() => {
    const b = document.querySelectorAll('#ws-items [data-ws]')[3];
    const n = b.querySelector('.two > span');
    return {
      uneLigne: n.getBoundingClientRect().height < 26,
      coupe: n.scrollWidth > n.clientWidth,
      title: b.title,
      lu: b.textContent,
    };
  });
  ok(
    long.uneLigne &&
      long.coupe &&
      long.title === 'Support client niveau 2 (Europe, Moyen-Orient et Afrique)' &&
      long.lu.includes(long.title),
    `A3 : nom long sur une ligne avec points de suspension, entier dans l’infobulle et le nom lu (${JSON.stringify(long)})`,
  );
  // A2 : avec un nom long, la ligne de l'accueil reste dans la fenêtre, coupée par des points de suspension
  await popup.locator('#ws-items [data-ws]').nth(3).click();
  await popup.waitForTimeout(800);
  const ligneLongue = await popup.evaluate(() => {
    const b = document.querySelector('#ws-line');
    const sp = b.querySelector('span');
    return {
      dans: b.getBoundingClientRect().right <= document.documentElement.clientWidth,
      coupe: sp.scrollWidth > sp.clientWidth,
      title: b.title,
    };
  });
  ok(
    ligneLongue.dans &&
      ligneLongue.coupe &&
      ligneLongue.title === 'Support client niveau 2 (Europe, Moyen-Orient et Afrique)',
    `A2, nom long : la ligne tient dans le popup, coupée, nom entier en infobulle (${JSON.stringify(ligneLongue)})`,
  );
  await popup.click('#more');
  await popup.waitForTimeout(300);
  const menu = await popup.evaluate(() => {
    const m = document.querySelector('#more-menu');
    const l = document.querySelector('#ws-items');
    const out = document.querySelector('#logout').getBoundingClientRect();
    return {
      bas: Math.round(m.getBoundingClientRect().bottom),
      espaces: l.querySelectorAll('[data-ws]').length,
      defile: l.scrollHeight > l.clientHeight + 1 && getComputedStyle(l).overflowY === 'auto',
      deconnexion: out.height > 0 && out.bottom <= innerHeight,
      // La moitié du 5e espace dépasse : on voit que la liste défile
      cinquieme: (() => {
        const r = l.querySelectorAll('[data-ws]')[4].getBoundingClientRect();
        const b = l.getBoundingClientRect().bottom;
        return Math.round(((b - r.top) / r.height) * 100);
      })(),
    };
  });
  ok(
    menu.espaces === 12 &&
      menu.bas <= 600 &&
      menu.defile &&
      menu.deconnexion &&
      menu.cinquieme >= 30 &&
      menu.cinquieme <= 70,
    `12 espaces : le menu tient dans les 600 px du popup, la liste défile, « Se déconnecter » est visible, le 5e espace est coupé à moitié (${JSON.stringify(menu)})`,
  );
  // Au clavier, le dernier espace vient dans la partie visible de la liste
  await popup.locator('#ws-items [data-ws]').last().focus();
  const dernier = await popup.evaluate(() => {
    const l = document.querySelector('#ws-items').getBoundingClientRect();
    const d = document.activeElement.getBoundingClientRect();
    return d.top >= l.top - 1 && d.bottom <= l.bottom + 1;
  });
  ok(dernier, 'au clavier, le dernier espace défile dans la partie visible de la liste');
  await ctx.close();
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  // Le faux serveur est partagé : il retrouve ses espaces par défaut
  .finally(() =>
    membres(null)
      .catch(() => undefined)
      .then(() => process.exit(process.exitCode ?? 0)),
  );
