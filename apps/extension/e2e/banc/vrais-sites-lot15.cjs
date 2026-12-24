/**
 * Lot 15 : autres vrais sites publics pour le banc `vrais-sites.cjs`, sans compte ni paiement.
 * Familles demandées par le chef d'orchestre : site d'administration de démonstration, documentation avec
 * onglets, glisser-déposer, page longue à chargement progressif, formulaire à plusieurs étapes, site lent.
 * Seuls des identifiants de démonstration publiés par le site lui-même sont saisis.
 *
 * Chaque site : `url`, `pret` (la page est utilisable), `neutre` (où cliquer sans effet, pour l'essai de
 * la pause) et ses `gestes` (ce que ferait une personne ; `nav` : le geste change de page).
 */
module.exports = ({ clic, pause }) => [
  // ── Administration de démonstration ──
  {
    id: 'admin-react',
    famille: 'administration de démonstration',
    url: 'https://marmelab.com/react-admin-demo/',
    pret: (p) => p.locator('input[name="username"]').waitFor({ timeout: 30000 }),
    neutre: null,
    gestes: [
      {
        nom: 'identifiants de démonstration (demo / demo) puis « Sign in »',
        saisie: true,
        nav: true,
        faire: async (p) => {
          await p.locator('input[name="username"]').click({ delay: 120 });
          await p.keyboard.type('demo');
          await p.locator('input[name="password"]').click({ delay: 120 });
          await p.keyboard.type('demo');
          await pause(500);
          await p.getByRole('button', { name: /sign in/i }).click({ delay: 120 });
          await p.getByRole('menuitem').first().waitFor({ timeout: 30000 });
        },
      },
      clic('menu « Posters » (changement d’écran sans rechargement)', (p) =>
        p.getByRole('menuitem', { name: /posters/i }).first(),
      ),
      clic('menu « Customers » (liste de personnes fictives)', (p) =>
        p.getByRole('menuitem', { name: /customers/i }).first(),
      ),
    ],
  },
  {
    id: 'admin-lte',
    famille: 'administration de démonstration',
    url: 'https://adminlte.io/themes/v3/index.html',
    pret: (p) => p.locator('.main-sidebar').waitFor({ timeout: 30000 }),
    neutre: '.content-header h1',
    gestes: [
      clic('titre du tableau de bord', '.content-header h1'),
      clic('bouton qui replie la barre latérale', '[data-widget="pushmenu"]'),
      clic('bouton qui replie une carte', '.card [data-card-widget="collapse"]'),
      clic(
        'lien « Widgets » (autre page)',
        (p) => p.locator('.nav-sidebar a[href*="widgets.html"]').first(),
        {
          nav: true,
        },
      ),
      clic('titre de la page « Widgets »', '.content-header h1'),
    ],
  },
  // ── Documentation avec onglets ──
  {
    id: 'doc-onglets',
    famille: 'documentation avec onglets',
    url: 'https://getbootstrap.com/docs/5.3/components/navs-tabs/',
    pret: (p) => p.locator('#nav-profile-tab').waitFor({ timeout: 30000 }),
    neutre: 'h1',
    gestes: [
      clic('titre', 'h1'),
      clic('onglet « Profile » d’un exemple', '#nav-profile-tab'),
      clic('onglet « Contact » du même exemple', '#nav-contact-tab'),
      clic('lien du sommaire vers une autre page', 'a[href$="/components/modal/"]', {
        nav: true,
      }),
      clic('titre de la page d’arrivée', 'h1'),
    ],
  },
  {
    id: 'doc-code',
    famille: 'documentation avec onglets',
    url: 'https://vite.dev/guide/',
    pret: (p) => p.locator('h1').first().waitFor({ timeout: 30000 }),
    neutre: 'h1',
    gestes: [
      clic('titre', 'h1'),
      clic('onglet « Yarn » d’un bloc de commandes', (p) =>
        p.locator('.vp-code-group .tabs label', { hasText: /^yarn$/i }).first(),
      ),
      clic('onglet « pnpm » du même bloc', (p) =>
        p.locator('.vp-code-group .tabs label', { hasText: /^pnpm$/i }).first(),
      ),
      clic('lien du menu vers « Features »', (p) => p.locator('aside a[href$="/guide/features"]').first(), {
        nav: true,
      }),
      clic('titre de la page d’arrivée', 'h1'),
    ],
  },
  // ── Glisser-déposer ──
  {
    id: 'glisser-liste',
    famille: 'glisser-déposer',
    url: 'https://sortablejs.github.io/Sortable/',
    pret: (p) => p.locator('#example1 .list-group-item').first().waitFor({ timeout: 30000 }),
    neutre: 'h1',
    gestes: [
      clic('titre', 'h1'),
      {
        nom: 'glisser le premier élément de la liste sous le troisième',
        glisser: true,
        faire: async (p) => {
          const items = p.locator('#example1 .list-group-item');
          await items.first().scrollIntoViewIfNeeded();
          const a = await items.nth(0).boundingBox();
          const c = await items.nth(2).boundingBox();
          await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
          await p.mouse.down();
          await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2 + 4, { steps: 12 });
          await pause(200);
          await p.mouse.up();
        },
      },
      clic('élément déplacé', '#example1 .list-group-item'),
    ],
  },
  {
    id: 'glisser-cadre',
    famille: 'glisser-déposer',
    url: 'https://jqueryui.com/sortable/',
    pret: (p) =>
      p.frameLocator('iframe.demo-frame').locator('#sortable li').first().waitFor({ timeout: 30000 }),
    neutre: 'h1.entry-title',
    gestes: [
      clic('titre', 'h1.entry-title'),
      {
        nom: 'clic sur un élément de la liste, dans un cadre du même site',
        cadre: true,
        faire: (p) =>
          p
            .frameLocator('iframe.demo-frame')
            .locator('#sortable li')
            .nth(1)
            .click({ timeout: 8000, delay: 120 }),
      },
      {
        nom: 'glisser un élément de la liste dans le cadre',
        glisser: true,
        cadre: true,
        faire: (p) => {
          const li = p.frameLocator('iframe.demo-frame').locator('#sortable li');
          return li.nth(0).dragTo(li.nth(3));
        },
      },
    ],
  },
  // ── Page longue à chargement progressif ──
  {
    id: 'page-longue',
    famille: 'page longue à chargement progressif',
    url: 'https://quotes.toscrape.com/scroll',
    pret: (p) => p.locator('.quote').first().waitFor({ timeout: 30000 }),
    neutre: 'h1',
    gestes: [
      clic('première citation', '.quote .text'),
      {
        nom: 'défilement jusqu’à charger la suite, puis clic sur une citation arrivée après',
        faire: async (p) => {
          const avant = await p.locator('.quote').count();
          for (let i = 0; i < 8 && (await p.locator('.quote').count()) <= avant; i++) {
            await p.mouse.wheel(0, 1500);
            await pause(700);
          }
          await p.locator('.quote .text').last().click({ timeout: 8000, delay: 120 });
        },
      },
      clic('auteur de la dernière citation', (p) => p.locator('.quote .author').last()),
    ],
  },
  {
    id: 'catalogue',
    famille: 'page longue à chargement progressif',
    url: 'https://books.toscrape.com/',
    pret: (p) => p.locator('article.product_pod').first().waitFor({ timeout: 30000 }),
    neutre: 'h1',
    gestes: [
      clic('titre de la page', 'h1'),
      clic('premier livre (fiche)', 'article.product_pod h3 a', { nav: true }),
      clic('titre de la fiche', '.product_main h1'),
      clic('retour au catalogue par le fil d’Ariane', '.breadcrumb a[href$="index.html"]', { nav: true }),
      clic('page suivante du catalogue', '.pager .next a', { nav: true }),
    ],
  },
  // ── Formulaire à plusieurs étapes ──
  {
    id: 'formulaire',
    famille: 'formulaire à plusieurs étapes',
    url: 'https://www.selenium.dev/selenium/web/web-form.html',
    pret: (p) => p.locator('#my-text-id').waitFor({ timeout: 30000 }),
    neutre: 'h1',
    // Valeurs d'essai inventées, saisies pendant la capture
    secret: 'motdepasse-fictif',
    gestes: [
      {
        nom: 'saisie d’un texte et d’un mot de passe d’essai',
        saisie: true,
        faire: async (p) => {
          await p.locator('#my-text-id').click({ delay: 120 });
          await p.keyboard.type('Atelier Durand');
          await pause(500);
          await p.locator('input[name="my-password"]').click({ delay: 120 });
          await p.keyboard.type('motdepasse-fictif');
        },
      },
      {
        nom: 'choix dans une liste déroulante',
        faire: async (p) => {
          await p.locator('select[name="my-select"]').selectOption('2');
        },
      },
      clic('case à cocher', '#my-check-2'),
      clic('bouton radio', '#my-radio-2'),
      clic('bouton « Submit » (page de confirmation)', 'button[type="submit"]', { nav: true }),
      clic('message de confirmation', '#message'),
    ],
  },
  {
    id: 'formulaire-etapes',
    famille: 'formulaire à plusieurs étapes',
    url: 'https://www.w3schools.com/howto/tryit.asp?filename=tryhow_js_form_steps',
    pret: (p) => p.frameLocator('#iframeResult').locator('#nextBtn').waitFor({ timeout: 30000 }),
    neutre: null,
    gestes: [
      {
        nom: 'étape 1 du formulaire, dans un cadre du même site : saisie puis « Next »',
        cadre: true,
        saisie: true,
        faire: async (p) => {
          const f = p.frameLocator('#iframeResult');
          await f.locator('input[placeholder="First name..."]').click({ delay: 120 });
          await p.keyboard.type('Camille');
          await f.locator('input[placeholder="Last name..."]').click({ delay: 120 });
          await p.keyboard.type('Durand');
          await pause(500);
          await f.locator('#nextBtn').click({ delay: 120 });
        },
      },
      {
        nom: 'étape 2 : « Previous » puis « Next »',
        cadre: true,
        faire: async (p) => {
          const f = p.frameLocator('#iframeResult');
          await f.locator('#prevBtn').click({ delay: 120 });
          await pause(600);
          await f.locator('#nextBtn').click({ delay: 120 });
        },
      },
    ],
  },
  // ── Site lent ──
  {
    id: 'site-lent',
    famille: 'site lent',
    // Page dont les ressources mettent très longtemps à répondre : son chargement ne finit pas avant 30 s
    url: 'https://the-internet.herokuapp.com/slow',
    pret: (p) => p.locator('h3').waitFor({ timeout: 30000 }),
    neutre: 'h3',
    gestes: [
      clic('titre, pendant que la page charge encore', 'h3'),
      clic('paragraphe, pendant que la page charge encore', '.example p'),
    ],
  },
];
