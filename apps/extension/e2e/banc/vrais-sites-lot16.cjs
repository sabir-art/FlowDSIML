/**
 * Lot 16 : vrais sites publics riches en éditeurs de texte, tableaux, cartes et graphiques (canevas), et
 * sites en français, pour le banc `vrais-sites.cjs`. Sans compte ni paiement ; les textes saisis sont
 * inventés.
 *
 * Chaque site : `url`, `pret` (la page est utilisable), `neutre` (où cliquer sans effet, pour l'essai de
 * la pause) et ses `gestes` (ce que ferait une personne ; `nav` : le geste change de page).
 */
module.exports = ({ clic, pause }) => [
  // ── Éditeurs de texte ──
  {
    id: 'editeur-prosemirror',
    famille: 'éditeur de texte',
    url: 'https://prosemirror.net/examples/basic/',
    pret: (p) => p.locator('.ProseMirror').first().waitFor({ timeout: 30000 }),
    neutre: 'h1',
    gestes: [
      {
        nom: 'saisie d’une phrase dans l’éditeur',
        saisie: true,
        faire: async (p) => {
          await p.locator('.ProseMirror').first().click({ delay: 120 });
          await p.keyboard.type('Phrase d’essai du banc. ');
        },
      },
      clic('bouton « gras » du menu (icône seule)', '.ProseMirror-menubar .ProseMirror-menuitem >> nth=2'),
      clic('menu déroulant « Insert »', (p) =>
        p.locator('.ProseMirror-menu-dropdown', { hasText: 'Insert' }).first(),
      ),
      clic('titre de la page', 'h1'),
    ],
  },
  {
    id: 'editeur-lexical',
    famille: 'éditeur de texte',
    url: 'https://playground.lexical.dev/',
    pret: (p) => p.locator('[contenteditable="true"]').first().waitFor({ timeout: 30000 }),
    neutre: null,
    gestes: [
      {
        nom: 'saisie d’une phrase dans l’éditeur',
        saisie: true,
        faire: async (p) => {
          await p.locator('[contenteditable="true"]').first().click({ delay: 120 });
          await p.keyboard.press('End');
          await p.keyboard.type(' Phrase d’essai du banc.');
        },
      },
      clic('bouton « gras » de la barre d’outils', 'button.toolbar-item[aria-label*="bold" i]'),
      clic('menu « Insert » de la barre d’outils', (p) =>
        p.locator('button.toolbar-item', { hasText: 'Insert' }).first(),
      ),
      clic('entrée « Horizontal Rule » du menu', (p) =>
        p.locator('.dropdown .item', { hasText: 'Horizontal Rule' }).first(),
      ),
    ],
  },
  {
    id: 'editeur-cadre',
    famille: 'éditeur de texte',
    url: 'https://www.tiny.cloud/docs/tinymce/latest/basic-example/',
    pret: (p) => p.locator('.tox-tinymce').first().waitFor({ timeout: 40000 }),
    neutre: 'h1',
    gestes: [
      clic('titre de la page', 'h1'),
      {
        nom: 'saisie dans l’éditeur, qui vit dans un cadre du même site',
        saisie: true,
        cadre: true,
        faire: async (p) => {
          const corps = p.frameLocator('.tox-edit-area iframe').first().locator('body');
          await corps.scrollIntoViewIfNeeded({ timeout: 8000 });
          await corps.click({ delay: 120, timeout: 8000 });
          await p.keyboard.type('Phrase d’essai du banc. ');
        },
      },
      clic(
        'bouton « gras » de la barre d’outils de l’éditeur',
        '.tox-toolbar__group button[aria-label*="Bold" i]',
      ),
    ],
  },
  // ── Tableaux ──
  {
    id: 'tableau-datatables',
    famille: 'tableau',
    url: 'https://datatables.net/examples/basic_init/zero_configuration.html',
    pret: (p) => p.locator('#example tbody tr').first().waitFor({ timeout: 30000 }),
    neutre: 'h1',
    gestes: [
      clic('en-tête de colonne « Age » (tri)', (p) =>
        p.locator('#example thead th', { hasText: 'Age' }).first(),
      ),
      {
        nom: 'recherche dans le tableau',
        saisie: true,
        faire: async (p) => {
          await p.locator('div.dt-search input, #example_filter input').first().click({ delay: 120 });
          await p.keyboard.type('London');
        },
      },
      clic('une ligne du tableau', '#example tbody tr >> nth=1'),
      clic('page suivante du tableau', 'button.dt-paging-button.next, a.paginate_button.next'),
    ],
  },
  {
    id: 'tableau-tabulator',
    famille: 'tableau',
    url: 'https://tabulator.info/examples/6.3',
    pret: (p) => p.locator('.tabulator .tabulator-row').first().waitFor({ timeout: 30000 }),
    neutre: 'h1',
    gestes: [
      clic('en-tête de colonne « Name » (tri)', (p) =>
        p.locator('.tabulator').first().locator('.tabulator-col', { hasText: 'Name' }).first(),
      ),
      clic('cellule d’une ligne', (p) => p.locator('.tabulator').first().locator('.tabulator-cell').nth(8)),
      clic('titre de la page', 'h1'),
    ],
  },
  // ── Cartes et graphiques (canevas) ──
  {
    id: 'carte-leaflet',
    famille: 'carte',
    url: 'https://leafletjs.com/examples/quick-start/example.html',
    pret: (p) => p.locator('.leaflet-container').waitFor({ timeout: 30000 }),
    neutre: null,
    gestes: [
      clic('bouton « zoom avant » de la carte', '.leaflet-control-zoom-in'),
      clic('marqueur de la carte (ouvre une bulle)', '.leaflet-marker-icon'),
      {
        nom: 'glisser la carte',
        glisser: true,
        faire: async (p) => {
          const b = await p.locator('.leaflet-container').boundingBox();
          await p.mouse.move(b.x + b.width * 0.6, b.y + b.height * 0.6);
          await p.mouse.down();
          await p.mouse.move(b.x + b.width * 0.4, b.y + b.height * 0.45, { steps: 12 });
          await pause(200);
          await p.mouse.up();
        },
      },
      clic('clic sur la carte (bulle de coordonnées)', (p) => p.locator('.leaflet-container')),
    ],
  },
  {
    id: 'carte-osm',
    famille: 'carte',
    url: 'https://www.openstreetmap.org/#map=13/48.8566/2.3522',
    pret: (p) => p.locator('#map img.leaflet-tile-loaded').first().waitFor({ timeout: 40000 }),
    neutre: null,
    gestes: [
      clic('bouton « zoom avant » (icône seule)', '.zoom.leaflet-control a >> nth=0'),
      clic('bouton « Couches » (icône seule, ouvre un panneau)', '.control-layers a'),
      {
        nom: 'glisser la carte',
        glisser: true,
        faire: async (p) => {
          const b = await p.locator('#map').boundingBox();
          await p.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.6);
          await p.mouse.down();
          await p.mouse.move(b.x + b.width * 0.35, b.y + b.height * 0.45, { steps: 12 });
          await pause(200);
          await p.mouse.up();
        },
      },
    ],
  },
  {
    id: 'graphique-chartjs',
    famille: 'graphique (canevas)',
    url: 'https://www.chartjs.org/docs/latest/samples/bar/vertical.html',
    pret: (p) => p.locator('canvas').first().waitFor({ timeout: 30000 }),
    neutre: 'h1',
    gestes: [
      clic('bouton « Randomize » (le graphique change)', (p) =>
        p.locator('a.chart-action', { hasText: 'Randomize' }).first(),
      ),
      clic('bouton « Add Dataset »', (p) => p.locator('a.chart-action', { hasText: 'Add Dataset' }).first()),
      clic('clic sur le graphique (canevas)', (p) => p.locator('canvas').first()),
      clic(
        'lien du menu vers un autre graphique',
        (p) => p.locator('a[href$="/samples/bar/horizontal.html"]').first(),
        {
          nav: true,
        },
      ),
    ],
  },
  {
    id: 'graphique-cadre',
    famille: 'graphique (canevas)',
    url: 'https://echarts.apache.org/examples/en/editor.html?c=line-simple',
    pret: (p) => p.frameLocator('iframe').first().locator('canvas').first().waitFor({ timeout: 40000 }),
    neutre: null,
    gestes: [
      {
        nom: 'clic sur le graphique, dessiné dans un cadre du même site',
        cadre: true,
        faire: (p) =>
          p.frameLocator('iframe').first().locator('canvas').first().click({ delay: 120, timeout: 8000 }),
      },
      clic('bouton « Run » de l’éditeur de code', 'a.btn.run'),
    ],
  },
  // ── Sites en français ──
  {
    id: 'fr-service-public',
    famille: 'site en français',
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F1342',
    pret: (p) => p.locator('h1').first().waitFor({ timeout: 30000 }),
    neutre: 'h1',
    gestes: [
      clic('bandeau de cookies : « Refuser »', (p) => p.getByRole('button', { name: 'Refuser' }).first()),
      clic('titre de la fiche', 'h1'),
      clic('premier volet dépliable de la fiche (accordéon)', 'main button[aria-expanded="false"]'),
      clic('second volet dépliable', 'main button[aria-expanded="false"]'),
      clic('lien vers une autre fiche du site', 'main a[href*="/particuliers/vosdroits/"]', { nav: true }),
    ],
  },
  {
    id: 'fr-insee',
    famille: 'site en français',
    url: 'https://www.insee.fr/fr/statistiques/2381474',
    pret: (p) => p.locator('table').first().waitFor({ timeout: 30000 }),
    neutre: 'h1',
    gestes: [
      clic('titre de la page', 'h1'),
      clic('cellule du tableau de chiffres', 'table tbody tr >> nth=2'),
      clic('lien « Niveaux géographiques » (autre page)', 'a.lien.titre-categorie', { nav: true }),
    ],
  },
  {
    id: 'fr-wikipedia-tableau',
    famille: 'site en français',
    url: 'https://fr.wikipedia.org/wiki/Liste_des_pays_par_population',
    pret: (p) => p.locator('table.wikitable.sortable tbody tr').nth(3).waitFor({ timeout: 40000 }),
    neutre: 'h1',
    gestes: [
      clic('en-tête triable du grand tableau', 'table.wikitable.sortable th >> nth=1'),
      clic('ligne du tableau', 'table.wikitable.sortable tbody tr >> nth=3'),
      clic(
        'lien vers l’article d’un pays',
        'table.wikitable.sortable tbody tr >> nth=1 >> a:not(.mw-file-description) >> nth=0',
        {
          nav: true,
        },
      ),
      clic('titre de l’article d’arrivée', 'h1'),
    ],
  },
];
