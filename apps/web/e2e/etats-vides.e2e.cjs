/**
 * EMPTY-01, revu par la recette r109 (A1, spec recette-r109/ameliorations.md). Sur chaque page à l'état vide,
 * en clair et en sombre, à 1440 et 390 px :
 *  - les boutons de l'état vide sont ceux de la spec (action principale, puis une secondaire au plus) ;
 *    l'action principale porte le même nom qu'une action de l'en-tête (elle ouvre la même fenêtre) ;
 *  - l'illustration est décorative (aria-hidden, aucun texte lisible), 260 px au plus, au rayon
 *    --fd-radius-surface ; 2 ou 3 lignes ;
 *  - titre de 16 px et phrase visibles, contraste AA ;
 *  - aucun débordement horizontal.
 * La Médiathèque vide n'a plus d'état vide (carte d'import seule, Z1-10) : voir media-page.e2e.
 * Faux Supabase (données fictives). Usage : APP_URL=… node e2e/etats-vides.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';

/** Page, titre de l'état vide, boutons attendus dans l'état vide (« | »), dont l'action principale de l'en-tête. */
const PAGES = [
  ['/settings/glossary', 'Ajoutez votre premier terme'],
  ['/settings/tags', 'Créez votre première étiquette'],
  ['/settings/keys', 'Aucune clé pour l’instant', 'Créer une clé', true],
  ['/settings/integrations/webhooks', 'Ajoutez votre premier webhook'],
  ['/settings/variables', 'Créez votre première variable'],
  ['/settings/members', 'Invitez votre équipe', 'Inviter', true],
  ['/settings/integrations?categorie=connectees', 'Aucune connexion active', 'Voir les intégrations'],
  ['/settings/downloads', 'Aucun téléchargement pour l’instant'],
  // Pages de liste
  // ON-02 : sous 1 024 px, un lien texte « Prise en main » s'ajoute sous les boutons
  ['/', 'Créez votre première démo', 'Nouvelle démo|Voir un exemple', true, 'Prise en main · 0/6'],
  ['/sandbox', 'Aucun Sandbox', 'Nouveau Sandbox', true],
  ['/learners', 'Aucune formation pour l’instant', 'Créer une formation'],
  ['/analytics?tab=leads', 'Aucun lead pour l’instant', 'Ajouter un formulaire'],
];
const EMPTY = [
  'glossary_terms',
  'tags',
  'demo_tags',
  'api_keys',
  'webhooks',
  'variables',
  'invitations',
  'demos',
  'steps',
  'hotspots',
  'leads',
  'media_files',
  'paths',
  'learning_paths',
  'download_logs',
];

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  for (const width of [1440, 390]) {
    for (const theme of ['light', 'dark']) {
      const ctx = await b.newContext({
        viewport: { width, height: 900 },
        locale: 'fr-FR',
        colorScheme: theme,
      });
      await ctx.addInitScript((t) => localStorage.setItem('fd.theme', t), theme);
      const bad = [];
      for (const [route, title, extra, headSame, lien = ''] of PAGES) {
        const page = await ctx.newPage();
        page.on('pageerror', (e) => errors.push(e.message));
        const state = seed();
        for (const k of EMPTY) if (state.tables[k]) state.tables[k] = [];
        await install(page, state);
        await page.goto(`${APP}/#${route}`);
        const es = page.locator('.fd-es', { has: page.getByRole('heading', { name: title, exact: true }) });
        const where = `${title} (${route})`;
        try {
          await es.waitFor({ timeout: 15000 });
        } catch {
          bad.push(`${where} : état vide absent`);
          await page.close();
          continue;
        }
        const m = await es.evaluate((el) => {
          const lum = (c) => {
            const [r, g, b2] = c
              .match(/[\d.]+/g)
              .slice(0, 3)
              .map((v) => {
                const x = v / 255;
                return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
              });
            return 0.2126 * r + 0.7152 * g + 0.0722 * b2;
          };
          const bgOf = (n) => {
            for (let x = n; x; x = x.parentElement) {
              const c = getComputedStyle(x).backgroundColor;
              if (c && !/rgba\(.*, 0\)$|transparent/.test(c)) return c;
            }
            return 'rgb(255, 255, 255)';
          };
          const ratio = (n) => {
            const a = lum(getComputedStyle(n).color);
            const c = lum(bgOf(n));
            return (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
          };
          const name = (x) =>
            (x.getAttribute('aria-label') || x.textContent || '').replace(/\s+/g, ' ').trim();
          const ill = el.querySelector('.fd-es__ill');
          const probe = document.createElement('i');
          probe.style.borderRadius = 'var(--fd-radius-surface)';
          document.body.append(probe);
          const surface = getComputedStyle(probe).borderTopLeftRadius;
          probe.remove();
          const head = [
            ...document.querySelectorAll('.stg-page__acts :is(button, a), .fd-page-header :is(button, a)'),
          ]
            .map(name)
            .filter(Boolean);
          const shown = [...el.querySelectorAll(':is(button, a)')].filter((x) => x.getClientRects().length);
          const t = el.querySelector('.fd-es__title');
          const p = el.querySelector('.fd-es__body');
          return {
            // Affichés à cette largeur : les boutons, et à part le lien texte
            own: shown.filter((x) => !x.matches('.onb-link')).map(name),
            links: shown.filter((x) => x.matches('.onb-link')).map(name),
            head,
            hidden: ill?.getAttribute('aria-hidden') === 'true',
            text: (ill?.textContent ?? 'absente').trim(),
            rows: ill ? ill.querySelectorAll('.fd-es__ill-row').length : 0,
            radius: ill ? getComputedStyle(ill).borderTopLeftRadius : '',
            surface,
            illW: ill ? ill.getBoundingClientRect().width : 0,
            tSize: t ? getComputedStyle(t).fontSize : '',
            tRatio: t ? ratio(t) : 0,
            pRatio: p ? ratio(p) : 0,
            pVisible: !!p && p.getClientRects().length > 0,
            scroll: document.documentElement.scrollWidth - innerWidth,
          };
        });
        if (m.own.join('|') !== (extra ?? ''))
          bad.push(`${where} : boutons de l’état vide « ${m.own.join(', ')} » (attendu « ${extra ?? ''} »)`);
        const lienAttendu = width < 1024 ? lien : '';
        if (m.links.join('|') !== lienAttendu)
          bad.push(`${where} : lien « ${m.links.join(', ')} » (attendu « ${lienAttendu} »)`);
        // L'action principale est celle de l'en-tête (même nom ; même fenêtre : etat-vide-actions.e2e)
        if (headSame && !m.head.some((h) => h === m.own[0] || h.startsWith(m.own[0])))
          bad.push(`${where} : « ${m.own[0]} » absente de l’en-tête (${m.head.join(', ')})`);
        if (!m.hidden || m.text !== '')
          bad.push(`${where} : illustration non décorative (aria-hidden ${m.hidden}, texte « ${m.text} »)`);
        if (m.radius !== m.surface)
          bad.push(`${where} : illustration au rayon ${m.radius} (jeton ${m.surface})`);
        if (m.illW > 260 || m.rows < 2 || m.rows > 3)
          bad.push(`${where} : illustration de ${m.illW} px, ${m.rows} lignes`);
        if (m.tSize !== '16px' || m.tRatio < 4.5 || !m.pVisible || m.pRatio < 4.5)
          bad.push(
            `${where} : titre ${m.tSize} (contraste ${m.tRatio.toFixed(1)}), phrase (contraste ${m.pRatio.toFixed(1)})`,
          );
        if (m.scroll > 0) bad.push(`${where} : débordement horizontal de ${m.scroll} px`);
        await page.close();
      }
      ok(
        bad.length === 0,
        `états vides, ${PAGES.length} pages, ${theme === 'dark' ? 'sombre' : 'clair'}, ${width} px${bad.length ? ` :\n  ${bad.join('\n  ')}` : ''}`,
      );
      await ctx.close();
    }
  }
  ok(errors.length === 0, `aucune erreur de page${errors.length ? ` : ${errors.join(' | ')}` : ''}`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
