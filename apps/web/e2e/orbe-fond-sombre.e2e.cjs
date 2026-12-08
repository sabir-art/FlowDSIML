/**
 * Orbe sur fond sombre (retour du propriétaire, 08/12) : l'orbe de l'accueil de l'assistant se fond dans n'importe
 * quel fond sombre, sans halo plus foncé que la page ; en clair, rien ne change.
 * Mesure : capture autour du globe ; sur 8 rayons, bord du verre = point le plus éloigné du liseré lumineux (plus clair
 * que le fond de 12/255) ; au-delà de 1,1 × ce rayon, aucun pixel ne doit être plus sombre que le fond (tolérance 3/255).
 * Fonds : le fond sombre de l'app, #000 et un gris foncé (#2a2b31). En clair, l'orbe n'utilise pas ce rendu (halo
 * coloré voulu sur fond blanc) : le test vérifie seulement qu'il ne prend pas le rendu sombre.
 * Usage : [SHOTS_DIR=…] node e2e/orbe-fond-sombre.e2e.cjs (thème forcé par le script)
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const TOL = 3;

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

async function openWelcome(b, theme) {
  const ctx = await b.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: theme,
    locale: 'fr-FR',
  });
  await ctx.addInitScript((th) => localStorage.setItem('fd.theme', th), theme);
  const page = await ctx.newPage();
  const state = seed();
  state.ai = {
    enabled: true,
    features: {
      write: true,
      translate: true,
      suggest: true,
      generate: true,
      dataset: true,
      chart: true,
      assistant: true,
    },
    used: 0,
    quota: 500,
    userToday: 0,
    userDailyRequests: 30,
    canEdit: true,
    canManage: true,
  };
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  await page.locator('.ai-as-orb').waitFor();
  // Rendu WebGL en place (le repli CSS s'efface)
  await page.waitForFunction(() => !!document.querySelector('.ai-as-orb .fd-orb__stage.gl-ok'), null, {
    timeout: 15000,
  });
  await page.waitForTimeout(1200);
  return { ctx, page };
}

/** Fond posé derrière l'orbe (null : fond de l'app), puis mesure du plus fort assombrissement autour du globe. */
async function measure(page, bg, shot) {
  await page.evaluate((c) => {
    const host = document.querySelector('.ai-as-orb').parentElement;
    host.style.background = c ?? '';
  }, bg);
  await page.waitForTimeout(400);
  const box = await page.locator('.ai-as-orb').boundingBox();
  const pad = 24;
  const clip = { x: box.x - pad, y: box.y - pad, width: box.width + 2 * pad, height: box.height + 2 * pad };
  const png = await page.screenshot({ clip });
  if (shot) await page.screenshot({ path: shot, clip: { ...clip, x: clip.x - 60, width: clip.width + 120 } });
  return page.evaluate(async (b64) => {
    const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = bmp.width;
    c.height = bmp.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0);
    const { data, width, height } = g.getImageData(0, 0, c.width, c.height);
    const lum = (x, y) => {
      const i = (Math.round(y) * width + Math.round(x)) * 4;
      return 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    };
    const cx = width / 2;
    const cy = height / 2;
    const bgLum = (lum(1, 1) + lum(width - 2, 1) + lum(1, height - 2) + lum(width - 2, height - 2)) / 4;
    const maxR = Math.min(cx, cy) - 2;
    const rays = [];
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const ray = [];
      for (let r = 0; r <= maxR; r++) ray.push(lum(cx + r * Math.cos(a), cy + r * Math.sin(a)));
      rays.push(ray);
    }
    // Le globe est rond : son bord est le liseré le plus éloigné trouvé sur les 8 rayons
    let edge = 0;
    for (const ray of rays)
      ray.forEach((l, r) => {
        if (l > bgLum + 12) edge = Math.max(edge, r);
      });
    let worst = 0;
    for (const ray of rays)
      for (let r = Math.ceil(edge * 1.1); r <= maxR; r++) worst = Math.max(worst, bgLum - ray[r]);
    return { bg: Math.round(bgLum), edge, worst: Math.round(worst * 10) / 10 };
  }, png.toString('base64'));
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  {
    const { ctx, page } = await openWelcome(b, 'dark');
    page.on('pageerror', (e) => errors.push(e.message));
    for (const [name, bg] of [
      ['fond sombre de l’app', null],
      ['noir #000', '#000'],
      ['gris foncé #2a2b31', '#2a2b31'],
    ]) {
      const slug = bg ? bg.replace('#', '') : 'app';
      const m = await measure(page, bg, SHOTS && `${SHOTS}/orbe-fond-${slug}-sombre.png`);
      ok(
        m.worst <= TOL,
        `sombre, ${name} : aucun halo plus foncé que le fond (écart ${m.worst}/255, fond ${m.bg})`,
      );
    }
    await ctx.close();
  }
  {
    const { ctx, page } = await openWelcome(b, 'light');
    page.on('pageerror', (e) => errors.push(e.message));
    await measure(page, null, SHOTS && `${SHOTS}/orbe-fond-app.png`);
    const look = await page.locator('.ai-as-orb .fd-orb').getAttribute('data-look');
    ok(look !== 'dark', `clair : rendu de fond clair (look ${look}), inchangé par ce lot`);
    await ctx.close();
  }
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
