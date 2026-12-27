/**
 * DX-01 : un paquet SCORM fait depuis une version dont le recadrage ou le masquage date d'avant la mise à jour est à
 * régénérer. Fenêtre « Démos à republier » (nombre de fichiers, lien), « Où elle est diffusée » (pastille et marche à suivre),
 * puis après la republication, et après la régénération.
 * Données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/fichiers-a-regenerer.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const { demosPretes } = require('./_demos.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-0000000000a1';
const version = (n) => `0b5c1f0e-0000-4000-8000-0000000000b${n}`;
const MARCHE = 'Republiez la démo, puis régénérez ce fichier et remplacez-le là où il est déposé.';

const plat = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  /** Une démo en ligne (version 2) et ses paquets : un par entrée de `paquets` (format, version de la démo). */
  const ouvre = async (etape, paquets, role, variables = []) => {
    const s = seed();
    const t = s.tables;
    const base = t.demos[0];
    t.demos.push({
      ...base,
      id: DEMO,
      title: 'Accueil des usagers',
      status: 'published',
      current_version_id: version(2),
    });
    const steps = [{ id: 'e0', title: 'Écran 1', options: {}, ...etape }];
    for (const n of [1, 2])
      t.demo_versions.push({
        id: version(n),
        demo_id: DEMO,
        workspace_id: base.workspace_id,
        number: n,
        published_at: `2026-12-1${n}T10:00:00Z`,
        manifest: { steps, variables },
      });
    t.diffusions = paquets.map(([format, n], i) => ({
      id: `0b5c1f0e-0000-4000-8000-0000000000d${i}`,
      workspace_id: base.workspace_id,
      demo_id: DEMO,
      kind: 'scorm',
      label: `SCORM ${format} · v${n}`,
      settings: { version: format, number: n },
      version_id: version(n),
      created_by: s.user.id,
      first_at: '2026-12-12T12:00:00Z',
      last_at: '2026-12-12T12:00:00Z',
      uses: 1,
    }));
    if (role) t.members[0].role = role;
    const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, s);
    await p.goto(`${APP}/#/`);
    await demosPretes(p);
    await p.locator('.rep-band').getByRole('button', { name: /^Voir/ }).click();
    const f = p.getByRole('dialog', { name: 'Démos à republier' });
    await f.waitFor();
    return { p, s, f };
  };
  const axe = async (p, quoi) => {
    const r = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    ok(!r.violations.length, `${quoi} : axe à 0 (${r.violations.map((v) => v.id)})`);
  };
  const diffuser = (p) => p.locator('dialog.dif-dialog[open]');
  const lignes = async (p) =>
    (await diffuser(p).locator('.dif-list li').filter({ hasText: 'SCORM' }).allInnerTexts()).map(plat);

  // ===== Recadrage : deux paquets de la version en ligne, un plus ancien =====
  {
    const { p, s, f } = await ouvre({ options: { crop: { x: 0.5, y: 0, w: 0.5, h: 1 } } }, [
      ['1.2', 2],
      ['2004', 2],
      ['1.2', 1],
    ]);
    const lien = f.getByRole('button', { name: 'et 2 fichiers diffusés à régénérer' });
    await lien.waitFor();
    ok(true, 'fenêtre : « et 2 fichiers diffusés à régénérer », sans le paquet déjà ancien');
    await axe(p, 'fenêtre');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/regenerer-fenetre${sfx}.png` });
    await lien.click();
    await diffuser(p).waitFor();
    ok(
      (await jusqua(async () => (await lignes(p)).length === 3)) &&
        (await diffuser(p).getByRole('tab', { selected: true }).innerText()).includes('Où elle est diffusée'),
      'le lien ouvre Diffuser sur « Où elle est diffusée »',
    );
    const vu = await lignes(p);
    ok(
      vu.filter((l) => l.includes('Contient des parties recadrées') && l.includes(MARCHE)).length === 2 &&
        vu.filter((l) => l.includes('Version ancienne') && l.includes(MARCHE)).length === 1 &&
        !vu.some((l) => l.includes('Générer la version')),
      `pastille et marche à suivre sur chaque paquet, rien à générer avant la republication (${vu.join(' | ')})`,
    );
    await axe(p, '« Où elle est diffusée »');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/regenerer-ou${sfx}.png` });

    // Republiée : version 3, sans recadrage dans le fichier publié
    const t = s.tables;
    t.demo_versions.push({
      ...t.demo_versions.find((v) => v.id === version(2)),
      id: version(3),
      number: 3,
      manifest: { steps: [{ id: 'e0', title: 'Écran 1', options: {} }] },
    });
    t.demos.find((d) => d.id === DEMO).current_version_id = version(3);
    const rouvre = async () => {
      await p.goto(`${APP}/#/demos/${DEMO}/distribute`);
      await p.reload();
      await diffuser(p).waitFor();
      await diffuser(p)
        .getByRole('tab', { name: /Où elle est diffusée/ })
        .click();
      await jusqua(async () => (await lignes(p)).length >= 3);
      return lignes(p);
    };
    const apres = await rouvre();
    ok(
      apres.filter((l) => l.includes('Version ancienne') && l.includes('Générer la version 3')).length ===
        3 && !apres.some((l) => l.includes('recadrées') || l.includes(MARCHE)),
      `republiée : « Version ancienne », avec « Générer la version 3 » (${apres.join(' | ')})`,
    );
    // Paquet 1.2 régénéré : les anciens de ce format n'appellent plus rien, celui en 2004 reste à refaire
    t.diffusions.push({
      ...t.diffusions[0],
      id: '0b5c1f0e-0000-4000-8000-0000000000d9',
      label: 'SCORM 1.2 · v3',
      settings: { version: '1.2', number: 3 },
      version_id: version(3),
      last_at: '2026-12-26T12:00:00Z',
    });
    const fini = await rouvre();
    ok(
      fini.length === 4 &&
        fini.filter((l) => l.includes('À jour')).length === 1 &&
        fini.filter((l) => l.includes('Version ancienne')).length === 1 &&
        /2004/.test(fini.find((l) => l.includes('Version ancienne'))),
      `régénéré : la pastille disparaît, sauf pour le format pas encore refait (${fini.join(' | ')})`,
    );
    await p.context().close();
  }

  // ===== Masquage seul : pastille neutre =====
  {
    const { p, f } = await ouvre(
      { blurs: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.1 }], image: { url: 'assets/a.webp' } },
      [['1.2', 2]],
    );
    await f.getByRole('button', { name: 'et 1 fichier diffusé à régénérer' }).click();
    await diffuser(p).waitFor();
    await jusqua(async () => (await lignes(p)).length === 1);
    const [l] = await lignes(p);
    ok(
      l.includes('À régénérer') && l.includes(MARCHE) && !l.includes('recadrées'),
      `masquage : « À régénérer » (${l})`,
    );
    await p.context().close();
  }

  // ===== Contenu publié à mettre à jour : même pastille =====
  {
    const { p, f } = await ouvre({}, [['1.2', 2]], undefined, [
      { key: 'inutile', label: 'Inutile', default: 'Valeur fictive' },
    ]);
    await f.getByRole('button', { name: 'et 1 fichier diffusé à régénérer' }).click();
    await diffuser(p).waitFor();
    await jusqua(async () => (await lignes(p)).length === 1);
    const [l] = await lignes(p);
    ok(l.includes('À régénérer') && l.includes(MARCHE), `données : « À régénérer » (${l})`);
    await p.context().close();
  }

  // ===== Lecture seule : le nombre, sans lien =====
  {
    const { p, f } = await ouvre(
      { options: { crop: { x: 0.5, y: 0, w: 0.5, h: 1 } } },
      [['1.2', 2]],
      'viewer',
    );
    await f.getByText('et 1 fichier diffusé à régénérer').waitFor();
    ok(
      (await f.getByRole('button', { name: /fichier diffusé/ }).count()) === 0,
      'lecture seule : le nombre de fichiers, sans lien',
    );
    await p.context().close();
  }
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
