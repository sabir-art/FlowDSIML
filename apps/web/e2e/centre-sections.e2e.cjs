/**
 * Lot 2 (F4 §3) : sections du centre de formation public (lecteur). Données inventées (*.example).
 *  - sections dans l'ordre de l'admin : parcours regroupés, Collection, Automatique ; Automatique vide absente ;
 *  - carte de module : un seul lien vers le module, pas de lien pour un module expiré ;
 *  - filtre d'étiquette et recherche sur les modules des sections ;
 *  - centre sans sections : page inchangée (un seul titre « Formations ») ;
 *  - 390 px sans défilement horizontal ; style sombre ; axe.
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { centerFixture } = require('./center-data.cjs');
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const F = (id) => `00000000-0000-4000-8000-0000000000${id}`;
const SHOTS = process.env.SHOTS_DIR;

const mod = (id, title, o = {}) => ({
  demoId: F(id),
  title,
  steps: 4,
  hasQuiz: false,
  access: 'open',
  cover: null,
  status: null,
  seen: null,
  total: null,
  tags: [],
  ...o,
});

/** Centre à sections : parcours f2, Collection, parcours f1, Automatique « Nouveautés », Automatique vide. */
function withSections(opts = {}) {
  const f = centerFixture(opts);
  f.sections = [
    { id: F('51'), type: 'path', pathId: F('f2') },
    {
      id: F('52'),
      type: 'collection',
      title: 'Pour bien démarrer',
      modules: [
        mod('c1', 'Se connecter au portail', { tags: [{ name: 'Bureautique', color: 'orange' }] }),
        mod('c2', 'Ancien module', { access: 'expired', expiredAt: '2026-11-01T00:00:00Z' }),
        mod('c3', 'Module protégé', { access: 'password' }),
      ],
    },
    { id: F('53'), type: 'path', pathId: F('f1') },
    {
      id: F('54'),
      type: 'auto',
      title: 'Nouveautés',
      modules: [mod('c4', 'Nouvel écran d’accueil', { hasQuiz: true })],
    },
    { id: F('55'), type: 'auto', title: 'Section vide', modules: [] },
  ];
  return f;
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  async function center(body, hash = '', viewport = { width: 1440, height: 900 }, colorScheme = 'light') {
    const ctx = await b.newContext({ viewport, locale: 'fr-FR', colorScheme });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/functions/v1/open-center', (r) => {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: cors });
    });
    await p.goto(`${PLAYER}/#/c/ml-exemple${hash}`);
    await p.locator('#ctr-main').waitFor();
    await p.waitForTimeout(300);
    return p;
  }
  const h2s = (p) =>
    p.locator('#ctr-main h2.ctr-h2').evaluateAll((hs) => hs.map((h) => h.firstChild.textContent.trim()));

  // ===== Ordre des sections =====
  {
    const p = await center(withSections());
    const titles = await h2s(p);
    ok(
      JSON.stringify(titles) ===
        JSON.stringify(['Formations', 'Pour bien démarrer', 'Autres formations', 'Nouveautés']),
      `sections dans l’ordre de l’admin, 2e groupe « Autres formations », Automatique vide absente (${titles.join(' | ')})`,
    );
    const first = p.locator('section.ctr-dsec').first();
    ok(
      (await first.locator('a.fc--path').count()) === 1 &&
        (await first.locator('a.fc--path h3').innerText()) === 'Agenda partagé',
      'premier bloc : le parcours placé en tête par l’admin',
    );
    const col = p.locator('section.ctr-dsec', { has: p.locator('h2', { hasText: 'Pour bien démarrer' }) });
    ok(
      (await col.locator('a.fc[href="#/d/' + F('c1') + '"]').count()) === 1 &&
        (await col.locator('a.fc').count()) === 2 &&
        (await col.locator('div.fc', { hasText: 'Ancien module' }).count()) === 1 &&
        (await col.locator('div.fc .cov .fc-flag.exp', { hasText: 'Expiré' }).count()) === 1,
      'Collection : carte = un lien vers le module ; module expiré sans lien, badge « Expiré » sur la vignette',
    );
    ok(
      (await col.locator('a.fc', { hasText: 'Module protégé' }).locator('.cov .fc-flag.key').innerText()) ===
        'Mot de passe' &&
        (await col.locator('div.fc .cov .fc-shot').evaluate((el) => getComputedStyle(el).opacity)) === '0.6',
      'badges sur la vignette : « Mot de passe » ; vignette d’un module expiré à 60 % d’opacité',
    );
    ok(
      (await col.locator('h2 small').innerText()).replace(/\u00a0/g, ' ') === '3 modules' &&
        (
          await p.locator('section.ctr-dsec', { hasText: 'Nouveautés' }).locator('.meta').innerText()
        ).includes('quiz'),
      'titre de section avec son nombre de modules ; ligne « 4 étapes · quiz »',
    );
    const axe = await new AxeBuilder({ page: p }).include('#ctr-main').analyze();
    ok(
      axe.violations.length === 0,
      `axe, accueil en sections (${axe.violations.map((v) => v.id).join(', ')})`,
    );
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/centre-sections-1440.png`, fullPage: true });
    await p.close();
  }

  // ===== Filtres =====
  {
    const p = await center(withSections(), '?tag=Bureautique');
    const titles = await h2s(p);
    ok(
      JSON.stringify(titles) === JSON.stringify(['Formations', 'Pour bien démarrer']) &&
        (await p.locator('a.fc', { hasText: 'Se connecter au portail' }).count()) === 1 &&
        (await p.locator('.fc', { hasText: 'Module protégé' }).count()) === 0,
      `étiquette « Bureautique » : parcours et modules étiquetés seulement (${titles.join(' | ')})`,
    );
    ok(
      (await p.locator('.ctr-res b').innerText()) === '2 résultats',
      'nombre de résultats tous blocs confondus',
    );
    await p.close();
    const q = await center(withSections(), '?q=accueil');
    ok(
      JSON.stringify(await h2s(q)) === JSON.stringify(['Nouveautés']) &&
        (await q.locator('a.fc mark').first().innerText()).toLowerCase() === 'accueil',
      'recherche « accueil » : seul le module de « Nouveautés », terme surligné',
    );
    await q.close();
    const none = await center(withSections(), '?q=zzz');
    ok(
      (await none.locator('.ctr-empty h2').innerText()).includes('zzz'),
      'recherche sans résultat : état vide',
    );
    await none.close();
  }

  // ===== Centre sans sections : inchangé =====
  {
    const p = await center(centerFixture());
    const titles = await h2s(p);
    ok(
      JSON.stringify(titles) === JSON.stringify(['Formations']) &&
        (await p.locator('section.ctr-dsec').count()) === 0,
      `centre sans sections : un seul titre « Formations », pas de bloc de section (${titles.join(' | ')})`,
    );
    await p.close();
  }

  // ===== Collection seule (aucun parcours) : pas d'état « centre vide » =====
  {
    const f = withSections();
    f.paths = [];
    f.sections = f.sections.filter((x) => x.type !== 'path');
    const p = await center(f);
    ok(
      (await p.locator('.ctr-empty').count()) === 0 &&
        JSON.stringify(await h2s(p)) === JSON.stringify(['Pour bien démarrer', 'Nouveautés']),
      'centre sans parcours mais avec une Collection : les sections s’affichent',
    );
    await p.close();
  }

  // ===== 390 px et sombre =====
  {
    const p = await center(withSections({ style: 'dark' }), '', { width: 390, height: 844 }, 'dark');
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 0, `390 px : pas de défilement horizontal (${over} px)`);
    ok((await p.locator('.ctr[data-theme="dark"]').count()) === 1, 'style sombre appliqué');
    // Titre d'une section : une seule ligne ; le compteur passe dessous quand les deux ne tiennent pas
    const titres = await p.locator('.ctr-h2').evaluateAll((l) =>
      l.map((h) => {
        const r = document.createRange();
        r.selectNodeContents(h.firstChild);
        const [t, c] = [r.getBoundingClientRect(), h.querySelector('small').getBoundingClientRect()];
        return {
          nom: h.firstChild.textContent.trim(),
          lignes: r.getClientRects().length,
          dessous: c.top >= t.bottom - 4,
        };
      }),
    );
    ok(
      titres.every((t) => t.lignes === 1) &&
        titres.find((t) => t.nom === 'Autres formations').dessous &&
        !titres.find((t) => t.nom === 'Nouveautés').dessous,
      `390 px : titres de section sur une ligne, compteur dessous s’il ne tient pas (${JSON.stringify(titres)})`,
    );
    // AP-02 : la ligne écrit l'état d'un module, le badge de la vignette ne s'affiche plus
    const expire = p.locator('div.fc', { hasText: 'Ancien module' });
    const protege = p.locator('a.fc', { hasText: 'Module protégé' });
    ok(
      (await expire.innerText()).split('Expiré').length === 2 &&
        !(await expire.locator('.fc-flag').isVisible()) &&
        (await expire.locator('.fc-chev').count()) === 0 &&
        (await expire.locator('.meta').innerText()).startsWith('Expiré · ') &&
        (await protege.locator('.meta').innerText()).startsWith('Mot de passe · ') &&
        (await protege.locator('.fc-chev').isVisible()),
      'AP-02 : 390 px, état des modules en texte, chevron sur les modules qui s’ouvrent',
    );
    // Un module expiré n'est ni un lien ni un arrêt du clavier
    const inerte = await expire.evaluate((e) => ({ curseur: getComputedStyle(e).cursor, tab: e.tabIndex }));
    ok(
      inerte.curseur === 'auto' && inerte.tab === -1 && (await expire.locator('a, button').count()) === 0,
      `AP-02 : module expiré, sans curseur ni tabulation (${JSON.stringify(inerte)})`,
    );
    const axe = await new AxeBuilder({ page: p }).include('#ctr-main').analyze();
    ok(axe.violations.length === 0, `axe, 390 px sombre (${axe.violations.map((v) => v.id).join(', ')})`);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/centre-sections-390-sombre.png`, fullPage: true });
    await p.close();
  }

  // ===== Écart entre un titre de section et sa première carte : 24 px, avec ou sans sections =====
  for (const width of [1440, 390])
    for (const [nom, corps] of [
      ['avec sections', withSections()],
      ['sans sections', centerFixture({})],
    ]) {
      const p = await center(corps, '', { width, height: 844 });
      const ecarts = await p.locator('#ctr-main .ctr-grid').evaluateAll((l) =>
        l.map((g) => {
          const titre = g.previousElementSibling;
          return Math.round(g.getBoundingClientRect().top - titre.getBoundingClientRect().bottom);
        }),
      );
      ok(
        ecarts.length > 0 && ecarts.every((e) => e === 24),
        `${width} px, ${nom} : 24 px entre le titre et la première carte (${ecarts.join(', ')})`,
      );
      await p.close();
    }

  // ===== Apprenant reconnu : « Validé » et « À faire » dans la ligne d'information =====
  {
    const corps = withSections({});
    corps.sections[1].modules[0].status = 'validated';
    const p = await center(corps, '?l=jeton-alex-0001', { width: 390, height: 844 });
    const ligne = (titre) => p.locator('.fc', { hasText: titre }).locator('.meta').innerText();
    const [fait, reste] = [await ligne('Se connecter au portail'), await ligne('Nouvel écran')];
    ok(
      fait.startsWith('Validé · ') && reste.startsWith('À faire · '),
      `AP-02 : « Validé » et « À faire » en texte (${fait} | ${reste})`,
    );
    await p.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
