/** L14 : centre de formation public (lecteur) et réglages (app). */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { centerFixture, seedCenterTables } = require('./center-data.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const { jusqua } = require('./_calme.cjs');
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const F = (id) => `00000000-0000-4000-8000-0000000000${id}`;

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  async function center(hash, opts = {}, body = null, viewport = { width: 1440, height: 900 }) {
    const p = await b.newPage({ viewport, locale: 'fr-FR' });
    p.on('pageerror', (e) => errors.push(e.message));
    const calls = [];
    await p.route('**/functions/v1/open-center', (r) => {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      const req = JSON.parse(r.request().postData() || '{}');
      calls.push(req);
      const res = typeof body === 'function' ? body(req) : (body ?? centerFixture(opts));
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(res), headers: cors });
    });
    await p.goto(`${PLAYER}/#/c/ml-exemple${hash}`);
    // Premier chargement lent (machine chargée) : la pause ne compte qu'une fois le Centre demandé
    await jusqua(() => calls.length > 0);
    await p.waitForTimeout(900);
    return { p, calls };
  }

  // L14-01 : visiteur identifié par son lien personnel
  {
    const { p, calls } = await center('?l=jeton-alex-0001');
    ok(
      calls[0]?.linkToken === 'jeton-alex-0001' && typeof calls[0]?.visitorId === 'string',
      'L14-01 : jeton du lien et visiteur transmis à open-center',
    );
    ok(!p.url().includes('jeton-alex'), 'L14-01 : le jeton ne reste pas dans l’adresse');
    ok(
      (await p.locator('h1').textContent()) === 'Se former aux outils de la Mission Locale',
      'L14-01 : titre réglé par l’admin',
    );
    const me = p.getByRole('complementary', { name: 'Ma progression' });
    ok(
      (await me.textContent()).includes('Nouvel outil de gestion') &&
        (await me.textContent()).includes('1 / 4'),
      'L14-01 : carte « Ma formation en cours »',
    );
    ok(
      (await me.getByRole('link').getAttribute('href')) === `#/d/${F('a2')}?c=ml-exemple&f=${F('f1')}`,
      'L14-01 : reprise sur le module en cours',
    );
    // MOB-01 M9 : le module en texte au-dessus, puis « Reprendre »
    ok(
      (await me.getByRole('link').textContent()).trim() === 'Reprendre' &&
        /Module suivant/.test(await me.locator('.nx').textContent()),
      'M9 : « Reprendre » avec le module suivant en texte au-dessus',
    );
    ok((await p.locator('.fc').count()) === 4, 'L14-01 : une carte par formation');
    ok(
      (await p.locator('.fc').first().locator('a, button').count()) === 0,
      'L14-01 : un seul lien par carte, sans bouton',
    );
    // MOB-01 M4 : carte réduite (état en texte, une ligne, barre de 6 px, chevron), sans liste de modules
    {
      const first = p.locator('.fc').first();
      const card = await first.evaluate((el) => ({
        st: el.querySelector('.fc-st')?.textContent,
        meta: el.querySelector('.meta')?.textContent,
        bar: Math.round(el.querySelector('.fc-bar')?.getBoundingClientRect().height ?? 0),
        cov: Math.round(el.querySelector('.cov').getBoundingClientRect().height),
        chev: !!el.querySelector('.fc-chev'),
        lists: el.querySelectorAll('ol, li').length,
        pills: el.querySelectorAll('.hb').length,
      }));
      ok(
        card.st === 'En cours' &&
          /module(s)? sur\s\d+ validé/.test(card.meta) &&
          card.bar === 6 &&
          card.cov === 120 &&
          card.chev &&
          card.lists === 0 &&
          card.pills === 0,
        `M4 : carte réduite, état en texte, barre de 6 px, sans liste de modules (${JSON.stringify(card)})`,
      );
    }
    ok(!/\d+\s*min\b/.test(await p.locator('.ctr-grid').textContent()), 'L14-01 : aucune durée inventée');
    ok(
      (await p.locator('meta[name="robots"]').getAttribute('content')) === 'noindex, nofollow',
      'L14 : noindex par défaut',
    );
    // L14-03 : étiquette + recherche, gardées dans l'adresse
    await p.getByRole('button', { name: /Bureautique/ }).click();
    await p.getByRole('searchbox', { name: /Rechercher une formation/ }).fill('agenda');
    await p.waitForTimeout(500);
    ok(
      p.url().includes('tag=Bureautique') && p.url().includes('q=agenda'),
      'L14-03 : filtres gardés dans l’adresse',
    );
    ok(
      (await p.locator('.fc').count()) === 1 && (await p.locator('.fc mark').count()) >= 1,
      'L14-03 : une formation, terme surligné',
    );
    ok(
      (await p.getByRole('status').first().textContent()).includes('1 formation'),
      'L14-03 : ligne de résultat',
    );
    ok(
      (await p.getByRole('button', { name: /Bureautique/ }).getAttribute('aria-pressed')) === 'true',
      'L14-03 : étiquette active (aria-pressed)',
    );
    // L14-04 : sans résultat
    await p.getByRole('searchbox', { name: /Rechercher une formation/ }).fill('badge d’accès');
    await p.waitForTimeout(500);
    ok(
      (await p.locator('.ctr-empty h2').textContent()).includes('Aucune formation pour'),
      'L14-04 : aucun résultat',
    );
    await p.locator('.ctr-empty').getByRole('button', { name: 'Effacer la recherche' }).click();
    await p.waitForTimeout(300);
    ok((await p.locator('.fc').count()) === 1, 'L14-04 : la recherche est effacée, l’étiquette reste');
    // Page d'une formation (navigation interne, sans rechargement)
    await p.getByRole('button', { name: /^Toutes/ }).click();
    await p.locator('.fc', { hasText: 'Statistiques' }).click();
    await p.waitForTimeout(300);
    ok(
      (await p.locator('h1').textContent()) === 'Statistiques d’activité' && calls.length === 1,
      'L14-05 : page de la formation sans nouvel appel',
    );
    ok(
      (await p.locator('.fp-list li', { hasText: 'Indicateurs' }).textContent()).includes('Expiré'),
      'L14-05 : badge « Expiré » sur la page de la formation',
    );
    ok(
      (await p.locator('.fp-list li', { hasText: 'Rapport' }).textContent()).includes(
        'Protégé par mot de passe',
      ),
      'L14-05 : module protégé signalé',
    );
    ok(
      (await p.locator('.fp-list li', { hasText: 'Rapport' }).getByRole('link').getAttribute('href')) ===
        `#/d/${F('c3')}?c=ml-exemple&f=${F('f3')}`,
      'L14-05 : « Commencer » ouvre le lecteur (écran mot de passe L11)',
    );
    await p.close();
  }

  // Ligne d'une carte : progression puis quiz une fois la formation commencée, le nombre de modules n'est dit qu'une fois
  for (const width of [1440, 390])
    for (const theme of ['light', 'dark']) {
      const body = centerFixture({});
      body.center.style = theme;
      const { p } = await center('?l=jeton-alex-0001', {}, body, { width, height: 900 });
      const sombre = await p.locator('.ctr').first().getAttribute('data-theme');
      const lignes = await p.locator('.fc .meta').allTextContents();
      ok(
        (sombre === 'dark') === (theme === 'dark') &&
          lignes[0]?.replace(/\s/g, ' ') === '1 module sur 4 validé · quiz' &&
          lignes[1]?.replace(/\s/g, ' ') === '2 modules sur 2 validés · sans quiz' &&
          / · (\d+\u00a0)?quiz$/.test(lignes[2] ?? '') &&
          !/sur/.test(lignes[2]),
        `ligne d’une carte, ${width} px, ${theme} : progression puis quiz (${lignes.join(' | ')})`,
      );
      if (process.env.SHOTS_DIR)
        await p.screenshot({ path: `${process.env.SHOTS_DIR}/ligne-${width}-${theme}.png` });
      await p.close();
    }

  // « sans quiz » et « 3 quiz » ne se coupent jamais en fin de ligne, même quand la ligne passe sur deux
  for (const width of [390, 360]) {
    const { p } = await center('?l=jeton-alex-0001', {}, null, { width, height: 844 });
    const vus = await p.locator('.fc .meta').evaluateAll((els) =>
      els.map((el) => {
        const noeud = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode();
        const mots = /(sans|\d+)\u00a0quiz$/.exec(noeud.data);
        if (!mots) return null;
        const zone = document.createRange();
        zone.setStart(noeud, mots.index);
        zone.setEnd(noeud, noeud.data.length);
        const hauts = [...zone.getClientRects()].map((r) => Math.round(r.top));
        return { mots: mots[0], lignes: new Set(hauts).size };
      }),
    );
    const lus = vus.filter(Boolean);
    ok(
      lus.some((x) => x.mots === 'sans\u00a0quiz') &&
        lus.some((x) => x.mots === '3\u00a0quiz') &&
        lus.every((x) => x.lignes === 1),
      `${width} px : « sans quiz » et « 3 quiz » sur une seule ligne (${JSON.stringify(lus)})`,
    );
    await p.close();
  }

  // MOB-01 recette 1 et 2 (390 × 844) : titre sur 2 lignes, filtres sur une ligne, 2 cartes avant 1 200 px
  {
    const { p } = await center('?l=jeton-alex-0001', {}, null, { width: 390, height: 844 });
    await p.waitForSelector('.fc');
    const m = await p.evaluate(() => {
      const h1 = document.querySelector('.ctr-hero h1');
      const lh = parseFloat(getComputedStyle(h1).lineHeight);
      const tops = [...document.querySelectorAll('.ctr-tags button')].map((b) => b.offsetTop);
      return {
        size: getComputedStyle(h1).fontSize,
        lines: Math.round(h1.getBoundingClientRect().height / lh),
        oneLine: new Set(tops).size === 1,
        counters: document.querySelectorAll('.ctr-tags .n').length,
        pageW: document.documentElement.scrollWidth,
        second: Math.round(document.querySelectorAll('.fc')[1].getBoundingClientRect().bottom + scrollY),
      };
    });
    ok(
      m.size === '28px' &&
        m.lines <= 2 &&
        m.oneLine &&
        m.counters === 0 &&
        m.pageW === 390 &&
        m.second <= 1200,
      `M1/M3 : titre de 28 px sur 2 lignes, filtres sur une ligne sans compteurs, pas de défilement horizontal (${JSON.stringify(m)})`,
    );
    // Revue L4-02 : fondu au bord tant qu'il reste des étiquettes ; au bout, la dernière est entière ; une étiquette
    // choisie est ramenée dans la vue
    {
      const rang = p.locator('.ctr-tags');
      const lit = () =>
        rang.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const d = el.lastElementChild.getBoundingClientRect();
          return {
            masque: getComputedStyle(el).maskImage,
            defile: el.scrollWidth > el.clientWidth + 1,
            reste: el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
            entier: d.left >= r.left && d.right <= r.right + 0.5,
          };
        });
      const debut = await lit();
      ok(
        debut.defile && debut.reste && /rgba\(0, 0, 0, 0\)\)$/.test(debut.masque),
        `L4-02 : étiquettes du Centre, fondu à droite (${JSON.stringify(debut)})`,
      );
      await rang.evaluate((el) => el.scrollTo({ left: el.scrollWidth, behavior: 'instant' }));
      ok(
        await jusqua(async () => {
          const fin = await lit();
          return fin.entier && !fin.reste && /rgb\(0, 0, 0\)\)$/.test(fin.masque);
        }),
        `L4-02 : au bout, dernière étiquette entière, plus de fondu à droite`,
      );
      await rang.evaluate((el) => el.scrollTo({ left: 0, behavior: 'instant' }));
      if (process.env.SHOTS_DIR) await p.screenshot({ path: `${process.env.SHOTS_DIR}/l4-02-centre.png` });
    }
    await p.close();
  }

  // AP-02 : sous 600 px, une carte est une ligne ; à 640 px, la carte d'avant
  const ligne = (p) =>
    p.locator('.fc').evaluateAll((l) => {
      const r = (e) => e.getBoundingClientRect();
      return {
        pageW: document.documentElement.scrollWidth,
        quatre: Math.round(r(l[3]).bottom - r(l[0]).top),
        ecart: Math.round(r(l[1]).top - r(l[0]).bottom),
        cartes: l.map((f) => {
          const cov = r(f.querySelector('.cov'));
          const h3 = f.querySelector('h3');
          const bar = f.querySelector('.fc-bar');
          return {
            h: Math.round(r(f).height),
            cov: `${Math.round(cov.width)}×${Math.round(cov.height)}`,
            cote: r(h3).left >= cov.right,
            lignes: Math.round(r(h3).height / parseFloat(getComputedStyle(h3).lineHeight)),
            chevrons: [...f.querySelectorAll('.fc-chev')].filter((c) => r(c).width > 0).length,
            barre:
              !bar ||
              (r(bar).top >= cov.bottom + 8 && Math.round(r(bar).width) === Math.round(r(f).width) - 24),
          };
        }),
      };
    });
  for (const width of [390, 360]) {
    const long = centerFixture({});
    long.paths[2].title = 'Statistiques d’activité, suivi des rendez-vous et bilan annuel de la structure';
    const { p } = await center('?l=jeton-alex-0001', {}, long, { width, height: 844 });
    await p.waitForSelector('.fc');
    const m = await ligne(p);
    ok(
      m.pageW === width &&
        m.ecart === 12 &&
        m.quatre <= 844 &&
        m.cartes.every(
          (x) => x.h >= 72 && x.cov === '88×56' && x.cote && x.lignes <= 2 && x.chevrons === 1 && x.barre,
        ),
      `AP-02 : à ${width} px, vignette de 88 × 56 à gauche, titre sur 2 lignes au plus, 4 formations dans un écran (${JSON.stringify(m)})`,
    );
    // Un toucher sur le bord droit de la ligne ouvre la formation
    await p.locator('.fc').nth(1).scrollIntoViewIfNeeded();
    const box = await p.locator('.fc').nth(1).boundingBox();
    await p.mouse.click(box.x + box.width - 6, box.y + box.height / 2);
    await p.waitForSelector('.fp-list');
    ok(p.url().includes('/f/'), `AP-02 : à ${width} px, toute la ligne ouvre la formation`);
    await p.close();
  }
  {
    const { p } = await center('?l=jeton-alex-0001', {}, null, { width: 640, height: 844 });
    await p.waitForSelector('.fc');
    const m = await ligne(p);
    ok(
      m.cartes.every((x) => x.cov === '592×120' && !x.cote && x.chevrons === 1),
      `AP-02 : à 640 px, la carte garde sa vignette au-dessus du titre (${JSON.stringify(m.cartes[0])})`,
    );
    await p.close();
  }

  // MOB-01 M4 : l'état des modules (étape, verrou) est sur la page de la formation
  {
    const { p } = await center(`/f/${F('f1')}?l=jeton-alex-0001`);
    await p.waitForSelector('.fp-list');
    ok(
      (await p.locator('.fp-list li.cur').textContent()).replace(/\s+/g, ' ').includes('étape 4 sur 7') &&
        (await p.locator('.fp-list').textContent()).includes('Après le module 2'),
      'L14-05 : module en cours avec l’étape, module verrouillé (ordre imposé)',
    );
    await p.close();
  }

  // L14-05 (maquette 3f8cd20) : module expiré daté, score d'un module validé, expiré hors progression
  {
    const { centerFixture: cf } = require('./center-data.cjs');
    const { p } = await center(`/f/${F('f3')}`, {}, cf({ statsStarted: true }));
    const exp = p.locator('.fp-list li', { hasText: 'Indicateurs' });
    ok(
      (await exp.textContent()).includes('plus disponible depuis le 30 sept. 2026') &&
        (await exp.locator('a').count()) === 0,
      'L14-05 : module expiré daté, sans action',
    );
    ok(
      (await p.locator('.fp-list li', { hasText: 'Lire le tableau' }).textContent()).includes(
        'Validé · score 85',
      ),
      'L14-05 : score du module validé',
    );
    ok(
      (await p.locator('.fp-head .fp-progress').textContent())
        .replace(/\s+/g, ' ')
        .includes('1 sur 3 validé'),
      'L14-05 : l’expiré ne compte pas dans la progression',
    );
    await p.goto(`${PLAYER}/#/c/ml-exemple`);
    await p.waitForSelector('.fc');
    const foot = p.locator('.ctr-foot');
    ok(
      // r109 C3 : sans audit, le public lit « non conforme » dans les deux types de centre (RGAA)
      (await foot.textContent()).match(/Accessibilité.: non conforme/) !== null &&
        (await foot.getByRole('link', { name: 'Données personnelles' }).getAttribute('href')).startsWith(
          'https://',
        ),
      'L14 : pied de page (statut et lien réglés)',
    );
    await p.close();
  }

  // L14-06 / L15-07 : formation terminée, attestation délivrée par le serveur
  {
    const { p } = await center(`/f/${F('f2')}?l=jeton-alex-0001`);
    ok(
      (await p.locator('.fp-done h2').textContent()) === 'Formation terminée, bravo Alex',
      'L14-06 : bandeau de fin',
    );
    const tuile = await p.locator('.fp-done .ic').evaluate((e) => {
      const c = getComputedStyle(e);
      return [c.width, c.height, c.borderRadius, getComputedStyle(e.firstElementChild).width].join(' ');
    });
    ok(tuile === '40px 40px 12px 20px', `AP-03 : icône de 20 px dans une tuile de 40 px (${tuile})`);
    ok(
      (await p.title()) === 'Agenda partagé · Se former aux outils de la Mission Locale',
      `A11Y-15 : titre « formation · centre » (${await p.title()})`,
    );
    const btn = p.locator('.fp-done button');
    ok(
      !(await btn.isDisabled()) && !(await btn.textContent()).includes('Bientôt'),
      'L15-07 : bouton d’attestation actif, sans « Bientôt »',
    );
    ok(
      (await p.locator('.fp-list li .cta').allTextContents()).every((x) => x.startsWith('Revoir')),
      'L14-06 : « Revoir » partout',
    );
    const sent = [];
    let reply = {};
    await p.route('**/rest/v1/rpc/issue_certificate', (r) => {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      sent.push(JSON.parse(r.request().postData() || '{}'));
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(reply), headers: cors });
    });
    // Refus du serveur (lien désactivé, module non validé) : message, aucun fichier
    await btn.click();
    await p.waitForSelector('.fp-cert-s.err');
    ok(
      sent[0]?.p_link_token === 'jeton-alex-0001' && sent[0]?.p_path === F('f2'),
      'L15-07 : jeton du lien et formation envoyés à issue_certificate',
    );
    ok(
      /n’a pas pu être délivrée/.test(await p.locator('.fp-cert-s').textContent()),
      'L15-07 : refus expliqué',
    );
    reply = { error: 'name_missing' };
    ok(
      (await p.locator('.fp-cert [role="status"]').count()) === 1,
      'L15-07 : zone d’état présente avant le clic',
    );
    await btn.click();
    await p.waitForSelector('.fp-cert-help');
    ok(
      (await p.locator('.fp-done button').count()) === 0 &&
        /Pour recevoir votre attestation, contactez Mission Locale Exemple.*nom n’est pas renseigné/.test(
          await p.locator('.fp-cert-help').textContent(),
        ) &&
        (await p.locator('.fp-cert-help a').getAttribute('href')) === 'mailto:aide@mission-locale.example',
      'L15-07 : sans nom, l’aide remplace le bouton (avec « Besoin d’aide ? »)',
    );
    // État réel du focus attendu (pas de délai fixe) : il doit arriver sur la zone d'état
    const focused = await p
      .waitForFunction(() => document.activeElement?.getAttribute('role') === 'status', null, {
        timeout: 5000,
      })
      .then(
        () => true,
        () => false,
      );
    ok(focused, 'L15-07 : le focus passe sur l’aide quand le bouton disparaît');
    await p.reload();
    await p.waitForSelector('.fp-done button');
    reply = {
      certificateId: '000042',
      issuedAt: '2026-11-12T10:00:00Z',
      learner: 'Alex Martin',
      path: 'Agenda partagé',
      workspace: 'Mission Locale Exemple',
      validatedAt: '2026-11-04T11:00:00Z',
      modules: [
        { title: 'Partager un agenda', best: null },
        { title: 'Planifier un rendez-vous', best: null },
      ],
    };
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), btn.click()]);
    const pdf = require('fs')
      .readFileSync(await dl.path())
      .toString('latin1');
    ok(dl.suggestedFilename() === 'attestation-agenda-partage.pdf', 'L15-07 : nom du fichier');
    ok(
      /\/StructTreeRoot/.test(pdf) && /\/S \/H1/.test(pdf) && /pdfuaid:part/.test(pdf),
      'L35 : attestation balisée (structure, titre, PDF/UA)',
    );
    ok(
      pdf.startsWith('%PDF-') && /\/Count 1/.test(pdf) && pdf.includes('/Lang (fr-FR)'),
      'L15-07 : PDF d’une page, en français',
    );
    // AP-01 : le téléchargement est dit, sous le bouton, et peut être refait
    const etat = p.locator('.fp-cert-s');
    await p.waitForSelector('.fp-cert-ok svg');
    const dit =
      'Attestation téléchargée : attestation-agenda-partage.pdf. Retrouvez-la dans vos téléchargements.';
    ok(
      (await etat.textContent()).replace(/\s/g, ' ') === dit &&
        (await etat.getAttribute('role')) === 'status',
      `AP-01 : téléchargement dit dans la zone d’état (« ${await etat.textContent()} »)`,
    );
    const encore = p.getByRole('button', { name: 'Télécharger à nouveau' });
    ok(
      (await encore.getAttribute('class')).includes('cta--sec') &&
        (await encore.evaluate((el) => getComputedStyle(el).backgroundColor)) === 'rgba(0, 0, 0, 0)',
      'AP-01 : « Télécharger à nouveau », en bouton secondaire',
    );
    await p.setViewportSize({ width: 390, height: 844 });
    if (process.env.SHOTS_DIR) await p.screenshot({ path: `${process.env.SHOTS_DIR}/attestation-390.png` });
    const [dl2] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), encore.click()]);
    ok(
      dl2.suggestedFilename() === 'attestation-agenda-partage.pdf' &&
        (await etat.textContent()).replace(/\s/g, ' ') === dit,
      'AP-01 : second téléchargement',
    );
    reply = { error: 'link_invalid' };
    await encore.click();
    await p.waitForSelector('.fp-cert-s.err');
    ok(
      /n’a pas pu être délivrée/.test(await etat.textContent()) && (await etat.locator('svg').count()) === 0,
      'AP-01 : refus ensuite, le message d’erreur est inchangé',
    );
    await p.close();
  }

  // AP-04 : sous 600 px, le texte d'aide de la recherche tient dans le champ
  for (const [width, texte] of [
    [360, 'Rechercher une formation'],
    [390, 'Rechercher une formation'],
    [640, 'Rechercher une formation, un module, un outil…'],
  ]) {
    const { p } = await center('?l=jeton-alex-0001', {}, null, { width, height: 844 });
    const q = await p.locator('.ctr-search .q').evaluate((el) => {
      const s = getComputedStyle(el);
      const g = document.createElement('canvas').getContext('2d');
      g.font = s.font;
      return {
        texte: el.placeholder,
        tient:
          g.measureText(el.placeholder).width <=
          el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight),
      };
    });
    ok(q.texte === texte && (width > 600 || q.tient), `AP-04 : ${width} px, « ${q.texte} » en entier`);
    if (process.env.SHOTS_DIR)
      await p.screenshot({ path: `${process.env.SHOTS_DIR}/recherche-${width}.png` });
    await p.close();
  }

  // Nom inconnu dès l'ouverture (visitor.hasName = false) : l'aide remplace le bouton d'emblée
  {
    const { p } = await center(`/f/${F('f2')}?l=jeton-alex-0001`, { hasName: false });
    ok(
      (await p.locator('.fp-done button').count()) === 0 &&
        /Pour recevoir votre attestation, contactez Mission Locale Exemple/.test(
          await p.locator('.fp-cert-help').textContent(),
        ) &&
        !(await p.evaluate(() => document.activeElement?.classList.contains('fp-cert-s'))),
      'L15-07 : nom inconnu dès le chargement, aide affichée sans bouton et sans voler le focus',
    );
    await p.close();
  }

  // Sans lien personnel : pas de bouton d'attestation
  {
    const { p } = await center(`/f/${F('f2')}`);
    ok((await p.locator('.fp-done button').count()) === 0, 'L15-07 : sans lien personnel, aucun bouton');
    await p.close();
  }

  // L14-02 : visiteur non identifié
  {
    const { p } = await center('', { identified: false });
    ok(
      (await p.getByRole('complementary', { name: 'Suivre sa progression' }).count()) === 1,
      'L14-02 : carte « Retrouvez votre progression »',
    );
    ok(
      (await p.locator('.ctr-av, .who').count()) === 0 && (await p.locator('.fc-pg').count()) === 0,
      'L14-02 : ni prénom ni progression',
    );
    await p.close();
  }

  // L14-07 : centre vide ; centre introuvable ; mot de passe du centre
  {
    const { p } = await center('', { empty: true });
    ok(
      (await p.locator('.ctr-empty h2').textContent()) === 'Aucune formation pour le moment',
      'L14-07 : centre vide',
    );
    ok((await p.locator('.ctr-search').count()) === 0, 'L14-07 : ni recherche ni filtres');
    await p.close();
    const nf = await center('', {}, { status: 'not_found' });
    ok((await nf.p.locator('.p-sys-card').count()) === 1, 'L14 : centre introuvable, écran système');
    await nf.p.close();
    const pw = await center('', {}, (req) =>
      req.password === 'mot-de-passe-centre'
        ? { ...centerFixture(), grant: 'g' }
        : {
            status: req.password ? 'password_wrong' : 'password_required',
            title: 'Centre',
            workspace: 'Mission Locale Exemple',
            remaining: 4,
          },
    );
    await pw.p.locator('#p-gate-pw').fill('mauvais');
    await pw.p.getByRole('button', { name: /Accéder/ }).click();
    await pw.p.waitForTimeout(300);
    ok((await pw.p.locator('.p-gate-err').count()) === 1, 'L14 : mot de passe du centre refusé');
    await pw.p.locator('#p-gate-pw').fill('mot-de-passe-centre');
    await pw.p.getByRole('button', { name: /Accéder/ }).click();
    await pw.p.waitForTimeout(400);
    ok((await pw.p.locator('.fc').count()) === 4, 'L14 : mot de passe du centre accepté');
    await pw.p.close();
  }

  // Mobile : pas de défilement horizontal
  {
    const { p } = await center('', {}, null, { width: 390, height: 844 });
    ok(
      !(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)),
      'L14 : mobile sans défilement horizontal',
    );
    await p.close();
  }

  // Réglages lents à arriver : aucun champ avant la lecture, et la première saisie est gardée
  {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    p.on('pageerror', (e) => errors.push(e.message));
    const s = seed();
    seedCenterTables(s);
    const state = await install(p, s);
    const avant = structuredClone(state.tables.training_centers[0].draft);
    const lectures = [];
    await p.route('**/rest/v1/training_centers?*', async (r) => {
      if (r.request().method() !== 'GET') return r.fallback();
      await new Promise((suite) => lectures.push(suite));
      return r.fallback();
    });
    await p.goto(`${APP}/#/center`);
    await jusqua(() => lectures.length > 0);
    await p.pause(600);
    ok(
      (await p.locator('.cfg14-sk[data-skeleton]').count()) === 1 &&
        (await p.locator('main').getByRole('textbox').count()) === 0 &&
        (await p.locator('main').getAttribute('aria-busy')) === 'true',
      'réglages en cours de lecture : squelette, aucun champ à remplir',
    );
    // Adresse tapée avant la lecture, si un champ s'y prête : l'enregistrement automatique (500 ms) partait avec un
    // brouillon vide. Le vrai reste intact
    const adresse = p.getByLabel('Adresse de la page');
    if (await adresse.count()) await adresse.pressSequentially('centre-fictif');
    await p.pause(1500);
    ok(
      JSON.stringify(state.tables.training_centers[0].draft) === JSON.stringify(avant),
      `adresse tapée pendant la lecture : le vrai brouillon reste intact (${JSON.stringify(state.tables.training_centers[0].draft).slice(0, 80)})`,
    );
    lectures.shift()();
    const couleur = p.locator('#c-brand');
    await couleur.attendreBrut();
    await couleur.fill('#1D4ED8');
    // Les lectures suivantes arrivent après la saisie
    for (const suite of lectures.splice(0)) suite();
    const garde = () => state.tables.training_centers[0].draft;
    await jusqua(() => garde().brand === '#1D4ED8');
    await p.calme();
    ok(
      (await couleur.inputValue()) === '#1D4ED8' &&
        garde().brand === '#1D4ED8' &&
        garde().title === avant.title &&
        JSON.stringify(garde().paths) === JSON.stringify(avant.paths),
      `saisie dès l’affichage : enregistrée, le reste du brouillon intact (${garde().brand}, ${garde().title})`,
    );
    await p.close();
  }

  // Téléphone (UX du 28/12) : titre entier sur sa ligne ; statut à gauche et publication à droite dessous
  for (const width of [390, 360, 640])
    for (const published of [true, false]) {
      const p = await b.newPage({ viewport: { width, height: 844 } });
      p.on('pageerror', (e) => errors.push(e.message));
      const s = seed();
      seedCenterTables(s, { published });
      await install(p, s);
      await p.goto(`${APP}/#/center`);
      await p.locator('#c-brand').waitFor({ state: 'attached' });
      const barre = p.locator('.fd-page-header');
      const boite = (l) => l.evaluate((e) => e.getBoundingClientRect().toJSON());
      const titre = await boite(barre.locator('h1'));
      const statut = await boite(barre.locator('.fd-pill'));
      const bouton = await boite(barre.locator('.fd-btn--primary'));
      const entier = await barre.locator('h1').evaluate((e) => e.scrollWidth <= e.clientWidth);
      const milieu = (r) => r.top + r.height / 2;
      const quoi = `Centre ${published ? 'publié' : 'en brouillon'}, ${width} px`;
      if (width < 600)
        ok(
          entier &&
            statut.top >= titre.bottom &&
            Math.abs(milieu(statut) - milieu(bouton)) <= 1 &&
            statut.left <= 17 &&
            bouton.right >= width - 17 &&
            (await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)),
          `${quoi} : titre entier, puis statut à gauche et bouton à droite`,
        );
      else ok(Math.abs(milieu(titre) - milieu(bouton)) <= 1, `${quoi} : une seule ligne, comme avant`);
      await p.close();
    }

  // L14-08 / L14-09 : réglages
  {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    p.on('pageerror', (e) => errors.push(e.message));
    const s = seed();
    seedCenterTables(s);
    s.takenSlugs = ['deja-prise'];
    const state = await install(p, s);
    const tc = () => state.tables.training_centers[0];
    await p.goto(`${APP}/#/`);
    await p.getByRole('link', { name: 'Centre de formation', exact: true }).click();
    await p.waitForSelector('.cfg14');
    // r093 : la page se charge avec les données du centre. Le faux Supabase refuse `select=*` sur
    // training_centers, comme Postgres (lecture ouverte colonne par colonne)
    ok(
      (await p.getByText('Impossible de charger cette page').count()) === 0 &&
        (await p.getByLabel('Adresse de la page').inputValue()) === tc().slug,
      `r093 : Centre de formation chargé avec ses données (adresse « ${tc().slug} »)`,
    );
    // Statut rempli après le chargement des réglages : on attend le texte, sans délai fixe
    ok(
      await p
        .locator('.fd-page-header__after', { hasText: '1 modification non publiée' })
        .waitFor({ timeout: 5000 })
        .then(
          () => true,
          () => false,
        ),
      'L14-08 : statut publié et modifications en attente',
    );
    await p.getByLabel('Adresse de la page').fill('deja-prise');
    // r123 : pendant la vérification (300 ms), texte atténué avec une roue, ni rouge ni vert
    await p.brut
      .waitForFunction(
        () => document.querySelector('#c-slug-h')?.textContent?.startsWith('Vérification'),
        null,
        {
          polling: 'raf',
          timeout: 250,
        },
      )
      .catch(() => {});
    const checking = await p.locator('#c-slug-h').evaluate((el) => ({
      text: el.textContent,
      cls: el.className,
      spin: !!el.querySelector('svg.spin'),
      muted: (() => {
        const probe = document.createElement('i');
        probe.style.color = 'var(--fd-color-text-subtle)';
        document.body.append(probe);
        const want = getComputedStyle(probe).color;
        probe.remove();
        return getComputedStyle(el).color === want;
      })(),
    }));
    ok(
      checking.text === 'Vérification de l’adresse…' &&
        checking.cls === 'info-line' &&
        checking.spin &&
        checking.muted,
      `r123 : vérification atténuée avec une roue (${JSON.stringify(checking)})`,
    );
    await p.waitForTimeout(600);
    ok(
      (await p.locator('#c-slug-h').textContent()).includes('déjà prise') &&
        (await p.locator('#c-slug-h').getAttribute('class')) === 'err-line',
      'L14-08 : adresse déjà prise (en rouge)',
    );
    await p.getByLabel('Adresse de la page').fill('mission-locale-exemple');
    await p.waitForTimeout(600);
    ok(
      (await p.locator('#c-slug-h').textContent()).includes('disponible') &&
        (await p.locator('#c-slug-h').getAttribute('class')) === 'ok-line',
      'L14-08 : adresse disponible (en vert)',
    );
    await p.locator('#c-brand').fill('#F2E94E');
    await p.waitForTimeout(700);
    ok(
      (await p.locator('#c-brand-h').textContent()).includes('refusée') && tc().draft.brand === '#A3195B',
      'L14-08 : couleur trop claire refusée avec le contraste',
    );
    await p.locator('#c-brand').fill('#0E5A85');
    await p.waitForTimeout(800);
    ok(tc().draft.brand === '#0E5A85', 'L14-08 : couleur conforme enregistrée dans le brouillon');
    await p.getByRole('radio', { name: 'Contraste renforcé' }).check();
    await p.getByRole('checkbox', { name: 'Afficher Agenda partagé' }).uncheck();
    await p.waitForTimeout(800);
    ok(
      tc().draft.style === 'contrast' && tc().draft.paths.find((x) => x.id === 'p-agenda').visible === false,
      'L14-08 : style et formation masquée',
    );
    await p.getByRole('checkbox', { name: 'Afficher Logiciel métier' }).focus();
    await p.keyboard.press('Alt+ArrowDown');
    await p.waitForTimeout(800);
    ok(tc().draft.paths[1].id === 'p-logiciel', 'L14-08 : ordre changé au clavier (Alt + flèche)');
    ok(tc().published.style === 'workspace', 'L14-08 : la page publiée ne change pas avant « Publier »');
    await p.getByRole('button', { name: 'Publier les modifications' }).click();
    await p.waitForTimeout(600);
    ok(tc().published.style === 'contrast', 'L14-08 : publication');
    ok(
      (await p.getByRole('radio', { name: /Par domaine e‑mail|Sur invitation/ }).count()) === 0 &&
        (await p.getByText('Bientôt').count()) === 0,
      'r127 : domaine et invitation absents, plus aucun « Bientôt »',
    );
    await p.getByLabel('Mot de passe de la page').fill('court');
    ok(
      await p.getByRole('button', { name: 'Enregistrer le mot de passe' }).isDisabled(),
      'L14-08 : mot de passe de 8 caractères au moins',
    );
    await p.getByLabel('Mot de passe de la page').fill('mot-de-passe-centre');
    await p.getByRole('button', { name: 'Enregistrer le mot de passe' }).click();
    await p.waitForTimeout(600);
    ok(tc().access_mode === 'password', 'L14-08 : mot de passe de la page enregistré');
    await p.close();

    const v = await b.newPage({ viewport: { width: 1440, height: 900 } });
    const s2 = seed();
    seedCenterTables(s2, { empty: true });
    await install(v, s2);
    await v.goto(`${APP}/#/center`);
    await v.waitForSelector('.cfg14');
    const pub = v.getByRole('button', { name: 'Publier le centre' });
    ok(
      (await pub.isDisabled()) && (await pub.getAttribute('aria-describedby')) === 'cfg-pub-why cfg-why',
      'L14-09 : publication désactivée, raison liée',
    );
    // Guide v2 (centre-formation-clarte §2.4) : à l'état vide, le guide remplace l'avertissement ; la raison
    // liée au bouton est l'étape « à faire maintenant »
    ok(
      (await v.locator('.warn14').count()) === 0 &&
        (await v.locator('#cfg-why').textContent()).includes('Créez une formation'),
      'L14-09 : raison dans le guide, sans avertissement en double',
    );
    // r109 A1 : état vide commun, illustration sans texte, « Créer une formation » en action principale ;
    // « Gérer les formations » reste dans la barre
    ok(
      (await v.locator('.fd-es .fd-es__ill').count()) === 1 &&
        (await v.locator('.fd-es').getByRole('button').allTextContents()).join('|') ===
          'Créer une formation' &&
        (await v.getByRole('button', { name: 'Gérer les formations' }).count()) === 1,
      'L14-09 / r109 A1 : état vide des formations (illustration, « Créer une formation »)',
    );
    await v.close();

    const e = await b.newPage({ viewport: { width: 1440, height: 900 } });
    const s3 = seed();
    s3.tables.members[0].role = 'editor';
    await install(e, s3);
    await e.goto(`${APP}/#/learners`);
    await e.waitForTimeout(1200);
    ok(
      (await e.getByRole('link', { name: 'Centre de formation', exact: true }).count()) === 0,
      'L14-08 : entrée réservée aux propriétaires et admins',
    );
    await e.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
