/**
 * Pauses qui tiennent compte du réseau. Une pause fixe (« attendre 300 ms, puis lire l'écran ») suppose que le serveur a
 * déjà répondu : sur une machine chargée, le test lit l'écran d'avant. Ici, `waitForTimeout(ms)` attend ms (et
 * `waitForFunction`, `waitForSelector` leur condition), puis, s'il
 * reste des demandes en cours vers le faux serveur, leur réponse et celles qu'elles entraînent. Sans demande en
 * cours ni tout juste finie, la pause garde sa durée. Aucune vérification ne change : on lit seulement plus tard.
 *
 *  - `page.calme()` : la même attente, sans pause ; à placer entre une action et une lecture immédiate (count, textContent) ;
 *  - `sleep(ms)` : la même pause, hors d'une page ;
 *  - `jusqua(() => condition)` : vrai dès que la condition l'est, 10 s au plus ;
 *  - `page.pause(ms)`, `page.brut.waitForFunction(…)`, `page.brut.waitForSelector(…)`,
 *    `locator.attendreBrut(…)` : les attentes d'origine, pour regarder un état d'attente (squelette, « Enregistrement… », tâche en cours).
 */
require('./_delai.cjs');

const LIMITE = 8000;
const SUITE = 60;
const pages = new Set();

/** `locator.waitFor()` : même règle, pour les pages équipées. Le squelette d'une page porte souvent la classe attendue. */
function equipeLocator(page) {
  const proto = Object.getPrototypeOf(page.locator('html'));
  if (proto.attendreBrut) return;
  proto.attendreBrut = proto.waitFor;
  proto.waitFor = async function (options) {
    await this.attendreBrut(options);
    const p = this.page();
    if (p.occupee?.()) {
      await p.calme();
      // L'élément vu pouvait être le squelette : attendre aussi celui de la page chargée
      await this.attendreBrut(options);
    }
    if (await dansSquelette(this, options)) {
      await squeletteParti(p);
      await this.attendreBrut(options);
    }
  };
}

/**
 * L'élément attendu est-il celui du squelette ? Le squelette porte les classes de la page (barre, cartes) et reste affiché
 * un court instant après la dernière réponse : aucune demande n'est en cours, et pourtant la page n'est pas là. Un test qui
 * vise le squelette (`data-skeleton` dans son sélecteur) n'est pas concerné.
 */
async function dansSquelette(locator, options) {
  if (options?.state && options.state !== 'visible' && options.state !== 'attached') return false;
  if (String(locator).includes('data-skeleton')) return false;
  return locator
    .first()
    .evaluate((el) => !!el.closest('[data-skeleton]'), undefined, { timeout: 1000 })
    .catch(() => false);
}
const squeletteParti = (page) =>
  page
    .locator('[data-skeleton]')
    .first()
    .attendreBrut({ state: 'detached', timeout: LIMITE })
    .catch(() => undefined);

/** Demande de la page elle-même, pas d'une iframe (un cadre pas encore créé fait échouer `frame()`). */
function dansLaPage(page, r) {
  try {
    return r.frame() === page.mainFrame();
  } catch {
    return false;
  }
}

function installe(page, hote) {
  if (page.calme) return;
  equipeLocator(page);
  const enCours = new Set();
  let derniere = 0;
  const fini = (r) => {
    if (enCours.delete(r)) derniere = Date.now();
  };
  page.on('request', (r) => r.url().startsWith(hote) && enCours.add(r));
  page.on('requestfinished', fini);
  page.on('requestfailed', fini);
  // Nouveau document : les demandes de la page quittée n'auront pas toujours de fin annoncée (réponse reçue pendant le
  // changement de page). Gardées, elles feraient durer chaque pause suivante jusqu'à LIMITE (onb-02 : 26 min en CI)
  let nouveauDocument = false;
  page.on('request', (r) => {
    if (r.isNavigationRequest() && r.resourceType() === 'document' && dansLaPage(page, r))
      nouveauDocument = true;
  });
  page.on('framenavigated', (f) => {
    if (f !== page.mainFrame() || !nouveauDocument) return;
    nouveauDocument = false;
    enCours.clear();
  });
  pages.add(page);
  page.on('close', () => pages.delete(page));
  page.pause = page.waitForTimeout.bind(page);
  page.occupee = () => enCours.size > 0;
  /** Écritures à la file : entre deux, rien n'est en cours pendant un instant. Une réponse toute fraîche compte aussi. */
  page.remue = () => enCours.size > 0 || Date.now() - derniere < SUITE;
  /** Rien en cours pendant SUITE ms : une réponse peut entraîner une autre demande. Bornée, pour un flux sans fin. */
  page.calme = async () => {
    const fin = Date.now() + LIMITE;
    let vide = Date.now();
    while (Date.now() < fin) {
      if (enCours.size) vide = 0;
      else if (!vide) vide = Date.now();
      else if (Date.now() - vide >= SUITE) return;
      await page.pause(15);
    }
  };
  // Condition ou élément vu dans la page : ce que le test lit ensuite arrive avec les réponses en cours
  const brut = {};
  for (const nom of ['waitForFunction', 'waitForSelector']) {
    brut[nom] = page[nom].bind(page);
    page[nom] = async (...args) => {
      const vu = await brut[nom](...args);
      if (enCours.size) await page.calme();
      if (nom === 'waitForSelector' && (await dansSquelette(page.locator(args[0]), args[1]))) {
        await squeletteParti(page);
        return brut[nom](...args);
      }
      return vu;
    };
  }
  /** Les attentes d'origine, pour regarder un état de passage. */
  page.brut = brut;
  page.waitForTimeout = async (ms) => {
    await page.pause(ms);
    if (page.remue()) await page.calme();
  };
}

/** `sleep(ms)` des tests : la même pause, pour toutes les pages ouvertes. */
async function sleep(ms) {
  await new Promise((r) => setTimeout(r, ms));
  await Promise.all([...pages].filter((p) => p.remue()).map((p) => p.calme().catch(() => undefined)));
}

/** Vrai dès que `fn` l'est (10 s au plus) : pour un état du serveur écrit plus tard (enregistrement groupé). */
async function jusqua(fn, ms = 10000) {
  const fin = Date.now() + ms;
  for (;;) {
    if (await fn()) return true;
    if (Date.now() > fin) return false;
    await new Promise((r) => setTimeout(r, 50));
  }
}
module.exports = { installe, sleep, jusqua };
