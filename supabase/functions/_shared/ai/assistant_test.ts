// L41 étape 4 : menu de l'assistant, Auto, repli, contrôle du modèle demandé ; actions de la Console.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import {
  AGENT_LEVELS,
  DEFAULT_RULES,
  EFFORT_OF,
  effortCap,
  effortError,
  levelsOf,
  autoPickLevel,
  fallbackOf,
  replacementOf,
  workspaceMenu,
  defaultChosen,
  autoMenuOf,
  menuOf,
  requested,
  type AssistantRow,
} from './assistant.ts';
import { consoleAction, type ConsoleDeps } from './console.ts';

const ROWS: AssistantRow[] = [
  { model: 'claude-sonnet-5-5', position: 1, proposed: true, tag: 'recommended' },
  { model: 'claude-opus-5-5', position: 2, proposed: true, tag: 'recommended' },
  { model: 'claude-haiku-5-5', position: 3, proposed: false, tag: 'none' },
];
const ALL = new Set(['anthropic', 'openai', 'elevenlabs'] as const);

Deno.test('menu : proposés, utilisables, dans l’ordre, avec leur étiquette', () => {
  assertEquals(menuOf(ROWS, ALL), [
    {
      id: 'claude-sonnet-5-5',
      label: 'Claude Sonnet',
      tag: 'recommended',
      speed: 2,
      cost: 2,
      levels: ['fast', 'balanced', 'deep'],
    },
    {
      id: 'claude-opus-5-5',
      label: 'Claude Opus',
      tag: 'recommended',
      speed: 3,
      cost: 3,
      levels: ['fast', 'balanced', 'deep'],
    },
  ]);
  // Fournisseur sans clé : rien ; modèle inconnu du catalogue : ignoré
  assertEquals(menuOf(ROWS, new Set(['elevenlabs'] as const)), []);
  assertEquals(
    menuOf([...ROWS, { model: 'claude-ancien-4', position: 0, proposed: true, tag: 'beta' }], ALL).length,
    2,
  );
});

Deno.test('Auto sans effort (assistant actuel) : règle Équilibré ; repli', () => {
  const menu = menuOf(ROWS, ALL);
  // L41 §4 (07/12) : plus de règle par situation, la règle Équilibré, quelle que soit la demande
  assertEquals(autoPickLevel(DEFAULT_RULES, menu, 'balanced'), 'claude-sonnet-5-5');
  assertEquals(
    autoPickLevel({ ...DEFAULT_RULES, balanced: 'claude-opus-5-5' }, menu, 'balanced'),
    'claude-opus-5-5',
  );
  // Règle hors du menu : le premier Recommandé (ici Sonnet) ; menu vide : aucun
  assertEquals(
    autoPickLevel({ ...DEFAULT_RULES, balanced: 'claude-haiku-5-5' }, menu, 'balanced'),
    'claude-sonnet-5-5',
  );
  assertEquals(autoPickLevel(DEFAULT_RULES, [], 'balanced'), null);
  assertEquals(fallbackOf(DEFAULT_RULES, menu, 'claude-sonnet-5-5'), 'claude-opus-5-5');
  assertEquals(fallbackOf(DEFAULT_RULES, menu, 'claude-opus-5-5'), 'claude-sonnet-5-5');
  assertEquals(fallbackOf({ ...DEFAULT_RULES, fallback: 'claude-opus-5-5' }, menu, 'claude-opus-5-5'), null);
});

Deno.test(
  'règle dont le modèle n’est plus proposé : premier Recommandé du menu, jamais un Bêta avant',
  () => {
    // Menu : Haiku (Bêta) en tête, puis Opus (Recommandé) ; Sonnet n'est plus proposé
    const menu = menuOf(
      [
        { model: 'claude-haiku-5-5', position: 1, proposed: true, tag: 'beta' },
        { model: 'claude-opus-5-5', position: 2, proposed: true, tag: 'recommended' },
        { model: 'claude-sonnet-5-5', position: 3, proposed: false, tag: 'recommended' },
      ],
      ALL,
    );
    assertEquals(replacementOf(menu), 'claude-opus-5-5');
    assertEquals(autoPickLevel(DEFAULT_RULES, menu, 'balanced'), 'claude-opus-5-5');
    // Aucun Recommandé : le premier du menu
    const plain = menu.map((m) => ({ ...m, tag: 'none' as const }));
    assertEquals(autoPickLevel(DEFAULT_RULES, plain, 'balanced'), 'claude-haiku-5-5');
    // Repli sur un modèle non proposé : le remplaçant, autre que le modèle qui vient d'échouer
    const fb = { ...DEFAULT_RULES, fallback: 'claude-sonnet-5-5' };
    assertEquals(fallbackOf(fb, menu, 'claude-haiku-5-5'), 'claude-opus-5-5');
    assertEquals(fallbackOf(fb, menu, 'claude-opus-5-5'), 'claude-haiku-5-5');
  },
);

Deno.test('modèle demandé : Auto, modèle du menu, anciens choix ; sinon refusé', () => {
  const menu = menuOf(ROWS, ALL);
  assertEquals(requested('auto', menu), { auto: true });
  assertEquals(requested('claude-opus-5-5', menu), { auto: false, model: 'claude-opus-5-5' });
  assertEquals(requested('opus', menu), { auto: false, model: 'claude-opus-5-5' });
  assertEquals(requested('claude-haiku-5-5', menu), null);
  assertEquals(requested('gpt-5', menu), null);
});

function deps(admin = true) {
  let rows = ROWS.map((r) => ({ ...r }));
  const rules = { ...DEFAULT_RULES };
  const labels: string[] = [];
  const d: ConsoleDeps = {
    role: () => Promise.resolve({ uid: 'u1', admin }),
    vault: () => Promise.resolve(null),
    rows: () => Promise.resolve([]),
    save: () => Promise.resolve({ replaced: false }),
    tested: () => Promise.resolve(),
    test: () => Promise.resolve({ ok: true, ms: 1 }),
    env: (n) => (n === 'ANTHROPIC_API_KEY' ? 'sk-fictive-assistant-01' : undefined),
    fnModels: () => Promise.resolve({}),
    setModel: () => Promise.resolve({ old: null }),
    setCut: () => Promise.resolve(),
    assistantRows: () => Promise.resolve(rows),
    autoRules: () => Promise.resolve(rules),
    setAssistant: (r, _u, label, old, next) => {
      rows = r;
      labels.push(`${label} | ${old} | ${next}`);
      return Promise.resolve();
    },
    setRule: (rule, model, _u, label, was, next) => {
      const old = rules[rule];
      rules[rule] = model;
      labels.push(`${label} | ${was} | ${next}`);
      return Promise.resolve({ old });
    },
  };
  return {
    d,
    labels,
    get rows() {
      return rows;
    },
    rules,
  };
}

Deno.test('console_assistant : liste, règles et aperçu du menu', async () => {
  const x = deps();
  const r = (await consoleAction({ action: 'console_assistant' }, x.d)).body.result as Record<
    string,
    unknown
  >;
  const models = r.models as Array<{ model: string; available: boolean; label: string }>;
  assertEquals(
    models.map((m) => m.model),
    ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5'],
  );
  assert(models.every((m) => m.available));
  assertEquals(
    (r.menu as Array<{ id: string }>).map((m) => m.id),
    ['claude-sonnet-5-5', 'claude-opus-5-5'],
  );
  assert(!JSON.stringify(r).includes('sk-fictive'));
});

Deno.test(
  'console_assistant_set : ordre, cases, étiquettes ; au moins un modèle ; journal lisible',
  async () => {
    const x = deps();
    const set = (models: unknown) => consoleAction({ action: 'console_assistant_set', models }, x.d);
    const ok = await set([
      { model: 'claude-opus-5-5', proposed: true, tag: 'recommended' },
      { model: 'claude-haiku-5-5', proposed: true, tag: 'beta' },
      { model: 'claude-sonnet-5-5', proposed: false, tag: 'none' },
    ]);
    assertEquals(ok.status, 200);
    assertEquals(
      x.rows.map((r) => `${r.position}:${r.model}:${r.proposed}`),
      ['1:claude-opus-5-5:true', '2:claude-haiku-5-5:true', '3:claude-sonnet-5-5:false'],
    );
    assertEquals(
      x.labels.at(-1),
      'Claude Haiku : proposé ; Claude Haiku : étiquette Bêta ; ' +
        'Claude Sonnet : retiré ; Claude Sonnet : sans étiquette | ' +
        'Claude Sonnet (Recommandé), Claude Opus (Recommandé) | Claude Opus (Recommandé), Claude Haiku (Bêta)',
    );
    // Ordre seul, puis étiquette seule : le journal les distingue
    await set([
      { model: 'claude-haiku-5-5', proposed: true, tag: 'beta' },
      { model: 'claude-opus-5-5', proposed: true, tag: 'recommended' },
      { model: 'claude-sonnet-5-5', proposed: false, tag: 'none' },
    ]);
    assertEquals(
      x.labels.at(-1),
      'Ordre : Claude Haiku, Claude Opus | ' +
        'Claude Opus (Recommandé), Claude Haiku (Bêta) | Claude Haiku (Bêta), Claude Opus (Recommandé)',
    );
    await set([
      { model: 'claude-haiku-5-5', proposed: true, tag: 'recommended' },
      { model: 'claude-opus-5-5', proposed: true, tag: 'recommended' },
      { model: 'claude-sonnet-5-5', proposed: false, tag: 'none' },
    ]);
    assertEquals(x.labels.at(-1)?.split(' | ')[0], 'Claude Haiku : étiquette Recommandé');
    const last = await set([{ model: 'claude-opus-5-5', proposed: false, tag: 'none' }]);
    assertEquals([last.status, last.body.error], [409, 'LAST_MODEL']);
    assertEquals((await set([{ model: 'gpt-5', proposed: true, tag: 'none' }])).body.error, 'BAD_LIST');
    const ro = deps(false);
    assertEquals((await consoleAction({ action: 'console_assistant_set', models: [] }, ro.d)).status, 403);
  },
);

Deno.test(
  'console_auto_rule_set : règle changée, « le suivant » pour le repli, journal lisible',
  async () => {
    const x = deps();
    const r = await consoleAction(
      { action: 'console_auto_rule_set', rule: 'whole_demo', model: 'claude-opus-5-5' },
      x.d,
    );
    assertEquals([r.status, (r.body.result as Record<string, unknown>).old], [200, 'claude-sonnet-5-5']);
    assertEquals(x.labels.at(-1), 'Auto · analyse de toute la démo | Claude Sonnet | Claude Opus');
    assertEquals(
      (await consoleAction({ action: 'console_auto_rule_set', rule: 'short', model: 'next' }, x.d)).body
        .error,
      'BAD_MODEL',
    );
    const fb = await consoleAction(
      { action: 'console_auto_rule_set', rule: 'fallback', model: 'claude-haiku-5-5' },
      x.d,
    );
    assertEquals(fb.status, 200);
    assertEquals(x.labels.at(-1), 'Auto · modèle indisponible | le suivant de la liste | Claude Haiku');
  },
);

Deno.test('agent A0 : Auto par niveau, règles présentes, même liste que packages/core', async () => {
  const core = await import('../../../../packages/core/src/agent/effort.ts');
  assertEquals([...AGENT_LEVELS], [...core.AGENT_LEVELS]);
  // Garde 8 : une règle par niveau, un modèle de texte du catalogue
  assertEquals(
    AGENT_LEVELS.map((l) => DEFAULT_RULES[l]),
    ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'],
  );
  const all = menuOf(
    [
      { model: 'claude-sonnet-5-5', position: 1, proposed: true, tag: 'recommended' },
      { model: 'claude-opus-5-5', position: 2, proposed: true, tag: 'recommended' },
      { model: 'claude-haiku-5-5', position: 3, proposed: true, tag: 'none' },
    ],
    ALL,
  );
  assertEquals(
    AGENT_LEVELS.map((l) => autoPickLevel(DEFAULT_RULES, all, l)),
    ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'],
  );
  // Modèle du niveau absent du menu de l'espace : le remplaçant (premier Recommandé), puis le repli sur échec
  const noHaiku = all.filter((m) => m.id !== 'claude-haiku-5-5');
  assertEquals(autoPickLevel(DEFAULT_RULES, noHaiku, 'fast'), 'claude-sonnet-5-5');
  assertEquals(fallbackOf(DEFAULT_RULES, noHaiku, 'claude-sonnet-5-5'), 'claude-opus-5-5');
  assertEquals(autoPickLevel(DEFAULT_RULES, [], 'deep'), null);
  // Règle réglée dans la Console
  assertEquals(
    autoPickLevel({ ...DEFAULT_RULES, deep: 'claude-sonnet-5-5' }, all, 'deep'),
    'claude-sonnet-5-5',
  );
});

Deno.test(
  'agent A0 : console_auto_rule_set accepte les règles par niveau, « le suivant » refusé',
  async () => {
    const x = deps();
    const r = await consoleAction(
      { action: 'console_auto_rule_set', rule: 'fast', model: 'claude-sonnet-5-5' },
      x.d,
    );
    assertEquals([r.status, (r.body.result as Record<string, unknown>).old], [200, 'claude-haiku-5-5']);
    assertEquals(x.labels.at(-1), 'Auto · Rapide | Claude Haiku | Claude Sonnet');
    assertEquals(
      (await consoleAction({ action: 'console_auto_rule_set', rule: 'deep', model: 'next' }, x.d)).body.error,
      'BAD_MODEL',
    );
    assertEquals(
      (await consoleAction({ action: 'console_auto_rule_set', rule: 'ultra', model: 'claude-opus-5-5' }, x.d))
        .body.error,
      'BAD_RULE',
    );
  },
);

Deno.test('L41 étape 5 : modèles gardés par l’espace, retrait seulement ; Auto prend le relais', () => {
  const menu = menuOf(ROWS, ALL);
  // Jamais enregistré : tous les modèles proposés
  assertEquals(workspaceMenu(menu, undefined), menu);
  // Liste de l'espace : filtre ; un modèle hors du menu de la Console (retiré, inconnu) est ignoré
  assertEquals(
    workspaceMenu(menu, ['claude-opus-5-5', 'claude-haiku-5-5', 'gpt-inconnu']).map((m) => m.id),
    ['claude-opus-5-5'],
  );
  // Ordre de la Console, pas celui de l'espace
  assertEquals(
    workspaceMenu(menu, ['claude-opus-5-5', 'claude-sonnet-5-5']).map((m) => m.id),
    ['claude-sonnet-5-5', 'claude-opus-5-5'],
  );
  // Plus aucun modèle de l'espace dans le menu : Auto choisit dans celui de la Console
  const none = workspaceMenu(menu, ['claude-haiku-5-5']);
  assertEquals(none, []);
  assertEquals(requested('claude-sonnet-5-5', none), null);
  assertEquals(autoPickLevel(DEFAULT_RULES, autoMenuOf(none, menu), 'balanced'), 'claude-sonnet-5-5');
  // Espace avec Opus seul : Auto reste dans son menu (règle Sonnet → remplaçant Opus)
  const opus = workspaceMenu(menu, ['claude-opus-5-5']);
  assertEquals(autoPickLevel(DEFAULT_RULES, autoMenuOf(opus, menu), 'balanced'), 'claude-opus-5-5');
});

Deno.test('L41 étape 5 : espace jamais réglé, un modèle proposé après sa création arrive décoché', () => {
  const rows: AssistantRow[] = [
    {
      model: 'claude-sonnet-5-5',
      position: 1,
      proposed: true,
      tag: 'recommended',
      proposed_at: '2000-01-01T00:00:00Z',
    },
    {
      model: 'claude-opus-5-5',
      position: 2,
      proposed: true,
      tag: 'recommended',
      proposed_at: '2000-01-01T00:00:00Z',
    },
    {
      model: 'claude-haiku-5-5',
      position: 3,
      proposed: true,
      tag: 'beta',
      proposed_at: '2026-12-02T10:00:00Z',
    },
  ];
  // Espace créé avant la proposition de Haiku : Sonnet et Opus seulement
  assertEquals(defaultChosen(rows, '2026-11-20T09:00:00Z'), ['claude-sonnet-5-5', 'claude-opus-5-5']);
  const menu = menuOf(rows, ALL);
  assertEquals(
    workspaceMenu(menu, defaultChosen(rows, '2026-11-20T09:00:00Z')).map((m) => m.id),
    ['claude-sonnet-5-5', 'claude-opus-5-5'],
  );
  assertEquals(
    requested('claude-haiku-5-5', workspaceMenu(menu, defaultChosen(rows, '2026-11-20T09:00:00Z'))),
    null,
  );
  // Espace créé après : Haiku compris
  assertEquals(defaultChosen(rows, '2026-12-03T00:00:00Z').length, 3);
  // Modèle non proposé ou sans date : jamais
  assertEquals(
    defaultChosen(
      [
        { ...rows[2]!, proposed_at: null },
        { ...rows[0]!, proposed: false },
      ],
      '2030-01-01T00:00:00Z',
    ),
    [],
  );
});

Deno.test('AGENT-01 §4.3 : niveaux d’un modèle, plafond plan ∧ espace, contrôle du niveau demandé', () => {
  // Haiku est toujours appelé en effort faible : Rapide seulement ; Sonnet et Opus prennent les trois niveaux
  assertEquals(levelsOf('claude-haiku-5-5'), ['fast']);
  assertEquals(levelsOf('claude-opus-5-5'), ['fast', 'balanced', 'deep']);
  assertEquals(EFFORT_OF, { fast: 'low', balanced: 'medium', deep: 'high' });
  // Plafond : celui du plan, que l'espace ne peut que baisser ; motif du niveau désactivé
  assertEquals(effortCap('deep', null), { cap: 'deep', by: null });
  assertEquals(effortCap('balanced', undefined), { cap: 'balanced', by: 'plan' });
  assertEquals(effortCap('deep', 'balanced'), { cap: 'balanced', by: 'workspace' });
  assertEquals(effortCap('balanced', 'deep'), { cap: 'balanced', by: 'plan' });
  assertEquals(effortCap('fast', 'fast'), { cap: 'fast', by: 'plan' });
  // Valeur inconnue : le plus prudent (comme ai_reserve_run, plan sans clé → « fast »)
  assertEquals(effortCap(undefined, 'n/a'), { cap: 'fast', by: 'plan' });
  // Contrôle : au-dessus du plafond (403), modèle choisi qui ne prend pas le niveau (400), Auto libre
  assertEquals(effortError('deep', 'balanced', null), 'EFFORT');
  assertEquals(effortError('balanced', 'balanced', 'claude-haiku-5-5'), 'EFFORT_MODEL');
  assertEquals(effortError('fast', 'balanced', 'claude-haiku-5-5'), null);
  assertEquals(effortError('deep', 'deep', 'claude-opus-5-5'), null);
  assertEquals(effortError('deep', 'deep', null), null);
});
