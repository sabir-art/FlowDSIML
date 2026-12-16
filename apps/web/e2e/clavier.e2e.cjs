/**
 * Audit clavier du 09/12 (docs/ux/audit/audit-clavier-2026-12-09.md), partie 1 : les n°s 2, 3, 4, 5 et 8,
 * contrôlés au clavier réel (Tab, Échap), en clair et en sombre.
 *  - n° 2 : avec le tiroir d'aide ou Suggestions ouvert, aucun arrêt de Tab sous le panneau ;
 *  - n° 3 : lien d'évitement en premier Tab (éditeur, vues d'une démo, Présentateur, Quiz) et #main présent ;
 *  - n° 4 : retour du focus à l'élément d'origine (Générer, Traduire, Flouter, Ctrl F, Diffuser par l'adresse) ;
 *  - n° 5 : premier Tab d'Analytics sur le lien d'évitement, jamais sur la page ;
 *  - n° 8 : anneau du hotspot à 3:1 au moins contre la capture et contre le hotspot.
 * Usage : serveurs lancés (e2e/README.md), puis node e2e/clavier.e2e.cjs ; SHOTS_DIR=… pour les captures.
 */
const { chromium } = require('playwright');
const { APP_PAGES, appPage } = require('./a11y.e2e.cjs');

const SHOTS = process.env.SHOTS_DIR;
let failed = 0;
const ok = (cond, msg) => {
  if (!cond) failed++;
  console.log(`${cond ? 'ok' : 'NOT OK'} - ${msg}`);
};
const page = (name, extra = {}) => ({ ...APP_PAGES.find((p) => p.name === name), ...extra });
const sfx = (theme) => (theme === 'dark' ? '-sombre' : '');

// ---------- Outils ----------

/** Description courte de l'élément focalisé (ou « page » si le focus est tombé sur le document). */
const focused = (p) =>
  p.evaluate(() => {
    const e = document.activeElement;
    if (!e || e === document.body || e === document.documentElement) return 'page';
    const label = (
      e.getAttribute('aria-label') ||
      e.textContent ||
      e.getAttribute('placeholder') ||
      ''
    ).trim();
    return `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''} « ${label.slice(0, 40)} »`;
  });

/** n Tab ; renvoie les arrêts dont le centre est recouvert par `panelSel` (le panneau est dessus). */
async function tabsUnder(p, panelSel, n = 70) {
  const hidden = [];
  for (let i = 0; i < n; i++) {
    await p.keyboard.press('Tab');
    const hit = await p.evaluate((sel) => {
      const panel = document.querySelector(sel);
      const e = document.activeElement;
      if (!panel || !e || panel.contains(e) || e === document.body) return null;
      const r = e.getBoundingClientRect();
      const top = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
      return top && panel.contains(top)
        ? `${e.tagName.toLowerCase()} « ${(e.textContent || '').trim().slice(0, 30)} »`
        : null;
    }, panelSel);
    if (hit) hidden.push(hit);
  }
  return hidden;
}

// ---------- Contrôles ----------

const CHECKS = [];

// n° 2 : tiroir d'aide et Suggestions
CHECKS.push(async (b, theme) => {
  for (const [name, sel] of [
    ['Démos · aide', '#help-drawer'],
    ['Éditeur · Suggestions', '.ai-suggest'],
  ]) {
    const hidden = await appPage(b, page(name), theme, async (p) => {
      await p
        .locator('body')
        .click({ position: { x: 5, y: 5 } })
        .catch(() => {});
      const h = await tabsUnder(p, sel);
      if (SHOTS)
        await p.screenshot({ path: `${SHOTS}/clavier-2-${name.replace(/\W+/g, '-')}${sfx(theme)}.png` });
      return h;
    });
    ok(
      hidden.length === 0,
      `n° 2 ${name} (${theme}) : aucun arrêt de Tab sous le panneau${hidden.length ? ' : ' + hidden.slice(0, 3).join(', ') : ''}`,
    );
  }
});

// n° 3 : lien d'évitement en premier Tab hors de la coque, #main présent ; n° 5 : premier Tab d'Analytics
const SKIP = [
  ['Éditeur', 'ed-contenu'],
  ['Analytics d’une démo', 'main'],
  ['Leads d’une démo', 'main'],
  ['Visiteurs d’une démo', 'main'],
  ['Présentateur', 'pr-contenu'],
  ['Quiz (éditeur)', 'qz-contenu'],
  ['Analytics', 'main'],
];
CHECKS.push(async (b, theme) => {
  for (const [name, target] of SKIP) {
    const r = await appPage(b, page(name), theme, async (p) => {
      // Premier Tab après le chargement, sans autre action (comme l'audit)
      await p.keyboard.press('Tab');
      const first = await p.evaluate(() => {
        const e = document.activeElement;
        const rc = e?.getBoundingClientRect();
        return {
          skip: !!e?.classList.contains('skip-link'),
          visible: !!rc && rc.width > 0 && rc.top >= 0 && rc.bottom <= innerHeight,
          main: !!document.getElementById('main'),
        };
      });
      if (SHOTS)
        await p.screenshot({ path: `${SHOTS}/clavier-3-${name.replace(/\W+/g, '-')}${sfx(theme)}.png` });
      await p.keyboard.press('Enter');
      const landed = await p.evaluate((id) => document.activeElement?.id === id, target);
      await p.keyboard.press('Tab');
      const inside = await p.evaluate(
        (id) => !!document.getElementById(id)?.contains(document.activeElement),
        target,
      );
      const second = await focused(p);
      return { ...first, landed, inside, second };
    });
    ok(
      r.skip && r.visible && r.main,
      `n° ${name === 'Analytics' ? '5' : '3'} ${name} (${theme}) : premier Tab sur le lien d'évitement visible, #main présent`,
    );
    ok(
      r.landed && r.inside,
      `n° 3 ${name} (${theme}) : Entrée mène au contenu (#${target}), Tab suivant dedans (${r.second})`,
    );
  }
});

// n° 4 : retour du focus après une action ou une fermeture (jamais sur la page)
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const AI = {
  enabled: true,
  features: { write: true, translate: true, suggest: true, generate: true, dataset: true, chart: true },
  used: 1,
  quota: 500,
  userToday: 0,
  userDailyRequests: 30,
  workspaceQuotaReached: false,
  userQuotaReached: false,
  renewsOn: '2026-12-01',
  canEdit: true,
  canManage: true,
};
/** Le focus est-il sur l'élément décrit par `sel` (sélecteur CSS) ? */
const isOn = (p, sel) => p.evaluate((s) => !!document.activeElement?.matches(s), sel);

CHECKS.push(async (b, theme) => {
  // Générer avec l'IA : après « Proposer les étapes », puis Échap
  const gen = await appPage(
    b,
    {
      name: 'Générer',
      route: '/#/demos',
      seed: (d) => {
        d.ai = { ...AI };
        d.aiReply = () => ({
          title: 'Créer un usager',
          chapters: [{ title: '', steps: [{ title: 'Ouvrir', text: 'Ouvrez le menu.' }] }],
          quiz: [],
        });
      },
    },
    theme,
    async (p) => {
      await p.getByRole('button', { name: 'Nouvelle démo' }).first().click();
      await p.getByRole('button', { name: 'Continuer', exact: true }).click();
      const opener = p.getByRole('button', { name: /Générer avec l’IA/ });
      await opener.focus();
      await p.keyboard.press('Enter');
      await p.getByLabel('Décrivez la procédure, une étape par ligne').fill('Ouvrir le menu');
      await p.getByRole('button', { name: 'Proposer les étapes' }).focus();
      await p.keyboard.press('Enter');
      await p.getByRole('button', { name: 'Créer la démo' }).waitFor();
      await p.waitForTimeout(300);
      const afterAction = await focused(p);
      const inDialog = await p.evaluate(() => !!document.activeElement?.closest('dialog.ai-generate'));
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/clavier-4-generer${sfx(theme)}.png` });
      await p.keyboard.press('Escape');
      await p.waitForTimeout(400);
      // « Générer avec l'IA » a fermé « Nouvelle démo » : le focus revient au bouton qui a lancé le parcours
      const back = await p.evaluate(() => /Nouvelle démo/.test(document.activeElement?.textContent ?? ''));
      return { afterAction, inDialog, back, after: await focused(p) };
    },
  );
  ok(
    gen.inDialog,
    `n° 4 Générer (${theme}) : après « Proposer », focus dans la fenêtre (${gen.afterAction})`,
  );
  ok(gen.back, `n° 4 Générer (${theme}) : Échap rend le focus à « Nouvelle démo » (${gen.after})`);

  // Traduire : après « Préparer la traduction », puis Échap rend « Plus d'options »
  const tr = await appPage(
    b,
    {
      name: 'Traduire',
      route: `/#/demos/${DEMO}/edit`,
      seed: (d) => {
        d.ai = { ...AI };
        d.aiReply = (task, input) => ({
          items: input.items.map((i) => ({ id: i.id, text: `EN ${i.text}` })),
        });
      },
    },
    theme,
    async (p) => {
      const more = p.getByRole('button', { name: 'Plus d’options' });
      await more.focus();
      await p.keyboard.press('Enter');
      await p.getByRole('menuitem', { name: 'Traduire la démo…' }).focus();
      await p.keyboard.press('Enter');
      // Le bouton attend le statut de l'IA (actif seulement une fois chargé), comme un utilisateur clavier
      const prepare = p.getByRole('button', { name: 'Préparer la traduction', disabled: false });
      await prepare.waitFor();
      await prepare.focus();
      await p.keyboard.press('Enter');
      await p.getByRole('button', { name: 'Créer la copie' }).waitFor();
      await p.waitForTimeout(300);
      const afterAction = await focused(p);
      const inDialog = await p.evaluate(() => !!document.activeElement?.closest('dialog, [role="dialog"]'));
      await p.keyboard.press('Escape');
      await p.waitForTimeout(400);
      const back = await p.evaluate(
        () => document.activeElement?.getAttribute('aria-label') === 'Plus d’options',
      );
      return { afterAction, inDialog, back, after: await focused(p) };
    },
  );
  ok(tr.inDialog, `n° 4 Traduire (${theme}) : après « Préparer », focus dans la fenêtre (${tr.afterAction})`);
  ok(tr.back, `n° 4 Traduire (${theme}) : Échap rend le focus à « Plus d’options » (${tr.after})`);

  // r087 : Flou ou masque (panneau) : Échap sort du tracé, puis ferme et rend l'outil du rail
  const blur = await appPage(b, { name: 'Flouter', route: `/#/demos/${DEMO}/edit` }, theme, async (p) => {
    await p.locator('.ed-rail [data-tool="blur"]').focus();
    await p.keyboard.press('Enter');
    await p.locator('[data-tool-panel="blur"]').waitFor();
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(400);
    return { back: await isOn(p, '.ed-rail [data-tool="blur"]'), after: await focused(p) };
  });
  ok(blur.back, `n° 4 Flou ou masque (${theme}) : Échap rend le focus à l’outil du rail (${blur.after})`);

  // Ctrl F : Échap rend l'élément d'origine
  const find = await appPage(b, { name: 'Ctrl F', route: `/#/demos/${DEMO}/edit` }, theme, async (p) => {
    const origin = p.getByRole('button', { name: 'Ajouter une étape' });
    await origin.focus();
    await p.keyboard.press('Control+f');
    await p.locator('#find-q').waitFor();
    await p.keyboard.press('Escape');
    await p.waitForTimeout(400);
    return {
      back: await p.evaluate(
        () =>
          document.activeElement !== document.body &&
          /Ajouter une étape/.test(document.activeElement?.textContent ?? ''),
      ),
      after: await focused(p),
    };
  });
  ok(find.back, `n° 4 Ctrl F (${theme}) : Échap rend le focus à l’élément d’origine (${find.after})`);

  // Sécurité, liens non conformes : « Enregistrer » est désactivé pendant l'aperçu ; Échap lui rend le focus
  const secu = await appPage(
    b,
    { ...page('Sécurité · liens non conformes'), open: undefined },
    theme,
    async (p) => {
      await p.getByRole('checkbox', { name: 'Toute personne avec le lien' }).uncheck();
      const save = p.locator('.stg-page').getByRole('button', { name: 'Enregistrer' });
      // La barre d'enregistrement s'active une fois la modification prise en compte (plus lent en CI)
      await save.waitFor();
      await p.waitForFunction(() => {
        const btn = [...document.querySelectorAll('.stg-page button')].find(
          (x) => x.textContent?.trim() === 'Enregistrer',
        );
        return !!btn && !btn.disabled && btn.getAttribute('aria-disabled') !== 'true';
      });
      await save.focus();
      await p.keyboard.press('Enter');
      await p.waitForSelector('dialog[open]');
      await p.keyboard.press('Escape');
      await p.waitForTimeout(500);
      return {
        back: await p.evaluate(() => document.activeElement?.textContent?.trim() === 'Enregistrer'),
        after: await focused(p),
      };
    },
  );
  ok(
    secu.back,
    `n° 4 Sécurité, liens non conformes (${theme}) : Échap rend le focus à « Enregistrer » (${secu.after})`,
  );

  // Diffuser ouvert par l'adresse : Échap met le focus sur le titre de la page
  const dist = await appPage(
    b,
    { name: 'Diffuser', route: `/#/demos/${DEMO}/distribute` },
    theme,
    async (p) => {
      await p.getByRole('dialog').first().waitFor();
      await p.keyboard.press('Escape');
      await p.waitForTimeout(600);
      return {
        back: await p.evaluate(() => document.activeElement?.tagName === 'H1'),
        after: await focused(p),
      };
    },
  );
  ok(
    dist.back,
    `n° 4 Diffuser par l’adresse (${theme}) : Échap met le focus sur le titre de la page (${dist.after})`,
  );
});

// n° 8 : anneau du hotspot sur le canevas, 3:1 au moins (pixels de la capture d'écran, sans et avec focus)
/** Couleurs [r, g, b] des points `pts` ({x, y} relatifs à la capture) d'une image PNG, lues dans le navigateur. */
const pixels = (p, png, pts) =>
  p.evaluate(
    async ({ b64, pts }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      return pts.map(({ x, y }) => [...g.getImageData(x, y, 1, 1).data.slice(0, 3)]);
    },
    { b64: png.toString('base64'), pts },
  );
const lum = ([r, g, b]) => {
  const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

CHECKS.push(async (b, theme) => {
  const r = await appPage(b, { name: 'Hotspot', route: `/#/demos/${DEMO}/edit` }, theme, async (p) => {
    const spot = p.locator('.canvas-hotspot').first();
    await spot.waitFor();
    // Sans focus : on part du bouton du rail, puis capture de la zone
    await p.locator('.ed-rail [data-tool="blur"]').focus();
    const box = await spot.boundingBox();
    const clip = { x: box.x - 12, y: box.y - 12, width: box.width + 24, height: box.height + 24 };
    const before = await p.screenshot({ clip });
    // Focus au clavier (modalité clavier : :focus-visible)
    await p.keyboard.press('Shift');
    await spot.focus();
    await p.waitForTimeout(200);
    const after = await p.screenshot({ clip });
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/clavier-8-hotspot${sfx(theme)}.png`, clip });
    const cx = Math.round(clip.width / 2);
    // 1 px dans le trait intérieur, 3 px dans le trait extérieur, 1 px dans le liseré clair
    const pts = [
      { x: cx, y: 12 + 1 },
      { x: cx, y: 12 - 3 },
      { x: cx, y: 12 - 1 },
    ];
    const [b0, b1] = await pixels(p, before, pts);
    const [a0, a1, a2] = await pixels(p, after, pts);
    return { inner: ratio(a0, b0), outer: ratio(a1, b1), ring: ratio(a1, a2) };
  });
  ok(
    r.inner >= 3,
    `n° 8 hotspot (${theme}) : trait intérieur, focus contre sans focus ${r.inner.toFixed(2)}:1 ≥ 3`,
  );
  ok(
    r.ring >= 3,
    `n° 8 hotspot (${theme}) : trait extérieur contre son liseré clair ${r.ring.toFixed(2)}:1 ≥ 3 (contre la capture : ${r.outer.toFixed(2)}:1)`,
  );
});

(async () => {
  const b = await chromium.launch();
  const themes = process.env.THEMES ? process.env.THEMES.split(',') : ['light', 'dark'];
  for (const theme of themes) for (const check of CHECKS) await check(b, theme);
  await b.close();
  if (failed) process.exit(1);
})();
