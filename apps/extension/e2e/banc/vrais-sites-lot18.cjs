/**
 * Lot 18 : logiciels métier en ligne qui ont une démo publique sans compte (CRM, gestion, parc, agenda,
 * tableur), pour le banc `vrais-sites.cjs`. Les seuls identifiants saisis sont ceux que la démo publie
 * elle-même sur sa page de connexion ; les textes saisis sont inventés.
 *
 * Chaque site : `url`, `pret` (la page est utilisable), `neutre` (où cliquer sans effet, pour l'essai de
 * la pause) et ses `gestes` (ce que ferait une personne ; `nav` : le geste change de page).
 */
module.exports = ({ clic, pause }) => [
  // ── CRM et gestion ──
  {
    id: 'crm-espo',
    famille: 'CRM',
    url: 'https://demo.espocrm.com/',
    pret: (p) => p.locator('a[href="#Account"]').first().waitFor({ timeout: 45000 }),
    neutre: null,
    gestes: [
      clic('menu « Accounts » (liste de sociétés fictives)', 'a[href="#Account"]'),
      clic('première société de la liste (fiche)', '.list-container tbody tr a.link >> nth=0'),
      clic('menu « Opportunities »', 'a[href="#Opportunity"]'),
      clic('menu « Calendar » (agenda du CRM)', 'a[href="#Calendar"]'),
    ],
  },
  {
    id: 'gestion-dolibarr',
    famille: 'gestion (en français)',
    url: 'https://demo.dolibarr.org/public/demo/index.php',
    pret: (p) => p.locator('a[href*="urlfrom"]').first().waitFor({ timeout: 45000 }),
    neutre: null,
    gestes: [
      clic('profil de démonstration « Société ou indépendant faisant du service »', 'a[href*="urlfrom"]', {
        nav: true,
      }),
      {
        nom: 'connexion avec le compte de démonstration proposé par la page',
        nav: true,
        faire: async (p) => {
          // Le compte de démonstration est lu dans la page, jamais écrit ici : l'identifiant y est déjà
          // saisi, et le mot de passe publié par la démo est le même mot
          const mdp = p.locator('input[name="password"]');
          await mdp.waitFor({ timeout: 30000 });
          const identifiant = await p.locator('input[name="username"]').inputValue();
          await mdp.click({ delay: 120 });
          await p.keyboard.press('Control+A');
          await p.keyboard.type(identifiant);
          await pause(300);
          await p.locator('input[type="submit"]').first().click({ delay: 120 });
          await p.locator('a.tmenu, a.tmenulabel, .tmenudiv').first().waitFor({ timeout: 45000 });
        },
      },
      clic(
        'menu « Tiers »',
        (p) => p.locator('a.tmenu, a.tmenulabel', { hasText: /^\s*Tiers\s*$/ }).first(),
        {
          nav: true,
        },
      ),
      clic(
        'entrée « Liste » du menu de gauche',
        'a.vsmenu[href*="societe/list.php"], a[href*="societe/list.php"]',
        { nav: true },
      ),
    ],
  },
  {
    id: 'parc-snipeit',
    famille: 'gestion de parc',
    url: 'https://demo.snipeitapp.com/login',
    pret: (p) => p.locator('input[name="username"]').waitFor({ timeout: 45000 }),
    neutre: null,
    gestes: [
      {
        nom: 'identifiants publiés sur la page d’accueil de la démo, puis « Login »',
        saisie: true,
        nav: true,
        faire: async (p) => {
          // Lus dans la page (« Use any of the following credentials… : nom / mot de passe »), jamais écrits ici
          const texte = await p.locator('body').innerText();
          const [, nom, passe] = /credentials[^\n]*\n+\s*(\S+)\s*\/\s*(\S+)/i.exec(texte) ?? [];
          if (!nom) throw new Error('identifiants de démonstration introuvables sur la page');
          await p.locator('input[name="username"]').click({ delay: 120 });
          await p.keyboard.type(nom);
          await p.locator('input[name="password"]').click({ delay: 120 });
          await p.keyboard.type(passe);
          await pause(400);
          await p.locator('button[type="submit"]').first().click({ delay: 120 });
          await p.locator('.main-sidebar, #sidebar, .sidebar-menu').first().waitFor({ timeout: 45000 });
        },
      },
      clic('entrée « Assets » du menu', 'a[href$="/hardware"]', { nav: true }),
      clic('première ligne du tableau des équipements', 'table tbody tr >> nth=0'),
    ],
  },
  // ── Agenda ──
  {
    id: 'agenda-tui',
    famille: 'agenda',
    url: 'https://nhn.github.io/tui.calendar/latest/examples/00-calendar-app',
    pret: (p) => p.locator('button.today').waitFor({ timeout: 30000 }),
    neutre: null,
    gestes: [
      clic('bouton « semaine suivante » (icône seule)', 'button.next'),
      clic('un rendez-vous de l’agenda (ouvre sa bulle)', '.toastui-calendar-event-time >> nth=0'),
      clic('liste déroulante de la vue', '.dropdown-trigger'),
      clic('vue « Monthly »', (p) =>
        p.locator('.dropdown-content .dropdown-item', { hasText: 'Monthly' }).first(),
      ),
    ],
  },
  // ── Tableurs ──
  {
    id: 'tableur-handsontable',
    famille: 'tableur',
    url: 'https://handsontable.com/demo',
    pret: (p) => p.locator('.handsontable td').first().waitFor({ timeout: 45000 }),
    neutre: 'h1',
    gestes: [
      clic('une cellule du tableur', '.handsontable tbody tr >> nth=2 >> td >> nth=2'),
      {
        nom: 'saisie dans la cellule puis Entrée',
        saisie: true,
        faire: async (p) => {
          await p.keyboard.type('Atelier Durand');
          await p.keyboard.press('Enter');
        },
      },
      clic('en-tête de colonne (tri)', '.ht_clone_top thead th >> nth=3'),
    ],
  },
  {
    id: 'tableur-canevas',
    famille: 'tableur',
    url: 'https://dream-num.github.io/LuckysheetDemo/',
    pret: (p) => p.locator('#luckysheetTableContent').waitFor({ timeout: 45000 }),
    neutre: null,
    gestes: [
      {
        nom: 'clic sur une cellule (le tableur est dessiné sur un canevas)',
        faire: async (p) => {
          const b = await p.locator('#luckysheetTableContent').boundingBox();
          await p.mouse.move(b.x + 220, b.y + 130);
          await p.mouse.down();
          await pause(120);
          await p.mouse.up();
        },
      },
      {
        nom: 'saisie dans la cellule puis Entrée',
        saisie: true,
        faire: async (p) => {
          await p.keyboard.type('Atelier Durand');
          await p.keyboard.press('Enter');
        },
      },
      clic('bouton « gras » de la barre d’outils', '#luckysheet-icon-bold'),
    ],
  },
];
