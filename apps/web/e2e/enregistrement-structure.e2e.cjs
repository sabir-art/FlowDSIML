/**
 * Éditeur : ajouter, déplacer et supprimer une étape suivent la règle de r075 étendue (29/12).
 *  - « Enregistrement… » de la première à la dernière écriture de l'action, sans repasser par « Enregistré » ;
 *  - quitter la page demande confirmation au navigateur pendant ce temps, et plus rien ensuite ;
 *  - pareil pour « Annuler » (Ctrl Z), et pour une action refusée, qui ne reste pas « en cours ».
 * Chaque écriture attend que le test la laisse passer. Données fictives, faux Supabase.
 * Usage : node e2e/enregistrement-structure.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const state = seed();
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })).newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await install(p, state);
  // Écritures de l'éditeur sur les étapes, retenues une par une
  const retenues = [];
  let refuse = false;
  await p.route(/\/rest\/v1\/(steps|hotspots|rpc\/(trash|restore|soft_delete)_steps)\b/, async (r) => {
    if (['GET', 'OPTIONS'].includes(r.request().method())) return r.fallback();
    if (refuse)
      return r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"panne"}' });
    await new Promise((laisse) => retenues.push(laisse));
    return r.fallback();
  });
  const dialogs = [];
  p.on('dialog', (d) => {
    dialogs.push(d.type());
    void d.dismiss().catch(() => undefined);
  });
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  await p.locator('.canvas-frame img').waitFor();
  const etat = p.locator('.ed-state');
  const lignes = p.locator('.rail-list .step');
  const enCours = async () => /Enregistrement…/.test(await etat.innerText());
  const demande = () =>
    p.evaluate(() => {
      const e = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    });
  await p.evaluate(() => {
    const el = document.querySelector('.ed-state');
    const lu = () => (/Enregistrement…/.test(el.textContent) ? 'en cours' : 'enregistré');
    window.vus = [];
    new MutationObserver(() => window.vus.at(-1) !== lu() && window.vus.push(lu())).observe(el, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  });
  const ordre = () =>
    state.tables.steps
      .filter((s) => s.demo_id === DEMO && !s.deleted_at)
      .sort((x, y) => x.position - y.position)
      .map((s) => s.id);

  /** Lance l'action, puis laisse passer ses écritures une par une en vérifiant l'indicateur et la confirmation. */
  const suit = async (nom, action, { ecritures = 1, recharge = false } = {}) => {
    retenues.length = 0;
    await p.evaluate(() => (window.vus = []));
    ok(!(await enCours()) && !(await demande()), `${nom} : avant, rien n’est demandé`);
    await action();
    let faites = 0;
    let bon = true;
    let fini = false;
    while (!fini) {
      await jusqua(async () => retenues.length > faites || !(await enCours()));
      if (retenues.length === faites) {
        fini = true;
        break;
      }
      bon = bon && (await enCours()) && (await demande());
      if (recharge && !faites) {
        await p.evaluate(() => location.reload()).catch(() => undefined);
        ok(
          await jusqua(() => dialogs.length === 1),
          `${nom}, recharger : le navigateur demande confirmation`,
        );
      }
      retenues[faites++]();
    }
    ok(
      bon && faites >= ecritures,
      `${nom} : « Enregistrement… » et confirmation à chaque écriture (${faites} retenues)`,
    );
    const vus = await p.evaluate(() => window.vus.join(' > '));
    ok(vus === 'en cours > enregistré', `${nom} : jamais « Enregistré » avant la dernière (${vus})`);
    ok(!(await demande()), `${nom} : ensuite, quitter ne demande plus rien`);
  };
  const menu = async (rang, entree) => {
    await lignes.nth(rang).click({ button: 'right' });
    await p.getByRole('menuitem', { name: entree }).click();
  };

  const [s1, s2, s3] = ordre();
  await suit('Déplacer', () => menu(0, /^Descendre/), { ecritures: 2, recharge: true });
  ok(ordre().join() === [s2, s1, s3].join(), `Déplacer : l’ordre est enregistré (${ordre().join(', ')})`);

  await suit('Dupliquer', () => menu(0, /^Dupliquer/), { ecritures: 3 });
  ok(ordre().length === 4 && ordre()[0] === s2, 'Dupliquer : une étape de plus, juste après');
  const copie = ordre()[1];

  await suit(
    'Ajouter',
    async () => {
      await p.locator('.rail-foot').getByRole('button', { name: 'Ajouter une étape' }).click();
      await p.getByRole('menuitem', { name: 'Menu de choix' }).click();
    },
    { ecritures: 1 },
  );
  ok(ordre().length === 5, 'Ajouter : l’étape est enregistrée');

  await suit('Supprimer', () => menu(1, /^Supprimer/), { ecritures: 1 });
  ok(!ordre().includes(copie) && ordre().length === 4, 'Supprimer : l’étape est à la corbeille');

  await suit('Annuler la suppression', () => p.keyboard.press('Control+z'), { ecritures: 1 });
  ok(ordre()[1] === copie, 'Annuler la suppression : l’étape est revenue à sa place');

  // Refusée par le serveur : l'erreur s'affiche, l'indicateur ne reste pas sur « Enregistrement… »
  refuse = true;
  await menu(1, /^Supprimer/);
  await p.getByRole('alert').first().waitFor();
  ok(
    (await jusqua(async () => !(await enCours()))) && !(await demande()) && ordre().length === 5,
    'action refusée : rien ne reste « en cours », l’étape est toujours là',
  );

  dialogs.length = 0;
  await p.reload();
  await etat.waitFor();
  ok(dialogs.length === 0, 'tout est enregistré : la page se recharge sans question');
  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
