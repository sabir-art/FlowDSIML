/**
 * Banc du 25 décembre (soir) : trois sites publics riches et de familles différentes, pour le banc
 * `vrais-sites.cjs` : un tableau de bord d'administration (React, onglets, tableaux, fenêtre), une boutique de
 * démonstration (fiches produit, variantes, panier) et un site de documentation (menu latéral, onglets de code).
 * Aucun compte, aucune saisie : seulement des clics qu'un auteur ferait pour montrer le site.
 *
 * Chaque site : `url`, `pret` (la page est utilisable), `neutre` (où cliquer sans effet, pour l'essai de
 * la pause) et ses `gestes` (ce que ferait une personne ; `nav` : le geste change de page).
 */
module.exports = ({ clic, pause }) => {
  /** Comme `clic`, après avoir fermé (Échap) le menu que le geste précédent a laissé ouvert, comme le ferait une personne. */
  const clicApresEchap = (nom, cible, extra = {}) => {
    const g = clic(nom, cible, extra);
    return {
      ...g,
      faire: async (page) => {
        await page.keyboard.press('Escape');
        await pause(400);
        return g.faire(page);
      },
    };
  };
  return [
    // ── Tableau de bord d'administration : cartes de chiffres, graphiques SVG, onglets, liste de tâches, fenêtre ──
    {
      id: 'tableau-shadcn',
      famille: 'tableau de bord',
      url: 'https://shadcn-admin.netlify.app/',
      pret: async (p) => {
        await p.locator('a[href="/tasks"]').first().waitFor({ timeout: 60000 });
        await pause(4000);
      },
      neutre: null,
      gestes: [
        clic('onglet « Analytics » du tableau de bord', (p) => p.getByRole('tab', { name: 'Analytics' })),
        clic('menu « Tasks » (liste de tâches en tableau)', 'a[href="/tasks"]', { nav: true }),
        clic('en-tête de colonne « Title » (menu de tri)', (p) =>
          p.getByRole('button', { name: /^title$/i }).first(),
        ),
        clicApresEchap('menu « Users » (tableau d’utilisateurs), menu de tri refermé', 'a[href="/users"]', {
          nav: true,
        }),
        clic('bouton « Add User » (fiche dans une fenêtre)', (p) =>
          p.getByRole('button', { name: /add user/i }).first(),
        ),
      ],
    },
    // ── Boutique de démonstration : grille de produits, fiche, choix d'une variante, panier ──
    {
      id: 'boutique-saleor',
      famille: 'boutique',
      url: 'https://demo.saleor.io/en/default',
      pret: async (p) => {
        await p.locator('a[href$="/products/dash-force"]').first().waitFor({ timeout: 60000 });
        await pause(4000);
      },
      neutre: null,
      gestes: [
        clic('produit « Dash Force » (fiche produit)', 'a[href$="/products/dash-force"]', { nav: true }),
        clic('taille « 40 »', 'button[aria-label="Size 40"]'),
        clic('bouton « Add to bag »', (p) =>
          p.getByRole('button', { name: 'Add to bag', exact: true }).first(),
        ),
        clic('bouton du panier, en haut', (p) => p.getByRole('button', { name: /view bag/i }).first()),
        // Le panier s'ouvre dans un volet qui recouvre le menu : Échap le referme, comme le ferait une personne
        clicApresEchap('catégorie « Sneakers », panier refermé', 'a[href$="/categories/sneakers"]', {
          nav: true,
        }),
      ],
    },
    // ── Documentation : menu latéral repliable, onglets de commandes, blocs de code, table des matières ──
    {
      id: 'docs-docusaurus',
      famille: 'documentation',
      url: 'https://docusaurus.io/docs',
      pret: async (p) => {
        await p.locator('a[href="/docs/installation"]').first().waitFor({ timeout: 60000 });
        await pause(3000);
      },
      neutre: 'h1',
      gestes: [
        clic('menu latéral « Installation »', 'a[href="/docs/installation"]', { nav: true }),
        clic('onglet de commande « Yarn »', (p) => p.getByRole('tab', { name: /^yarn$/i }).first()),
        clic('catégorie « Guides » du menu latéral (déplier)', (p) =>
          p.getByRole('button', { name: /expand sidebar category 'guides'/i }).first(),
        ),
        // Déplier « Guides » replie la catégorie où se trouve « Configuration » dans le menu : le lien du menu
        // n'est plus atteignable. On suit donc le lien « Next » en bas de page, qui mène à la même page
        clic(
          'lien « Next » en bas de page (vers « Configuration »)',
          (p) => p.locator('a.pagination-nav__link--next[href="/docs/configuration"]').first(),
          { nav: true },
        ),
        clic('entrée de la table des matières', '.table-of-contents a >> nth=1'),
      ],
    },
  ];
};
