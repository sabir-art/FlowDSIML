/**
 * L11 (INVITE-01 lot E) : champ « Message (facultatif) » de la modale « Inviter des personnes » (Partager ›
 * Accès). Avec service d'envoi : compteur, plafond de 500 caractères et 10 lignes, message gardé et envoyé.
 * Sans service d'envoi : champ visible mais inactif, avec son aide. Faux Supabase, aucun envoi réel.
 * Usage : [SHOTS_DIR=…] node e2e/invitation-message.e2e.cjs
 */
const { chromium } = require('playwright');
const path = require('path');
const { install, seed } = require('./fake-supabase.cjs');
const { seedExport } = require('./export-data.cjs');

const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const norm = (s) => s.replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();

function published(extra = {}) {
  const s = seed();
  seedExport(s, { steps: 3 });
  const v = s.tables.demo_versions.find((x) => x.id === s.tables.demos[0].current_version_id);
  s.tables.demos[0].updated_at = v.published_at;
  s.storage[`published/${DEMO}/latest.json`] = {
    data: Buffer.from(JSON.stringify(v.manifest)),
    type: 'application/json',
  };
  return Object.assign(s, extra);
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const openDialog = async (state, theme = 'light') => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
    await ctx.addInitScript((t) => localStorage.setItem('fd.theme', t), theme);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, state);
    await p.goto(`${APP}/#/demos/${DEMO}/share?tab=access`);
    const invite = p.getByRole('radio', { name: /Sur invitation/ });
    await invite.waitFor();
    await invite.check();
    await p.getByRole('button', { name: 'Inviter des personnes' }).click();
    const dlg = p.getByRole('dialog', { name: 'Inviter des personnes' });
    await dlg.waitFor();
    return { p, ctx, dlg };
  };

  // ===== Service d'envoi configuré : message, compteur, plafond, envoi =====
  for (const theme of ['light', 'dark']) {
    const state = published({ brevoKey: 'cle-factice' });
    const { p, ctx, dlg } = await openDialog(state, theme);
    const field = dlg.getByLabel('Message (facultatif)');
    await field.waitFor();
    ok((await field.getAttribute('placeholder')) === 'Ajouter un message…', `${theme} : texte indicatif`);
    // Retouche UX : tuile MODAL-01 de 40 px avec l'icône mail dans l'en-tête
    const tile = await dlg
      .locator('.modal-head .fd-modal__tile')
      .evaluate((el) => ({
        w: el.offsetWidth,
        h: el.offsetHeight,
        svg: !!el.querySelector('svg'),
        hidden: el.getAttribute('aria-hidden'),
      }));
    ok(
      tile.w === 40 && tile.h === 40 && tile.svg && tile.hidden === 'true',
      `${theme} : tuile de 40 px, icône mail`,
    );
    // Bouton : jamais « Inviter 0 personne »
    const submit = dlg.locator('.modal-foot button[type="submit"]');
    ok(
      norm(await submit.textContent()) === 'Inviter des personnes' && (await submit.isDisabled()),
      `${theme} : 0 adresse, « Inviter des personnes » désactivé`,
    );
    await dlg.getByLabel('Adresses e-mail').fill('a@globex.example');
    ok(norm(await submit.textContent()) === 'Inviter 1 personne', `${theme} : « Inviter 1 personne »`);
    await dlg.getByLabel('Adresses e-mail').fill('a@globex.example, b@globex.example, c@globex.example');
    ok(norm(await submit.textContent()) === 'Inviter 3 personnes', `${theme} : « Inviter 3 personnes »`);
    await dlg.getByLabel('Adresses e-mail').fill('lea.durand@globex.example');
    const msg = 'Bonjour Léa,\nvoici la démo du nouveau CRM dont je vous ai parlé.';
    await field.fill(msg);
    const count = dlg.locator('.l11-msg-count');
    ok(
      norm(await count.textContent()) === `${msg.length} / 500`,
      `${theme} : compteur « ${norm(await count.textContent())} »`,
    );
    ok(
      norm(
        await dlg.locator('#' + (await field.getAttribute('aria-describedby')).split(' ')[0]).textContent(),
      ) === 'Ajouté tel quel à l’e-mail, sous votre nom.',
      `${theme} : aide reliée au champ`,
    );
    if (SHOTS) await dlg.screenshot({ path: path.join(SHOTS, `modale-message-${theme}.png`) });
    if (theme === 'light') {
      // Plafond : 500 caractères (le 501e est refusé), compteur en danger
      await field.fill('a'.repeat(520));
      ok((await field.inputValue()).length === 500, '501e caractère refusé');
      ok(await count.evaluate((el) => el.classList.contains('is-full')), 'compteur en danger à 500');
      const danger = await count.evaluate((el) => getComputedStyle(el).color);
      const token = await p.evaluate(() => {
        const s = document.createElement('span');
        s.style.color = 'var(--fd-color-danger)';
        document.body.append(s);
        const c = getComputedStyle(s).color;
        s.remove();
        return c;
      });
      ok(danger === token, `compteur à la couleur danger (${danger})`);
      // 10 lignes au plus
      await field.fill(Array.from({ length: 12 }, (_, i) => `ligne ${i + 1}`).join('\n'));
      ok((await field.inputValue()).split('\n').length === 10, '11e ligne refusée');
      await field.fill('Bonjour Léa,\nvoici la démo.');
      await dlg.getByRole('button', { name: /^Inviter/ }).click();
      await dlg.waitFor({ state: 'detached' });
      const inv = state.tables.demo_access_invites.find((i) => i.email === 'lea.durand@globex.example');
      ok(inv?.message === 'Bonjour Léa,\nvoici la démo.', 'message gardé avec l’invitation');
      ok(
        state.accessEmails?.some(
          (m) => m.action === 'invite' && m.message === 'Bonjour Léa,\nvoici la démo.',
        ),
        'message envoyé avec l’invitation',
      );
    }
    await ctx.close();
  }

  // ===== Sans service d'envoi : visible mais inactif, avec son aide, sans compteur =====
  for (const theme of ['light', 'dark']) {
    const state = published();
    const { ctx, dlg } = await openDialog(state, theme);
    const field = dlg.getByLabel('Message (facultatif)');
    await field.waitFor();
    ok((await field.getAttribute('aria-disabled')) === 'true', `${theme} sans envoi : champ aria-disabled`);
    ok(
      (await field.getAttribute('tabindex')) === '-1',
      `${theme} sans envoi : ne prend pas le focus de saisie`,
    );
    const help = await dlg.locator('#' + (await field.getAttribute('aria-describedby'))).textContent();
    ok(
      norm(help) ===
        'Pas de message possible pour l’instant : l’envoi d’e-mails personnalisés n’est pas configuré pour cet espace. L’invitation part quand même.',
      `${theme} sans envoi : aide reliée`,
    );
    ok((await dlg.locator('.l11-msg-count').count()) === 0, `${theme} sans envoi : pas de compteur`);
    if (SHOTS) await dlg.screenshot({ path: path.join(SHOTS, `modale-sans-envoi-${theme}.png`) });
    if (theme === 'light') {
      await dlg.getByLabel('Adresses e-mail').fill('paul@globex.example');
      await dlg.getByRole('button', { name: /^Inviter/ }).click();
      await dlg.waitFor({ state: 'detached' });
      const inv = state.tables.demo_access_invites.find((i) => i.email === 'paul@globex.example');
      ok(!!inv && !inv.message, 'sans envoi : invitation créée, sans message');
    }
    await ctx.close();
  }

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
