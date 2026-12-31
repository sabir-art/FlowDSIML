/**
 * AGENT-01 A3d (docs/tech/assistant-agent.md §1.5, §1.6) : quiz, voix off et design de la démo par l'agent, mode
 * « Appliquer ».
 *  - thème (couleur principale, arrondi) et voix off (lecteur Orbe) : seules les clés demandées changent ;
 *  - script de la voix off d'une étape ; question ajoutée au quiz, puis son énoncé modifié ;
 *  - projecteur de la démo (outils « plus tard », groupe 2) : halo et assombrissement, en px et en % ;
 *  - variable de l'espace mise dans un titre (groupe 1) : puce dans la carte, jamais {{…}} ; variable créée ;
 *  - aperçu en mots (« Bulle → Orbe », « 20 px → 8 px ») ; « Tout annuler » remet tout comme avant (question retirée).
 * Faux Supabase et fausse tâche agent (SSE scripté). Usage : [THEME=dark] [SHOTS_DIR=…] node …
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const plain = (x) => String(x ?? '').replace(/[\u00a0\u202f]/g, ' ');
const { sleep } = require('./_calme.cjs');
const usage = { input: 10, output: 5 };
// `confirm` : jeton d'une action passée en C par le serveur (§1 quater : variable utilisée ailleurs)
const toolTurn = (body, u, confirm) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r4', mode: body.mode, level: 'balanced' }]]),
  ['card', { cardId: u.id, tool: u.name }],
  ['tool_input', { cardId: u.id, input: u.input, ...(confirm ? { confirm } : {}) }],
  ['done', { stopReason: 'tool_use', usage, content: [{ type: 'tool_use', ...u }], run: 'jeton-fictif-e2e' }],
];
const endTurn = (text) => [
  ['delta', { text }],
  ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text }] }],
];

function script(body, _n, state) {
  const last = body.messages[body.messages.length - 1];
  if (last.content.some((b) => b.type === 'tool_result')) return endTurn('C’est fait.');
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  // A3d, set_theme étendu (§3.4) : contraste corrigé, puis police, boutons, fond, cadre et logo
  // A3d, set_player_settings (§3.5) : lecture automatique et checklist (plus de langue depuis r105, D23)
  if (/lecture automatique/i.test(text))
    return toolTurn(body, {
      id: 'tu_ps',
      name: 'set_player_settings',
      input: {
        autoplay: true,
        autoplaySeconds: 5,
        checklist: true,
        checklistPosition: 'left',
      },
    });
  // Outils « plus tard », groupe 1 : variable modifiée (M si elle ne sert que dans cette démo, sinon refus)
  if (/renomme la variable/i.test(text))
    return toolTurn(body, {
      id: 'tu_setvar',
      name: 'set_variable',
      input: { key: 'product', label: 'Outil' },
    });
  if (/valeur par défaut de l’entreprise/i.test(text))
    return toolTurn(
      body,
      { id: 'tu_setco', name: 'set_variable', input: { key: 'company', value: 'votre structure' } },
      'jeton-c-setco',
    );
  // Outils « plus tard », groupe 1 : variable créée dans l'espace
  if (/crée une variable/i.test(text))
    return toolTurn(body, {
      id: 'tu_newvar',
      name: 'add_variable',
      input: { key: 'product', label: 'Produit', value: 'notre outil' },
    });
  // Outils « plus tard », groupe 1 : variable de l'espace mise à la place d'un passage d'un titre
  if (/variable/i.test(text))
    return toolTurn(body, {
      id: 'tu_var',
      name: 'apply_variable',
      input: { key: 'company', item: 's:s1:title', find: 'Écran' },
    });
  // Outils « plus tard », groupe 2 : projecteur de la démo (halo et assombrissement)
  if (/projecteur/i.test(text))
    return toolTurn(body, { id: 'tu_sp', name: 'set_spotlight', input: { size: 300, dim: 70 } });
  if (/contraste/i.test(text))
    return toolTurn(body, { id: 'tu_c', name: 'set_theme', input: { primary: '#F5A3C7' } });
  if (/police importée/i.test(text))
    return toolTurn(body, { id: 'tu_f', name: 'set_theme', input: { fontMedia: 'media-font' } });
  if (/police/i.test(text))
    return toolTurn(body, {
      id: 'tu_p',
      name: 'set_theme',
      input: {
        font: 'Georgia',
        buttonRadius: 8,
        gradient: true,
        frame: { style: 'dark', address: 'app.exemple.fr' },
        logo: 'media-logo',
      },
    });
  if (/thème/i.test(text))
    return toolTurn(body, { id: 'tu_t', name: 'set_theme', input: { primary: '#1F6FEB', radius: 8 } });
  if (/orbe/i.test(text))
    return toolTurn(body, { id: 'tu_v', name: 'set_voice_settings', input: { player: 'orb' } });
  if (/script/i.test(text))
    return toolTurn(body, {
      id: 'tu_s',
      name: 'set_voice_script',
      input: { step: 1, script: 'Bienvenue dans la démo.' },
    });
  if (/ajoute une question/i.test(text))
    return toolTurn(body, {
      id: 'tu_q',
      name: 'add_questions',
      input: { questions: [{ text: 'Où publier ?', answers: ['Partager', 'Réglages'], correct: 0 }] },
    });
  if (/reformule/i.test(text)) {
    const q = (state.tables.quiz_questions || [])[0];
    return toolTurn(body, {
      id: 'tu_r',
      name: 'set_question',
      input: { question: q ? q.id : 'inconnue', text: 'Depuis quel bouton publier ?' },
    });
  }
  return endTurn('Je ne sais pas.');
}

const stateOf = () => {
  const s = seed();
  s.ai = {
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
  s.agentScript = script;
  // {{company}} sert aussi dans l'autre démo de l'espace (« Onboarding ») : la modifier d'ici ouvre une fenêtre C
  s.tables.steps.push({
    ...s.tables.steps.find((x) => x.id === 's1'),
    id: 's-onb-var',
    demo_id: '0b5c1f0e-0000-4000-8000-000000000002',
    title: 'Bienvenue chez {{company}}',
    body: '',
  });
  // Image déjà dans la médiathèque de l'espace, choisie comme logo par l'assistant
  const ws = s.tables.demos.find((d) => d.id === DEMO).workspace_id;
  s.tables.media_files = [
    ...(s.tables.media_files || []),
    {
      id: 'media-logo',
      workspace_id: ws,
      kind: 'image',
      name: 'logo-acme.png',
      path: `${ws}/logo-acme.png`,
      mime: 'image/png',
      width: 200,
      height: 80,
      size_bytes: 1200,
      created_at: '2026-12-03T10:00:00Z',
    },
    // Police déjà importée (A3d : set_theme, fontMedia)
    {
      id: 'media-font',
      workspace_id: ws,
      kind: 'font',
      name: 'Marque.woff2',
      path: `${ws}/marque.woff2`,
      mime: 'font/woff2',
      width: null,
      height: null,
      size_bytes: 2400,
      created_at: '2026-12-04T10:00:00Z',
    },
  ];
  return s;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const state = stateOf();
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  await panel.getByRole('button', { name: 'Mode : Me demander avant chaque modification' }).click();
  await page.getByRole('menuitemradio', { name: /Appliquer et me laisser annuler/ }).click();
  const field = panel.getByLabel('Message à l’assistant');
  let replies = 0;
  const ask = async (text) => {
    await field.fill(text);
    await field.press('Enter');
    replies++;
    await panel
      .locator('.ai-mention')
      .nth(replies - 1)
      .waitFor();
    await sleep(300);
  };
  const demo = () => state.tables.demos.find((d) => d.id === DEMO);
  const s1 = () => state.tables.steps.find((s) => s.id === 's1');
  const before = { settings: JSON.stringify(demo().settings), transcript: s1().voice_transcript ?? null };
  const details = async () => {
    const card = panel.locator('.ai-ag-act').last();
    await card.getByRole('button', { name: 'Détails' }).click();
    return (await card.locator('.ai-ag-act__detail').allInnerTexts()).join(' | ').replace(/\s+/g, ' ');
  };

  await ask('Change le thème : bleu et bulles moins arrondies');
  const theme = demo().settings.theme || {};
  const themeText = await details();
  ok(
    theme.primary === '#1F6FEB' && theme.radius === 8 && demo().settings.locale === before.settings.locale,
    `thème : couleur et arrondi changés, le reste des réglages gardé (${JSON.stringify(theme)})`,
  );
  ok(
    themeText.includes('#A3195B') &&
      themeText.includes('#1F6FEB') &&
      themeText.includes('20 px') &&
      themeText.includes('8 px') &&
      (await panel.locator('.ai-ag-act').last().locator('.ai-ag-chip').count()) === 2 &&
      (await panel.locator('.ai-ag-act').last().locator('.ai-ag-bub').count()) === 2,
    `aperçu du thème : pastilles de couleur et mini-bulles d’arrondi (« ${themeText} »)`,
  );

  // Contraste (§3.4) : la couleur demandée échoue avec le texte des boutons ; la plus proche qui passe est appliquée
  await ask('Mets une couleur principale rose pâle, attention au contraste');
  const pink = (demo().settings.theme || {}).primary;
  const pinkText = plain(await details());
  const lum = (h) =>
    [1, 3, 5]
      .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
  ok(
    /^#[0-9A-F]{6}$/.test(pink || '') && pink !== '#F5A3C7' && 1.05 / (lum(pink) + 0.05) >= 4.5,
    `contraste : couleur corrigée appliquée (${pink})`,
  );
  ok(
    new RegExp(
      `Couleur demandée #F5A3C7 : contraste 1,9:1 avec le texte des boutons\\. Appliquée : ${pink} \\(\\d,\\d:1\\)\\.`,
    ).test(pinkText),
    `contraste : la carte le dit dans « Détails » (« ${pinkText} »)`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-theme-contraste${sfx}.png` });

  await ask('Change la police en Georgia, boutons à 8 px, fond dégradé, cadre sombre et le logo Acme');
  const th = demo().settings.theme || {};
  const thText = plain(await details());
  ok(
    th.fontFamily === "Georgia, 'Times New Roman', serif" &&
      th.buttonRadius === 8 &&
      th.backgroundGradient === true &&
      th.frame?.style === 'dark' &&
      th.frame?.address === 'app.exemple.fr' &&
      /logo-acme\.png$/.test(th.logoUrl || ''),
    `police, boutons, fond, cadre et logo appliqués (${JSON.stringify(th).slice(0, 200)})`,
  );
  ok(
    [
      'Police',
      'Georgia',
      'Boutons',
      'Pilule',
      '8 px',
      'uni',
      'dégradé',
      'Cadre',
      'Sombre',
      'app.exemple.fr',
      'logo-acme.png',
    ].every((w) => thText.includes(w)),
    `carte du thème : valeurs en mots (« ${thText} »)`,
  );
  // Recette UX : valeurs en texte avant → après sur une ligne ; une valeur absente s'écrit « aucune » / « aucun »
  const thCard = panel.locator('.ai-ag-act').last();
  ok(
    (await thCard.locator('.ai-ag-act__detail br').count()) === 0 &&
      (await thCard.locator('.ai-ag-act__detail .ai-ag-sw').count()) >= 5,
    'thème : chaque valeur en texte sur une seule ligne, avec la flèche',
  );
  ok(
    /Adresse affichée : Avant : aucune → Après : app\.exemple\.fr/.test(thText) &&
      /Logo : Avant : aucun → Après : logo-acme\.png/.test(thText) &&
      !thText.includes('(vide)'),
    `thème : « aucune », « aucun » au lieu de « (vide) » (« ${thText} »)`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-theme-etendu${sfx}.png` });

  // Police déjà importée dans la médiathèque (petit lot du chef, 10/12)
  await ask('Prends la police importée de la marque');
  const fm = demo().settings.theme || {};
  const fmText = plain(await details());
  ok(
    /marque\.woff2$/.test(fm.fontUrl || '') && fm.fontFamily === "'TutoClick Media', system-ui, sans-serif",
    `police importée : même réglage que l’onglet Design (${fm.fontUrl})`,
  );
  ok(
    fmText.includes('Police') && /Georgia → Après : Marque( |$)/.test(fmText) && !fmText.includes('.woff2'),
    `police importée : « Georgia → Marque », sans extension (« ${fmText} »)`,
  );

  await ask('Active la lecture automatique à 5 s et la checklist à gauche');
  const st = demo().settings;
  const psText = plain(await details());
  ok(
    st.autoplay?.enabled === true &&
      st.autoplay?.delayMs === 5000 &&
      st.checklist?.enabled === true &&
      st.checklist?.position === 'left',
    `réglages du lecteur appliqués (${JSON.stringify({ a: st.autoplay, c: st.checklist })})`,
  );
  ok(
    [
      'Lecture automatique',
      'non',
      '5 s par étape',
      'Checklist',
      'Position de la checklist',
      'Droite',
      'Gauche',
    ].every((w) => psText.includes(w)) &&
      !psText.includes('Langue') &&
      plain(await panel.locator('.ai-ag-act').last().innerText()).includes('Lecteur de la démo'),
    `carte des réglages du lecteur : une ligne par réglage, en mots, sans langue (« ${psText} »)`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-lecteur${sfx}.png` });

  // Outils « plus tard », groupe 2 : une taille de halo seule allume le projecteur ; le reste des réglages est gardé
  await ask('Allume le projecteur avec un halo plus large et plus sombre');
  const sp = demo().settings.spotlight || {};
  const spText = plain(await details());
  ok(
    sp.enabled === true && sp.size === 300 && sp.dim === 70 && demo().settings.checklist?.position === 'left',
    `projecteur allumé, halo 300 px, assombri à 70 % (${JSON.stringify(sp)})`,
  );
  ok(
    [
      'Projecteur',
      'Éteint',
      'Allumé',
      'Taille du halo',
      '220 px',
      '300 px',
      'Assombrissement',
      '55 %',
      '70 %',
    ].every((w) => spText.includes(w)) &&
      plain(await panel.locator('.ai-ag-act').last().innerText()).includes('Projecteur de la démo'),
    `carte du projecteur : une ligne par réglage, en px et en % (« ${spText} »)`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-projecteur${sfx}.png` });

  // Outils « plus tard », groupe 1 : la variable s'affiche en puce dans la carte, jamais en {{…}}
  await ask('Mets la variable entreprise dans le titre de l’étape 1');
  const varCard = panel.locator('.ai-ag-act').last();
  const varText = plain(await details());
  ok(s1().title === '{{company}} 1', `variable mise dans le titre de l’étape 1 (« ${s1().title} »)`);
  ok(
    varText.includes('Après : Entreprise 1') &&
      !varText.includes('{{') &&
      plain(await varCard.locator('.ai-ag-act__lab').innerText()).includes('Variable appliquée'),
    `carte : puce au libellé de la variable de l’espace, sans {{…}} (« ${varText} »)`,
  );
  // Recette UX d17c1528 (P2) : la liste des étapes et le fil n'affichent jamais « {{company}} »
  const railName = plain(await page.locator('.rail-name').first().innerText());
  const crumb = plain(await page.locator('body').innerText());
  ok(
    !railName.includes('{{') && !crumb.includes('{{company}}'),
    `liste des étapes et fil : variable remplacée (« ${railName} »)`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-variable${sfx}.png` });

  await ask('Crée une variable Produit, par défaut « notre outil »');
  const newVar = (state.tables.variables || []).find((v) => v.key === 'product');
  const newVarCard = panel.locator('.ai-ag-act').last();
  const newVarText = plain(await details());
  ok(
    !!newVar && newVar.label === 'Produit' && newVar.default_value === 'notre outil',
    `variable créée dans l’espace (${JSON.stringify(newVar)})`,
  );
  ok(
    newVarText.includes('Nouvelle variable de l’espace : Produit (par défaut : « notre outil »)') &&
      !newVarText.includes('Avant') &&
      plain(await newVarCard.locator('.ai-ag-act__lab').innerText()).includes('Variables de l’espace'),
    `carte de création, en une phrase (« ${newVarText} »)`,
  );

  await ask('Renomme la variable Produit en Outil');
  const setVarText = plain(await details());
  ok(
    (state.tables.variables || []).find((v) => v.key === 'product')?.label === 'Outil' &&
      setVarText.includes('Libellé') &&
      setVarText.includes('Produit') &&
      setVarText.includes('Outil'),
    `variable utilisée nulle part ailleurs : renommée sans fenêtre (« ${setVarText} »)`,
  );
  // §1 quater : utilisée dans une autre démo → fenêtre « dans tout l’espace » ; Échap ne change rien
  await field.fill('Change la valeur par défaut de l’entreprise en « votre structure »');
  await field.press('Enter');
  const coDlg = page.getByRole('dialog', {
    name: /^Modifier la variable « Entreprise » dans tout l’espace\s?\?$/,
  });
  await coDlg.waitFor();
  const coBody = plain(await coDlg.innerText());
  await page.keyboard.press('Escape');
  replies++;
  await panel
    .locator('.ai-mention')
    .nth(replies - 1)
    .waitFor();
  await sleep(300);
  const coText = plain(await panel.locator('.ai-ag-act').last().innerText());
  ok(
    (state.tables.variables || []).find((v) => v.key === 'company')?.default_value === 'votre entreprise' &&
      coBody.includes('Elle est aussi utilisée dans 1 autre démo : Onboarding') &&
      coBody.includes('Valeur par défaut : votre entreprise → votre structure') &&
      /Annulée par vous/.test(coText),
    `variable utilisée dans une autre démo : fenêtre, Échap ne change rien (« ${coBody.slice(0, 160)} »)`,
  );

  await ask('Passe le lecteur en orbe');
  const voiceText = await details();
  ok(
    (demo().settings.voice || {}).player === 'orb' &&
      voiceText.includes('Bulle') &&
      voiceText.includes('Bouton flottant'),
    `voix off : lecteur « Bouton flottant » (« ${voiceText} »)`,
  );
  // Recette UX : Détails ouverts (thème et voix)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-reglages-details${sfx}.png` });

  await ask('Écris le script de l’étape 1');
  ok(s1().voice_transcript === 'Bienvenue dans la démo.', 'script de la voix off de l’étape 1 écrit');

  await ask('Ajoute une question sur la publication');
  const q = (state.tables.quiz_questions || []).find((x) => x.demo_id === DEMO);
  ok(
    !!q &&
      q.prompt === 'Où publier ?' &&
      q.type === 'single' &&
      q.answers.length === 2 &&
      q.answers[0].correct === true,
    `question ajoutée au quiz (choix unique, bonne réponse marquée) : ${q && q.prompt}`,
  );
  const qLab = (await panel.locator('.ai-ag-act').last().locator('.ai-ag-act__lab').innerText()).replace(
    /\s+/g,
    ' ',
  );
  const qText = await details();
  ok(
    qLab.includes('Quiz · Question 1') && qLab.includes('Question ajoutée') && !qLab.includes('Questions'),
    `cible « Quiz · Question 1 » et libellé au singulier (« ${qLab} »)`,
  );
  ok(
    qText.includes('Où publier ?') &&
      qText.includes(`Bonne réponse : ${q.answers[0].label}`) &&
      !qText.includes('(vide)'),
    `bonne réponse dans l’aperçu (« ${qText} »)`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-reglages-question${sfx}.png` });
  await ask('Reformule la question');
  ok(
    (state.tables.quiz_questions || [])[0].prompt === 'Depuis quel bouton publier ?',
    'énoncé de la question modifié',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-reglages${sfx}.png` });
  // r096 : la réponse de l'assistant et la ligne « Mode » sont posées sur le fond du panneau (ni bulle, ni bande)
  const flat = await panel.evaluate((p) => {
    const bg = (el) => (el ? getComputedStyle(el).backgroundColor : 'absent');
    const reply = [...p.querySelectorAll('.ai-ag-reply')].pop();
    return {
      reply: bg(reply),
      pad: reply ? getComputedStyle(reply).paddingLeft : 'absent',
      mode: bg(p.querySelector('.ai-ag-modepill')),
    };
  });
  ok(
    flat.reply === 'rgba(0, 0, 0, 0)' && flat.pad === '0px' && flat.mode === 'rgba(0, 0, 0, 0)',
    `réponse et ligne « Mode » sans fond propre (${JSON.stringify(flat)})`,
  );
  const axe = await new AxeBuilder({ page }).include('[data-tool-panel="assistant"]').analyze();
  ok(axe.violations.length === 0, `axe, panneau (${axe.violations.map((v) => v.id).join(', ')})`);

  await page.locator('#ed-tool-menu').getByRole('button', { name: 'Tout annuler' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await dialog.getByRole('button', { name: 'Tout annuler' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-ag-st.is-cancelled').length >= 5, null, {
    timeout: 8000,
  });
  await sleep(600);
  ok(
    JSON.stringify(demo().settings) === before.settings &&
      (s1().voice_transcript ?? null) === before.transcript &&
      s1().title === 'Écran 1' &&
      !(state.tables.variables || []).some((v) => v.key === 'product') &&
      !(state.tables.quiz_questions || []).some((x) => x.demo_id === DEMO),
    'Tout annuler : réglages, script et quiz reviennent comme avant (question retirée)',
  );
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
