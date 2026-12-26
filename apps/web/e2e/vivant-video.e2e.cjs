/**
 * Page vivante : vidéo lue par-dessus la page (spec docs/ux/specs/vivant-video.md). Le service vidéo est simulé.
 * Trois règles tenues ici : le cadre vidéo n'a jamais qu'une adresse youtube-nocookie avec un identifiant valable ; la
 * page capturée et sa coque gardent « allow-scripts » seul ; ce cadre n'existe qu'après le clic du visiteur.
 * Serveur attendu : lecteur sur 5174 (e2e/README.md). Relance locale : WIDTH=390, THEME=dark, SHOTS_DIR=dossier.
 */
require('./_delai.cjs');
const { moteur, ouvre, texte } = require('./vivant-demo.cjs');

const ID = 'aB3_-xYz012';
const ADRESSE = `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1`;
const SITE = 'https://site.example';
const WIDTH = Number(process.env.WIDTH ?? 1280);

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
/** Attente bornée : aucune étape ne peut bloquer la tâche entière. */
const avant = (promesse, ms, quoi) => {
  let t;
  return Promise.race([
    promesse,
    new Promise((_, non) => (t = setTimeout(() => non(new Error(`délai dépassé : ${quoi}`)), ms))),
  ]).finally(() => clearTimeout(t));
};
/** Un cas : borné, et son échec n'empêche pas les suivants. */
const cas = (nom, fn) => {
  console.log(`-- ${nom}`);
  return avant(fn(), 60000, nom).catch((e) =>
    ok(false, `${nom} : ${e.message.split('\n').slice(0, 3).join(' ')}`),
  );
};
const photo = async (p, nom) =>
  process.env.SHOTS_DIR &&
  p.screenshot({ path: `${process.env.SHOTS_DIR}/${nom}-${WIDTH}-${process.env.THEME ?? 'light'}.png` });

/** Page capturée : elle note tout message reçu (elle ne doit rien savoir de la vidéo). */
const PAGE = `
  window.recus = []; addEventListener('message', function (e) { if (/video/.test(JSON.stringify(e.data))) recus.push(e.data); });
  [['v0', 400, 225], ['v1', 200, 120], ['v2', 1, 1]].forEach(function (d) {
    var f = document.createElement('iframe'); f.id = d[0]; f.width = d[1]; f.height = d[2]; f.src = 'https://www.youtube.com/embed/${ID}?rel=0'; document.body.appendChild(f); });
  document.body.insertAdjacentHTML('beforeend', '<iframe id="off" width="400" height="225" src="https://www.youtube.com/embed/videoseries?list=PL1"></iframe>');
  var n = document.createElement('iframe'); n.id = 'enfant'; n.width = 420; n.height = 240;
  n.srcdoc = '<!doctype html><body style="margin:0"><iframe id="v3" width="400" height="225" src="https://www.youtube-nocookie.com/embed/${ID}"></iframe>'; document.body.appendChild(n);
  document.body.insertAdjacentHTML('beforeend', '<button id="faux">Autre bouton</button>');
  window.envoie = function (id) { Function('return this')().parent.postMessage({ fd: 1, t: 'video', id: id }, '*'); };
  document.getElementById('faux').onclick = function () { ['videoseries', '../../watch', 'https://tiers.example/', 'javascript:alert(1)', 'blob:x', 'data:text/html,x', ''].forEach(envoie); };`;

/**
 * « Lire la vidéo » cliqué à l'écran, puis Entrée après la fermeture : elle rouvre la couche si le focus est bien revenu au
 * bouton. Pour un encart qui remplace un cadre écrit dans le HTML : Firefox l'affiche (vu sur image, 24/12), mais
 * Playwright n'a plus accès à son contenu.
 */
async function clicEtRetour(p, element) {
  const r = await element.boundingBox();
  const cadre = p.locator('.p-vlayer-screen iframe');
  await p.mouse.click(r.x + r.width / 2, r.y + r.height * 0.66);
  await cadre.waitFor({ timeout: 5000 });
  const src = await cadre.getAttribute('src');
  await p.mouse.click(5, 5);
  await p.locator('dialog.p-vlayer').waitFor({ state: 'detached', timeout: 2000 });
  await p.waitForTimeout(300);
  await p.keyboard.press('Enter');
  const rouverte = await cadre.waitFor({ timeout: 3000 }).then(
    () => true,
    () => false,
  );
  return { src, rouverte };
}
/** Ouvre la démo et attend que la page vivante ait pris sa place. */
async function demarre(b, repond, code = PAGE, reste = {}) {
  const { p, ctx } = await ouvre(b, SITE, code, reste);
  p.video = [];
  await ctx.route(/^https:\/\/([\w-]+\.)*(youtube|youtube-nocookie|tiers)\.(com|example)\//, (r) => {
    p.video.push(r.request().url());
    return repond(r);
  });
  await p.waitForFunction(
    () =>
      document.querySelectorAll('.p-html-frame iframe').length === 1 &&
      !document.querySelector('[data-fd-probe]'),
    null,
    { timeout: 8000 },
  );
  // La page capturée : seul cadre de la coque, elle-même seul cadre du lecteur
  const page = p.frames().find((f) => f.parentFrame() && f.parentFrame().parentFrame() === p.mainFrame());
  /** Cadre d'un élément, prêt à répondre ; sinon une erreur qui dit où il en est (Firefox peut ne jamais répondre). */
  const cadre = async (sel, dans = page) => {
    const f = await (await dans.waitForSelector(sel, { state: 'attached', timeout: 5000 })).contentFrame();
    const pret = await avant(
      f.waitForFunction(() => document.readyState === 'complete' && document.body?.firstElementChild, null, {
        timeout: 5000,
      }),
      6000,
      sel,
    ).then(
      () => true,
      () => false,
    );
    if (!pret) {
      const h = await dans.$(sel);
      const srcdoc = await h.evaluate((e) =>
        Element.prototype.getAttribute.call(e, 'srcdoc')?.slice(60, 130),
      );
      throw new Error(
        `cadre ${sel} muet : adresse ${f.url()} ; contenu ${srcdoc} ; demandes ${p.video.join(' ')}`,
      );
    }
    return f;
  };
  return { p, ctx, page, cadre };
}
const simule = (r) =>
  r.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: '<!doctype html><body style="background:#222;color:#fff"><button id="lecteur">Video simulee</button>',
  });

(async () => {
  const b = await moteur.launch();

  // ───────────────────────── Rien sans clic ─────────────────────────
  // Playwright simule un geste à chaque lecture de la page (5 s d'effet) : ici, on ne la lit plus avant l'envoi. Témoin :
  // le même envoi, fait par un vrai clic sur un bouton de la page, ouvre bien la couche.
  await cas('sans clic', async () => {
    const seule = `${PAGE} setTimeout(function () { envoie('${ID}'); }, 11000);
      document.getElementById('faux').onclick = function () { envoie('${ID}'); };`;
    const { p, ctx, page } = await demarre(b, simule, seule);
    await p.waitForTimeout(11500);
    const demandes = p.video.length;
    const couche = p.locator('dialog.p-vlayer');
    ok(
      demandes === 0 && (await couche.count()) === 0,
      `sans clic du visiteur : ni couche, ni requête vers le service (${demandes})`,
    );
    await page.locator('#faux').click();
    ok(
      await couche.waitFor({ timeout: 2000 }).then(
        () => true,
        () => false,
      ),
      'témoin : le même message, pendant un clic, ouvre la couche',
    );
    await ctx.close();
  });
  await cas('encarts et couche', async () => {
    const { p, ctx, page, cadre } = await demarre(b, simule);
    const couche = p.locator('dialog.p-vlayer');

    // ───────────────────────── Encarts ─────────────────────────
    const lu = [];
    for (const s of ['#v0', '#v1', '#v2'])
      lu.push(
        await (
          await cadre(s)
        ).evaluate(() => {
          const bt = document.querySelector('button');
          const r = bt.getBoundingClientRect();
          return {
            corps: getComputedStyle(document.body).display !== 'none',
            texte: document.body.innerText.replace(/\s+/g, ' ').trim(),
            nom: bt.getAttribute('aria-label'),
            bulle: bt.title,
            w: r.width,
            h: r.height,
            titre: document.title,
            focalisables: document.querySelectorAll('a, button, input, [tabindex]').length,
          };
        }),
      );
    ok(
      lu[0].corps && lu[0].texte === 'Vidéo YouTube Lire la vidéo' && lu[0].h === 44,
      `400 × 225 : nom du service et bouton de 44 px (« ${lu[0].texte} », ${lu[0].h})`,
    );
    ok(
      lu[1].corps && lu[1].texte === '' && lu[1].w === 44 && lu[1].h === 44,
      `200 × 120 : bouton rond seul (${lu[1].w} × ${lu[1].h})`,
    );
    ok(!lu[2].corps, '1 × 1 : rien');
    ok(
      lu.every(
        (x) =>
          x.nom === 'Lire la vidéo YouTube' &&
          x.bulle === x.nom &&
          x.focalisables === 1 &&
          x.titre === 'Vidéo YouTube : lire par-dessus la page',
      ),
      'encart : nom accessible, titre, un seul élément focalisable',
    );
    const off = await cadre('#off');
    ok(
      (await off.locator('body').innerText()).trim() === 'Vidéo non disponible dans la démo' &&
        (await off.locator('button, a, script').count()) === 0,
      'vidéo non reconnue : « Vidéo non disponible dans la démo », sans bouton',
    );
    await photo(p, 'video-encarts');

    // ───────────────────────── Identifiants piégés ─────────────────────────
    await page.locator('#faux').click();
    await p.waitForTimeout(500);
    ok(
      (await couche.count()) === 0 && p.video.length === 0,
      'identifiants piégés envoyés pendant un clic : refusés',
    );

    // ───────────────────────── Couche ─────────────────────────
    const ouvreVideo = async (f) => {
      await f.locator('button').click();
      await couche.waitFor();
      await p.locator('.p-vlayer-screen iframe').waitFor();
    };
    /** La couche se retire à l'événement « close », juste après le geste. */
    const fermee = () =>
      couche
        .waitFor({ state: 'detached', timeout: 2000 })
        .then(() => true)
        .catch(() => false);
    /** Bouton de l'encart au premier plan du clavier, de la page jusqu'à lui. */
    const rendu = async (f) => {
      for (let i = 0; i < 30; i++) {
        if (await f.evaluate(() => document.hasFocus() && document.activeElement?.tagName === 'BUTTON'))
          return true;
        await p.waitForTimeout(50);
      }
      return false;
    };
    const v0 = await cadre('#v0');
    await ouvreVideo(v0);
    const etat = await p.evaluate(() => {
      const c = document.querySelector('.p-vlayer-screen iframe');
      const d = document.querySelector('.p-vlayer');
      const x = document.querySelector('.p-vlayer-x').getBoundingClientRect();
      const e = document.querySelector('.p-vlayer-screen').getBoundingClientRect();
      const pan = document.querySelector('.p-vlayer-panel').getBoundingClientRect();
      return {
        src: c.getAttribute('src'),
        srcdoc: c.hasAttribute('srcdoc'),
        sandbox: c.getAttribute('sandbox'),
        allow: c.getAttribute('allow'),
        ref: c.getAttribute('referrerpolicy'),
        cadres: document.querySelectorAll('.p-vlayer iframe').length,
        page: [...document.querySelectorAll('.p-html-frame iframe')].map((f) => f.getAttribute('sandbox')),
        nom: document.getElementById(d.getAttribute('aria-labelledby')).textContent,
        modal: d.matches(':modal') && d.getAttribute('aria-modal'),
        focus: document.activeElement.className || document.activeElement.tagName,
        x: [x.width, x.height],
        ratio: e.width / e.height,
        largeur: pan.width,
        dedans: pan.top >= 0 && pan.bottom <= innerHeight && pan.left >= 0 && pan.right <= innerWidth,
      };
    });
    ok(
      etat.src === ADRESSE && !etat.srcdoc && etat.cadres === 1,
      `cadre vidéo : adresse reconstruite (${etat.src})`,
    );
    ok(
      etat.sandbox === 'allow-scripts allow-same-origin' &&
        etat.ref === 'strict-origin' &&
        etat.allow === 'autoplay; fullscreen',
      `cadre vidéo : droits au plus juste (${etat.sandbox} ; ${etat.ref} ; ${etat.allow})`,
    );
    const coque = await p.locator('.p-html-frame iframe').getAttribute('srcdoc');
    ok(
      etat.page.length === 1 &&
        etat.page[0] === 'allow-scripts' &&
        !/allow-same-origin/.test(coque) &&
        /<iframe sandbox="allow-scripts"/.test(coque),
      'page capturée et coque : « allow-scripts » seul',
    );
    ok(
      etat.nom === 'Vidéo YouTube' && etat.modal === 'true' && etat.focus === 'p-vlayer-x',
      `fenêtre modale nommée, focus sur « Fermer » (${etat.nom}, ${etat.focus})`,
    );
    ok(
      etat.x.every((n) => n === 44) &&
        Math.abs(etat.ratio - 16 / 9) < 0.02 &&
        etat.dedans &&
        etat.largeur === (WIDTH <= 480 ? WIDTH : Math.min(960, etat.largeur)),
      `panneau en 16:9 dans l'écran, « Fermer » de 44 px (${Math.round(etat.largeur)} px)`,
    );
    ok(
      p.video.length === 1 && p.video[0] === ADRESSE,
      `une seule requête vers le service (${p.video.join(', ')})`,
    );
    await p.waitForTimeout(250);
    await photo(p, 'video-couche');

    // Focus gardé dans la couche, flèches sans effet sur l'étape
    const ici = p.url();
    await p.keyboard.press('ArrowRight');
    const tour = [];
    // Deux retours sur « Fermer » ; le nombre d'arrêts dans la vidéo dépend du navigateur
    let retours = 0;
    for (let i = 0; i < 10 && retours < 2; i++) {
      await p.keyboard.press('Tab');
      // Le focus change de document : laissé le temps d'un geste humain
      await p.waitForTimeout(150);
      tour.push(await p.evaluate(() => document.activeElement.closest?.('.p-vlayer')?.className ?? 'dehors'));
      if (await p.evaluate(() => document.activeElement.className === 'p-vlayer-x')) retours++;
    }
    ok(
      tour.every((x) => x === 'p-vlayer'),
      `Tab reste dans la couche (${tour.join(', ')})`,
    );
    ok((await couche.count()) === 1 && p.url() === ici, 'flèche : la couche reste, l’étape ne change pas');

    // Trois façons de fermer
    ok(retours === 2, `Tab tourne entre la vidéo et « Fermer » (${tour.length} appuis pour deux tours)`);
    await p.keyboard.press('Escape');
    ok(
      (await fermee()) && (await p.locator('.p-vlayer').count()) === 0 && (await rendu(v0)),
      'Échap : cadre vidéo retiré, focus rendu à « Lire la vidéo »',
    );
    const v1 = await cadre('#v1');
    await ouvreVideo(v1);
    await p.locator('.p-vlayer-x').click();
    ok((await fermee()) && (await rendu(v1)), '« Fermer » : couche fermée, focus rendu');
    const v3 = await clicEtRetour(p, await (await cadre('#enfant')).$('#v3'));
    ok(v3.src === ADRESSE, 'vidéo dans un cadre de la page : la couche s’ouvre aussi');
    ok(v3.rouverte, 'fond voilé : couche fermée, focus rendu au bouton (Entrée la rouvre)');
    ok((await page.evaluate(() => window.recus.length)) === 0, 'la page capturée ne reçoit aucun message');
    await ctx.close();
  });

  // ───────────────────────── Cadres écrits dans la page (gardés à la capture, embedFrame.ts) ─────────────────────────
  await cas('cadres écrits dans la page', async () => {
    const CARTE = 'https://www.openstreetmap.org/export/embed.html?bbox=1';
    const html = `<!doctype html><html lang="fr"><head><title>Accueil</title></head><body><h1>Accueil</h1><p>Écran capturé de la page</p>
      <iframe id="v0" width="400" height="225" src="https://www.youtube-nocookie.com/embed/${ID}"></iframe>
      <iframe id="carte" width="400" height="225" src="${CARTE}"></iframe>
      <iframe id="off" width="400" height="225" src="https://player.vimeo.com/video/76979871"></iframe>
      <script data-fd-script="s1"></script></body></html>`;
    const { p, ctx, page } = await demarre(b, simule, 'window.pret = 1;', { html });
    const contenu = (id) =>
      page.evaluate((x) => Element.prototype.getAttribute.call(document.getElementById(x), 'srcdoc'), id);
    ok(
      p.video.length === 0 && /Lire la vidéo/.test(await contenu('v0')),
      `vidéo écrite dans la page : encart, aucune requête vers le service (${p.video.join(', ')})`,
    );
    ok(await texte(p, 'Carte admise'), 'carte écrite dans la page : affichée');
    ok(
      /Vidéo non disponible dans la démo/.test(await contenu('off')) && !/<button/.test(await contenu('off')),
      'Vimeo : « Vidéo non disponible dans la démo », sans bouton',
    );
    const v0 = await clicEtRetour(p, await page.$('#v0'));
    ok(
      v0.src === ADRESSE && v0.rouverte,
      'vidéo écrite dans la page : lue par-dessus, focus rendu au bouton',
    );
    await ctx.close();
  });

  // ───────────────────────── Petite échelle : bouton du lecteur, sous la scène (spec §7) ─────────────────────────
  await cas('petite échelle', async () => {
    const { p, ctx, page } = await demarre(b, simule);
    const bouton = p.locator('.p-vbtn-main');
    const couche = p.locator('dialog.p-vlayer');
    const dit = async (l) => (await l.innerText()).replace(/\u00a0/g, ' ').trim();
    await p.setViewportSize({ width: 1280, height: 800 });
    await p.waitForTimeout(500);
    ok((await bouton.count()) === 0, 'grand écran : pas de bouton du lecteur, celui de l’encart suffit');
    await p.setViewportSize({ width: 390, height: 800 });
    await bouton.waitFor();
    const r = await bouton.boundingBox();
    ok(
      (await dit(bouton)) === 'Vidéos · 3' && r.height === 44,
      `390 px : « ${await dit(bouton)} », ${r.height} px de haut (1 × 1 non comptée, cadre enfant compté)`,
    );
    await bouton.click();
    const choix = p.locator('.p-vbtn-menu [role="menuitem"]');
    const noms = (await choix.allInnerTexts()).map((x) => x.replace(/\u00a0/g, ' '));
    const actif = () => p.evaluate(() => document.activeElement.textContent.replace(/\u00a0/g, ' '));
    await photo(p, 'video-menu');
    const premier = await actif();
    await p.keyboard.press('ArrowDown');
    ok(
      noms.join() === 'Vidéo 1,Vidéo 2,Vidéo 3' && premier === 'Vidéo 1' && (await actif()) === 'Vidéo 2',
      `menu dans l’ordre de la page, flèches (${noms.join(', ')})`,
    );
    const menu = await p.locator('.p-vbtn-menu').boundingBox();
    ok(menu.x >= 0 && menu.x + menu.width <= 390, 'menu dans l’écran');
    await p.keyboard.press('Escape');
    ok(
      (await choix.count()) === 0 && (await actif()) === 'Vidéos · 3',
      'Échap ferme le menu, focus sur le bouton',
    );
    await bouton.click();
    await choix.nth(1).click();
    await couche.waitFor();
    ok(
      (await p.locator('.p-vlayer-screen iframe').getAttribute('src')) === ADRESSE,
      'le choix ouvre la même couche',
    );
    await p.locator('.p-vlayer-x').click();
    await couche.waitFor({ state: 'detached' });
    ok((await actif()) === 'Vidéos · 3', 'fermeture : focus rendu au bouton du lecteur');
    // La page retire ou masque des vidéos : le bouton suit
    await page.evaluate(() => {
      document.getElementById('v1').remove();
      document.getElementById('enfant').style.display = 'none';
    });
    await p.waitForFunction(() => /Lire/.test(document.querySelector('.p-vbtn-main')?.textContent), null, {
      timeout: 3000,
    });
    ok((await dit(bouton)) === 'Lire la vidéo', 'une seule vidéo restante : « Lire la vidéo »');
    ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
      'aucun débordement en largeur',
    );
    await photo(p, 'video-bouton');
    await bouton.click();
    await couche.waitFor();
    ok(true, '« Lire la vidéo » ouvre la couche');
    await ctx.close();
  });

  // ───────────────────────── Copie fixe d'une démo guidée (spec §8) ─────────────────────────
  await cas('copie fixe', async () => {
    const marque = (w, h) => `<iframe data-tc-video="" width="${w}" height="${h}"></iframe>`;
    const fixe = `<!doctype html><html><head><title>Accueil</title></head><body><h1>Accueil</h1><p>Écran capturé de la page</p>${marque(400, 225)}${marque(200, 120)}${marque(1, 1)}</body></html>`;
    const { p, ctx } = await ouvre(b, SITE, '', {}, {}, fixe, true);
    const demandes = [];
    p.on('request', (r) => /youtube|vimeo/.test(r.url()) && demandes.push(r.url()));
    const page = p.frameLocator('.p-html-frame iframe');
    await page.locator('iframe').nth(2).waitFor({ state: 'attached' });
    const lus = [];
    for (const n of [0, 1, 2]) {
      const e = await page.locator('iframe').nth(n).elementHandle();
      const c = await e.contentFrame();
      await avant(c.waitForSelector('span', { state: 'attached' }), 6000, `encart ${n}`);
      lus.push({
        ...(await c.evaluate(() => ({
          vu: getComputedStyle(document.body).display !== 'none',
          texte: document.querySelector('span').getBoundingClientRect().width > 40,
          titre: document.title,
          actifs: document.querySelectorAll('a, button, script, [tabindex]').length,
        }))),
        ...(await e.evaluate((x) => ({
          nom: x.title,
          bord: getComputedStyle(x).borderTopWidth,
          // Le clic va à la page, pas à l'encart
          clic: getComputedStyle(x).pointerEvents,
        }))),
      });
    }
    const TITRE = 'Vidéo non disponible dans la démo';
    ok(lus[0].vu && lus[0].texte, 'copie fixe, 400 × 225 : encart gris avec son texte');
    ok(lus[1].vu && !lus[1].texte, 'copie fixe, 200 × 120 : icône seule');
    ok(!lus[2].vu, 'copie fixe, 1 × 1 : rien');
    ok(
      lus.every((x) => x.titre === TITRE && x.nom === TITRE && x.actifs === 0),
      'copie fixe : titre pour les lecteurs d’écran, rien de focalisable',
    );
    ok(
      lus.every((x) => x.clic === 'none' && x.bord === '0px'),
      'copie fixe : l’encart laisse passer le clic, sans bordure en relief',
    );
    ok(demandes.length === 0, 'copie fixe : aucune requête vers le service');
    await photo(p, 'video-copie-fixe');
    await ctx.close();
  });

  // ───────────────────────── Copie fixe d'un Sandbox : de passage, ou qui reste (VV-01) ─────────────────────────
  await cas('copie fixe d’un Sandbox', async () => {
    const fixe = `<!doctype html><html><body><h1>Accueil</h1><p>Écran capturé de la page</p><p id="fixe">Clients Factures Rapports Réglages Contacts Devis Commandes Produits Équipe Tâches Agenda Messages Statistiques Alex</p><iframe data-tc-video="" width="400" height="225"></iframe></body></html>`;
    // Page vivante qui n'affiche jamais l'écran : d'abord l'attente, puis le repli
    const { p, ctx } = await ouvre(b, SITE, 'document.body.innerHTML = "";', {}, {}, fixe);
    const encart = p.frameLocator('.p-html-frame iframe:not([data-fd-probe])').locator('iframe');
    await encart.waitFor();
    const lit = () => encart.evaluate((x) => [x.title, x.getAttribute('srcdoc')]);
    const [t1, d1] = await lit();
    ok(
      t1 === 'Vidéo' && /#1f2937/.test(d1) && !/<button|non disponible/.test(d1),
      `pendant l’attente : encart sombre, icône seule (« ${t1} »)`,
    );
    await photo(p, 'video-attente');
    await p.locator('[data-fd-fixed]').waitFor({ timeout: 8000 });
    await p.waitForTimeout(400);
    const [t2, d2] = await lit();
    ok(
      t2 === 'Vidéo non disponible dans la démo' && /#eceef1/.test(d2),
      `la copie fixe reste : encart gris (« ${t2} »)`,
    );
    await photo(p, 'video-repli');
    await ctx.close();
  });

  // ───────────────────────── Vidéo de fond (spec §9) ─────────────────────────
  await cas('vidéo de fond', async () => {
    const Y = `https://www.youtube-nocookie.com/embed/${ID}`;
    const taille = 'width="400" height="225"';
    const html = `<!doctype html><html lang="fr"><head><title>Accueil</title><style>.fond iframe{pointer-events:none}.voile{pointer-events:none}</style></head><body><h1>Accueil</h1><p>Écran capturé de la page</p>
      <div id="sous"><iframe id="reglages" ${taille} src="${Y}?playsinline=1&amp;rel=0&amp;controls=0&amp;loop=1"></iframe></div>
      <div class="fond"><iframe id="css" ${taille} src="${Y}"></iframe></div>
      <div class="voile"><iframe id="parent" ${taille} src="${Y}"></iframe></div>
      <div style="position:relative;overflow:hidden;width:600px;height:150px"><iframe id="couvre" src="${Y}" style="position:absolute;top:50%;left:50%;width:600px;height:338px;transform:translate(-50%,-50%)"></iframe></div>
      <div style="overflow:hidden;width:400px;height:225px"><iframe id="v0" ${taille} style="border:0" src="${Y}"></iframe></div>
      <script data-fd-script="s1"></script></body></html>`;
    const code = `var f = document.createElement('iframe'); f.id = 'script'; f.width = 400; f.height = 225; f.src = '${Y}'; f.tabIndex = -1; document.body.appendChild(f);`;
    const { p, ctx, page } = await demarre(b, simule, code, { html });
    await p.waitForTimeout(600);
    const lu = await page.evaluate(() =>
      ['reglages', 'css', 'parent', 'script', 'couvre', 'v0'].map((id) => {
        const e = document.getElementById(id);
        const g = (k) => Element.prototype.getAttribute.call(e, k);
        return {
          id,
          uni:
            /<title><\/title>/.test(g('srcdoc')) &&
            /#1f2937/.test(g('srcdoc')) &&
            /<body><\/body>/.test(g('srcdoc')),
          cache: g('aria-hidden') === 'true' && g('tabindex') === '-1',
          clic: getComputedStyle(e).pointerEvents,
        };
      }),
    );
    for (const x of lu.slice(0, 5))
      ok(x.uni && x.cache && x.clic === 'none', `décor (${x.id}) : fond uni, caché, sans clic`);
    ok(
      !lu[5].uni && !lu[5].cache && lu[5].clic === 'auto',
      'vidéo normale de la même page : « Lire la vidéo »',
    );
    ok(
      await page.evaluate(() => {
        const r = document.getElementById('reglages').getBoundingClientRect();
        return document.elementFromPoint(r.x + 50, r.y + 50)?.id === 'sous';
      }),
      'le clic passe à travers le décor, vers la page',
    );
    await photo(p, 'video-fond');
    await p.setViewportSize({ width: 390, height: 800 });
    await p.locator('.p-vbtn-main').waitFor();
    ok(
      (await p.locator('.p-vbtn-main').innerText()).trim() === 'Lire la vidéo',
      'bouton du lecteur : les décors ne comptent pas',
    );
    ok(p.video.length === 0, `aucune requête vers le service (${p.video.join(', ')})`);
    await ctx.close();
  });

  // ───────────────────────── Vidéo qui ne charge pas ─────────────────────────
  await cas('vidéo qui ne charge pas', async () => {
    const { p, ctx, cadre } = await demarre(b, () => undefined);
    await (await cadre('#v0')).locator('button').click();
    const erreur = p.locator('.p-vlayer-error');
    await erreur.waitFor({ timeout: 14000 }).catch(() => undefined);
    ok(
      (await erreur.count()) === 1 &&
        (await erreur.locator('p').innerText()) === 'La vidéo n’a pas pu être chargée.' &&
        (await erreur.locator('a').count()) === 0 &&
        (await p.locator('.p-vlayer iframe').count()) === 0,
      'après 10 s sans réponse : message, sans lien',
    );
    await photo(p, 'video-erreur');
    await erreur.getByRole('button', { name: 'Fermer' }).click();
    const partie = await p
      .locator('.p-vlayer')
      .waitFor({ state: 'detached', timeout: 2000 })
      .then(() => true)
      .catch(() => false);
    ok(partie, '« Fermer » du message ferme la couche');
    await ctx.close();
  });
  await avant(b.close(), 10000, 'fermeture').catch(() => undefined);
  process.exit();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
