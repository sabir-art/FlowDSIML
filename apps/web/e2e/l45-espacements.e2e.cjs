/**
 * L45 : loi de proximité (composants §15.4 bis). Mesure, à 1 440 px, les écarts relevés par l'audit
 * (E1 à E20) entre un bloc et celui qui le précède, et la modale Exporter (E21). Données fictives.
 * Tolérance : 1 px (arrondis). Usage : app web (:5173) lancée, puis `node e2e/l45-espacements.e2e.cjs`.
 */
const { chromium } = require('playwright');
const { APP_PAGES, appPage } = require('./a11y.e2e.cjs');
const { openFolds } = require('./editor-rail.cjs');

const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

/** Écart vertical (px) entre le bas de `a` et le haut de `b` (premiers éléments visibles). */
async function gap(p, a, b) {
  return p.evaluate(
    ([sa, sb]) => {
      const vis = (el) => el && el.getBoundingClientRect().height > 0;
      const pick = (s) => (typeof s === 'string' ? [...document.querySelectorAll(s)].find(vis) : null);
      const ea = pick(sa);
      const eb = pick(sb);
      if (!ea || !eb) return null;
      return Math.round(eb.getBoundingClientRect().top - ea.getBoundingClientRect().bottom);
    },
    [a, b],
  );
}

(async () => {
  const b = await chromium.launch();
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const near = (v, want) => v !== null && Math.abs(v - want) <= 1;
  const page = (name, extra = {}) => ({ ...APP_PAGES.find((s) => s.name === name), ...extra });
  const editor = page('Éditeur');

  // ===== Éditeur > Réglages (E1 à E6) =====
  await appPage(b, editor, 'light', async (p) => {
    // L48-E : outils du rail (Réglages de la démo, Design, Suite du parcours)
    await p.locator('.ed-rail [data-tool="settings"]').click();
    await p.waitForTimeout(400);
    // INSPECTOR-01 v1.1 : format en segmenté pleine largeur ; 8 px du titre au segmenté et du segmenté à « Sortie »
    const e1 = await gap(p, '.fmt-sec .fmt-group', '.fmt-sec .field:has(#fmt-out)');
    ok(near(e1, 8), `E1 : format → « Sortie » : ${e1} px (8)`);
    const e2 = await p.evaluate(() => {
      const r = [...document.querySelectorAll('.fmt-sec .fmt-seg [role="radio"]')];
      return { n: r.length, line: new Set(r.map((x) => Math.round(x.getBoundingClientRect().top))).size };
    });
    ok(e2.n === 5 && e2.line === 1, `E2 : 5 formats sur une ligne (${e2.n}, ${e2.line} ligne)`);
    const e3 = await gap(p, '.fmt-sec > .sec-title', '.fmt-sec .fmt-group');
    // r089 (planche r089-reglages, 16/12) : 10 px entre le titre d'une rubrique et son premier champ (8 avant)
    ok(near(e3, 10), `E3 : titre → segmenté : ${e3} px (10)`);
    await openFolds(p);
    const e4 = await p.evaluate(() => {
      const sec = [...document.querySelectorAll('.ed-tool .insp-fold-sec')].find((s) =>
        /Jeu de données/i.test(s.querySelector('.insp-fold b')?.textContent || ''),
      );
      const help = sec.querySelector('.insp-fold__body .help');
      const btn = sec.querySelector('.insp-fold__body button');
      return Math.round(btn.getBoundingClientRect().top - help.getBoundingClientRect().bottom);
    });
    ok(near(e4, 12), `E4 : « Aucun jeu de données… » → bouton : ${e4} px (12)`);
    const e5 = await p.evaluate(() => {
      // INSPECTOR-01 v1.1 : les notes de la démo sont repliées ; « Privées » et son cadenas sur une ligne
      const lock = document.querySelector('.ed-tool .notes-sec .notes-lock');
      const svg = lock.querySelector('svg');
      return {
        oneLine: lock.getBoundingClientRect().height <= 24.5,
        sameLine: Math.abs(svg.getBoundingClientRect().top - lock.getBoundingClientRect().top) < 6,
      };
    });
    ok(e5.oneLine && e5.sameLine, 'E5 : « Privées » sur une ligne, cadenas à côté');
    const e6 = await p.evaluate(() => {
      const sec = [...document.querySelectorAll('.ed-tool .insp-fold-sec')].find((s) =>
        /Lecture/i.test(s.querySelector('.insp-fold b')?.textContent || ''),
      );
      const rows = [...sec.querySelectorAll('.setting')];
      const help = rows[1].parentElement.querySelector('.help');
      return {
        help: Math.round(help.getBoundingClientRect().top - rows[1].getBoundingClientRect().bottom),
        rows: Math.round(rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().bottom),
        rule: rows.some((r) => getComputedStyle(r).borderTopWidth !== '0px'),
      };
    });
    ok(
      near(e6.help, 4) && near(e6.rows, 16) && !e6.rule,
      `E6 : aide ${e6.help} px (4), lignes ${e6.rows} px (16), sans filet`,
    );
    return [];
  });

  // ===== Éditeur > Étape (E7 à E9) et Design (E10 à E12) =====
  await appPage(b, editor, 'light', async (p) => {
    // INSPECTOR-01 v1.1 (recette du lot 2) : « Test A/B ? » et « Créer une variante B » sur une ligne, l'explication
    // derrière « ? » ; le bouton est à droite de son libellé, centré sur la ligne
    const e7 = await p.evaluate(() => {
      const row = document.querySelector('.ed-tool .ab-sec .ab-row');
      if (!row) return null;
      const lab = row.querySelector(':scope > .label').getBoundingClientRect();
      const btn = row.querySelector(':scope > button').getBoundingClientRect();
      return {
        sameRow: Math.abs(lab.top + lab.height / 2 - (btn.top + btn.height / 2)) <= 1,
        after: btn.left > lab.right,
      };
    });
    ok(
      !!e7 && e7.sameRow && e7.after,
      `E7 : « Test A/B » et « Créer une variante B » sur une ligne (${JSON.stringify(e7)})`,
    );
    // E9 : « Suite de l’étape » (outil Suite du parcours) avec le même titre de section que l'outil Étape
    const style = (sel) =>
      p.evaluate((q) => {
        const el = document.querySelector(q);
        if (!el) return null;
        const c = getComputedStyle(el);
        return {
          fontSize: c.fontSize,
          textTransform: c.textTransform,
          chip: !!el.parentElement.querySelector('.fd-icon-chip'),
        };
      }, sel);
    const ref = await style('.ed-tool .sec > .sec-title');
    await p.locator('.ed-rail [data-tool="next"]').click();
    await p.waitForTimeout(300);
    const h = await style('.ed-tool .rules-sec .sec-title');
    const e9 =
      !!h && !!ref && h.fontSize === ref.fontSize && h.textTransform === ref.textTransform && !h.chip;
    ok(e9 === true, 'E9 : « Suite de l’étape » avec le titre de section commun');
    await p.locator('.ed-rail [data-tool="design"]').click();
    await p.waitForTimeout(400);
    // Recette du lot 6 : « Cadre du navigateur » est une section repliée de Design ; on la déplie pour mesurer
    await p.locator('.ed-tool .insp-fold', { hasText: 'Cadre du navigateur' }).click();
    await p.waitForTimeout(200);
    const e10 = await p.evaluate(() => {
      const f = document.querySelector('.ed-tool .fr-fields');
      const sw = f.querySelector('.setting');
      const field = sw.nextElementSibling;
      return Math.round(field.getBoundingClientRect().top - sw.getBoundingClientRect().bottom);
    });
    ok(near(e10, 20), `E10 : « Barre d’adresse » → « Adresse affichée » : ${e10} px (20)`);
    // Le fond autour du cadre est la section repliée « Fond », juste après « Cadre du navigateur »
    const e10b = await p.evaluate(() => {
      const folds = [...document.querySelectorAll('.ed-tool .insp-fold')].map((f) => f.textContent.trim());
      const i = folds.findIndex((x) => x.startsWith('Cadre du navigateur'));
      return i >= 0 && folds[i + 1]?.startsWith('Fond');
    });
    ok(e10b === true, 'E10 : « Fond » suit « Cadre du navigateur » (sections repliées de Design)');
    // INSPECTOR-01 v1.1 : « Enregistrer le style actuel » devient le « + » de 28 px du titre « Style »
    const e11 = await p.evaluate(() => {
      const btn = document.querySelector('.ed-tool .sty-sec > .sec-title .sty-save');
      const r = btn?.getBoundingClientRect();
      return r ? `${Math.round(r.width)}×${Math.round(r.height)}` : null;
    });
    ok(e11 === '28×28', `E11 : « + » du titre Style en 28 × 28 (${e11})`);
    // Recette du lot 6 : le logo et la mention sont dans la section repliée « Logo et mention »
    await p.locator('.ed-tool .insp-fold', { hasText: 'Logo et mention' }).click();
    await p.waitForTimeout(200);
    const e12 = await p.evaluate(() => {
      const row = document.querySelector('.ed-tool .logo-row');
      const check = row.parentElement.querySelector('.check');
      return Math.round(check.getBoundingClientRect().top - row.getBoundingClientRect().bottom);
    });
    ok(near(e12, 16), `E12 : médiathèque → « Afficher Créé avec TutoClick » : ${e12} px (16)`);
    return [];
  });

  // ===== Partager (E13 à E15) =====
  const share = { name: 'Partager', route: `/#/demos/${DEMO}/share` };
  await appPage(b, { ...share, route: `/#/demos/${DEMO}/share?tab=embed` }, 'light', async (p) => {
    // §1.3 : cartes radio, code, copie, aperçu à 16 px ; les réglages rares sont repliés
    await p.locator('#sh-panel-embed .she-prev').waitFor();
    const e13 = await p.evaluate(() => {
      const panel = document.querySelector('#sh-panel-embed');
      const r = (sel) => panel.querySelector(sel).getBoundingClientRect();
      return {
        z: Math.round(r('.she-size').top - r('.she-formats').bottom),
        a: Math.round(r('.she-code').top - r('.she-size').bottom),
        b: Math.round(r('.sh-embed-actions').top - r('.she-code').bottom),
        c: Math.round(r('.she-prev').top - r('.sh-embed-actions').bottom),
      };
    });
    ok(
      near(e13.z, 16) && near(e13.a, 16) && near(e13.b, 16) && near(e13.c, 16),
      `E13 : formats → taille → code → copie → aperçu à ${e13.z}, ${e13.a}, ${e13.b} et ${e13.c} px (16)`,
    );
    await p.getByRole('button', { name: 'Sites autorisés', exact: true }).click();
    await p.locator('#sh-origins').waitFor();
    const e14 = await p.evaluate(() => {
      const st = document.querySelector('#sh-panel-embed .sh-field .fd-stack--action');
      const btn = st?.querySelector('button');
      return btn
        ? Math.round(
            btn.getBoundingClientRect().top - st.querySelector('.help').getBoundingClientRect().bottom,
          )
        : null;
    });
    ok(near(e14, 12), `E14 : aide → « Enregistrer » : ${e14} px (12)`);
    return [];
  });
  await appPage(b, { ...share, route: `/#/demos/${DEMO}/share?tab=link` }, 'light', async (p) => {
    // Planche 2 (Partager refait) : l'adresse personnalisée est affichée d'emblée, plus de section repliée
    await p.locator('#sh-slug').waitFor();
    const e15 = await gap(p, '#sh-slug-help', '.sh-addr-actions');
    ok(near(e15, 12), `E15 : aide → « Enregistrer l’adresse » : ${e15} px (12)`);
    return [];
  });

  // ===== Paramètres (E16 à E20) =====
  await appPage(b, page('Profil'), 'light', async (p) => {
    const e16 = await p.evaluate(() => {
      // Gabarit du §11 (lot 1) : le bouton est dans l'en-tête de section, à droite du texte (16 px au moins)
      const c = document.querySelector('.st-mydata .stg-sec__head');
      return Math.round(
        c.querySelector('.stg-sec__acts').getBoundingClientRect().left -
          c.querySelector('p').getBoundingClientRect().right,
      );
    });
    ok(e16 >= 16, `E16 : « Mes données » texte → bouton : ${e16} px (16 au moins)`);
    // D5 (12/12) : la ligne « Langue » n'existe plus. Références : « Orbe » (même section) et « Nom complet »
    // (un vrai <label for>, comme l'était « Langue » : garde le contrôle libellé <label> contre <div>)
    const e17 = await p.evaluate(() => {
      const labs = [...document.querySelectorAll('.st-pf .stg-lab')];
      const left = (txt) => labs.find((l) => l.textContent.trim() === txt)?.getBoundingClientRect().left;
      const app = left('Apparence');
      const orb = left('Orbe sur fond clair');
      const name = document.querySelector('label[for="fn"]')?.getBoundingClientRect().left;
      if (app == null || orb == null || name == null) return null;
      return [Math.round(app - orb), Math.round(app - name)];
    });
    ok(
      !!e17 && e17[0] === 0 && e17[1] === 0,
      `E17 : « Apparence » aligné sur « Orbe sur fond clair » et sur « Nom complet » (${e17 ? `${e17[0]} px, ${e17[1]} px` : 'libellé introuvable'})`,
    );
    return [];
  });
  // Lot 1 de la refonte : Thème et couleurs au gabarit des Paramètres (rangées de 20 px, filet entre elles)
  await appPage(b, page('Marque'), 'light', async (p) => {
    const m = await p.evaluate(() => {
      const r = (el) => el.getBoundingClientRect();
      const col = document.querySelector('[aria-labelledby="br-col-t"]');
      const fields = [...col.querySelectorAll('.br-colr')];
      const sty = document.querySelector('[aria-labelledby="br-sty-t"]');
      return {
        e18: Math.round(r(fields[1]).top - r(fields[1].closest('.stg-row')).top),
        e20: Math.round(r(sty.querySelector('.br-st')).top - r(sty.querySelector('.stg-sec__head')).bottom),
      };
    });
    ok(near(m.e18, 20), `E18 : filet → couleur d’accent : ${m.e18} px (20)`);
    ok(near(m.e20, 20), `E20 : en-tête « Styles des démos » → première carte : ${m.e20} px (20)`);
    return [];
  });
  // L48-A : la page publique a sa propre route (Paramètres > Marque > Page publique)
  await appPage(b, page('Page publique'), 'light', async (p) => {
    // Page publique §6.1 (catalogue de l'espace) : rangée « Adresse », la deuxième de la première section
    await p.locator('label.stg-lab[for$="-slug"]').waitFor();
    const e19 = await p.evaluate(() => {
      const lab = document.querySelector('label.stg-lab[for$="-slug"]');
      return Math.round(
        lab.getBoundingClientRect().top - lab.closest('.stg-row').getBoundingClientRect().top,
      );
    });
    ok(near(e19, 20), `E19 : filet → « Adresse » de la page publique : ${e19} px (20)`);
    return [];
  });

  // ===== Modale Exporter (E21) =====
  await appPage(b, page('Démos · export PDF'), 'light', async (p) => {
    await p.waitForTimeout(400);
    const m = await p.evaluate(() => {
      const rows = [...document.querySelectorAll('dialog[open] .exp-format')];
      const r = (el) => el.getBoundingClientRect();
      return {
        n: rows.length,
        minH: Math.min(...rows.map((x) => r(x).height)),
        gaps: rows.slice(1).map((x, i) => Math.round(r(x).top - r(rows[i]).bottom)),
        oneLine: rows.every((x) => r(x.querySelector('small')).height <= 20),
        soon: rows.filter((x) => x.querySelector('input').disabled && x.querySelector('.soon')).length,
      };
    });
    ok(m.n === 4 && m.minH >= 60, `E21 : 4 formats en liste, ${Math.round(m.minH)} px de haut au moins (60)`);
    ok(
      m.gaps.every((g) => g === 8),
      `E21 : 8 px entre les lignes (${m.gaps.join(', ')})`,
    );
    ok(m.oneLine, 'E21 : descriptions sur une ligne');
    ok(m.soon === 0, 'E21 : pas de format « Bientôt » (le hors ligne est annoncé dans Diffuser)');
    await p.keyboard.press('Escape').catch(() => {});
    return [];
  });

  await b.close();
})().catch((e) => {
  console.log(`NOT OK - ${e.message.split('\n')[0]}`);
  process.exit(1);
});
