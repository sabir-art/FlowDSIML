/**
 * Pages liées, variante B « le résumé d'abord » (docs/ux/propositions/sandbox-v2-pages-liees/spec.md du
 * 30/11), avec l'extension construite et chargée, sur le banc. Les 11 e2e de la spec (§7) :
 *  1. badge = pages cochées ; Échap ferme le panneau et rend le focus au bouton ;
 *  2. résumé : 3 premiers titres puis « et k autres » ; « déjà dans votre démo » et « ignorés » comptés ;
 *  3. Choisir les pages : toutes cochées ; décocher retire du bouton et du badge ; 0 cochée : bouton
 *     désactivé et « Cochez au moins une page » ; « Revenir au résumé » garde les choix ;
 *  4. liens ignorés jamais ouverts (0 visite), jamais dans le badge ;
 *  5. série : un niveau, 20 pages au plus, « Page i sur n » une fois par page ; Arrêter garde les pages ;
 *  6. fin de passe : « k pages ajoutées à votre démo » ; au-delà de 20 : « r autres pages au prochain passage » ;
 *  7. erreur (404 du banc) : titre et raison ; « Réessayer » ne relance que les pages en échec ;
 *  8. Vérifier avant l'envoi : groupe « Pages du site non ajoutées », avec la raison de chaque page ;
 *  9. plan : « c pages sur t capturées » (sans les liens ignorés), « Voir la page manquante », 100 % ;
 * 10. 390 px : pas de défilement horizontal ; la barre garde le point, « Autres pages », Pause, Terminer ;
 * 11. axe à 0 sur le panneau, en clair et en sombre.
 * Prérequis : app (APP_URL), faux Supabase de l'extension, banc (node e2e/banc/serveur.cjs), build WXT_E2E=1.
 * Usage : node e2e/banc/autres-pages.cjs [SHOTS_DIR=…]
 */
const fs = require('fs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('../../../web/node_modules/@axe-core/playwright');
const { capturer } = require('./etat-html.cjs');
const { install, seed } = require('../../../web/e2e/fake-supabase.cjs');
const MOCK = 'http://localhost:54400';
const BANC = 'http://localhost:54410';
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const TITLE = 'Capturer d’autres pages de ce site';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const sp = (t) => (t ?? '').replace(/\s+/g, ' ').trim();
const journal = async () => (await fetch(`${MOCK}/__log`)).json();
const shot = async (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/autres-pages-${n}.png` });

/** Bouton, panneau et nombre de pages du service, dans la page capturée. */
const ui = (page) => ({
  btn: page.getByRole('button', { name: /^Autres pages/ }),
  panel: page.getByRole('dialog', { name: TITLE }),
  badge: () =>
    page.evaluate(() => {
      for (const h of document.querySelectorAll('[data-fd-ui]')) {
        const b = h.shadowRoot?.querySelector('.lk-btn .bdg');
        if (b) return b.hidden ? 0 : Number(b.textContent);
      }
      return -1;
    }),
});
/** Évalue `fn(racine)` dans la racine Shadow DOM du panneau « Autres pages ». */
const inShadow = (page, fn, arg) =>
  page.evaluate(
    ([src, a]) => {
      const h = [...document.querySelectorAll('[data-fd-ui]')].find((e) =>
        e.shadowRoot?.querySelector('.lk-btn'),
      );
      return new Function('r', 'a', `return (${src})(r, a)`)(h.shadowRoot, a);
    },
    [fn.toString(), arg],
  );
/** Focus clavier FIELD-01 : trait intérieur prune (#a3195b en clair, #cf86a9 en sombre), jamais #6cb8e6. */
const PRUNE = /rgb\(163, 25, 91\)|rgb\(207, 134, 169\)/;
const focusOf = (page) =>
  inShadow(page, (r) => {
    const e = r.activeElement;
    const c = e && getComputedStyle(e);
    return e
      ? {
          tag: e.tagName,
          cls: e.className,
          shadow: c.boxShadow,
          outline: `${c.outlineStyle} ${c.outlineColor}`,
        }
      : null;
  });

/** Attend la fin de la série (le panneau s'ouvre sur son état) et rend son texte. */
async function finDeSerie(page, x, n, ms = 90000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (await x.pages(n)) break;
  }
  const { panel } = ui(page);
  await panel.waitFor({ timeout: 20000 });
  await page.waitForTimeout(400);
  return sp(await panel.innerText());
}

(async () => {
  await fetch(`${MOCK}/__html-capture`, {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });
  await fetch(`${MOCK}/__sandbox-live`, { method: 'POST', body: 'true' });
  await fetch(`${BANC}/__risques?zero`);
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

  // ===== Site de plusieurs pages : résumé, choisir, série, arrêt, 390 px, axe, vérification, envoi =====
  let envoi = null;
  const debut = (await journal()).length;
  const r1 = await capturer(
    {
      id: 'multi',
      nom: 'Pages liées B',
      depart: '/multi',
      pret: (p) => p.getByRole('heading', { name: 'Bienvenue' }).waitFor(),
      gestes: async (page, x) => {
        const { btn, panel, badge } = ui(page);
        await btn.waitFor({ timeout: 10000 });
        // 1. Badge des pages cochées ; ignorés jamais comptés
        ok((await badge()) === 3, `1. badge « Autres pages » : 3 pages cochées (${await badge()})`);
        await btn.click();
        await panel.waitFor();
        // Nom du site (spec amendée) : jamais le titre d'une seule page ; sur le banc, l'hôte
        const site = sp(await panel.locator('.lk-h p').innerText());
        ok(site === 'localhost', `nom du site : « ${site} » (jamais « Bienvenue », le titre de l’accueil)`);
        // 2. Résumé
        const t = sp(await panel.innerText());
        ok(
          /3 nouvelles pages trouvées : Produits, Tarifs et Aide\./.test(t) &&
            /1 page déjà dans votre démo/.test(t) &&
            /4 liens ignorés par sécurité \(déconnexion, suppression de compte…\)/.test(t) &&
            /Les pages s’ouvrent une à une dans cet onglet\. Rien n’est envoyé avant votre vérification\./.test(
              t,
            ),
          `2. résumé : 3 titres, 1 déjà dans la démo, 4 liens ignorés et leurs raisons (jamais un autre site) (${t.slice(0, 160)})`,
        );
        // Ligne repliable : elle liste ses pages
        await panel.getByRole('button', { name: /liens ignorés par sécurité/ }).click();
        const ig = sp(await panel.innerText());
        ok(
          ['Se déconnecter', 'Supprimer mon compte', 'Guide (PDF)', 'Nous écrire'].every((l) =>
            ig.includes(l),
          ) &&
            !ig.includes('Notre partenaire') &&
            !/@/.test(ig),
          '2. « liens ignorés » se déplie et liste ses pages (ni autre site, ni adresse e-mail)',
        );
        await shot(page, 'resume');
        // 11. axe sur le panneau (clair)
        const ax = await new AxeBuilder({ page })
          .include('[data-fd-ui]')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
          .analyze();
        const bad = ax.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        ok(bad.length === 0, `11. axe : 0 violation sur le panneau (${bad.map((v) => v.id).join(', ')})`);
        // 1. Échap ferme et rend le focus au bouton
        await page.keyboard.press('Escape');
        ok(
          (await panel.isHidden()) &&
            (await page.evaluate(() => {
              const h = [...document.querySelectorAll('[data-fd-ui]')].find((e) =>
                e.shadowRoot?.querySelector('.lk-btn'),
              );
              return h?.shadowRoot.activeElement?.classList.contains('lk-btn');
            })) &&
            (await btn.getAttribute('aria-expanded')) === 'false',
          '1. Échap ferme le panneau ; focus rendu à « Autres pages »',
        );
        // Focus clavier FIELD-01 (recette dd65b68, point 14) : bouton de la barre, puis du panneau
        const f1 = await focusOf(page);
        await btn.click();
        await panel.waitFor();
        await page.keyboard.press('Tab');
        const f2 = await focusOf(page);
        ok(
          [f1, f2].every(
            (f) =>
              f &&
              PRUNE.test(f.shadow) &&
              /inset/.test(f.shadow) &&
              /^none/.test(f.outline) &&
              !/108, 184, 230/.test(f.shadow),
          ),
          `14. focus : trait intérieur prune de 2 px, plus d’anneau bleu #6cb8e6 (${JSON.stringify([f1, f2])})`,
        );
        await shot(page, 'focus');
        await page.keyboard.press('Escape');
        // 3. Choisir les pages
        await btn.click();
        await panel.getByRole('button', { name: 'Choisir les pages' }).click();
        const boxes = panel.getByRole('checkbox');
        ok(
          (await boxes.count()) === 3 && (await boxes.evaluateAll((b) => b.every((x) => x.checked))),
          '3. « Choisir les pages » : 3 pages, toutes cochées',
        );
        await panel.getByRole('checkbox', { name: 'Tarifs' }).uncheck();
        ok(
          (await badge()) === 2 &&
            (await panel.getByRole('button', { name: 'Capturer 2 pages' }).count()) === 1,
          '3. décocher « Tarifs » : bouton « Capturer 2 pages », badge 2',
        );
        // Une page décochée : l'en-tête propose « Tout cocher », puis « Tout décocher »
        await panel.getByRole('button', { name: 'Tout cocher' }).click();
        await panel.getByRole('button', { name: 'Tout décocher' }).click();
        const go = panel.getByRole('button', { name: /^Capturer/ });
        const off = await go.evaluate((b) => {
          const c = getComputedStyle(b);
          return {
            txt: b.textContent.replace(/\s+/g, ' ').trim(),
            bg: c.backgroundColor,
            color: c.color,
            opacity: c.opacity,
          };
        });
        ok(
          off.txt === 'Capturer 0 page' && off.opacity === '1' && !PRUNE.test(off.bg),
          `5. 0 cochée : « Capturer 0 page », bouton gris (opacité 1, pas de prune pâle) (${JSON.stringify(off)})`,
        );
        const box = await panel
          .getByRole('checkbox')
          .first()
          .evaluate((b) => {
            const c = getComputedStyle(b);
            return { app: c.appearance, w: b.offsetWidth, bg: c.backgroundColor };
          });
        ok(box.app === 'none' && box.w === 18, `case dessinée commune de 18 px (${JSON.stringify(box)})`);
        await shot(page, 'zero');
        ok(
          (await go.isDisabled()) &&
            (await panel.getByText('Cochez au moins une page').isVisible()) &&
            (await badge()) === 0,
          '3. 0 cochée : bouton désactivé, « Cochez au moins une page », pas de badge',
        );
        await panel.getByRole('button', { name: 'Tout cocher' }).click();
        await panel.getByRole('checkbox', { name: 'Tarifs' }).uncheck();
        await panel.getByRole('button', { name: 'Revenir au résumé' }).click();
        ok(
          (await panel.getByRole('button', { name: 'Capturer 2 pages' }).count()) === 1,
          '3. « Revenir au résumé » garde les choix (Capturer 2 pages)',
        );
        await shot(page, 'choisir');
        // 5. Série : « Page i sur n » dans la barre, une annonce par page
        const annonces = [];
        const guet = setInterval(async () => {
          const a = await page
            .evaluate(() => {
              for (const h of document.querySelectorAll('[data-fd-ui]')) {
                const t = h.shadowRoot?.querySelector('.lk-run .t');
                if (t && !t.closest('[hidden]') && t.textContent) return t.textContent;
              }
              return null;
            })
            .catch(() => null);
          if (a && annonces.at(-1) !== sp(a)) annonces.push(sp(a));
        }, 100);
        await panel.getByRole('button', { name: 'Capturer 2 pages' }).click();
        const fin = await finDeSerie(page, x, 3);
        clearInterval(guet);
        ok(
          annonces.join(' | ') === 'Page 1 sur 2 · Produits | Page 2 sur 2 · Aide',
          `5. « Page i sur n · titre » une fois par page (${annonces.join(' | ')})`,
        );
        ok(
          /2 pages ajoutées à votre démo/.test(fin) &&
            /3 pages en tout\. Rien n’est encore envoyé\./.test(fin),
          `6. fin de passe : « 2 pages ajoutées à votre démo » (${fin.slice(0, 120)})`,
        );
        ok((await badge()) === 0, '6. Terminé : pas de badge');
        const fT = await focusOf(page);
        ok(
          fT?.tag === 'H2' && !PRUNE.test(fT.shadow),
          `ouverture en fin de série : focus sur le titre, sans anneau (${JSON.stringify(fT)})`,
        );
        await shot(page, 'termine');
        // Fermé, le panneau rouvre sur le résumé : le niveau suivant (Produits → CRM, Facture ; Aide → FAQ)
        await page.keyboard.press('Escape');
        ok(
          (await badge()) === 4,
          `5. niveau suivant : 4 nouvelles pages (Tarifs décochée + 3), badge ${await badge()}`,
        );
        // 5. Arrêter garde les pages déjà ajoutées
        // 2e passe : « Questions fréquentes » décochée (elle restera hors de la démo)
        await panel.waitFor({ state: 'hidden' });
        if ((await btn.getAttribute('aria-expanded')) !== 'true') await btn.click();
        await panel.getByRole('button', { name: 'Choisir les pages' }).waitFor();
        if (process.env.DEBUG)
          console.log(
            '# panneau 2e passe :',
            sp(await panel.innerText().catch(() => 'fermé')).slice(0, 200),
            await btn.getAttribute('aria-expanded'),
          );
        await panel.getByRole('button', { name: 'Choisir les pages' }).click();
        await panel.getByRole('checkbox', { name: 'Questions fréquentes' }).uncheck();
        // Banc ralenti pendant cette passe : la série dure assez pour qu'« Arrêter » soit cliquable
        await fetch(`${BANC}/__lent?ms=1500`);
        await panel.getByRole('button', { name: /^Capturer 3 pages/ }).click();
        // Arrêter dès que la série a commencé (avant qu'elle ne finisse seule)
        const stop = page.getByRole('button', { name: 'Arrêter' });
        await stop.waitFor({ timeout: 10000 });
        await stop.click();
        await fetch(`${BANC}/__lent?ms=0`);
        await panel.waitFor();
        const st = sp(await panel.innerText());
        const k = Number(st.match(/Arrêté : (\d+) pages? ajoutées?/)?.[1] ?? -1);
        const r = Number(st.match(/(\d+) (?:reste|restent) à capturer/)?.[1] ?? -1);
        // Pluriels (§20) : 0 et 1 au singulier en français, jamais « 0 pages » ni « 1 restent »
        const accord =
          new RegExp(`Arrêté : ${k} ${k > 1 ? 'pages ajoutées' : 'page ajoutée'}`).test(st) &&
          new RegExp(`${r} ${r > 1 ? 'restent' : 'reste'} à capturer`).test(st);
        ok(
          k >= 0 && r >= 1 && k + r === 3 && accord && (await x.pages(3 + k)) && (await badge()) === r,
          `5. Arrêter : « ${st.match(/Arrêté : [^.]*?(?= \d+ (?:reste|restent))/)?.[0] ?? st.slice(0, 60)} », ${r} à capturer, accordés ; pages gardées, badge ${r}`,
        );
        // 10. 390 px
        await page.setViewportSize({ width: 390, height: 844 });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
        const m = await page.evaluate(() => {
          const h = [...document.querySelectorAll('[data-fd-ui]')].find((e) =>
            e.shadowRoot?.querySelector('.bar'),
          );
          const vis = (q) => {
            const e = h.shadowRoot.querySelector(q);
            return !!e && getComputedStyle(e).display !== 'none' && !e.hidden && !e.closest('[hidden]');
          };
          return {
            over: document.documentElement.scrollWidth - innerWidth,
            bar: Math.round(h.shadowRoot.querySelector('.bar').getBoundingClientRect().right) <= innerWidth,
            dot: vis('.dot'),
            name: vis('.nm'),
            count: vis('.pill'),
            other: vis('.lk-btn'),
            add: vis('.cap'),
            pause: vis('.pause'),
            fin: vis('.fin'),
          };
        });
        ok(
          m.over <= 0 && m.bar && m.dot && !m.name && !m.count && m.other && !m.add && m.pause && m.fin,
          `10. 390 px : point, « Autres pages », Pause, Terminer ; pas de défilement (${JSON.stringify(m)})`,
        );
        await shot(page, '390');
        await page.setViewportSize({ width: 1280, height: 800 });
      },
    },
    async (review) => {
      // 8. Vérifier avant l'envoi
      const na = review.getByRole('region', { name: 'Pages du site non ajoutées' });
      await na.waitFor({ timeout: 8000 }).catch(() => {});
      const t = sp(await na.innerText().catch(() => ''));
      ok(
        /Le visiteur verra « Page non disponible » s’il clique dessus\./.test(t) &&
          /Questions fréquentes Décochée par vous/.test(t) &&
          /liens ignorés par sécurité/.test(t),
        `8. Vérifier avant l’envoi : « Pages du site non ajoutées », raisons (${t.slice(0, 160)})`,
      );
      const cnt = await na
        .evaluate((sec) => ({
          cnt: sec.querySelector('.cnt')?.textContent,
          pages: [...sec.querySelectorAll('.na-row')].filter((r) => !/liens? ignorés?/.test(r.textContent))
            .length,
        }))
        .catch(() => null);
      // 0.4.26 : les cartes techniques sont repliées derrière « Détails techniques » ; dépliées pour la mesure
      if (
        (await review
          .locator('.tech-btn')
          .getAttribute('aria-expanded')
          .catch(() => null)) === 'false'
      )
        await review.locator('.tech-btn').click();
      // Même grille que les autres groupes : compteur, « Pourquoi ? » et bouton aux mêmes colonnes
      const xs = await review.$$eval('section.grp .gh2', (hs) =>
        hs.map((h) =>
          [...h.children]
            .slice(2)
            .map((c) => Math.round(c.getBoundingClientRect().x))
            .join(','),
        ),
      );
      ok(
        new Set(xs).size === 1,
        `Vérifier : « non ajoutées » aligné sur les autres groupes (${[...new Set(xs)].join(' / ')})`,
      );
      ok(
        !/Notre partenaire/.test(t),
        'Vérifier : les liens vers un autre site restent dans « Liens externes », pas en double',
      );
      ok(
        cnt && cnt.cnt === String(cnt.pages),
        `Vérifier : le compteur de « non ajoutées » compte les pages seulement (${JSON.stringify(cnt)})`,
      );
      ok(
        /dont \d+ ajoutées depuis « Autres pages »/.test(
          sp(await review.locator('section.grp').first().innerText()),
        ),
        '8. Pages copiées : « dont k ajoutées depuis « Autres pages » »',
      );
      if (SHOTS) await review.screenshot({ path: `${SHOTS}/autres-pages-verification.png`, fullPage: true });
      await review.click('#send');
      const fin = Date.now() + 60000;
      while (Date.now() < fin) {
        const log = (await journal()).slice(debut);
        if (log.some((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/demos'))) {
          await new Promise((x) => setTimeout(x, 3000));
          break;
        }
        await new Promise((x) => setTimeout(x, 300));
      }
      const log = (await journal()).slice(debut);
      envoi = {
        demo: JSON.parse(log.find((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/demos')).body),
        steps: log
          .filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps') && l.body)
          .map((l) => JSON.parse(l.body)),
        pages: log.filter((l) => l.u.startsWith('/functions/v1/html-ingest') && l.html).map((l) => l.html),
      };
    },
    { kind: 'sandbox' },
  );
  ok(!r1.erreur, `parcours sans erreur (${r1.erreur ?? 'aucune'})`);
  const risques = await (await fetch(`${BANC}/__risques`)).json();
  ok(
    Object.values(risques).every((n) => n === 0),
    `4. liens ignorés jamais ouverts (${JSON.stringify(risques)})`,
  );
  ok(
    !r1.pages.some((p) => /deconnexion|supprimer|\.pdf|partenaire/.test(p.url)),
    `5. même site, un niveau, jamais un piège (${r1.pages.map((p) => new URL(p.url).pathname).join(', ')})`,
  );

  // ===== 9. Plan dans la vraie app =====
  const skipped = envoi?.demo?.sandbox?.skipped ?? [];
  ok(
    skipped.some((p) => p.title === 'Questions fréquentes' && p.reason === 'unchecked'),
    `9. décochées envoyées avec le Sandbox (${JSON.stringify(skipped.map((p) => `${p.title}:${p.reason}`))})`,
  );
  const plan = async (sandbox, name) => {
    const state = seed();
    const base = state.tables.steps.find((x) => x.demo_id === DEMO);
    const ws = state.tables.workspaces[0].id;
    const d = state.tables.demos.find((x) => x.id === DEMO);
    d.kind = 'sandbox';
    d.sandbox = sandbox;
    state.htmlPages = {};
    state.tables.steps = state.tables.steps.filter((x) => x.demo_id !== DEMO);
    envoi.steps.forEach((st, i) => {
      const html = `${ws}/${DEMO}/${st.id}.html`;
      state.htmlPages[html] = envoi.pages[i];
      state.tables.steps.push({
        ...base,
        id: st.id,
        position: st.position,
        kind: 'html',
        title: st.title,
        page_url: st.page_url,
        image_path: null,
        html_path: html,
        html_live_path: null,
        html_ops: st.html_ops,
        html_meta: st.html_meta,
        options: { ...base.options, ...st.options },
      });
    });
    const b = await chromium.launch();
    const p = await (
      await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })
    ).newPage();
    await install(p, state);
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.frameLocator('.html-stage iframe').locator('body').waitFor({ timeout: 15000 });
    await p
      .getByRole('radiogroup', { name: 'Affichage du canevas' })
      .getByRole('radio', { name: 'Plan' })
      .click();
    await p.locator('.sb-cov').waitFor();
    const out = { cov: sp(await p.locator('.sb-cov').innerText()), n: envoi.steps.length };
    if (name === 'manque') {
      await p.locator('.sb-cov__more').click();
      out.list = sp(await p.locator('#sb-missing').innerText());
    }
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/autres-pages-plan-${name}.png` });
    await b.close();
    return out;
  };
  if (envoi) {
    const a = await plan(envoi.demo.sandbox, 'manque');
    const t = a.n + skipped.length;
    ok(
      a.cov.startsWith(`${a.n} pages sur ${t} capturées`) &&
        new RegExp(`Voir (la page manquante|les ${skipped.length} pages manquantes)`).test(a.cov),
      `9. plan : « ${a.cov} » (liens ignorés hors du total)`,
    );
    ok(
      /Pages du site pas encore dans la démo/.test(a.list) &&
        /Questions fréquentes Décochée lors de la capture/.test(a.list) &&
        /4 liens ignorés par sécurité \(.+\)\. Les visiteurs y verront « Page non disponible »\./.test(
          a.list,
        ) &&
        !/Notre partenaire|autre site/.test(a.list),
      `9. « Voir la page manquante » : liste et raisons, 4 liens ignorés, jamais un autre site (${a.list.slice(0, 160)})`,
    );
    const c = await plan({ ...envoi.demo.sandbox, skipped: [] }, 'complet');
    ok(
      c.cov === `Toutes les pages du site sont capturées (${c.n})`,
      `9. à 100 % : « ${c.cov} », sans lien « Voir »`,
    );
  }

  // ===== Grand site : limite de 20, erreur 404, Réessayer, passe suivante, axe en sombre =====
  const r2 = await capturer(
    {
      id: 'grand',
      nom: 'Grand site',
      depart: '/grand',
      pret: (p) => p.getByRole('heading', { name: 'Grand site' }).waitFor(),
      gestes: async (page, x) => {
        await page.emulateMedia({ colorScheme: 'dark' });
        const { btn, panel, badge } = ui(page);
        await btn.waitFor({ timeout: 10000 });
        await btn.click();
        await panel.waitFor();
        const t = sp(await panel.innerText());
        ok(
          /24 nouvelles pages trouvées : Page 1, Page absente, Page 2 et 21 autres\./.test(t) &&
            /Capturer 20 pages/.test(t) &&
            /4 autres pages au prochain passage/.test(t),
          `2 et 6. « et 21 autres », « Capturer 20 pages », « 4 autres pages au prochain passage » (${t.slice(0, 140)})`,
        );
        ok((await badge()) === 24, `1. badge : 24 pages cochées (${await badge()})`);
        const ax = await new AxeBuilder({ page })
          .include('[data-fd-ui]')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
          .analyze();
        const bad = ax.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        ok(
          bad.length === 0,
          `11. axe : 0 violation sur le panneau, en sombre (${bad.map((v) => v.id).join(', ')})`,
        );
        // 15. Sombre : cases dessinées, la case décochée n'est pas un carré blanc plein
        await panel.getByRole('button', { name: 'Choisir les pages' }).click();
        await panel.getByRole('checkbox').first().uncheck();
        const dk = await panel.getByRole('checkbox').evaluateAll((bs) =>
          bs.slice(0, 2).map((b) => {
            const c = getComputedStyle(b);
            return { checked: b.checked, app: c.appearance, bg: c.backgroundColor, scheme: c.colorScheme };
          }),
        );
        ok(
          dk[0].app === 'none' &&
            !dk[0].checked &&
            !/255, 255, 255/.test(dk[0].bg) &&
            PRUNE.test(dk[1].bg) &&
            dk[0].scheme === 'dark',
          `15. sombre : case décochée transparente, cochée en prune, color-scheme dark (${JSON.stringify(dk)})`,
        );
        await shot(page, 'sombre-cases');
        await panel.getByRole('checkbox').first().check();
        await panel.getByRole('button', { name: 'Revenir au résumé' }).click();
        await panel.getByRole('button', { name: 'Capturer 20 pages' }).click();
        // 19 pages ajoutées, 1 en échec (404)
        const err = await finDeSerie(page, x, 20, 150000);
        ok(
          /19 pages ajoutées\. « Page absente » n’a pas pu être capturée : page introuvable\./.test(err),
          `7. erreur : titre et raison (${err.slice(0, 140)})`,
        );
        ok((await badge()) === 1, `7. badge : 1 page en échec (${await badge()})`);
        await shot(page, 'erreur');
        // Réessayer : seulement la page en échec (toujours introuvable)
        const avant = (await journal()).length;
        await panel.getByRole('button', { name: 'Réessayer' }).click();
        await page.waitForTimeout(4000);
        await panel.waitFor({ timeout: 20000 });
        const visites = await fetch(`${BANC}/__risques`).then(() => null);
        void visites;
        const err2 = sp(await panel.innerText());
        ok(
          /« Page absente » n’a pas pu être capturée/.test(err2) &&
            (await x.pages(20)) &&
            !(await x.pages(21).catch(() => false)),
          '7. « Réessayer » ne relance que la page en échec (aucune page de plus)',
        );
        void avant;
        await panel.getByRole('button', { name: 'Vérifier et envoyer' }).waitFor();
      },
    },
    async (review) => {
      const t = sp(
        await review
          .getByRole('region', { name: 'Pages du site non ajoutées' })
          .innerText()
          .catch(() => ''),
      );
      ok(
        /Page absente N’a pas pu être capturée : page introuvable/.test(t),
        `8. Vérifier avant l’envoi : « N’a pas pu être capturée : page introuvable » (${t.slice(0, 120)})`,
      );
    },
    { kind: 'sandbox' },
  );
  ok(!r2.erreur, `grand site sans erreur (${r2.erreur ?? 'aucune'})`);
  ok(
    r2.pages.length === 20 && !r2.pages.some((p) => /absente/.test(p.url)),
    `5. 20 pages au plus par passe ; la page introuvable n’est pas capturée (${r2.pages.length} pages)`,
  );

  // Sandbox sans pages liées, une déconnexion seule : « Liens ignorés par sécurité (1) », jamais « 0 »
  const r3 = await capturer(
    {
      id: 'seule',
      nom: 'Page seule',
      depart: '/seule',
      pret: (p) => p.getByRole('heading', { name: 'Page seule' }).waitFor(),
      gestes: async () => {},
    },
    async (review) => {
      const g = review.locator('section.grp.na');
      await g.waitFor({ timeout: 8000 }).catch(() => {});
      const r = await g
        .evaluate((sec) => ({
          titre: sec.querySelector('h2')?.textContent,
          // Icône shield de Lucide, reconnue à son tracé
          icone: /M20 13c0 5-3\.5/.test(sec.querySelector('.gi svg')?.innerHTML ?? '') ? 'shield' : 'autre',
          lignes: [...sec.querySelectorAll('.na-row')].map((l) => l.innerText.replace(/\s+/g, ' ')),
          cnt: sec.querySelector('.cnt')?.textContent,
          texte: sec.innerText.replace(/\s+/g, ' '),
        }))
        .catch(() => null);
      ok(
        r &&
          r.titre === 'Liens ignorés par sécurité' &&
          r.cnt === '1' &&
          r.lignes.join('|') === 'Se déconnecter déconnexion' &&
          !/lien ignoré par sécurité/.test(r.lignes.join(' ')) &&
          r.icone === 'shield' &&
          !/partenaire/i.test(r.texte) &&
          (await review.getByRole('region', { name: 'Pages du site non ajoutées' }).count()) === 0,
        `Vérifier : une déconnexion seule donne « Liens ignorés par sécurité (1) », icône shield, les liens seulement (sans sous-titre répété), sans page ni autre site (${JSON.stringify(r)})`,
      );
      if (SHOTS) await review.screenshot({ path: `${SHOTS}/autres-pages-liens-seuls.png`, fullPage: true });
    },
    { kind: 'sandbox' },
  );
  ok(!r3.erreur, `page seule sans erreur (${r3.erreur ?? 'aucune'})`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
