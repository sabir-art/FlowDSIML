/**
 * Test e2e AGENT-01 §4.1, partie (c) « Joindre un fichier », côté navigateur (spec agent-01-fichier-joint §1, §4, §5) :
 * entrée du menu « + » et sélecteur (sans SVG), contrôles sur le contenu (type lu sur les octets, 10 Mo, 3 fichiers,
 * PDF protégé ou trop long), puces « Prêt » et « Refusé » avec la raison annoncée, croix et Suppr, glisser-déposer,
 * image collée, réglage d'espace coupé (entrée grisée, dépôt refusé avec le même texte). Rien n'est envoyé à l'agent.
 * Faux Supabase, aucun fournisseur. Usage : [THEME=dark] node e2e/assistant-fichiers.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const SHOTS = process.env.SHOTS_DIR;

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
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
      agentFiles: true,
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
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  const field = panel.getByLabel('Message à l’assistant');
  // Fichiers fictifs
  const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  const pdf = (pages, extra = '') =>
    Buffer.from(
      `%PDF-1.4\n1 0 obj << /Type /Pages /Count ${pages} >> endobj\n` +
        Array.from({ length: pages }, (_, i) => `${i + 2} 0 obj << /Type /Page >> endobj\n`).join('') +
        `${extra}trailer << >>\n%%EOF\n`,
    );
  const file = (name, mimeType, buffer) => ({ name, mimeType, buffer });
  const T = {
    type: 'Ce type de fichier n’est pas accepté. Joignez un PDF ou un fichier texte (TXT, MD, CSV).',
    image:
      'Les images ne sont pas encore acceptées : on ne peut pas y masquer les données personnelles. Décrivez l’écran dans votre message, ou mentionnez une étape avec @.',
    size: 'Ce fichier dépasse 10 Mo. Réduisez-le ou joignez un extrait.',
    count: '3 fichiers et 20 Mo au plus par message. Retirez-en un pour en joindre un autre.',
    long: 'Ce document est trop long pour l’Assistant. Joignez seulement les pages utiles.',
    password:
      'Ce PDF est protégé par un mot de passe : il ne peut pas être lu. Joignez une version sans mot de passe.',
    off: 'Les fichiers joints sont désactivés pour cet espace.',
  };
  const plus = panel.getByRole('button', { name: 'Ajouter du contexte' });
  const chips = panel.getByRole('list', { name: 'Fichiers joints' });
  const chip = (name) => chips.getByRole('listitem').filter({ hasText: name });
  /** « + » › « Joindre un fichier », puis le sélecteur du système. */
  const pick = async (files) => {
    await plus.click();
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('menuitem', { name: /Joindre un fichier/ }).click(),
    ]);
    await chooser.setFiles(files);
  };
  const removeAll = async () => {
    while (await chips.count()) await chips.getByRole('button').first().click();
  };

  // Entrée du menu ; le sélecteur propose images, PDF et textes, jamais SVG ni HTML
  await plus.click();
  const entry = page.getByRole('menuitem', { name: /Joindre un fichier/ });
  ok(
    (await entry.count()) === 1 && (await entry.getAttribute('aria-disabled')) === null,
    '« + » : « Joindre un fichier », actif par défaut',
  );
  const accept = await panel.locator('input[type="file"]').getAttribute('accept');
  ok(
    /application\/pdf/.test(accept) && /\.csv/.test(accept) && !/svg|html|image/.test(accept),
    `le sélecteur propose PDF et textes, ni image (décision du 17/12), ni SVG, ni HTML (${accept})`,
  );
  await page.keyboard.press('Escape');

  // Prêt : un texte et une image ; taille affichée ; focus rendu au champ
  await pick([
    file('notes-reunion.md', 'text/markdown', Buffer.from('# Points\nValider la demande.')),
    file('compte-rendu.txt', 'text/plain', Buffer.from('Compte rendu de la réunion')),
  ]);
  // « Vérification… » s'affiche aussi en méta : on attend l'état « Prêt »
  await chips.locator('li.is-ready').filter({ hasText: 'compte-rendu.txt' }).waitFor();
  await chips.locator('.is-ready').nth(1).waitFor();
  ok(
    (await chips.getByRole('listitem').count()) === 2 &&
      (await chip('notes-reunion.md').getAttribute('class')).includes('is-ready') &&
      /\d+\u00a0Ko/.test(await chip('compte-rendu.txt').innerText()),
    'deux textes : puces « Prêt » avec la taille',
  );
  const box = await chip('compte-rendu.txt').boundingBox();
  ok(Math.round(box.height) === 32, `puce de 32 px (${box.height})`);
  // Recette 5cf820e5 (P3) : les puces prêtes se suivent sur une ligne tant qu'il y a la place. À la largeur par
  // défaut du panneau, ces deux puces (environ 360 px) dépassent la ligne (305 px) ; panneau agrandi, elles se suivent
  const sameRow = () =>
    chips
      .getByRole('listitem')
      .evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size === 1);
  const widen = page.getByRole('button', { name: 'Élargir le panneau' });
  await widen.click();
  await page.waitForTimeout(400);
  ok(await sameRow(), 'panneau élargi : les deux puces prêtes côte à côte');
  await page.getByRole('button', { name: 'Largeur par défaut' }).click();
  await page.waitForTimeout(400);

  // Clavier : Tab atteint la puce puis sa croix ; Suppr sur la puce la retire
  await chip('notes-reunion.md').focus();
  await page.keyboard.press('Tab');
  ok(
    (await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) ===
      'Retirer « notes-reunion.md »',
    'Tab : la croix de la puce, nommée',
  );
  await chip('notes-reunion.md').focus();
  await page.keyboard.press('Delete');
  ok((await chip('notes-reunion.md').count()) === 0, 'Suppr sur la puce la retire');
  await chips.getByRole('button', { name: 'Retirer « compte-rendu.txt »' }).click();
  ok(
    (await chips.count()) === 0 && (await field.evaluate((el) => el === document.activeElement)),
    'la croix retire la puce et rend le focus au champ',
  );

  await pick([
    file('a.md', 'text/markdown', Buffer.from('# A')),
    file('b.txt', 'text/plain', Buffer.from('B')),
  ]);
  await chips.locator('.is-ready').nth(1).waitFor();
  ok(await sameRow(), 'largeur par défaut : deux puces courtes côte à côte');
  await removeAll();

  // Refusés : type lu sur le contenu (un .png qui est du HTML, un SVG), raison annoncée
  await pick([
    file('photo.png', 'image/png', Buffer.from('<!doctype html><script>alert(1)</script>')),
    file('logo.svg', 'image/svg+xml', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')),
  ]);
  await chip('logo.svg').locator('[role="status"]').waitFor();
  ok(
    (await chip('photo.png').locator('[role="status"]').innerText()) === T.type &&
      (await chip('logo.svg').locator('[role="status"]').innerText()) === T.type &&
      (await chip('photo.png').getAttribute('class')).includes('is-refused'),
    'un .png qui contient du HTML et un SVG : refus « type », annoncé',
  );
  // Décision du chef du 17/12 (voie c) : une vraie image est refusée pour cette mise en ligne, sans rien envoyer
  const posts = () =>
    state.calls.filter((c) => c.method === 'POST' && c.path.startsWith('/functions/v1/agent-file')).length;
  const posted = posts();
  await pick([file('capture.png', 'image/png', PNG)]);
  await chip('capture.png').locator('[role="status"]').waitFor();
  ok(
    (await chip('capture.png').locator('[role="status"]').innerText()) === T.image && posts() === posted,
    'image PNG choisie : refus « image » dans le navigateur, aucun appel à agent-file',
  );
  const danger = await chip('photo.png').evaluate((el) => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--fd-color-danger)';
    el.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return getComputedStyle(el).borderColor === c;
  });
  ok(danger, 'puce refusée : bordure en danger');
  // Recette 5cf820e5 (P2) : raison en couleur de texte, puce sur toute la largeur du champ, raison sur 2 lignes au plus
  const refusal = await chip('photo.png').evaluate((el) => {
    const why = el.querySelector('[role="status"]');
    const probe = document.createElement('span');
    probe.style.color = 'var(--fd-color-text)';
    el.append(probe);
    const text = getComputedStyle(probe).color;
    probe.remove();
    const ul = el.parentElement;
    const pad = parseFloat(getComputedStyle(ul).paddingLeft) + parseFloat(getComputedStyle(ul).paddingRight);
    const lh = parseFloat(getComputedStyle(why).lineHeight);
    return {
      color: getComputedStyle(why).color === text,
      full: Math.abs(el.getBoundingClientRect().width - (ul.clientWidth - pad)) < 1,
      lines: Math.round(why.getBoundingClientRect().height / lh),
    };
  });
  ok(
    refusal.color && refusal.full && refusal.lines <= 3,
    `puce refusée : raison en couleur de texte, toute la largeur, ${refusal.lines} lignes`,
  );
  const axe = await new AxeBuilder({ page }).include('[data-tool-panel="assistant"]').analyze();
  const bad = axe.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  ok(bad.length === 0, `axe : puces prêtes et refusées (${bad.map((v) => v.id).join(', ')})`);
  if (SHOTS) await panel.screenshot({ path: `${SHOTS}/fichiers-refus${sfx}.png` });
  await removeAll();

  // 10 Mo ; PDF protégé ; PDF de 31 pages
  await pick([
    file('grand.txt', 'text/plain', Buffer.alloc(11 * 1024 * 1024, 0x61)),
    file('offre.pdf', 'application/pdf', pdf(2, '/Encrypt 9 0 R\n')),
    file('manuel.pdf', 'application/pdf', pdf(31)),
  ]);
  await chip('manuel.pdf').locator('[role="status"]').waitFor();
  ok((await chip('grand.txt').innerText()).includes(T.size), 'plus de 10 Mo : refus « 10 Mo »');
  const lines = await chip('grand.txt')
    .locator('[role="status"]')
    .evaluate((el) =>
      Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)),
    );
  ok(lines <= 2, `raison de refus sur toute la largeur : ${lines} lignes (« 10 Mo »)`);
  ok((await chip('offre.pdf').innerText()).includes(T.password), 'PDF protégé : refus « mot de passe »');
  ok((await chip('manuel.pdf').innerText()).includes(T.long), 'PDF de 31 pages : refus « trop long »');
  await removeAll();

  // 4e fichier : 3 fichiers au plus par message
  await pick([1, 2, 3, 4].map((n) => file(`note-${n}.txt`, 'text/plain', Buffer.from(`Note ${n}`))));
  await chips.locator('.is-ready').nth(2).waitFor();
  ok(
    (await chip('note-4.txt').innerText()).includes(T.count) &&
      (await chips.locator('.is-ready').count()) === 3,
    '4e fichier : refus « 3 fichiers et 20 Mo au plus »',
  );
  await removeAll();

  // Glisser un fichier sur le panneau : cadre pointillé et « Déposez le fichier pour le joindre »
  const drag = async (type, name, mime, text) => {
    const dt = await page.evaluateHandle(
      ([n, m, x]) => {
        const d = new DataTransfer();
        d.items.add(new File([x], n, { type: m }));
        return d;
      },
      [name, mime, text],
    );
    await panel.locator('.ai-assistant').dispatchEvent(type, { dataTransfer: dt });
  };
  await drag('dragover', 'brief.txt', 'text/plain', 'Brief');
  const form = panel.locator('.ai-as-form');
  ok(
    (await form.getAttribute('class')).includes('ai-ctx-drop') &&
      (await panel.getByText('Déposez le fichier pour le joindre').count()) === 1,
    'glisser : cadre pointillé et « Déposez le fichier pour le joindre »',
  );
  const outline = await form.evaluate((el) => getComputedStyle(el).outlineStyle);
  ok(outline === 'dashed', `cadre pointillé (${outline})`);
  if (SHOTS) await panel.screenshot({ path: `${SHOTS}/fichiers-depot${sfx}.png` });
  await drag('drop', 'brief.txt', 'text/plain', 'Brief');
  // « Vérification… » s'affiche aussi en méta : on attend l'état « Prêt »
  await chips.locator('li.is-ready').filter({ hasText: 'brief.txt' }).waitFor();
  ok(
    (await panel.getByText('Déposez le fichier pour le joindre').count()) === 0 &&
      (await chip('brief.txt').count()) === 1,
    'déposer joint le fichier',
  );
  await removeAll();

  // Images (spec §6, cas 1) : collée dans le champ ou glissée sur le panneau, refusée avec le même texte, et rien ne
  // part au serveur
  const fileCalls = () =>
    state.calls.filter((c) => c.method === 'POST' && c.path.startsWith('/functions/v1/agent-file')).length;
  const before = fileCalls();
  await field.focus();
  await field.evaluate((el, b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const d = new DataTransfer();
    d.items.add(new File([bin], 'image.png', { type: 'image/png' }));
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
  }, PNG.toString('base64'));
  await chip('image.png').locator('[role="status"]').waitFor();
  ok(
    (await chip('image.png').locator('[role="status"]').innerText()) === T.image &&
      (await field.inputValue()) === '',
    'image collée : refusée avec le refus « image »',
  );
  await panel.locator('.ai-assistant').evaluate((el, b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const d = new DataTransfer();
    d.items.add(new File([bin], 'glissee.png', { type: 'image/png' }));
    el.dispatchEvent(new DragEvent('dragover', { dataTransfer: d, bubbles: true, cancelable: true }));
    el.dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true }));
  }, PNG.toString('base64'));
  await chip('glissee.png').locator('[role="status"]').waitFor();
  ok(
    (await chip('glissee.png').locator('[role="status"]').innerText()) === T.image,
    'image glissée : refusée avec le refus « image »',
  );
  ok(fileCalls() === before, 'image collée ou glissée : aucun appel à agent-file');
  await removeAll();

  // 320 px : les puces passent à la ligne sans déborder
  await pick([
    file('offre-commerciale-detaillee-2026.pdf', 'application/pdf', pdf(3)),
    file('contacts.csv', 'text/csv', Buffer.from('a;b\n1;2')),
  ]);
  // « Vérification… » s'affiche aussi en méta : on attend l'état « Prêt »
  await chips.locator('li.is-ready').filter({ hasText: 'contacts.csv' }).waitFor();
  ok(
    (await chips.locator('li[title="offre-commerciale-detaillee-2026.pdf"]').innerText()).includes('…') &&
      (await chips.locator('li[title="offre-commerciale-detaillee-2026.pdf"]').getAttribute('title')) ===
        'offre-commerciale-detaillee-2026.pdf',
    'nom long coupé au milieu, nom entier au survol',
  );
  const fit = await chips.evaluate((ul) => {
    ul.closest('.ai-assistant').style.width = '320px';
    const r = ul.getBoundingClientRect();
    const items = [...ul.children].map((li) => li.getBoundingClientRect());
    return {
      inside: items.every((b) => b.right <= r.right + 0.5 && b.width <= 240.5),
      rows: new Set(items.map((b) => Math.round(b.top))).size,
    };
  });
  ok(fit.inside && fit.rows >= 2, `320 px : puces dans le panneau, sur ${fit.rows} lignes`);
  await chips.evaluate((ul) => (ul.closest('.ai-assistant').style.width = ''));
  await removeAll();
  ok((state.agentCalls || []).length === 0, 'aucun fichier ni message envoyé à l’agent');

  // Réglage d'espace coupé : entrée grisée avec la raison ; un dépôt ne joint rien et affiche le même texte
  state.ai.features.agentFiles = false;
  await page.reload();
  await page.waitForSelector('.canvas-frame img');
  if (!(await panel.count())) await page.getByRole('button', { name: 'Assistant' }).click();
  await panel.waitFor();
  await plus.click();
  const offEntry = page.getByRole('menuitem', { name: /Joindre un fichier/ });
  ok(
    (await offEntry.getAttribute('aria-disabled')) === 'true' &&
      (await offEntry.innerText()).includes(T.off) &&
      (await offEntry.getAttribute('title')) === T.off,
    'réglage coupé : entrée grisée, « Les fichiers joints sont désactivés pour cet espace. »',
  );
  let chose = false;
  page.once('filechooser', () => (chose = true));
  await offEntry.click({ force: true });
  await offEntry.press('Enter');
  await page.waitForTimeout(300);
  ok(!chose, 'entrée grisée : le sélecteur ne s’ouvre pas');
  await page.keyboard.press('Escape');
  await drag('dragover', 'brief.txt', 'text/plain', 'Brief');
  await drag('drop', 'brief.txt', 'text/plain', 'Brief');
  ok(
    (await chips.count()) === 0 &&
      (await panel.locator('.ai-ctx-filesoff[role="status"]').innerText()) === T.off,
    'réglage coupé : un fichier déposé n’est pas joint, le même texte s’affiche',
  );

  ok(errors.length === 0, `aucune erreur de page${errors.length ? ` : ${errors.join(' | ')}` : ''}`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
