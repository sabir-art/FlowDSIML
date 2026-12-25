/**
 * Recette MOTION-01 (docs/ux/specs/motion-01.md §2 et §6) : la scène de l'éditeur suit les panneaux.
 *  - ouverture d'un panneau : la mise en page change d'un coup, la scène (cadre de navigateur et capture)
 *    part de son ancien rectangle (pas de saut) et rejoint le nouveau par `transform` seul, 0,32 s,
 *    cubic-bezier(0.2, 0.8, 0.2, 1) ; à la fin `transform` vaut `none` et `will-change` est retiré ;
 *  - fermeture : mêmes contrôles en sens inverse ; changement de panneau : la scène ne bouge pas ;
 *  - les hotspots gardent leur position relative à la scène, à 1 px près ;
 *  - le panneau entre en glissant (0,32 s) après un geste, jamais au premier affichage ;
 *  - mouvement réduit : la scène n'a jamais de `transform`, durées à 0 s.
 * Les mesures se font image par image dans la page (requestAnimationFrame), sans délai fixe.
 * Faux Supabase, données fictives. Usage : node e2e/mouvement.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { demosPretes } = require('./_demos.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

/** Clique un outil du rail (ou « Fermer »), puis relève la scène à chaque image jusqu'à son repos. */
function act(target) {
  const scene = document.querySelector('.stage-inner > .frame');
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  };
  const spot = () => {
    const h = document.querySelector('.canvas-frame .canvas-hotspot');
    const f = document.querySelector('.canvas-frame');
    if (!h || !f) return null;
    const a = h.getBoundingClientRect();
    const b = f.getBoundingClientRect();
    // Position relative à la scène, ramenée à la largeur finale (px)
    return { x: (a.left + a.width / 2 - b.left) / b.width, y: (a.top + a.height / 2 - b.top) / b.height };
  };
  const before = { scene: rect(scene), shot: rect(document.querySelector('.canvas-frame')), spot: spot() };
  const btn =
    target === 'close'
      ? // La croix est le dernier bouton de l'en-tête (le menu ⋯ d'Étape la précède)
        document.querySelector('.ed-tool .ed-tool__head > button:last-of-type')
      : document.querySelector(`.ed-rail button[data-tool="${target}"]`);
  btn.click();
  return new Promise((resolve) => {
    const frames = [];
    const t0 = performance.now();
    const tick = () => {
      const cs = getComputedStyle(scene);
      const m = cs.transform === 'none' ? null : new DOMMatrixReadOnly(cs.transform);
      frames.push({
        t: Math.round(performance.now() - t0),
        scale: m ? m.a : null,
        rect: rect(scene),
        duration: cs.transitionDuration,
        easing: cs.transitionTimingFunction,
        property: cs.transitionProperty,
        willChange: cs.willChange,
      });
      const panel = document.querySelector('.ed-tool');
      const moving = scene.style.transform !== '' || (panel && panel.getAnimations().length > 0);
      // Au repos depuis deux images, ou 3 s au plus
      const rest = frames.length > 2 && !moving && frames[frames.length - 2].scale === null;
      if (rest || performance.now() - t0 > 3000) {
        const panelCs = panel ? getComputedStyle(panel) : null;
        resolve({
          before,
          frames,
          after: { scene: rect(scene), shot: rect(document.querySelector('.canvas-frame')), spot: spot() },
          inline: scene.getAttribute('style') || '',
          panel: panelCs && {
            name: panelCs.animationName,
            duration: panelCs.animationDuration,
            easing: panelCs.animationTimingFunction,
          },
        });
      } else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (extra = {}) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR', ...extra });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, seed());
    await page.goto(`${APP}/#/demos/${DEMO}/edit`);
    await page.waitForSelector('.canvas-frame img');
    await page.waitForSelector('.canvas-frame .canvas-hotspot');
    return { page, ctx };
  };
  const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;

  // ===== Premier affichage : rien ne bouge =====
  const { page, ctx } = await open();
  ok(
    (await page.evaluate(() => {
      const scene = document.querySelector('.stage-inner > .frame');
      const panel = document.querySelector('.ed-tool');
      return getComputedStyle(scene).transform === 'none' && (!panel || panel.getAnimations().length === 0);
    })) === true,
    'premier affichage : ni scène ni panneau en mouvement',
  );
  // Sans panneau au départ
  if (await page.locator('.ed-tool').count()) {
    await page.evaluate(act, 'close');
    await page.waitForSelector('.ed-tool', { state: 'detached' });
  }

  // ===== Ouverture de « Bouton d’action » =====
  const o = await page.evaluate(act, 'cta');
  const moving = o.frames.filter((f) => f.scale !== null);
  const start = o.before.scene.width / o.after.scene.width;
  ok(
    o.after.shot.width < o.before.shot.width - 50,
    `ouverture : capture de ${Math.round(o.before.shot.width)} à ${Math.round(o.after.shot.width)} px`,
  );
  ok(moving.length >= 2, `ouverture : la scène porte un transform pendant ${moving.length} image(s)`);
  ok(
    moving.length > 0 &&
      near(moving[0].rect.left, o.before.scene.left, 2) &&
      near(moving[0].rect.width, o.before.scene.width, 2) &&
      near(moving[0].rect.top, o.before.scene.top, 2),
    `ouverture : la première image repart de l’ancien rectangle (pas de saut, ${Math.round(moving[0]?.rect.width)} px)`,
  );
  ok(
    moving.every((f) => f.scale <= start + 0.001 && f.scale >= 1 - 0.001) &&
      moving.some((f) => f.scale < start - 0.005 && f.scale > 1.005),
    `ouverture : échelle entre ${start.toFixed(3)} et 1 (${moving
      .map((f) => f.scale.toFixed(2))
      .slice(0, 6)
      .join(', ')}…)`,
  );
  ok(
    moving.slice(1).every((f, i) => f.scale <= moving[i].scale + 0.001),
    'ouverture : l’échelle décroît sans rebond',
  );
  const mid = moving.find((f) => f.duration !== '0s');
  ok(
    mid &&
      mid.duration === '0.32s' &&
      mid.easing === 'cubic-bezier(0.2, 0.8, 0.2, 1)' &&
      mid.property === 'transform' &&
      mid.willChange === 'transform',
    `ouverture : transition de transform seule, ${mid?.duration}, ${mid?.easing}`,
  );
  const last = o.frames[o.frames.length - 1];
  ok(
    last.scale === null && last.willChange === 'auto' && !/transform|transition|will-change/.test(o.inline),
    'ouverture : à la fin, transform none, will-change et transition retirés',
  );
  ok(
    o.before.spot &&
      o.after.spot &&
      near(o.before.spot.x * o.after.shot.width, o.after.spot.x * o.after.shot.width) &&
      near(o.before.spot.y * o.after.shot.height, o.after.spot.y * o.after.shot.height),
    'ouverture : le hotspot garde sa position relative à la scène (1 px)',
  );
  ok(
    o.panel &&
      o.panel.name === 'ed-tool-in' &&
      o.panel.duration === '0.32s' &&
      o.panel.easing === 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    `ouverture : le panneau entre en ${o.panel?.duration}, ${o.panel?.easing}`,
  );

  // ===== Changement de panneau : la scène ne bouge pas =====
  const c = await page.evaluate(act, 'step');
  ok(
    c.frames.every((f) => f.scale === null) && near(c.after.scene.width, c.before.scene.width, 0.5),
    'changement de panneau : aucune animation de la scène',
  );

  // ===== Fermeture =====
  const f = await page.evaluate(act, 'close');
  const fm = f.frames.filter((x) => x.scale !== null);
  const fstart = f.before.scene.width / f.after.scene.width;
  ok(
    f.after.shot.width > f.before.shot.width + 50,
    `fermeture : capture de ${Math.round(f.before.shot.width)} à ${Math.round(f.after.shot.width)} px`,
  );
  ok(
    fm.length >= 2 &&
      near(fm[0].rect.width, f.before.scene.width, 2) &&
      near(fm[0].rect.left, f.before.scene.left, 2),
    'fermeture : la scène repart de l’ancien rectangle',
  );
  ok(
    fm.every((x) => x.scale >= fstart - 0.001 && x.scale <= 1.001) &&
      fm.slice(1).every((x, i) => x.scale >= fm[i].scale - 0.001),
    `fermeture : échelle de ${fstart.toFixed(3)} vers 1, sans rebond`,
  );
  ok(
    f.frames[f.frames.length - 1].scale === null && !/transform|will-change/.test(f.inline),
    'fermeture : à la fin, transform none',
  );
  ok(
    f.before.spot &&
      f.after.spot &&
      near(f.before.spot.x * f.after.shot.width, f.after.spot.x * f.after.shot.width) &&
      near(f.before.spot.y * f.after.shot.height, f.after.spot.y * f.after.shot.height),
    'fermeture : le hotspot garde sa position relative à la scène (1 px)',
  );
  // MOTION-01 §2.3 : le panneau sort en 240 ms (ease-exit) au lieu de disparaître d'un coup
  {
    const g = await page.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      document.querySelector('.ed-rail button[data-tool="step"]').click();
      await wait(500);
      document.querySelector('.ed-tool__head button[aria-label="Fermer le panneau"]').click();
      await new Promise((r) => requestAnimationFrame(r));
      // La copie vit dans une racine fantôme fermée : seul son hôte est visible, et son animation
      const host = document.querySelector('.fd-exit-ghost');
      const cs = host && getComputedStyle(host);
      const out = {
        found: !!host && host.getAnimations().some((x) => x.animationName === 'ed-tool-out'),
        name: cs?.animationName,
        duration: cs?.animationDuration,
        easing: cs?.animationTimingFunction,
        hidden: host?.getAttribute('aria-hidden') === 'true' && host.inert && host.shadowRoot === null,
        // Ni panneau ni copie trouvables par un sélecteur pendant la sortie
        live: document.querySelectorAll('.ed-tool, [data-tool-panel], #ed-tool-title').length,
      };
      await wait(500);
      out.left = document.querySelectorAll('.ed-tool, .fd-exit-ghost').length;
      return out;
    });
    ok(
      g.found &&
        g.name === 'ed-tool-out' &&
        g.duration === '0.24s' &&
        g.easing === 'cubic-bezier(0.4, 0, 1, 1)' &&
        g.hidden &&
        g.live === 0 &&
        g.left === 0,
      `fermeture : le panneau sort en ${g.duration}, ${g.easing}, copie inerte retirée ensuite (${JSON.stringify(g)})`,
    );
  }

  // ===== Interruption : rouvrir pendant le mouvement, sans saut =====
  {
    const r = await page.evaluate(() => {
      const scene = document.querySelector('.stage-inner > .frame');
      const w = () => scene.getBoundingClientRect().width;
      document.querySelector('.ed-rail button[data-tool="cta"]').click();
      return new Promise((resolve) => {
        let n = 0;
        const tick = () => {
          n += 1;
          if (n < 4) return requestAnimationFrame(tick);
          const seen = w();
          document.querySelector('.ed-tool .ed-tool__head button').click();
          requestAnimationFrame(() => resolve({ seen, next: w() }));
        };
        requestAnimationFrame(tick);
      });
    });
    ok(
      Math.abs(r.next - r.seen) < 40,
      `interruption : la scène repart de son état visible (${Math.round(r.seen)} → ${Math.round(r.next)} px)`,
    );
    await page.waitForFunction(() => document.querySelector('.stage-inner > .frame').style.transform === '');
    ok(true, 'interruption : la scène retrouve son repos');
  }
  await ctx.close();

  // ===== Mouvement réduit =====
  {
    const { page: p, ctx: c2 } = await open({ reducedMotion: 'reduce' });
    if (await p.locator('.ed-tool').count()) {
      await p.evaluate(act, 'close');
      await p.waitForSelector('.ed-tool', { state: 'detached' });
    }
    const r = await p.evaluate(act, 'cta');
    ok(
      r.frames.every((x) => x.scale === null),
      'mouvement réduit : la scène n’a jamais de transform',
    );
    ok(
      r.after.shot.width < r.before.shot.width - 50,
      'mouvement réduit : la scène prend sa taille finale tout de suite',
    );
    // Les jetons de durée tombent à 0 ms ; le garde-fou global du mouvement réduit laisse 0,01 ms
    ok(
      r.panel && parseFloat(r.panel.duration) <= 0.001,
      `mouvement réduit : durée du panneau ${r.panel?.duration}`,
    );
    await c2.close();
  }

  /** MOTION-01 §4 : en mouvement réduit, les seules animations en cours sont des fondus (opacité seule,
   *  120 ms au plus, une fois) sur une modale, son voile ou un toast. */
  const onlyFades = (page) =>
    page.evaluate(async () => {
      // Le garde-fou global du mouvement réduit change toute transition en 0,01 ms : ces transitions invisibles
      // peuvent tomber pendant la mesure (une vague arrive ~100 à 200 ms après une suppression d'étape). On les
      // laisse finir, puis on vérifie les animations qui restent : les vraies, visibles.
      const micro = () => document.getAnimations().filter((a) => Number(a.effect.getTiming().duration) < 1);
      const frame = () => new Promise((r) => requestAnimationFrame(r));
      const t0 = performance.now();
      let calm = 0;
      while (calm < 2 && performance.now() - t0 < 600) {
        await frame();
        calm = micro().length ? 0 : calm + 1;
      }
      return document.getAnimations().flatMap((a) => {
        const t = a.effect.getTiming();
        const el = a.effect.target;
        const pseudo = a.effect.pseudoElement || '';
        const props = [
          ...new Set(
            a.effect
              .getKeyframes()
              .flatMap((k) => Object.keys(k))
              .filter((n) => !/^(offset|easing|composite|computedOffset)$/.test(n)),
          ),
        ];
        const where = el.matches('dialog, .fd-modal, .toast');
        const fine =
          where && props.every((n) => n === 'opacity') && Number(t.duration) <= 120 && t.iterations === 1;
        return fine ? [] : [`${el.tagName.toLowerCase()}.${el.className}${pseudo} ${props} ${t.duration}`];
      });
    });

  // ===== §3 : fenêtres, menus et toasts (liste des démos) =====
  const windows = async (reduced) => {
    const ctx = await b.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'fr-FR',
      ...(reduced ? { reducedMotion: 'reduce' } : {}),
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, seed());
    await page.goto(`${APP}/#/demos`);
    const trigger = page.locator('.demo-card .menu-trigger').first();
    await trigger.waitFor();
    const tag = reduced ? 'mouvement réduit' : 'mouvement';
    const anim = (el) => {
      const cs = getComputedStyle(el);
      // Une animation de 200 ms peut être finie avant la mesure : on lit alors la règle @keyframes.
      let kf = el.getAnimations()[0]?.effect?.getKeyframes?.()[0];
      if (!kf && cs.animationName && cs.animationName !== 'none') {
        for (const sheet of document.styleSheets) {
          let rules;
          try {
            rules = sheet.cssRules;
          } catch {
            continue;
          }
          for (const r of rules) {
            if (r instanceof CSSKeyframesRule && r.name === cs.animationName) {
              const f = r.findRule('from') || r.findRule('0%');
              if (f) kf = { opacity: f.style.opacity, transform: f.style.transform };
            }
          }
        }
      }
      return {
        name: cs.animationName,
        duration: cs.animationDuration,
        easing: cs.animationTimingFunction,
        from: kf ? `${kf.opacity} ${kf.transform}` : null,
        origin: cs.transformOrigin,
        props: el
          .getAnimations()
          .flatMap((a) =>
            a.effect
              .getKeyframes()
              .flatMap((k) =>
                Object.keys(k).filter((n) => !/^(offset|easing|composite|computedOffset)$/.test(n)),
              ),
          ),
      };
    };
    await trigger.click();
    const menu = page.locator('#fd-portal .menu-list');
    await menu.waitFor();
    const m = await menu.evaluate(anim);
    if (reduced) {
      ok(m.name === 'none' || m.duration === '0s', `${tag} : menu sans animation (${m.name}, ${m.duration})`);
    } else {
      ok(
        m.name === 'fd-pop-in' && m.duration === '0.2s' && m.easing === 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        `menu : ${m.name}, ${m.duration}, ${m.easing}`,
      );
      ok(/^0 scale\(0\.96\)$/.test(m.from || ''), `menu : part de l’opacité 0 et de 96 % (${m.from})`);
      ok(
        m.props.every((n) => n === 'opacity' || n === 'transform'),
        `menu : opacité et transform seulement (${[...new Set(m.props)].join(', ')})`,
      );
    }
    // « Partager » ouvre une fenêtre native
    await menu.getByRole('menuitem', { name: 'Partager' }).click();
    const dialog = page.locator('dialog[open]').first();
    await dialog.waitFor();
    const d = await dialog.evaluate(anim);
    if (reduced) {
      // MOTION-01 §5 : fondu court toléré pour les fenêtres, opacité seule, jeton fade-reduced (120 ms)
      ok(
        d.name === 'fd-modal-veil' && d.duration === '0.12s' && d.props.every((n) => n === 'opacity'),
        `${tag} : fenêtre en fondu court, opacité seule (${d.name}, ${d.duration}, ${[...new Set(d.props)].join(', ')})`,
      );
    } else {
      ok(
        d.name === 'fd-modal-in' && d.duration === '0.2s' && d.easing === 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        `fenêtre : ${d.name}, ${d.duration}, ${d.easing}`,
      );
      ok(
        /^0 translateY\(8px\) scale\(0\.98\)$/.test(d.from || ''),
        `fenêtre : part de l’opacité 0, 8 px plus bas, à 98 % (${d.from})`,
      );
      ok(
        d.props.every((n) => n === 'opacity' || n === 'transform'),
        `fenêtre : opacité et transform seulement (${[...new Set(d.props)].join(', ')})`,
      );
      const veil = await dialog.evaluate((el) => {
        const cs = getComputedStyle(el, '::backdrop');
        return `${cs.animationName} ${cs.animationDuration}`;
      });
      ok(veil === 'fd-modal-veil 0.2s', `fenêtre : voile en fondu (${veil})`);
    }
    if (reduced) {
      const others = await onlyFades(page);
      ok(others.length === 0, `${tag} : fenêtre ouverte, aucune autre animation (${others.join(' | ')})`);
    }
    // Au repos, la fenêtre ne garde aucun transform
    await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    ok(
      (await dialog.evaluate((el) => getComputedStyle(el).transform)) === 'none',
      `${tag} : fenêtre au repos sans transform`,
    );
    await ctx.close();
  };
  await windows(false);
  await windows(true);

  // ===== §3 : sortie d'une fenêtre (« Nouvelle démo »), 160 ms, opacité et transform =====
  const leave = async (reduced) => {
    const ctx = await b.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'fr-FR',
      ...(reduced ? { reducedMotion: 'reduce' } : {}),
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, seed());
    await page.goto(`${APP}/#/demos`);
    // Page chargée avant d'ouvrir : pendant le chargement, l'en-tête provisoire est remplacé et le bouton qui
    // ouvre la fenêtre avec lui ; le focus ne pourrait plus y revenir (dette notée, docs/tech/dettes.md)
    await page.getByText('Démo CRM', { exact: true }).first().waitFor();
    await page
      .getByRole('button', { name: /Nouvelle démo/ })
      .first()
      .click();
    const dialog = page.locator('dialog.fd-modal[open]');
    await dialog.waitFor();
    await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    const r = await page.evaluate(() => {
      const el = document.querySelector('dialog.fd-modal[open]');
      el.querySelector('.fd-modal__close').click();
      const first = {
        open: el.open,
        focusBack: !el.contains(document.activeElement) && document.activeElement !== document.body,
        shown: getComputedStyle(el).display !== 'none',
        box: !!el.querySelector('.fd-modal__box'),
        duration: getComputedStyle(el).transitionDuration.split(',')[0].trim(),
        easing: getComputedStyle(el)
          .transitionTimingFunction.split(/,(?![^(]*\))/)[0]
          .trim(),
        props: getComputedStyle(el).transitionProperty,
      };
      return new Promise((resolve) => {
        const t0 = performance.now();
        const opacities = [];
        let inert = false;
        const tick = () => {
          const cs = getComputedStyle(el);
          opacities.push(Number(cs.opacity));
          if (el.querySelector('.fd-modal__box[inert]')) inert = true;
          const gone = cs.display === 'none' && !el.querySelector('.fd-modal__box');
          if (gone || performance.now() - t0 > 2000) resolve({ first, opacities, gone, inert });
          else requestAnimationFrame(tick);
        };
        tick();
      });
    });
    const tag = reduced ? 'mouvement réduit' : 'sortie';
    ok(r.first.open === false && r.first.focusBack, `${tag} : fenêtre fermée et focus rendu tout de suite`);
    if (reduced) {
      ok(parseFloat(r.first.duration) < 0.001, `${tag} : fermeture sans transition (${r.first.duration})`);
    } else {
      ok(
        r.first.shown && r.first.box && r.inert,
        'sortie : la fenêtre reste affichée avec son contenu, inerte, le temps du fondu',
      );
      ok(
        r.first.duration === '0.16s' &&
          r.first.easing === 'cubic-bezier(0.4, 0, 1, 1)' &&
          r.first.props === 'opacity, transform, overlay, display',
        `sortie : ${r.first.duration}, ${r.first.easing}, ${r.first.props}`,
      );
      ok(
        r.opacities.some((o) => o > 0 && o < 1) &&
          r.opacities.every((o, i) => i === 0 || o <= r.opacities[i - 1] + 0.001),
        'sortie : l’opacité décroît sans rebond',
      );
    }
    ok(r.gone, `${tag} : à la fin, fenêtre masquée et contenu retiré`);
    await ctx.close();
  };
  await leave(false);
  await leave(true);

  // ===== §3 : le soulignement de l'onglet actif glisse d'un onglet à l'autre (Analytics) =====
  const tabs = async (reduced) => {
    const ctx = await b.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'fr-FR',
      ...(reduced ? { reducedMotion: 'reduce' } : {}),
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, seed());
    await page.goto(`${APP}/#/analytics`);
    await page.waitForSelector('.an-tabs2 [role=tab][aria-selected=true]');
    const tag = reduced ? 'mouvement réduit' : 'onglets';
    ok((await page.locator('.fd-tab-glide').count()) === 0, `${tag} : premier affichage sans trait mobile`);
    const r = await page.evaluate(() => {
      const list = document.querySelector('.an-tabs2');
      const all = [...list.querySelectorAll('[role=tab]')];
      const from = all.find((x) => x.getAttribute('aria-selected') === 'true');
      const to = all[all.indexOf(from) + 1];
      const rf = from.getBoundingClientRect();
      const rt = to.getBoundingClientRect();
      to.click();
      return new Promise((resolve) => {
        const frames = [];
        const t0 = performance.now();
        const tick = () => {
          const bar = list.querySelector('.fd-tab-glide');
          if (bar) {
            const a = bar.getAnimations()[0];
            const tm = a?.effect?.getTiming();
            const rb = bar.getBoundingClientRect();
            frames.push({
              left: rb.left,
              width: rb.width,
              props: a ? a.effect.getKeyframes().flatMap((k) => Object.keys(k)) : [],
              duration: tm?.duration,
              easing: tm?.easing,
              selBorder: getComputedStyle(to).borderBottomColor,
            });
          }
          if ((frames.length && !bar) || performance.now() - t0 > 2000) {
            resolve({
              frames,
              from: { left: rf.left, width: rf.width },
              to: { left: rt.left, width: rt.width },
              endBorder: getComputedStyle(to).borderBottomColor,
              left: !!list.querySelector('.fd-tab-glide') || list.hasAttribute('data-tab-gliding'),
            });
          } else requestAnimationFrame(tick);
        };
        tick();
      });
    });
    if (reduced) {
      ok(r.frames.length === 0, `${tag} : l’onglet change sans trait mobile`);
    } else {
      const f = r.frames;
      ok(f.length >= 3, `onglets : un seul trait mobile pendant ${f.length} image(s)`);
      ok(
        f.length > 0 && Math.abs(f[0].left - r.from.left) <= 2 && Math.abs(f[0].width - r.from.width) <= 4,
        `onglets : le trait part de l’ancien onglet (${Math.round(f[0]?.left)} px × ${Math.round(f[0]?.width)}, ${Math.round(r.from.left)} × ${Math.round(r.from.width)} attendus)`,
      );
      ok(
        f.length > 0 && f[0].duration === 200 && f[0].easing === 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        `onglets : 200 ms, ${f[0]?.easing}`,
      );
      ok(
        f.every((x) =>
          x.props.every((n) => n === 'transform' || /^(offset|easing|composite|computedOffset)$/.test(n)),
        ),
        'onglets : transform seul',
      );
      ok(
        f.every((x) => x.selBorder === 'rgba(0, 0, 0, 0)'),
        'onglets : le soulignement propre du nouvel onglet reste masqué pendant le glissement',
      );
      ok(
        !r.left && r.endBorder !== 'rgba(0, 0, 0, 0)',
        'onglets : à la fin, trait retiré et soulignement de l’onglet rétabli',
      );
    }
    await ctx.close();
  };
  await tabs(false);
  await tabs(true);

  // ===== §3 : sortie d'un menu (120 ms, courbe de sortie) =====
  const menuOut = async (reduced) => {
    const ctx = await b.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'fr-FR',
      ...(reduced ? { reducedMotion: 'reduce' } : {}),
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, seed());
    await page.goto(`${APP}/#/demos`);
    const trigger = page.locator('.demo-card .menu-trigger').first();
    await trigger.waitFor();
    await trigger.click();
    const menu = page.getByRole('menu');
    await menu.waitFor();
    await menu.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    // Échap : relevé dans la même tâche que la fermeture, puis image par image
    const r = await page.evaluate(() => {
      const live = document.querySelector('#fd-portal [role=menu]');
      live.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return new Promise((resolve) => {
        const out = {
          roles: -1,
          focus: '',
          ghost: 0,
          anim: null,
          props: [],
          hidden: false,
          t0: performance.now(),
        };
        const tick = () => {
          const g = document.querySelector('#fd-portal .menu-list[inert]');
          if (out.roles < 0) {
            out.roles = document.querySelectorAll('[role=menu]').length;
            out.focus = document.activeElement?.className ?? '';
          }
          if (g) {
            out.ghost++;
            out.hidden = g.getAttribute('aria-hidden') === 'true' && !g.querySelector('[role],[id]');
            const a = g.getAnimations()[0];
            if (a) {
              const tm = a.effect.getTiming();
              out.anim = `${tm.duration} ${tm.easing}`;
              out.props = [...new Set(a.effect.getKeyframes().flatMap((f) => Object.keys(f)))].filter(
                (n) => !/^(offset|easing|composite|computedOffset)$/.test(n),
              );
            }
          }
          if ((out.roles >= 0 && !g && performance.now() - out.t0 > 60) || performance.now() - out.t0 > 2000)
            resolve(out);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    });
    const tag = reduced ? 'mouvement réduit' : 'sortie du menu';
    ok(
      r.roles === 0 && /menu-trigger/.test(r.focus),
      `${tag} : le menu est fermé tout de suite, le focus revient au déclencheur`,
    );
    if (reduced) ok(r.ghost === 0, `${tag} : le menu disparaît sans fondu`);
    else {
      ok(
        r.ghost >= 2 && r.hidden,
        `sortie du menu : une copie inerte s’efface à sa place (${r.ghost} image(s))`,
      );
      ok(
        r.anim === '120 cubic-bezier(0.4, 0, 1, 1)' && r.props.sort().join() === 'opacity,transform',
        `sortie du menu : 120 ms, courbe de sortie, opacité et transform (${r.anim})`,
      );
    }
    ok(
      (await page.locator('#fd-portal .menu-list').count()) === 0,
      `${tag} : à la fin, plus rien dans le portail`,
    );
    await ctx.close();
  };
  await menuOut(false);
  await menuOut(true);

  // ===== §3 : réordonnancement de la liste des étapes et toasts empilés (FLIP) =====
  const flip = async (reduced) => {
    const { page, ctx } = await open(reduced ? { reducedMotion: 'reduce' } : {});
    const tag = reduced ? 'mouvement réduit' : 'FLIP';
    /** Animations de transform en cours sur les éléments suivis, juste après un geste. */
    const moving = (sel) =>
      page.evaluate(
        (sel) =>
          [...document.querySelectorAll(sel)].flatMap((el) =>
            el.getAnimations().flatMap((a) => {
              const kf = a.effect.getKeyframes();
              const props = [...new Set(kf.flatMap((f) => Object.keys(f)))].filter(
                (n) => !/^(offset|easing|composite|computedOffset)$/.test(n),
              );
              return props.join() === 'transform'
                ? [
                    {
                      duration: a.effect.getTiming().duration,
                      easing: a.effect.getTiming().easing,
                      from: kf[0].transform,
                    },
                  ]
                : [];
            }),
          ),
        sel,
      );
    ok(
      (await moving('.rail-list [data-flip]')).length === 0,
      `${tag} : rien ne bouge au premier affichage de la liste`,
    );
    // Alt + flèche haut : l'étape 2 passe en tête, les deux étapes échangent leur place
    await page.locator('.rail-list .step').nth(1).focus();
    await page.keyboard.press('Alt+ArrowUp');
    await page.brut.waitForFunction(
      () => document.querySelector('.rail-list .step .meta b')?.textContent === 'Écran 2',
    );
    const steps = await moving('.rail-list [data-flip]');
    if (reduced) ok(steps.length === 0, `${tag} : les étapes changent de place sans glisser`);
    else {
      ok(steps.length === 2, `FLIP : les deux étapes déplacées glissent (${steps.length})`);
      ok(
        steps.every((a) => a.duration === 200 && a.easing === 'cubic-bezier(0.2, 0.8, 0.2, 1)') &&
          steps.some((a) => /translate\(0px, -?\d/.test(a.from)),
        `FLIP : transform seul, 200 ms, courbe standard (${steps.map((a) => a.from).join(' | ')})`,
      );
    }
    // Deux toasts : le premier remonte quand le second entre
    await page.locator('.rail-list .step').nth(0).focus();
    await page.keyboard.press('Delete');
    await page.locator('.toast').first().waitFor();
    // Le premier toast a fini son entrée avant l'arrivée du second
    await page
      .locator('.toast')
      .first()
      .evaluate((el) => Promise.all(el.getAnimations().map((x) => x.finished)));
    await page.locator('.rail-list .step').nth(0).focus();
    await page.keyboard.press('Delete');
    await page.waitForFunction(() => document.querySelectorAll('.toast').length === 2);
    const toasts = await moving('.toast');
    if (reduced) {
      ok(toasts.length === 0, `${tag} : le toast en place ne glisse pas`);
      // MOTION-01 §3 et §4 : le toast entre en fondu de 120 ms, sans déplacement
      const entry = await page
        .locator('.toast')
        .last()
        .evaluate((el) => {
          const cs = getComputedStyle(el);
          return `${cs.animationName} ${cs.animationDuration} ${cs.animationIterationCount}`;
        });
      ok(entry === 'fd-fade-reduced 0.12s 1', `${tag} : le toast entre en fondu de 120 ms (${entry})`);
      const others = await onlyFades(page);
      ok(
        others.length === 0,
        `${tag} : toasts, aucune autre animation que des fondus (${others.join(' | ')})`,
      );
    } else
      ok(
        toasts.length === 1 && toasts[0].duration === 200 && /translate\(0px, [3-9]\d/.test(toasts[0].from),
        `FLIP : le toast en place remonte en glissant quand un autre entre (${toasts.map((a) => a.from).join()})`,
      );
    await ctx.close();
  };
  await flip(false);
  await flip(true);

  // ===== §3 : tiroirs à 390 px (menu de navigation, colonne Dossiers) =====
  const drawers = async (reduced) => {
    const ctx = await b.newContext({
      viewport: { width: 390, height: 844 },
      locale: 'fr-FR',
      ...(reduced ? { reducedMotion: 'reduce' } : {}),
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, seed());
    await page.goto(`${APP}/#/`);
    await demosPretes(page);
    const tag = reduced ? 'mouvement réduit' : 'tiroirs';
    const read = () =>
      page.evaluate(() => {
        const cs = (q) => getComputedStyle(document.querySelector(q));
        const s = cs('#sidebar');
        const v = cs('.scrim');
        return {
          nav: `${s.transitionProperty} ${s.transitionDuration} ${s.transitionTimingFunction}`,
          veil: `${v.transitionProperty} ${v.transitionDuration} ${v.transitionTimingFunction}`,
          clicks: v.pointerEvents,
        };
      });
    const closed = await read();
    await page.getByRole('button', { name: 'Ouvrir le menu' }).click();
    await page.locator('.nav-open #sidebar').waitFor();
    const opened = await read();
    if (reduced)
      ok(
        parseFloat(opened.nav.split(' ')[1]) < 0.001 && parseFloat(closed.nav.split(' ')[1]) < 0.001,
        `${tag} : le menu s’ouvre et se ferme sans glissement (${opened.nav.split(' ')[1]})`,
      );
    else {
      ok(
        opened.nav === 'transform 0.32s cubic-bezier(0.2, 0.8, 0.2, 1)' &&
          opened.veil === 'opacity 0.32s cubic-bezier(0.2, 0.8, 0.2, 1)',
        `tiroirs : menu ouvert en translateX, voile en opacité, 320 ms (${opened.nav})`,
      );
      ok(
        closed.nav === 'transform 0.24s cubic-bezier(0.4, 0, 1, 1)' &&
          closed.veil === 'opacity 0.24s cubic-bezier(0.4, 0, 1, 1)',
        `tiroirs : sortie en 240 ms, courbe de sortie (${closed.nav})`,
      );
    }
    ok(
      closed.clicks === 'none' && opened.clicks === 'auto',
      `${tag} : le voile ne reçoit les clics qu’ouvert`,
    );
    // Le tiroir a fini d'entrer : il est à sa place, et le voile le referme
    await page.locator('#sidebar').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    ok(
      (await page.locator('#sidebar').evaluate((el) => Math.round(el.getBoundingClientRect().left))) === 0,
      `${tag} : menu ouvert à sa place`,
    );
    await page.locator('.scrim').click({ position: { x: 370, y: 400 } });
    await page.waitForFunction(() => !document.querySelector('.nav-open'));
    await page.locator('#sidebar').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    ok(
      (await page.locator('#sidebar').evaluate((el) => el.getBoundingClientRect().right)) <= 0,
      `${tag} : menu refermé, hors de l’écran`,
    );
    // Colonne Dossiers en tiroir
    await page.getByRole('button', { name: 'Dossiers' }).first().click();
    const sheet = page.locator('.fcol-sheet');
    await sheet.waitFor();
    const d = await sheet.evaluate((el) => {
      const a = getComputedStyle(el);
      const b = getComputedStyle(el.querySelector('.fcol--drawer'));
      return {
        veil: `${a.animationName} ${a.animationDuration}`,
        drawer: `${b.animationName} ${b.animationDuration}`,
      };
    });
    if (reduced)
      ok(
        parseFloat(d.drawer.split(' ')[1]) < 0.001,
        `${tag} : tiroir Dossiers sans glissement (${d.drawer})`,
      );
    else
      ok(
        d.veil === 'fd-veil-in 0.32s' && d.drawer === 'fd-drawer-in-right 0.32s',
        `tiroirs : Dossiers glisse depuis son bord, voile en fondu, 320 ms (${d.drawer})`,
      );
    await ctx.close();
  };
  await drawers(false);
  await drawers(true);

  // ===== §3 : squelette vers contenu, fondu croisé (page Démos, chargement ralenti) =====
  const skeleton = async (reduced) => {
    const ctx = await b.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'fr-FR',
      ...(reduced ? { reducedMotion: 'reduce' } : {}),
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const data = seed();
    data.homeDelay = 900;
    await install(page, data);
    // Relevé image par image, posé avant le chargement : copie du squelette, contenu, identifiants
    await page.addInitScript(() => {
      window.__sk = {
        ghost: 0,
        both: 0,
        dupIds: 0,
        hidden: true,
        props: [],
        duration: null,
        seenSkeleton: false,
      };
      const tick = () => {
        const g = document.querySelector('.sk-ghost');
        if (document.querySelector('[data-skeleton]')) window.__sk.seenSkeleton = true;
        if (g) {
          const k = window.__sk;
          k.ghost++;
          // Vraies cartes (le squelette a aussi des cartes, sans menu)
          if (document.querySelector('.demo-card .menu-trigger')) k.both++;
          const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
          if (new Set(ids).size !== ids.length) k.dupIds++;
          k.hidden = k.hidden && g.getAttribute('aria-hidden') === 'true' && g.hasAttribute('inert');
          const a = g.getAnimations()[0];
          if (a) {
            k.duration = a.effect.getTiming().duration;
            k.props = [...new Set(a.effect.getKeyframes().flatMap((f) => Object.keys(f)))].filter(
              (n) => !/^(offset|easing|composite|computedOffset)$/.test(n),
            );
          }
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.goto(`${APP}/#/`);
    await page.locator('.demo-card .menu-trigger').first().waitFor();
    await page.waitForFunction(() => !document.querySelector('.sk-ghost'));
    const k = await page.evaluate(() => window.__sk);
    const tag = reduced ? 'mouvement réduit' : 'squelette';
    ok(k.seenSkeleton, `${tag} : le squelette s’est affiché pendant le chargement`);
    if (reduced) ok(k.ghost === 0, `${tag} : le contenu remplace le squelette sans fondu`);
    else {
      ok(
        k.ghost >= 2 && k.both >= 2,
        `squelette : il s’efface au-dessus du contenu déjà affiché (${k.both} image(s))`,
      );
      ok(
        k.duration === 200 && k.props.join() === 'opacity',
        `squelette : fondu de 200 ms, opacité seule (${k.duration} ms, ${k.props.join()})`,
      );
      ok(
        k.hidden && k.dupIds === 0,
        'squelette : copie inerte, masquée aux lecteurs d’écran, sans identifiant en double',
      );
    }
    ok(
      (await page.locator('.sk-ghost, [data-skeleton]').count()) === 0,
      `${tag} : à la fin, plus de squelette`,
    );
    await ctx.close();
  };
  await skeleton(false);
  await skeleton(true);

  // ===== §3 : la pastille des onglets segmentés glisse d'une option à l'autre (cloche) =====
  const pill = async (reduced) => {
    const ctx = await b.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'fr-FR',
      ...(reduced ? { reducedMotion: 'reduce' } : {}),
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, seed());
    await page.goto(`${APP}/#/demos`);
    await page
      .getByRole('button', { name: /^Notifications/ })
      .first()
      .click();
    await page.waitForSelector('.fd-segmented [role=tab][aria-selected=true]');
    const tag = reduced ? 'mouvement réduit' : 'pastille';
    ok(
      (await page.locator('.fd-pill-glide').count()) === 0,
      `${tag} : premier affichage sans pastille mobile`,
    );
    const r = await page.evaluate(() => {
      const list = document.querySelector('.fd-segmented[role=tablist]');
      const all = [...list.querySelectorAll('[role=tab]')];
      const from = all.find((x) => x.getAttribute('aria-selected') === 'true');
      const to = all[all.length - 1];
      const rf = from.getBoundingClientRect();
      const rt = to.getBoundingClientRect();
      const rest = getComputedStyle(from).backgroundColor;
      to.click();
      return new Promise((resolve) => {
        const frames = [];
        const t0 = performance.now();
        const tick = () => {
          const bar = list.querySelector('.fd-pill-glide');
          if (bar) {
            const a = bar.getAnimations()[0];
            const tm = a?.effect?.getTiming();
            const rb = bar.getBoundingClientRect();
            frames.push({
              count: list.querySelectorAll('.fd-pill-glide').length,
              left: rb.left,
              width: rb.width,
              bg: getComputedStyle(bar).backgroundColor,
              props: a ? a.effect.getKeyframes().flatMap((k) => Object.keys(k)) : [],
              duration: tm?.duration,
              easing: tm?.easing,
              toBg: getComputedStyle(to).backgroundColor,
            });
          }
          if ((frames.length && !bar) || performance.now() - t0 > 2000) {
            resolve({
              frames,
              rest,
              from: { left: rf.left, width: rf.width },
              to: { left: rt.left, width: rt.width },
              endBg: getComputedStyle(to).backgroundColor,
              endFrom: getComputedStyle(from).backgroundColor,
              left:
                !!list.querySelector('.fd-pill-glide') ||
                list.hasAttribute('data-pill-gliding') ||
                !!list.querySelector('[data-pill-to]') ||
                list.getAttribute('style'),
              selected: to.getAttribute('aria-selected'),
            });
          } else requestAnimationFrame(tick);
        };
        tick();
      });
    });
    if (reduced) {
      ok(r.frames.length === 0 && r.selected === 'true', `${tag} : l’option change sans pastille mobile`);
    } else {
      const f = r.frames;
      ok(
        f.length >= 3 && f.every((x) => x.count === 1),
        `pastille : un seul élément mobile pendant ${f.length} image(s)`,
      );
      ok(
        f.length > 0 && Math.abs(f[0].left - r.from.left) <= 3 && Math.abs(f[0].width - r.from.width) <= 6,
        `pastille : elle part de l’ancienne option (${Math.round(f[0]?.left)} px × ${Math.round(f[0]?.width)}, ${Math.round(r.from.left)} × ${Math.round(r.from.width)} attendus)`,
      );
      const last = f[f.length - 1];
      ok(
        !!last && Math.abs(last.left - r.to.left) <= 3 && Math.abs(last.width - r.to.width) <= 6,
        'pastille : elle arrive sous la nouvelle option',
      );
      ok(
        f.length > 0 && f[0].duration === 200 && f[0].easing === 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        `pastille : 200 ms, ${f[0]?.easing}`,
      );
      ok(
        f.every((x) =>
          x.props.every((n) => n === 'transform' || /^(offset|easing|composite|computedOffset)$/.test(n)),
        ),
        'pastille : transform seul',
      );
      ok(
        f.every((x) => x.toBg === 'rgba(0, 0, 0, 0)' && x.bg === r.endBg),
        'pastille : elle porte le fond de l’option choisie, qui laisse voir à travers elle pendant le trajet',
      );
    }
    ok(
      !r.left && r.endBg !== 'rgba(0, 0, 0, 0)' && r.endFrom === 'rgba(0, 0, 0, 0)',
      `${tag} : à la fin, pastille retirée, fond de l’option rétabli, contrôle sans style ajouté`,
    );
    await ctx.close();
  };
  await pill(false);
  await pill(true);

  // ===== §3 : bascule de la barre latérale et de la colonne Dossiers (largeur d'un coup, contenu en FLIP) =====
  const shift = async (reduced) => {
    const ctx = await b.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'fr-FR',
      ...(reduced ? { reducedMotion: 'reduce' } : {}),
    });
    await ctx.addInitScript(() => {
      if (!sessionStorage.getItem('fd.test.init')) {
        sessionStorage.setItem('fd.test.init', '1');
        localStorage.setItem('fd.sidebar', 'pinned');
      }
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, require('./maquette-data.cjs').seedMaquette());
    await page.goto(`${APP}/#/`);
    await page.getByRole('navigation', { name: 'Dossiers' }).waitFor();
    const mode = reduced ? 'mouvement réduit' : 'bascule';
    ok(
      await page.evaluate(
        () =>
          !document.getAnimations().some((a) => a.id === 'fd-shift') &&
          getComputedStyle(document.querySelector('.sidebar .fd-nav__label')).animationName === 'none' &&
          getComputedStyle(document.querySelector('.fcol')).animationName === 'none',
      ),
      `${mode} : premier affichage sans mouvement (contenu, libellés, colonne)`,
    );
    // Clic sur un bouton, puis relevé image par image du contenu voisin et de la colonne
    const toggle = (button, column, content, fade) =>
      page.evaluate(
        ([button, column, content, fade]) => {
          const el = document.querySelector(content);
          const col = document.querySelector(column);
          const left0 = el.getBoundingClientRect().left;
          const w0 = col.getBoundingClientRect().width;
          document.querySelector(button).click();
          return new Promise((resolve) => {
            const frames = [];
            let fadeName = 'none';
            const t0 = performance.now();
            const tick = () => {
              const a = el.getAnimations().find((x) => x.id === 'fd-shift');
              const f = fade ? document.querySelector(fade) : null;
              if (f && getComputedStyle(f).animationName !== 'none') {
                const cs = getComputedStyle(f);
                fadeName = `${cs.animationName} ${cs.animationDuration}`;
              }
              if (a) {
                const tm = a.effect.getTiming();
                frames.push({
                  left: el.getBoundingClientRect().left,
                  colW: col.getBoundingClientRect().width,
                  colTransition: getComputedStyle(col).transitionProperty,
                  colDur: getComputedStyle(col).transitionDuration,
                  props: a.effect.getKeyframes().flatMap((k) => Object.keys(k)),
                  duration: tm.duration,
                  easing: tm.easing,
                  scroll: document.documentElement.scrollWidth - innerWidth,
                });
              }
              if ((frames.length && !a) || performance.now() - t0 > 1500) {
                resolve({
                  frames,
                  fadeName,
                  left0,
                  w0,
                  left1: el.getBoundingClientRect().left,
                  w1: col.getBoundingClientRect().width,
                  clip: el.parentElement.style.overflowX,
                });
              } else requestAnimationFrame(tick);
            };
            tick();
          });
        },
        [button, column, content, fade],
      );
    const check = (tag, r, ms, grows) => {
      const f = r.frames;
      if (reduced) {
        ok(
          f.length === 0 && r.w1 !== r.w0 && r.left1 !== r.left0,
          `${mode}, ${tag} : la colonne bascule sans mouvement`,
        );
        return;
      }
      ok(
        f.length >= 2 && f.every((x) => Math.abs(x.colW - r.w1) < 1),
        `${tag} : la colonne prend sa largeur d’un seul coup (${Math.round(r.w0)} → ${Math.round(r.w1)} px, ${f.length} image(s))`,
      );
      ok(
        f.every((x) => !/width|flex-basis|grid/.test(x.colTransition) || parseFloat(x.colDur) === 0),
        `${tag} : aucune transition de largeur sur la colonne`,
      );
      ok(
        f.length > 0 && Math.abs(f[0].left - r.left0) <= 4 && Math.abs(r.left1 - r.left0) > 100,
        `${tag} : le contenu part de son ancienne place (${Math.round(f[0]?.left)} px, ${Math.round(r.left0)} attendus) et rejoint ${Math.round(r.left1)} px`,
      );
      ok(
        f.every((x, i) => i === 0 || (grows ? x.left >= f[i - 1].left - 0.5 : x.left <= f[i - 1].left + 0.5)),
        `${tag} : trajet continu, sans saut ni retour`,
      );
      ok(
        f.length > 0 && f[0].duration === ms && f[0].easing === 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        `${tag} : ${ms} ms, ${f[0]?.easing}`,
      );
      ok(
        f.every((x) =>
          x.props.every((n) => n === 'transform' || /^(offset|easing|composite|computedOffset)$/.test(n)),
        ),
        `${tag} : transform seul`,
      );
      ok(
        f.every((x) => x.scroll <= 0) && r.clip === '',
        `${tag} : pas de défilement horizontal pendant le trajet, rien de laissé sur la page`,
      );
    };
    // Barre latérale : repli (le contenu va vers la gauche), puis dépli (libellés en fondu)
    const fold = await toggle('.sidebar__pin', '.sidebar', '#main', null);
    check('barre latérale, repli', fold, 200, false);
    const unfold = await toggle('.sidebar__pin', '.sidebar', '#main', '.sidebar .fd-nav__label');
    check('barre latérale, dépli', unfold, 200, true);
    ok(
      reduced ? unfold.fadeName === 'none' : unfold.fadeName === 'fd-fade 0.12s',
      `${mode}, barre latérale : libellés ${reduced ? 'sans fondu' : 'en fondu après le dépli'} (${unfold.fadeName})`,
    );
    await page.waitForFunction(
      () => getComputedStyle(document.querySelector('.sidebar .fd-nav__label')).animationName === 'none',
    );
    // Colonne Dossiers : repli, puis dépli (la colonne entre en fondu, 16 px)
    const close = await toggle('.fd-cgrip__btn', '.fcol-slot', '.demos-main', null);
    check('colonne Dossiers, repli', close, 200, false);
    const open = await toggle('.fd-cgrip__btn', '.fcol-slot', '.demos-main', '.fcol');
    check('colonne Dossiers, dépli', open, 200, true);
    ok(
      reduced ? open.fadeName === 'none' : open.fadeName === 'fcol-in 0.2s',
      `${mode}, colonne Dossiers : ${reduced ? 'ouverture sans mouvement' : 'la colonne entre en fondu'} (${open.fadeName})`,
    );
    await ctx.close();
  };
  await shift(false);
  await shift(true);

  ok(errors.length === 0, `aucune erreur de page${errors.length ? ` : ${errors.join(' | ')}` : ''}`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
