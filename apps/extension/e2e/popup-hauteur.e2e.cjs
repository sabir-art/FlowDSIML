/**
 * Le popup tient dans la hauteur que Chrome lui laisse (spec UX extension-popup-zoom). Avec un zoom de Chrome de
 * 125 % ou 150 %, la page du popup n'a plus que 480 ou 400 px de haut au lieu de 600.
 * Les 32 états du popup (ceux du banc e2e/banc/popup-captures.cjs), en clair et en sombre, à 600, 480 et 400 px :
 *  1. l'en-tête et le pied sont entièrement dans la fenêtre ;
 *  2. la page elle-même ne défile pas (seul le milieu défile) ;
 *  3. au plus un élément défile (la liste d'un menu ouvert, qui a son propre défilement, mise à part) ;
 *  4. le menu ⋯ ouvert tient dans la fenêtre, jusqu'à son dernier élément (« Se déconnecter »), même avec 12 espaces ;
 *  5. les cibles isolées (liens, boutons) font au moins 24 px de haut.
 * Les images de chaque état restent dans un dossier temporaire (IMAGES=dossier hors dépôt pour les garder).
 * Usage : node e2e/popup-hauteur.e2e.cjs   (build WXT_E2E=1, faux Supabase lancé)
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
/** Hauteurs de page : 100 %, 125 % et 150 % de zoom. */
const HAUTEURS = [600, 480, 400];
const ETATS = 32;
const ATTENDUE = new Date().getFullYear() === 2026 ? '24 déc.' : '24 déc. 2026';
/** Liste d'un menu ouvert : elle a son propre défilement, par-dessus le milieu. */
const MENU = /^div#ws-items/;

const racine = process.env.IMAGES || fs.mkdtempSync(path.join(os.tmpdir(), 'fd-popup-hauteur-'));
for (const h of HAUTEURS) {
  const dossier = path.join(racine, String(h));
  const r = spawnSync(process.execPath, [path.join(__dirname, 'banc/popup-captures.cjs'), dossier], {
    env: { ...process.env, LARGEUR: '360', HAUTEUR: String(h), ECHELLE: '1', PLEINE: '0', MESURES: '1' },
    encoding: 'utf8',
    timeout: 240000,
  });
  const fichier = path.join(dossier, 'mesures.json');
  const m = fs.existsSync(fichier) ? JSON.parse(fs.readFileSync(fichier, 'utf8')) : [];
  const dire = (liste) => [...new Set(liste.map((x) => `${x.theme}/${x.etat}`))].slice(0, 6).join(', ');
  ok(
    r.status === 0 && m.length === ETATS * 2,
    `${h} px : les ${ETATS} états du popup, en clair et en sombre (${m.length} relevés)${r.status === 0 ? '' : ` — ${String(r.stderr).slice(0, 200)}`}`,
  );
  const sansEntete = m.filter((x) => !x.entete);
  const sansPied = m.filter((x) => !x.pied);
  ok(
    !sansEntete.length && !sansPied.length,
    `${h} px : en-tête et pied entièrement dans la fenêtre${sansEntete.length + sansPied.length ? ` (hors : ${dire([...sansEntete, ...sansPied])})` : ''}`,
  );
  const page = m.filter((x) => x.pageDefileY > 0 || x.pageDefileX);
  ok(!page.length, `${h} px : la page ne défile pas${page.length ? ` (défile : ${dire(page)})` : ''}`);
  const plusieurs = m.filter((x) => x.zonesDefilantes.filter((z) => !MENU.test(z)).length > 1);
  ok(
    !plusieurs.length,
    `${h} px : au plus un élément défile${plusieurs.length ? ` (plusieurs : ${dire(plusieurs)})` : ''}`,
  );
  const menus = m.filter((x) => x.menuDansFenetre !== null);
  const menusCoupes = menus.filter((x) => !x.menuDansFenetre);
  ok(
    menus.length >= 4 && !menusCoupes.length,
    `${h} px : menu ⋯ ouvert, son dernier élément est entièrement dans la fenêtre (${menus.length} relevés)${menusCoupes.length ? ` (coupé : ${dire(menusCoupes)})` : ''}`,
  );
  // Revue du 31/12 (X1-01) : à 600 px (limite réelle de Chrome), la destination reste visible sans défiler même avec
  // un bandeau au-dessus (vidéo interrompue, démo envoyée) ou le choix de l'espace (12 espaces, nom long)
  if (h === 600) {
    const AVEC = /accueil-video-perdue|accueil-demo-envoyee|accueil-12-espaces|accueil-espace-nom-long/;
    const vus = m.filter((x) => AVEC.test(x.etat));
    const caches = vus.filter((x) => x.destination !== true);
    ok(
      vus.length === 8 && !caches.length,
      `${h} px : la destination reste visible avec un bandeau ou le choix de l’espace, en clair et en sombre (${vus.length} relevés)${caches.length ? ` (cachée : ${dire(caches)})` : ''}`,
    );
  }
  // Revue du 31/12 (X1-06) : la carte « Une capture n'a pas été envoyée » écrit la date en toutes lettres (le banc
  // fixe la capture au 24 décembre, 9 h 05)
  if (h === 600) {
    const cartes = fs
      .readdirSync(dossier)
      .filter((f) => /-capture-non-envoyee\.html$/.test(f))
      .map((f) => fs.readFileSync(path.join(dossier, f), 'utf8').replace(/\s+/g, ' '));
    const dates = cartes.map((c) => (/Commencée le [^<·]*/.exec(c) ?? [''])[0].trim());
    ok(
      // Règle des dates courtes : l'année est dite si ce n'est pas l'année en cours (la date du banc est en 2026)
      dates.length === 2 && dates.every((d) => d === `Commencée le ${ATTENDUE} à 09:05`),
      `${h} px : capture non envoyée, date en toutes lettres, en clair et en sombre (${dates.join(' | ')})`,
    );
  }
  const petites = [...new Set(m.flatMap((x) => x.petites))];
  ok(
    !petites.length,
    `${h} px : cibles isolées d’au moins 24 px de haut${petites.length ? ` (trop petites : ${petites.slice(0, 5).join(' ; ')})` : ''}`,
  );
}
