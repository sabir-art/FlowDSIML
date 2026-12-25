/**
 * r109 A5 (spec recette-r109/ameliorations.md) : règle commune des retours visuels.
 *  - Général, Profil, Sécurité : « Annuler » et « Enregistrer » inactifs tant que rien ne change ;
 *  - Général, Enregistrer : état occupé (roue, libellé gardé, « Enregistrement… » annoncé, aria-busy, couleur pleine, clic ignoré, largeur inchangée),
 *    puis toast de succès ;
 *  - Partager › Lien : une seule confirmation de copie (coche en place et « Copié »), pas de toast.
 * Faux Supabase (données fictives). THEME=dark.
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000002';

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const ctx = await b.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'fr-FR',
    colorScheme: THEME,
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  await ctx.addInitScript((th) => localStorage.setItem('fd.theme', th), THEME);
  const open = async (route, s = seed()) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, s);
    await page.goto(`${APP}/#${route}`);
    return page;
  };
  const acts = (page) => page.locator('.stg-page__acts, .fd-page-header');

  // ===== Boutons inactifs sans changement =====
  for (const [route, field] of [
    ['/settings/workspace', 'Nom de l’espace'],
    ['/settings/profile', 'Nom'],
    ['/settings/security', null],
  ]) {
    const page = await open(route);
    const save = acts(page).getByRole('button', { name: 'Enregistrer', exact: true });
    const cancel = acts(page).getByRole('button', { name: 'Annuler', exact: true });
    await save.waitFor();
    await page.waitForTimeout(300);
    ok(
      (await save.isDisabled()) && (await cancel.isDisabled()),
      `${route} : « Annuler » et « Enregistrer » inactifs sans changement`,
    );
    if (field) {
      const input = page.getByLabel(field, { exact: true });
      await input.fill(`${await input.inputValue()} 2`);
      ok(
        !(await save.isDisabled()) && !(await cancel.isDisabled()),
        `${route} : actifs au premier changement`,
      );
    }
    await page.close();
  }

  // ===== Général : état occupé puis toast =====
  {
    const s = seed();
    const page = await open('/settings/workspace', s);
    // Enregistrement ralenti pour observer l'état occupé
    await page.route('**/rest/v1/workspaces*', async (r) => {
      if (r.request().method() === 'PATCH') await new Promise((res) => setTimeout(res, 800));
      await r.fallback();
    });
    const input = page.getByLabel('Nom de l’espace', { exact: true });
    await input.waitFor();
    await input.fill('Acme Formation');
    const save = acts(page).getByRole('button', { name: 'Enregistrer', exact: true });
    const before = await save.evaluate((e) => Math.round(e.getBoundingClientRect().width));
    await save.click();
    const busy = acts(page).locator('button[aria-busy="true"]');
    await busy.attendreBrut({ timeout: 2000 });
    const m = await busy.evaluate((e) => ({
      text: e.textContent.trim(),
      disabled: e.disabled,
      opacity: getComputedStyle(e).opacity,
      said: [...document.querySelectorAll('[role="status"]')].some(
        (x) => x.textContent === 'Enregistrement…',
      ),
      fits: e.scrollWidth <= e.clientWidth,
      spin: !!e.querySelector('svg.lucide-loader-circle'),
      w: Math.round(e.getBoundingClientRect().width),
    }));
    ok(
      m.text === 'Enregistrer' &&
        m.said &&
        !m.disabled &&
        m.opacity === '1' &&
        m.spin &&
        m.fits &&
        m.w === before,
      `Enregistrer : état occupé, roue, libellé et largeur gardés, « Enregistrement… » annoncé, couleur pleine (${JSON.stringify(m)} ; ${before})`,
    );
    // Chaque variante occupée (principal, secondaire, danger ; app et maquettes) reste pleine et lisible
    const contrast = await page.evaluate(async () => {
      const px = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const lum = (c) => {
        px.fillStyle = c;
        px.fillRect(0, 0, 1, 1);
        const [r, g, b] = [...px.getImageData(0, 0, 1, 1).data].map((v) => {
          const x = v / 255;
          return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const host = document.querySelector('.mk') ?? document.body;
      const out = {};
      for (const cls of [
        'fd-btn fd-btn--primary',
        'fd-btn',
        'fd-btn fd-btn--danger',
        'btn btn-primary',
        'btn btn-secondary',
        'btn btn-danger',
      ]) {
        const b = document.createElement('button');
        b.className = cls;
        b.style.transition = 'none';
        b.setAttribute('aria-busy', 'true');
        b.textContent = 'Enregistrement…';
        host.append(b);
        const c = getComputedStyle(b);
        const [x, y] = [lum(c.color), lum(c.backgroundColor)].sort((m, n) => n - m);
        out[cls] = c.opacity === '1' ? Math.round(((x + 0.05) / (y + 0.05)) * 10) / 10 : 0;
        b.remove();
      }
      return out;
    });
    ok(
      Object.values(contrast).every((v) => v >= 4.5),
      `boutons occupés : couleur pleine et texte à 4,5:1 au moins (${JSON.stringify(contrast)})`,
    );
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.toasts .toast-text')].some((x) => x.textContent.trim().length > 0),
    );
    ok(true, 'Enregistrer : toast de succès');
    await page.close();
  }

  // ===== Partager › Lien : une seule confirmation de copie =====
  {
    const page = await open(`/demos/${DEMO}/share?tab=link`);
    const panel = page.locator('#sh-panel-link');
    await panel.locator('#sh-pub').waitFor();
    await panel.getByRole('button', { name: 'Copier le lien' }).first().click();
    await page.waitForFunction(() =>
      [...document.querySelectorAll('[role="status"]')].some((x) => x.textContent.trim() === 'Copié'),
    );
    const m = await page.evaluate(() => ({
      status: [...document.querySelectorAll('[role="status"], [aria-live]')].filter((x) =>
        /Copié|copié/.test(x.textContent),
      ).length,
      toasts: [...document.querySelectorAll('.toasts .toast-text')].filter((x) => x.textContent.trim())
        .length,
      check: !!document
        .querySelector('#sh-pub')
        ?.closest('.fd-copy')
        ?.querySelector('.fd-copy__btn.is-ok svg'),
    }));
    ok(
      m.status === 1 && m.toasts === 0 && m.check,
      `Lien copié : une seule annonce, coche en place, sans toast (${JSON.stringify(m)})`,
    );
    await page.close();
  }

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
