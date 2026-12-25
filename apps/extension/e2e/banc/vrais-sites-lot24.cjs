/**
 * Banc du 25 décembre : tableaux de bord et applications de gestion riches, avec une démo publique sans compte
 * (supervision, mesure d'audience, gabarits d'administration Vue et React, ressources humaines), pour le banc
 * `vrais-sites.cjs`. Les seuls identifiants saisis sont ceux que la démo publie elle-même sur sa page de
 * connexion : ils sont lus dans la page au moment du banc, jamais écrits ici.
 *
 * Chaque site : `url`, `pret` (la page est utilisable), `neutre` (où cliquer sans effet, pour l'essai de
 * la pause) et ses `gestes` (ce que ferait une personne ; `nav` : le geste change de page).
 */
module.exports = ({ clic, pause }) => [
  // ── Supervision : panneaux de graphiques, menu repliable, cadres dans la page d'accueil ──
  {
    id: 'supervision-grafana',
    famille: 'tableau de bord',
    url: 'https://play.grafana.org/',
    pret: async (p) => {
      await p.locator('a[href="/dashboards"]').first().waitFor({ timeout: 60000 });
      await pause(6000);
    },
    neutre: null,
    gestes: [
      clic('sélecteur de période du tableau de bord', '[data-testid="data-testid TimePicker Open Button"]'),
      clic('menu « Dashboards » (liste des tableaux de bord)', 'a[href="/dashboards"]', { nav: true }),
      clic('dossier « Examples »', 'a[href*="/dashboards/f/"]', { nav: true }),
    ],
  },
  // ── Mesure d'audience : courbe, cartes de chiffres, onglets, filtres dans l'adresse ──
  {
    id: 'audience-plausible',
    famille: 'tableau de bord',
    url: 'https://plausible.io/plausible.io',
    pret: async (p) => {
      await p
        .getByRole('button', { name: /^sources$/i })
        .first()
        .waitFor({ timeout: 60000 });
      await pause(4000);
    },
    neutre: null,
    gestes: [
      clic('onglet « Sources »', (p) => p.getByRole('button', { name: /^sources$/i }).first()),
      clic('source « Google » (filtre ajouté dans l’adresse)', 'a[href*="f=is,source,Google"]'),
      clic('onglet « Countries »', (p) => p.getByRole('button', { name: /^countries$/i }).first()),
      clic('période (liste déroulante)', (p) =>
        p.getByRole('button', { name: /last 28 days|days|month/i }).first(),
      ),
    ],
  },
  // ── Gabarit d'administration Vue (PrimeVue) : tableau paginé, graphiques sur canevas, fiche modale ──
  {
    id: 'admin-sakai',
    famille: 'administration',
    url: 'https://sakai.primevue.org/',
    pret: async (p) => {
      await p.locator('a[href="/uikit/table"]').first().waitFor({ timeout: 60000 });
      await pause(3000);
    },
    neutre: null,
    gestes: [
      clic('menu « Table »', 'a[href="/uikit/table"]', { nav: true }),
      clic('première ligne du tableau', '.p-datatable tbody tr >> nth=0'),
      clic('menu « Chart » (graphiques dessinés sur canevas)', 'a[href="/uikit/charts"]', { nav: true }),
      clic('menu « Crud » (liste de produits)', 'a[href="/pages/crud"]', { nav: true }),
      clic('bouton « New » (fiche dans une fenêtre)', (p) =>
        p.getByRole('button', { name: /^new$/i }).first(),
      ),
    ],
  },
  // ── Gabarit d'administration React (Ant Design Pro) : 17 canevas, onglets, menu à sous-menus ──
  {
    id: 'admin-antpro',
    famille: 'administration',
    url: 'https://preview.pro.ant.design/dashboard/analysis',
    pret: async (p) => {
      await p.locator('a[href="/dashboard/monitor"]').first().waitFor({ timeout: 60000 });
      await pause(5000);
    },
    neutre: null,
    gestes: [
      clic('onglet du graphique (second onglet)', '[id="rc-tabs-0-tab-views"]'),
      clic('menu « page de supervision »', 'a[href="/dashboard/monitor"]', { nav: true }),
      clic('menu « plan de travail »', 'a[href="/dashboard/workplace"]', { nav: true }),
    ],
  },
  // ── Ressources humaines : connexion de démonstration, menu latéral, liste de fiches ──
  {
    id: 'rh-orangehrm',
    famille: 'gestion',
    url: 'https://opensource-demo.orangehrmlive.com/',
    pret: (p) => p.locator('input[name="username"]').waitFor({ timeout: 60000 }),
    neutre: null,
    gestes: [
      {
        nom: 'identifiants publiés sur la page de connexion de la démo, puis « Login »',
        saisie: true,
        nav: true,
        faire: async (p) => {
          // Lus dans la page (« Username : … Password : … »), jamais écrits ici
          const texte = await p.locator('body').innerText();
          const nom = /Username\s*:\s*(\S+)/i.exec(texte)?.[1];
          const passe = /Password\s*:\s*(\S+)/i.exec(texte)?.[1];
          if (!nom || !passe) throw new Error('identifiants de démonstration introuvables sur la page');
          await p.locator('input[name="username"]').click({ delay: 120 });
          await p.keyboard.type(nom);
          await p.locator('input[name="password"]').click({ delay: 120 });
          await p.keyboard.type(passe);
          await pause(400);
          await p.locator('button[type="submit"]').first().click({ delay: 120 });
          await p.locator('.oxd-sidepanel').first().waitFor({ timeout: 60000 });
        },
      },
      clic('menu « PIM » (liste des salariés fictifs)', 'a[href*="pim/viewPimModule"]', { nav: true }),
      clic('première fiche de la liste', '.oxd-table-card >> nth=0', { nav: true }),
      clic('menu « Leave » (congés)', 'a[href*="leave/viewLeaveModule"]', { nav: true }),
    ],
  },
];
