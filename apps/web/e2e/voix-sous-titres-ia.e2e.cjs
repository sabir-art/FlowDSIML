/**
 * Test e2e L30b (065 / 066) : voix de synthèse (panneau Voix off) et sous-titres automatiques (étape
 * vidéo, voix enregistrée), ElevenLabs simulé. Texte modifiable, 6 voix avec extrait, vitesse, aperçu,
 * confirmation avant de remplacer, toast «\u202fAnnuler\u202f» ; modale avant chaque envoi d'audio ; limite de
 * 2 min ; quotas (L30-13) et fonction désactivée. Données fictives.
 * Usage : SHOTS_DIR=… [THEME=dark] node e2e/voix-sous-titres-ia.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { openTool } = require('./editor-rail.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const FEATURES = {
  write: true,
  translate: true,
  suggest: true,
  generate: true,
  dataset: true,
  chart: true,
  assistant: true,
  voice: true,
  captions: true,
};

function prepare(over = {}) {
  const state = seed();
  const ws = state.tables.workspaces[0].id;
  const base = state.tables.steps.find((s) => s.demo_id === DEMO && s.position === 0);
  // Étape 1 : voix enregistrée, transcription avec une variable
  Object.assign(base, {
    voice_path: `${ws}/${DEMO}/0b5c1f0e-0000-4000-8000-0000000000b1.webm`,
    voice_duration_ms: 9000,
    voice_transcript: 'Bienvenue chez {{company}}. Ouvrez la fiche du jeune.',
  });
  const video = (id, position, ms) => ({
    ...base,
    id,
    position,
    kind: 'video',
    title: id === 'vid-1' ? 'Saisie de la fiche' : 'Visite complète',
    image_path: null,
    voice_path: null,
    voice_duration_ms: null,
    voice_transcript: null,
    video_path: `${ws}/${DEMO}/0b5c1f0e-0000-4000-8000-0000000000c${position}.webm`,
    video_duration_ms: ms,
    video: { pauses: [], captions: [], hasVoice: true, frames: {} },
  });
  state.tables.steps.push(video('vid-1', 8, 12000), video('vid-2', 9, 150000));
  state.ai = {
    enabled: true,
    features: { ...FEATURES },
    used: 3,
    quota: 500,
    userToday: 0,
    userDailyRequests: 30,
    workspaceQuotaReached: false,
    userQuotaReached: false,
    ttsUsed: 40,
    ttsQuota: 300,
    sttUsed: 20,
    sttQuota: 300,
    renewsOn: '2026-12-01',
    canEdit: true,
    canManage: true,
    ...over,
  };
  state.aiReply = (task) =>
    task === 'voice'
      ? { path: `${ws}/${DEMO}/0b5c1f0e-0000-4000-8000-0000000000a1.mp3`, durationMs: 4200 }
      : {
          captions: [
            { from: 0, to: 2400, text: 'Ouvrez la fiche du jeune.' },
            { from: 2400, to: 6000, text: 'Renseignez la date d’entrée.' },
          ],
          text: 'Ouvrez la fiche du jeune. Renseignez la date d’entrée.',
          language: 'fra',
        };
  return state;
}

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  let page = await ctx.newPage();
  let sec, panel, ask, dlg;
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  // Attend le résultat de f, synchrone ou non : une promesse n'est jamais prise pour « vrai », et aucun appel
  // ne reste en cours quand on passe à la suite (sinon il échoue à la fermeture de la page)
  const until = async (f, ms = 4000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await f()) return true;
      await page.waitForTimeout(100);
    }
    return !!(await f());
  };
  const shot = async (name, keepToast = false) => {
    if (!keepToast)
      for (const x of await page.locator('.toast button[aria-label]').all()) await x.click().catch(() => {});
    await page.waitForTimeout(300);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}${sfx}.png` });
  };
  let fresh = true;
  // L30 §0 7 bis : statut de l'IA retenu à la demande (hold.on), puis libéré (hold.release)
  const hold = { on: false, gate: Promise.resolve(), release: () => {} };
  const holdStatus = () => {
    hold.on = true;
    hold.gate = new Promise((r) => (hold.release = r));
  };
  const open = async (state) => {
    // Une page neuve par scénario (même URL : sinon l'application n’est pas rechargée)
    if (!fresh) {
      await page.close();
      page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(e.message));
    }
    fresh = false;
    sec = page.locator('.voice-sec');
    panel = sec.locator('#vo-panel');
    ask = page.getByRole('dialog', { name: 'Envoyer l’audio pour transcription ?' });
    dlg = page.locator('dialog.vd-dialog');
    await install(page, state);
    await page.route('**/rpc/ai_status*', async (r) => {
      if (hold.on) await hold.gate;
      await r.fallback();
    });
    await page.goto(`${APP}/#/demos/${DEMO}/edit`);
    await page.locator('[data-step-index="0"]').click();
    await openTool(page, 'voice');
    await page.locator('.voice-sec').waitFor();
  };
  const railTo = async (title) => {
    await page.locator('.rail-li', { hasText: title }).locator('[data-step-index]').click();
    await page.locator('.vd-stage video').waitFor();
  };

  // ===== L30-10 : voix de synthèse =====
  let state = prepare();
  await page.addInitScript(() => {
    try {
      localStorage.removeItem('fd.ai.sttNoAsk.0b5c1f0e-0000-4000-8000-000000000001');
    } catch {
      /* */
    }
  });
  await open(state);
  const s1 = () => state.tables.steps.find((s) => s.demo_id === DEMO && s.position === 0);
  // EXT-02 §6.4 : «\u202fGénérer\u202f» dans le panneau, sans fenêtre à part
  const toGenerate = async () => {
    // L62 §6 : la source est toujours visible, plus de « Remplacer… »
    await sec.getByRole('tab', { name: /^IA/ }).click();
  };
  // L62 §8 : sélecteur de voix (déclencheur, fenêtre de 400 px, liste des voix du compte)
  const voices = async () => {
    if ((await page.locator('.vp-pop').count()) === 0) await panel.locator('.vp-trigger').click();
    const list = page.getByRole('listbox');
    await list.waitFor();
    const names = await list.locator('.vp-nm').allTextContents();
    return { list, names };
  };
  await toGenerate();
  const txt = panel.getByLabel(/^Texte lu/);
  ok(
    // L62 §1 : champ à variables, {{company}} en pastille
    // L46 : l'icône « { } » de la pastille fait lire un saut de ligne par innerText : espaces normalisés
    /^Bienvenue chez .+\. Ouvrez la fiche du jeune\.$/.test(
      (await txt.innerText()).replace(/\s+/g, ' ').trim(),
    ) && (await txt.locator('.var-chip:not(.var-chip--gone)').count()) === 1,
    'Texte lu prérempli avec la transcription, variable en pastille',
  );
  ok(
    // L62 §6 : une voix est en place et l'étape a une transcription : le texte lu en est repris
    /repris de la transcription/.test(
      (await panel.locator('label[for^="vo-gt-"] .insp-help').getAttribute('data-tip')) ?? '',
    ),
    'Le texte lu est repris de la transcription (aide « ? »)',
  );
  ok(
    /Les variables sont lues avec leur valeur par défaut \(\{\{company\}\} → «\u202fvotre entreprise\u202f»\)/.test(
      (await panel.locator('label[for^="vo-gt-"] .insp-help').getAttribute('data-tip')) ?? '',
    ),
    'Aide « ? » : variables lues avec leur valeur par défaut',
  );
  ok(
    /53\scar\. · ≈\s\d+\ss/.test(await panel.textContent()),
    'Compteur et durée estimée (« 53 car. · ≈ 5 s », planche v1.1)',
  );
  ok(
    // D23 (r105) : une seule langue, la synthèse est en français ; plus de liste « Langue » (vérifiée absente)
    (await panel
      .getByRole('group', { name: 'Synthèse' })
      .getByRole('combobox', { name: 'Langue' })
      .count()) === 0 &&
      (await panel.getByRole('group', { name: 'Synthèse' }).getByText('Voix', { exact: true }).count()) === 1,
    'Région « Synthèse » : sans liste « Langue » (D23), la voix en premier',
  );
  ok((await panel.getByRole('radio').count()) === 0, 'Ni liste de voix à cocher, ni vitesse');
  ok(
    /Le texte est envoyé à notre service de synthèse vocale pour créer la voix\./.test(
      (await panel.locator('label[for^="vo-gt-"] .insp-help').getAttribute('data-tip')) ?? '',
    ) &&
      (await panel.getByRole('group', { name: 'Synthèse' }).locator('.insp-help').count()) === 0 &&
      !/ElevenLabs/.test(await panel.textContent()),
    'Mention de la synthèse dans l’aide « ? » de Texte lu (planche v1.1 : pas de « ? » sur Voix), sans nom de fournisseur',
  );
  ok(
    (state.aiCalls || []).every((c) => c.task === 'voice_list'),
    'Rien n’est envoyé à l’ouverture (liste des voix seulement)',
  );
  // ===== L62 §1.4 (arbitrage UX du 02/12) : Aperçu, dernière ligne de la région Synthèse =====
  const synth = panel.getByRole('group', { name: 'Synthèse' });
  const pvBtn = synth.getByRole('button', { name: /^Écouter un aperçu/ });
  const pvBox = await pvBtn.boundingBox();
  ok(
    (await synth.locator('.field').last().locator('.t-label').innerText()) === 'Aperçu' &&
      (await pvBtn.getAttribute('data-tip')) === 'Écouter un aperçu (compte dans le quota de voix)' &&
      Math.round(pvBox.width) === 28 &&
      Math.round(pvBox.height) === 28 &&
      (await pvBtn.evaluate((e) => getComputedStyle(e).borderRadius)) === '50%' &&
      (await synth.locator('.pv .vo-wave').count()) === 1 &&
      /^\d+:\d{2}$/.test(await synth.locator('.pv .vo-time').innerText()),
    'Aperçu : dernière ligne de Synthèse, bouton rond de 28 px, onde et durée, infobulle du quota',
  );
  const tts = () => (state.aiCalls || []).filter((c) => c.task === 'voice').length;
  const t0 = tts();
  state.aiDelay = 600;
  await pvBtn.click();
  ok(
    (await synth.locator('.pv[aria-busy="true"]').count()) === 1,
    'Aperçu : état « préparation » dès le clic (aria-busy, Doherty)',
  );
  await until(() => tts() === t0 + 1);
  await synth.locator('.pv:not([aria-busy])').waitFor();
  state.aiDelay = 0;
  const pvCall = state.aiCalls.filter((c) => c.task === 'voice').at(-1);
  ok(
    pvCall.input.text === 'Bienvenue chez votre entreprise. Ouvrez la fiche du jeune.' &&
      (await synth.locator('.pv .vo-time').innerText()) === '0:04',
    'Aperçu : lit le texte saisi avec la voix choisie (une demande), durée de l’aperçu',
  );
  await synth.locator('.vo-play').click();
  await synth.locator('.vo-play').click();
  await page.waitForTimeout(300);
  ok(tts() === t0 + 1, 'Aperçu : rien n’a changé, l’aperçu déjà produit est réécouté sans nouvelle demande');
  await txt.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Merci.', { delay: 30 });
  await page.waitForTimeout(400);
  ok(tts() === t0 + 1, 'Aperçu : aucune demande pendant la frappe');
  await pvBtn.click();
  await until(() => tts() === t0 + 2);
  ok(
    state.aiCalls
      .filter((c) => c.task === 'voice')
      .at(-1)
      .input.text.endsWith('Merci.'),
    'Aperçu : texte modifié, une nouvelle demande au clic',
  );
  await synth.locator('.pv:not([aria-busy])').waitFor();
  await txt.click();
  await page.keyboard.press('End');
  for (let i = 0; i < 7; i++) await page.keyboard.press('Backspace');
  await page.waitForTimeout(200);
  const v0 = await voices();
  const pop = page.locator('.vp-pop');
  // Recette UX : la fenêtre n'est coupée ni par le panneau ni par le bas de l'écran (portail, position
  // fixe, hauteur bornée) ; coins haut gauche et bas droit dans la fenêtre, pied visible
  const entiere = () =>
    pop.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const at = (x, y) => el.contains(document.elementFromPoint(x, y));
      // 16 px depuis le coin : hors de l'arrondi (rayon 16)
      const foot = el.querySelector('.vp-foot').getBoundingClientRect();
      return {
        coins: at(r.left + 16, r.top + 16) && at(r.right - 16, r.bottom - 16),
        pied: foot.bottom <= innerHeight && foot.top >= 0,
        dedans: r.left >= 0 && r.bottom <= innerHeight && r.top >= 0,
        croix: el.querySelector('input').type,
      };
    });
  {
    const e1 = await entiere();
    ok(
      e1.coins && e1.pied && e1.dedans,
      `Sélecteur à 1440 × 900 : fenêtre entière, pied visible (${JSON.stringify(e1)})`,
    );
    ok(e1.croix === 'text', 'Recherche : champ texte, pas de croix native en plus de la nôtre');
    await page.keyboard.press('Escape');
    // À 1280 px, l'éditeur referme son panneau de droite : on rouvre l'outil Voix
    const rouvrir = async () => {
      if (await panel.locator('.vp-trigger').isVisible()) return;
      await openTool(page, 'voice');
      await sec.waitFor();
      await toGenerate();
    };
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForFunction((x) => innerWidth === x, 1280);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await rouvrir();
    await voices();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/l62-selecteur-1280.png` });
    const e2 = await entiere();
    ok(
      e2.coins && e2.pied && e2.dedans,
      `Sélecteur à 1280 × 720 : fenêtre entière, pied visible (${JSON.stringify(e2)})`,
    );
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForFunction((x) => innerWidth === x, 1440);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await rouvrir();
    await voices();
  }
  ok(
    (await pop.evaluate((e) => Math.round(e.getBoundingClientRect().width))) === 400 &&
      (await page.evaluate(() => document.activeElement?.getAttribute('role'))) === 'searchbox',
    'Sélecteur : fenêtre de 400 px, recherche avec le focus',
  );
  const secs = (await pop.locator('.vp-sec').allTextContents()).map((x) => x.replace(/\s+/g, ' ').trim());
  ok(
    secs[0] === 'Recommandées pour le français 4' && secs[1] === 'Toutes les voix 5' && v0.names.length === 5,
    `Sélecteur : langue de la démo par défaut, « Recommandées pour le français » puis « Toutes les voix » (${secs.join(' | ')})`,
  );
  ok(
    /^Camille/.test(v0.names[0]) && !v0.names.some((n) => /Claire/.test(n)),
    'Sélecteur : noms réels des voix du compte, aucun emplacement fixe',
  );
  // Lignes de 56 px, sans colonne de coche : avatars alignés, pastille sur l'avatar de la voix choisie
  const rows = pop.locator('[role="option"]');
  const geo = await rows.evaluateAll((l) =>
    l.map((r) => ({
      h: Math.round(r.getBoundingClientRect().height),
      left: Math.round(
        r.querySelector('.vp-av').getBoundingClientRect().left - r.getBoundingClientRect().left,
      ),
      sel: r.getAttribute('aria-selected'),
      check: !!r.querySelector('.vp-av-check'),
      first: r.firstElementChild.className,
    })),
  );
  ok(
    geo.every((g) => g.h === 56 && g.left === geo[0].left && g.first === 'vp-av') &&
      geo.filter((g) => g.sel === 'true').length === 1 &&
      geo.find((g) => g.sel === 'true').check,
    'CHOIX-01 : lignes de 56 px, avatar en tête, voix choisie marquée sur l’avatar et aria-selected',
  );
  await shot('l62-selecteur-voix');
  // Recherche sans tenir compte des accents, filtre Genre, état vide
  const search = pop.getByRole('searchbox');
  await search.fill('elodie');
  ok(
    (await pop.locator('.vp-nm').allTextContents()).join() === 'Élodie' &&
      /Résultats\s1/.test(await pop.locator('.vp-sec').first().textContent()),
    'Recherche « elodie » : « Élodie » trouvée, section « Résultats »',
  );
  await search.fill('');
  await pop.getByRole('button', { name: /^Genre/ }).click();
  await pop.getByRole('menuitemradio', { name: 'Masculine' }).click();
  ok(
    (await pop.locator('.vp-nm').allTextContents()).join() === 'Antoine,Hugo,George',
    'Filtre Genre « Masculine », langue de la démo : Antoine, Hugo et George',
  );
  await search.fill('zzz');
  await pop.getByText('Aucune voix pour «\u202fzzz\u202f»').waitFor();
  await pop.getByRole('button', { name: 'Effacer les filtres' }).click();
  ok(
    (await pop.locator('.vp-nm').count()) === 5,
    'État vide : « Effacer les filtres » rend les voix de la langue de la démo',
  );
  // Écouter : bouton rond de 32 px, exemple dans la langue de la démo, sans quota, ne choisit pas la voix
  const used0 = state.ai.used;
  const listen = pop.getByRole('button', { name: 'Écouter Antoine' });
  const lb = await listen.evaluate((e) => ({
    w: Math.round(e.getBoundingClientRect().width),
    r: getComputedStyle(e).borderRadius,
  }));
  ok(lb.w === 32 && lb.r === '50%', `Écouter : bouton rond de 32 px (${lb.w} px, ${lb.r})`);
  await listen.click();
  await until(() => (state.aiCalls || []).some((c) => c.task === 'voice_sample'));
  const sample = state.aiCalls.filter((c) => c.task === 'voice_sample').at(-1);
  ok(
    sample.input.voice === 'voixFrM0000001' && sample.lang === 'fr' && !('text' in sample.input),
    'Exemple de la voix écoutée, en français, sans texte de la démo',
  );
  ok(state.ai.used === used0, 'L’exemple ne consomme pas de quota');
  ok(
    (await pop.locator('[aria-selected="true"] .vp-nm').textContent()) === 'Camille',
    'Écouter n’est jamais l’action de choix',
  );
  // Clavier : recherche, Entrée choisit la voix active, la fenêtre se ferme
  await search.fill('antoine');
  await search.press('Enter');
  await pop.waitFor({ state: 'detached' });
  ok(
    /Antoine/.test(await panel.locator('.vp-trigger').textContent()),
    'Clavier : Entrée choisit la voix, la fenêtre se ferme',
  );
  await shot('l30-10-voix-panneau');
  // L62 : le service de voix refuse. La cause est dite (clé, crédits, voix), pas « Réessayez »
  // Une voix différente à chaque cas : un exemple déjà écouté est gardé en cache, sans nouvel appel
  const pas = ['George', 'Élodie', 'Hugo', 'Camille'];
  const ecouter = async () => {
    await voices();
    await page.getByRole('button', { name: `Écouter ${pas.shift()}` }).click();
  };
  for (const [code, text] of [
    ['PROVIDER_KEY', 'Le service de voix refuse la clé de l’espace. Prévenez un administrateur.'],
    ['PROVIDER_QUOTA', 'Les crédits du service de voix sont épuisés. Prévenez un administrateur.'],
    ['PROVIDER_VOICE', 'Cette voix n’est pas disponible sur le service de voix.'],
    // Refus 402 du fournisseur (offre gratuite, voix réservée à une offre payante)
    ['PROVIDER_PLAN', 'L’offre du compte du service de voix ne permet pas cette demande.'],
  ]) {
    state.aiProvider = code;
    await ecouter();
    await page.locator('.vp-pop').getByText(text, { exact: false }).first().waitFor();
    const sampleSaid = await page.locator('.vp-pop').getByText(text, { exact: false }).count();
    await page.keyboard.press('Escape');
    await panel.getByRole('button', { name: /Générer la voix|Réessayer/ }).click();
    await page.waitForFunction(
      (t) =>
        [...document.querySelectorAll('[role="alert"], .error-msg, .ai-error')].some((e) =>
          e.textContent.includes(t),
        ),
      text,
    );
    ok(
      sampleSaid >= 1 && (await panel.getByText('La proposition n’a pas pu être générée').count()) === 0,
      `service de voix en refus (${code}) : la cause est dite pour l’exemple et pour la génération`,
    );
  }
  state.aiProvider = null;
  await panel.getByRole('button', { name: /Générer la voix|Réessayer/ }).click();
  await panel.getByRole('button', { name: 'Utiliser cette voix' }).waitFor();
  const call = state.aiCalls.at(-1);
  ok(
    call.task === 'voice' &&
      call.input.voice === 'voixFrM0000001' &&
      call.input.speed === 'normal' &&
      call.input.text === 'Bienvenue chez votre entreprise. Ouvrez la fiche du jeune.',
    'Demande : texte avec les valeurs par défaut et voix choisie',
  );
  ok(
    // L62 §6 : une voix est en place : la voix générée arrive dans la carte « À écouter »
    (await panel.locator('.vo-fresh .vo-fresh__tag').innerText()) === 'À écouter' &&
      (await panel.getByRole('button', { name: 'Écouter', exact: true }).count()) === 1 &&
      (await panel
        .getByRole('button', { name: 'Écouter', exact: true })
        .evaluate((b) => getComputedStyle(b).borderRadius)) === '50%',
    'Carte « À écouter », bouton Écouter rond (RADIUS-01)',
  );
  ok(
    /^0:04$/.test((await panel.locator('.vo-fresh .vo-time').textContent()).trim()),
    'Durée réelle, seule au repos (planche v1.1)',
  );
  ok((await panel.locator('audio[controls]').count()) === 0, 'Pas de lecteur natif');
  const two = [
    await panel.locator('.vo-fresh .vo-fresh__redo').getAttribute('aria-label'),
    ...(await panel.locator('.vo-fresh .vo-fresh__main button').allTextContents()),
  ];
  ok(
    two.join('|') === 'Régénérer|Garder l’actuelle|Utiliser cette voix',
    'Carte «\u202fNouvelle voix\u202f» : «\u202fRégénérer\u202f», «\u202fGarder l’actuelle\u202f» et «\u202fUtiliser cette voix\u202f» dans la carte',
  );
  ok(/b1\.webm$/.test(s1().voice_path), 'Rien n’est appliqué avant «\u202fUtiliser cette voix\u202f»');
  await shot('l30-10-voix-apercu');
  // Accessibilité et espacements du panneau «\u202fGénérer\u202f» (aperçu affiché)
  const axe = await new AxeBuilder({ page })
    .include('.voice-sec')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  ok(
    axe.violations.length === 0,
    `Panneau «\u202fGénérer\u202f» : aucune violation axe (${axe.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ') + ' ' + n.failureSummary).join('; ')}`).join(', ')})`,
  );
  const tight = await page.evaluate(() => {
    const out = [];
    for (const box of document.querySelectorAll('#vo-panel, #vo-panel .vo-two, #vo-panel .vo-voice')) {
      const kids = [...box.children].filter((c) => c.getClientRects().length && !c.matches('.sr-only'));
      for (let i = 1; i < kids.length; i++) {
        const a = kids[i - 1].getBoundingClientRect();
        const b = kids[i].getBoundingClientRect();
        const gap = Math.max(b.top - a.bottom, b.left - a.right);
        if (gap < 8) out.push(`${kids[i].className} ${Math.round(gap)}`);
      }
    }
    if (document.documentElement.scrollWidth > innerWidth) out.push('défilement horizontal');
    return out;
  });
  ok(
    tight.length === 0,
    `Panneau «\u202fGénérer\u202f» : 8 px au moins entre les blocs (${tight.join(' ; ')})`,
  );
  // L62 §6 : plus de fenêtre de confirmation : le toast « Voix remplacée… » porte « Annuler »
  await panel.getByRole('button', { name: 'Utiliser cette voix' }).click();
  ok(
    (await page.getByRole('dialog', { name: /Remplacer votre enregistrement/ }).count()) === 0,
    'Pas de fenêtre de confirmation : « Annuler » dans le toast suffit',
  );
  ok(await until(() => /a1\.mp3$/.test(s1().voice_path || '')), 'Voix de synthèse appliquée');
  ok(
    s1().voice_duration_ms === 4200 &&
      s1().voice_transcript === 'Bienvenue chez {{company}}. Ouvrez la fiche du jeune.' &&
      s1().options?.aiVoice === true,
    // Recette l62-source-3 : la transcription garde les variables (sous-titres du visiteur)
    'Transcription = texte lu, avec ses variables, repère IA',
  );
  // L62 §1 : hors de l'onglet IA, le « Texte lu » de la voix générée garde ses variables en pastille
  await sec.getByRole('tab', { name: /^Micro/ }).click();
  const readText = sec.getByLabel(/^Texte lu/);
  ok(
    (await readText.locator('.var-chip:not(.var-chip--gone)').count()) === 1 &&
      !/\{\{/.test(await readText.innerText()),
    'Texte lu (onglet Micro) : variable en pastille, jamais « {{…}} » brut',
  );
  await sec.getByRole('tab', { name: /^IA/ }).click();
  const demo = () => state.tables.demos.find((d) => d.id === DEMO);
  ok(await until(() => demo().settings?.aiVoice === 'voixFrM0000001'), 'Voix mémorisée pour la démo');
  await page.locator('.toast', { hasText: 'Voix remplacée par la voix générée' }).waitFor();
  ok(
    (await page.locator('.rail-li .rail-ai[aria-label="Voix off générée par l’IA"]').count()) === 1,
    'Liste des étapes : icône voix avec repère «\u202fIA\u202f»',
  );
  await shot('l30-10-voix-appliquee', true);
  await page.locator('.toast').getByRole('button', { name: 'Annuler' }).click();
  ok(
    await until(() => /b1\.webm$/.test(s1().voice_path || '') && !s1().options?.aiVoice),
    '«\u202fAnnuler\u202f» rétablit l’enregistrement (chemin et options, sans repère IA)',
  );

  // ===== L62 §6 (commit 3) : transcription → voix en un clic =====
  const fromText = sec.getByRole('button', { name: 'Générer une voix à partir de la transcription' });
  await fromText.waitFor();
  const ftHelp = await fromText.evaluate(
    (b) => document.getElementById(b.getAttribute('aria-describedby'))?.textContent,
  );
  ok(
    ftHelp ===
      'Avec Antoine. Votre enregistrement reste en place jusqu’à ce que vous choisissiez la nouvelle voix.' &&
      (await fromText.evaluate((b) => b.getBoundingClientRect().height)) === 32,
    `Sous la transcription : « Générer une voix à partir de la transcription » (recette UX, 32 px, actions du panneau en v1.1), aide « ${ftHelp} »`,
  );
  // Ailleurs que dans « Générée » : un clic suffit
  await sec.getByRole('tab', { name: /^Micro/ }).click();
  const nVoice = state.aiCalls.filter((c) => c.task === 'voice').length;
  await fromText.click();
  await panel.locator('.vo-fresh').waitFor();
  const quick = state.aiCalls.filter((c) => c.task === 'voice').at(-1);
  ok(
    state.aiCalls.filter((c) => c.task === 'voice').length > nVoice &&
      quick.input.text === 'Bienvenue chez votre entreprise. Ouvrez la fiche du jeune.' &&
      quick.input.voice === 'voixFrM0000001',
    'Un clic envoie la tâche « voice » avec le texte de la transcription et la voix retenue pour la démo',
  );
  ok(
    (await sec.getByRole('tab', { name: /^IA/ }).getAttribute('aria-selected')) === 'true' &&
      /Nouvelle voix/.test(await panel.locator('.vo-fresh').innerText()) &&
      (await panel.locator('.vo-fresh .vo-card__txt .muted').innerText()).trim() === '· Antoine' &&
      /b1\.webm$/.test(s1().voice_path),
    'Résultat dans la carte « Nouvelle voix » (onglet Générée), enregistrement toujours en place',
  );
  ok(
    /^Texte lu/.test(await panel.locator(`label[for^="vo-gt-"]`).innerText()) &&
      /repris de la transcription/.test(
        (await panel.locator('label[for^="vo-gt-"] .insp-help').getAttribute('data-tip')) ?? '',
      ),
    'Onglet IA : « Texte lu », « repris de la transcription » dans son aide « ? »',
  );
  await shot('l62-source-3-depuis-texte');
  await panel.locator('.vo-fresh').getByRole('button', { name: 'Garder l’actuelle' }).click();
  ok(
    (await panel.getByText('La voix en place n’est pas touchée tant que vous n’avez pas choisi.').count()) ===
      1,
    'Onglet Générée : « La voix en place n’est pas touchée tant que vous n’avez pas choisi. »',
  );
  // Recette l62-source-3 : voix générée en place, onglet Générée : un seul « Texte lu » (la transcription,
  // variables gardées), la liste Voix, un seul bouton « Régénérer la voix »
  const recorded = JSON.parse(
    JSON.stringify({
      voice_path: s1().voice_path,
      voice_duration_ms: s1().voice_duration_ms,
      voice_transcript: s1().voice_transcript,
      options: s1().options ?? {},
    }),
  );
  await fromText.click();
  await panel.locator('.vo-fresh').getByRole('button', { name: 'Utiliser cette voix' }).click();
  ok(
    await until(
      () =>
        /a1\.mp3$/.test(s1().voice_path || '') &&
        s1().voice_transcript === 'Bienvenue chez {{company}}. Ouvrez la fiche du jeune.',
    ),
    'Voix générée depuis la transcription en place, transcription gardée avec {{company}}',
  );
  await shot('l62-source-3-generee-en-place');
  const readFields = sec.getByLabel(/^Texte lu/);
  const genButtons = sec.getByRole('button', { name: /Générer la voix|Régénérer/ });
  const regen = sec.getByRole('button', { name: 'Régénérer la voix' });
  ok(
    (await readFields.count()) === 1 &&
      (await sec.locator('textarea').count()) === 0 &&
      /Sert aussi de transcription/.test(
        (await sec.locator('label[for^="vo-gt-"] .insp-help').getAttribute('data-tip')) ?? '',
      ) &&
      (await readFields.locator('.var-chip:not(.var-chip--gone)').count()) === 1,
    'Voix générée en place, onglet Générée : un seul champ « Texte lu (sert aussi de transcription) », avec {{company}}',
  );
  ok(
    (await genButtons.count()) === 1 &&
      (await regen.count()) === 1 &&
      (await regen.evaluate((b) => b.matches('.btn-secondary') && !!b.querySelector('svg'))) &&
      (await regen.getAttribute('data-tip')) === 'À faire après une modification du texte ou de la voix.' &&
      (await regen.evaluate((b) => b.classList.contains('insp-act'))),
    'Un seul bouton de génération : « Régénérer la voix » (secondaire, icône), aide « À faire après une modification du texte ou de la voix. »',
  );
  // Le champ unique est la transcription de l'étape
  await readFields.fill('Bienvenue chez {{company}}. Ouvrez la fiche.');
  ok(
    await until(() => s1().voice_transcript === 'Bienvenue chez {{company}}. Ouvrez la fiche.'),
    'Modifier le texte lu modifie la transcription de l’étape',
  );
  await regen.click();
  const card = panel.locator('.vo-fresh');
  await card.waitFor();
  const regenCall = state.aiCalls.filter((c) => c.task === 'voice').at(-1);
  ok(
    regenCall.input.text === 'Bienvenue chez votre entreprise. Ouvrez la fiche.' &&
      /a1\.mp3$/.test(s1().voice_path || ''),
    'Régénérer : texte lu avec les valeurs par défaut, résultat dans la carte « Nouvelle voix », voix en place intacte',
  );
  // Planche v1.1 : Régénérer en bouton icône de 28 px dans l'en-tête, à droite ; « Garder l’actuelle » et
  // « Utiliser cette voix » côte à côte, à parts égales
  const lay = await card.evaluate((c) => {
    const r = (el) => el.getBoundingClientRect();
    const box = r(c);
    const redo = r(c.querySelector('.vo-fresh__redo'));
    const [keep, use] = [...c.querySelectorAll('.vo-fresh__main .btn')].map(r);
    const line = c.querySelector('.vo-fresh__head .muted');
    return {
      redoAbove:
        redo.bottom <= keep.top && redo.left - box.left > box.width / 2 && Math.round(redo.width) === 28,
      sameRow:
        Math.abs(keep.top - use.top) < 1 && keep.right <= use.left && Math.abs(keep.width - use.width) < 1,
      right: Math.round(box.right - use.right),
      // une seule ligne : tous les fragments du texte sur la même ligne (« · » et le nom en font deux)
      oneLine:
        new Set([...line.getClientRects()].map((q) => Math.round(q.top))).size === 1 && r(line).height < 24,
      width: Math.round(box.width),
    };
  });
  ok(
    lay.redoAbove && lay.sameRow && lay.right >= 8 && lay.oneLine,
    `Carte « Nouvelle voix » : Régénérer (28 px) dans l’en-tête, « Garder l’actuelle » et « Utiliser cette voix » à parts égales, « Nouvelle voix · … » sur une ligne (${JSON.stringify(lay)})`,
  );
  await shot('l62-source-3-regenerer');
  await card.getByRole('button', { name: 'Garder l’actuelle' }).click();
  // Retour à l'enregistrement pour la suite (page neuve)
  Object.assign(s1(), recorded);
  await open(state);

  // ===== L30-11 : transcription de la voix enregistrée =====
  await sec.getByRole('button', { name: 'Transcrire la voix' }).click();
  await ask.waitFor();
  ok(
    /La piste audio de cette étape \(9\ss\) sera envoyée à ElevenLabs/.test(await ask.textContent()),
    'Modale avant l’envoi, avec la durée',
  );
  ok(
    !(await ask.getByRole('checkbox', { name: 'Ne plus demander pour cette démo' }).isChecked()),
    'Case non cochée',
  );
  await shot('l30-11-envoi-audio');
  const n0 = state.aiCalls.length;
  await ask.getByRole('button', { name: 'Annuler' }).click();
  ok(state.aiCalls.length === n0, '«\u202fAnnuler\u202f» : rien n’est envoyé');
  await sec.getByRole('button', { name: 'Transcrire la voix' }).click();
  await ask.getByRole('button', { name: 'Envoyer' }).click();
  const tr = sec.getByRole('group', { name: 'Proposition' });
  await tr.waitFor();
  ok(
    state.aiCalls.at(-1).task === 'captions' && state.aiCalls.at(-1).input.source === 'voice',
    'Demande : voix off de l’étape',
  );
  ok(/Langue détectée\s: Français/.test(await tr.textContent()), 'Langue détectée');
  await shot('l30-11-transcription-voix');
  await tr.getByRole('button', { name: 'Appliquer' }).click();
  ok(
    await until(() => s1().voice_transcript === 'Ouvrez la fiche du jeune. Renseignez la date d’entrée.'),
    'Transcription remplacée par le texte entendu',
  );

  // ===== L30-11 : sous-titres d'une vidéo =====
  await railTo('Saisie de la fiche');
  // L48-E : les sous-titres de la vidéo sont dans l'outil «\u202fÉtape\u202f»
  await openTool(page, 'step');
  await page.getByRole('button', { name: 'Transcription automatique' }).click();
  await ask.waitFor();
  ok(/\(12\ss\)/.test(await ask.textContent()), 'Modale : durée de la vidéo');
  await ask.getByRole('button', { name: 'Envoyer' }).click();
  await dlg.waitFor();
  ok(
    state.aiCalls.at(-1).input.stepId === 'vid-1' && state.aiCalls.at(-1).input.source === 'video',
    'Demande : étape vidéo',
  );
  ok(
    (await dlg.getByText('Généré par IA, à vérifier').count()) === 1,
    'Mention IA dans l’éditeur de sous-titres',
  );
  ok((await dlg.getByText('Langue détectée : Français').count()) === 1, 'Langue détectée');
  const texts = await dlg.locator('input[aria-label*="Texte"]').evaluateAll((e) => e.map((x) => x.value));
  ok(texts.includes('Ouvrez la fiche du jeune.'), 'Sous-titres proposés modifiables');
  ok((await dlg.getByRole('button', { name: 'Ignorer' }).count()) === 1, 'Appliquer ou Ignorer');
  await shot('l30-11-sous-titres-apercu');
  await dlg.getByRole('button', { name: 'Appliquer' }).click();
  const vid = () => state.tables.steps.find((s) => s.id === 'vid-1').video;
  ok(
    await until(() => vid().captions.length === 2 && vid().captionsDefault === true),
    'Sous-titres appliqués',
  );
  await page.getByText('Sous-titres appliqués.').waitFor();
  // Deuxième demande : «\u202fNe plus demander\u202f», puis remplacement confirmé
  await page.getByRole('button', { name: 'Transcription automatique' }).click();
  await ask.getByRole('checkbox', { name: 'Ne plus demander pour cette démo' }).check();
  await ask.getByRole('button', { name: 'Envoyer' }).click();
  await dlg.waitFor();
  await dlg.locator('input[aria-label*="Texte"]').first().fill('Ouvrez la fiche.');
  await dlg.getByRole('button', { name: 'Appliquer' }).click();
  const rep = page.getByRole('dialog', { name: 'Remplacer les sous-titres existants ?' });
  await rep.waitFor();
  ok(/Les 2 sous-titres actuels/.test(await rep.textContent()), 'Confirmation : sous-titres existants');
  await shot('l30-11-remplacer');
  await rep.getByRole('button', { name: 'Remplacer' }).click();
  ok(await until(() => vid().captions[0]?.text === 'Ouvrez la fiche.'), 'Sous-titres relus appliqués');
  await page.locator('.toast').getByRole('button', { name: 'Annuler' }).click();
  ok(
    await until(() => vid().captions[0]?.text === 'Ouvrez la fiche du jeune.'),
    '«\u202fAnnuler\u202f» rétablit les sous-titres',
  );
  const n1 = state.aiCalls.length;
  await page.getByRole('button', { name: 'Transcription automatique' }).click();
  await dlg.waitFor();
  ok(
    state.aiCalls.length === n1 + 1 && (await ask.count()) === 0,
    '«\u202fNe plus demander\u202f» : envoi direct',
  );
  await dlg.getByRole('button', { name: 'Ignorer' }).click();
  // Vidéo de plus de 2 min
  await railTo('Visite complète');
  const n2 = state.aiCalls.length;
  await page.getByRole('button', { name: 'Transcription automatique' }).click();
  await page
    .getByText(
      'Vidéo trop longue pour une transcription automatique (2 min au plus). Importez un fichier .vtt.',
    )
    .waitFor();
  ok(state.aiCalls.length === n2, 'Plus de 2 min : rien n’est envoyé');
  await shot('l30-11-trop-longue');

  // ===== L30-13 : quotas et fonction désactivée =====
  state = prepare({ ttsUsed: 298 });
  // Liste du compte illisible (droit manquant) : repli silencieux sur les voix proposées
  state.aiVoiceList = [];
  await open(state);
  await toGenerate();
  ok(
    await until(async () => {
      const v = await voices();
      await page.keyboard.press('Escape');
      return v.names.length === 6 && /^Claire/.test(v.names[0]);
    }),
    'Liste des voix du compte illisible : repli sur les voix proposées, sans blocage',
  );
  await panel.getByText(/Il reste 2\ss ce mois-ci, la demande en demande environ \d+\ss\./).waitFor();
  ok(
    await panel.getByRole('button', { name: 'Générer la voix' }).isDisabled(),
    'Demande trop longue : bouton désactivé',
  );
  await shot('l30-13-reste-quota');

  // Décision UX du 02/12 (L48-B §5) : quota du mois épuisé, les entrées restent actives et ouvrent
  // « Limite atteinte » (chiffres lus dans l'état, remise à zéro le 1er du mois suivant)
  const next = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1);
  const nextIso = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`;
  const nextMonth = new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(next);
  state = prepare({ ttsUsed: 300, sttUsed: 300, renewsOn: nextIso });
  await open(state);
  await toGenerate();
  const limit = page.getByRole('dialog', { name: 'Limite atteinte' });
  const limitText = async () => (await limit.innerText()).replace(/\s+/g, ' ');
  const gen = panel.getByRole('button', { name: 'Générer la voix' });
  ok(
    !(await gen.isDisabled()) && (await panel.locator('.vo-alert').count()) === 0,
    'Quota de voix atteint : « Générer la voix » reste actif, sans message dans le panneau',
  );
  await gen.click();
  await limit.waitFor();
  const vText = await limitText();
  ok(
    new RegExp(`Génération de voix bloquée jusqu’au 1er ${nextMonth} ${next.getFullYear()}\\.`).test(vText) &&
      /Voix de synthèse : 5 sur 5 min/.test(vText) &&
      new RegExp(`Disponible à nouveau le 1er ${nextMonth}\\.`).test(vText),
    `Quota de voix : « Limite atteinte », chiffres et 1er ${nextMonth} (${vText})`,
  );
  {
    // MODAL-01 : une seule taille de bouton dans le pied, 40 px, même ouverte depuis un panneau
    const hs = await limit
      // offsetHeight : hauteur de mise en page, sans le léger zoom de l'animation d'ouverture
      .locator('a.fd-btn, button.fd-btn')
      .evaluateAll((els) =>
        els.filter((e) => e.closest('footer, .fd-modal__foot')).map((e) => e.offsetHeight),
      );
    ok(
      hs.length >= 1 && hs.every((h) => h === 40),
      `Quota de voix : boutons du pied de 40 px (${hs.join(', ')})`,
    );
  }
  await shot('l30-13-quota-voix');
  await limit.getByRole('button', { name: 'Fermer' }).click();
  await limit.waitFor({ state: 'detached' });
  await panel
    .getByRole('group', { name: 'Synthèse' })
    .getByRole('button', { name: /^Écouter un aperçu/ })
    .click();
  await limit.waitFor();
  ok(
    /Voix de synthèse : 5 sur 5 min/.test(await limitText()),
    'Quota de voix : l’aperçu ouvre aussi « Limite atteinte »',
  );
  await limit.getByRole('button', { name: 'Fermer' }).click();
  await limit.waitFor({ state: 'detached' });
  ok(!(state.aiCalls || []).some((c) => c.task === 'voice'), 'Quota atteint : rien n’est envoyé');
  await sec.getByRole('button', { name: 'Transcrire la voix' }).click();
  await limit.waitFor();
  ok(
    /Sous-titres automatiques bloqués jusqu’à la remise à zéro\./.test(await limitText()) &&
      /Sous-titres : 5 sur 5 min/.test(await limitText()),
    'Quota de sous-titres : « Limite atteinte » avec ses chiffres',
  );
  await limit.getByRole('button', { name: 'Fermer' }).click();
  await limit.waitFor({ state: 'detached' });

  state = prepare({ features: { ...FEATURES, voice: false, captions: false } });
  holdStatus();
  await open(state);
  // L30 §0 7 bis : rien n'est grisé avant l'arrivée du statut de l'IA ; l'état désactivé est lu une fois le
  // statut arrivé (échec s'il ne vient jamais)
  const disabledOnceKnown = (loc) =>
    loc
      .and(page.locator('[aria-disabled="true"]'))
      .waitFor({ timeout: 5000 })
      .then(
        () => true,
        () => false,
      );
  const entry = sec.getByRole('tab', { name: /^IA/ });
  ok(
    (await entry.getAttribute('aria-disabled')) === null,
    'Statut pas encore arrivé\u00a0: onglet «\u202fGénérer\u202f» normal (7 bis)',
  );
  hold.on = false;
  hold.release();
  ok(await disabledOnceKnown(entry), 'Voix désactivée\u00a0: onglet «\u202fGénérer\u202f» grisé');
  ok(
    (await sec.locator('#vo-gen-off').textContent()) === 'Générer\u00a0: désactivé par l’espace.',
    'Raison affichée sous les onglets',
  );
  await shot('l30-13-desactive');
  await railTo('Saisie de la fiche');
  holdStatus();
  await openTool(page, 'step');
  const captions = page.getByRole('button', { name: 'Transcription automatique' });
  ok(
    (await captions.getAttribute('aria-disabled')) === null,
    'Statut pas encore arrivé : entrée des sous-titres normale (7 bis)',
  );
  hold.on = false;
  hold.release();
  ok(
    await disabledOnceKnown(page.getByRole('button', { name: 'Transcription automatique' })),
    'Sous-titres désactivés : entrée estompée',
  );

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
