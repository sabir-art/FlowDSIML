/**
 * Corpus de l'instantané des sorties du manifeste (corpusSnapshot.test.ts). Données fictives.
 * Une démo « complète » remplit chaque champ du manifeste au moins une fois ; les mutations la dégradent
 * champ par champ (absent, null, mauvais type, trop long, hors bornes, adresse refusée…).
 */

// ─── Démo complète ───────────────────────────────────────────────────────────

const rect = { x: 0.1, y: 0.2, w: 0.3, h: 0.1 };
const image = { url: 'shots/a.webp', width: 1280, height: 800 };

const hotspots = [
  {
    ...rect,
    id: 'h1',
    title: '<b>Ouvrez</b> le menu',
    body: 'Corps',
    placement: 'bottom',
    action: { type: 'next' },
    cta: { label: 'Essayer', url: 'https://exemple.example/essai' },
    pulse: false,
    style: 'spotlight',
    sel: '#menu',
  },
  { ...rect, id: 'h2', action: { type: 'goto', stepId: 's3' } },
  { ...rect, id: 'h3', action: { type: 'url', url: 'https://exemple.example/doc', newTab: false } },
  {
    ...rect,
    id: 'h4',
    action: { type: 'url', url: 'javascript:alert(1)' },
    cta: { label: 'x', url: 'http://a.example' },
  },
  { ...rect, id: 'h5', action: { type: 'none' } },
];

const masks = [
  {
    ...rect,
    style: 'pixels',
    shape: 'ellipse',
    intensity: 8,
    tint: 'plum',
    color: '#112233',
    text: 'Masqué',
    group: 'g1',
  },
  { ...rect, style: 'solid', shape: 'rounded' },
  { ...rect },
];

const options = {
  display: 'window',
  imageAlt: 'Tableau de bord',
  variant: 'instruction',
  background: 'color',
  bgColor: '#123456',
  showIcon: false,
  buttonLabel: 'Continuer',
  address: 'app.exemple.example/accueil',
  aiText: true,
  prevLabel: 'Retour',
  showPrev: true,
  restartShow: false,
  restartLabel: 'Revoir',
  choices: [
    { label: 'Conseiller', action: { type: 'goto', stepId: 's2' } },
    { label: 'Chapitre', action: { type: 'chapter', chapterId: 'c1' } },
    { label: 'Fin', action: { type: 'end' } },
    { label: 'Lien', action: { type: 'url', url: 'https://exemple.example' } },
    { label: 'Suivant', action: { type: 'next' } },
    { label: 'Mauvais lien', action: { type: 'url', url: 'http://exemple.example' } },
  ],
  branch: { rules: [0, 2], else: { type: 'end' } },
  tab: { n: 2, title: 'Onglet' },
  crop: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 },
  images: [
    {
      ...rect,
      id: 'i1',
      path: 'a/b.png',
      url: 'https://cdn.example/b.png',
      name: 'Logo',
      ratio: 1.5,
      keep: true,
    },
    {
      ...rect,
      opacity: 50,
      rounded: true,
      shadow: true,
      alt: 'Logo',
      decorative: false,
      hidden: false,
      group: 'g',
    },
  ],
  animation: { type: 'typing', text: 'Bonjour {{prenom}}', field: rect, fieldLabel: 'Nom', speed: 'fast' },
  tabCaptured: { n: 1, title: 'Origine' },
  showTabs: false,
  fullPage: {
    path: 'p.webp',
    url: 'https://cdn.example/p.webp',
    width: 1280,
    height: 4000,
    top: 300,
    viewportHeight: 800,
  },
  rulesElse: { type: 'goto', stepId: 's4' },
  rules: [
    { when: { choice: { stepId: 's1', index: 1 } }, goto: { type: 'next' } },
    { when: { quiz: { questionId: 'q1', answerId: 'a1' } }, goto: { type: 'end' } },
    {
      when: { cond: { source: 'var', key: 'role', op: 'is', value: 'rh' } },
      goto: { type: 'chapter', chapterId: 'c1' },
    },
    { when: { cond: { source: 'score', op: 'gt', value: '50', extra: 1 } }, goto: { type: 'end' } },
  ],
};

const html = {
  url: 'pages/p1.html',
  ops: [
    { id: 'o1', sel: 'h1', op: 'text', value: 'Titre', before: 'Ancien', scope: 'all', group: 'g' },
    {
      id: 'o2',
      sel: '.b',
      op: 'style',
      value: { color: '#ffffff', background: '#000000', fontSize: 14, fontWeight: '600' },
    },
    {
      id: 'o3',
      sel: '#c',
      op: 'chart',
      value: { type: 'bar', rows: [{ label: 'A', value: 3 }], title: 'Ventes' },
    },
    { id: 'o4', sel: 'img', op: 'image', fit: 'cover', sels: ['img', '.x'] },
    { id: 'o5', sel: '', op: 'hide' },
    { id: 'o6', sel: 'a', op: 'unknown' },
  ],
  title: 'Page 1',
  viewport: { w: 1280, h: 800 },
  links: [{ sel: 'a.next', step: 's2' }],
  live: { url: 'live/p1.json', keep: ['abc'] },
};

const video = {
  url: 'v.mp4',
  durationMs: 60000,
  cuts: [{ from: 1000, to: 2000 }],
  pauses: [{ id: 'p1', t: 3000, title: 'Pause', body: 'Corps' }],
  captions: [{ from: 0, to: 1000, text: 'Bonjour' }],
  captionsDefault: true,
  autoplayMuted: false,
  hasVoice: true,
  hasSound: true,
  webcam: { url: 'w.webm', show: false, pos: 'tl', size: 'l' },
  frames: { p1: 'f1.webp' },
};

const beforeAfter = {
  layout: 'slider',
  labels: { before: 'Avant', after: 'Après' },
  notes: { before: 'Ancien écran', after: 'Nouvel écran' },
  before: image,
  beforeBlurs: masks.slice(0, 1),
};

export const fullManifest = {
  schemaVersion: 1,
  demoId: 'd1',
  versionId: 'v1',
  workspaceId: 'w1',
  workspaceName: 'Espace fictif',
  device: 'mobile',
  viewport: { w: 390, h: 844 },
  kind: 'sandbox',
  sandbox: {
    start: 's3',
    autoLink: false,
    unlinked: 'highlight',
    guide: true,
    keyPages: ['s3'],
    guideSteps: [{ page: 's3', hotspot: 'h1', advance: 'next' }],
  },
  voice: { captions: false, player: 'orb', orbLook: 'pearl', orbPlace: 'top-left' },
  spotlight: { size: 300, dim: 40, fixedOnReducedMotion: false },
  title: 'Démo complète',
  locale: 'en',
  publishedAt: '2026-12-10T00:00:00Z',
  theme: {
    primary: '#111111',
    hotspot: '#222222',
    background: '#333333',
    surface: '#444444',
    text: '#555555',
    onPrimary: '#000000',
    fontFamily: 'Inter, sans-serif',
    radius: 8,
    buttonRadius: 4,
    logoUrl: 'https://cdn.example/logo.png',
    fontUrl: 'https://cdn.example/f.woff2',
    showBranding: false,
    backgroundGradient: true,
    progress: false,
    frame: {
      style: 'dark',
      addressBar: false,
      address: 'exemple.example',
      tabs: true,
      tabTitle: 'Accueil',
      windowButtons: false,
      phone: false,
    },
  },
  variables: [{ key: 'prenom', label: 'Prénom', default: 'Alex' }],
  chapters: [{ id: 'c1', title: 'Chapitre 1' }],
  steps: [
    {
      id: 's1',
      chapterId: 'c1',
      kind: 'image',
      image,
      alt: 'Capture',
      title: 'Étape',
      body: 'Texte',
      hotspots,
      blurs: masks,
      zoom: { x: 0.5, y: 0.5, scale: 2, transition: 'instant', keep: true },
      gateFormId: 'f1',
      cta: { label: 'Voir', url: 'https://exemple.example' },
      voice: { src: 'voices/a.mp3', durationMs: 3000, transcript: 'Bonjour', autoplay: false },
      options,
    },
    {
      id: 's2',
      kind: 'text',
      title: 'Titre',
      options: {
        display: 'popup',
        animation: { type: 'scroll', direction: 'up', distance: 1200, duration: 2 },
      },
    },
    { id: 's3', kind: 'html', html, snapshotUrl: 'snap.html' },
    { id: 's4', kind: 'before_after', image, beforeAfter },
    { id: 's5', kind: 'video', video },
  ],
  forms: [
    {
      id: 'f1',
      title: 'Vos coordonnées',
      description: 'Pour continuer',
      submitLabel: 'Envoyer',
      fields: [
        { key: 'email', label: 'E-mail', type: 'email', required: true },
        { key: 'tel', label: 'Téléphone', type: 'tel' },
      ],
      consentText: 'J’accepte',
      skippable: true,
    },
  ],
  allowedEmbedOrigins: ['https://site.example'],
  checklist: { title: 'Progression', position: 'collapsed' },
  autoplay: { enabled: true, delayMs: 5000 },
  quiz: {
    mode: 'survey',
    threshold: 80,
    attempts: 0,
    feedback: 'end',
    shuffle: false,
    required: false,
    questions: [
      {
        id: 'q1',
        type: 'single',
        prompt: 'Question ?',
        answers: [
          { id: 'a1', label: 'Oui', correct: true },
          { id: 'a2', label: 'Non' },
        ],
        explanation: 'Parce que',
        stepId: 's1',
        points: 5,
      },
      { id: 'q2', type: 'nps', prompt: 'Note ?' },
      { id: 'q3', type: 'text', prompt: 'Avis ?' },
    ],
  },
  cta: { label: 'Démarrer', url: 'https://exemple.example/start' },
  privacyUrl: 'https://exemple.example/confidentialite',
  glossary: [
    { term: 'Tableau', oldTerm: 'Board', definition: 'Vue d’ensemble', forms: ['tableaux'] },
    { term: '', definition: 'invalide' },
  ],
  ab: {
    testId: 't1',
    hotspotId: 'h1',
    splitB: 30,
    b: { title: 'Variante B', body: 'Corps B', cta: { label: 'B', url: 'https://exemple.example/b' } },
  },
  dataset: {
    columns: ['nom', 'ville'],
    rows: [['Alex', 'Lyon']],
    bindings: [
      { column: 'nom', kind: 'element', stepId: 's3', sel: 'h1', opId: 'o1', key: 'k', label: 'Nom' },
      { column: 'ville', kind: 'oops' },
    ],
    rowMode: 'link',
    linkColumn: 'nom',
    remote: true,
  },
  trackUrl: 'https://api.example/track',
};

/** Démo minimale : seuls les champs obligatoires (toutes les valeurs par défaut s'appliquent). */
export const minimalManifest = {
  schemaVersion: 1,
  demoId: 'd',
  versionId: 'v',
  workspaceId: 'w',
  title: 'Démo',
  publishedAt: '2026-11-17T00:00:00Z',
  theme: {},
  steps: [{ id: 's1', kind: 'image', image }],
};

export const trackBatch = {
  demoId: '00000000-0000-4000-8000-000000000001',
  versionId: '00000000-0000-4000-8000-000000000002',
  linkToken: 'tok',
  visitorId: 'visitor-1',
  sessionId: 'session-1',
  referrer: 'https://site.example',
  embedOrigin: 'https://site.example',
  events: [
    { type: 'demo_view', at: '2026-12-10T00:00:00Z' },
    { type: 'step_view', stepId: 's1', stepIndex: 0, props: { abt: 't1', n: 2, ok: true } },
    { type: 'hotspot_click', stepId: null, hotspotId: 'h1' },
  ],
};

// ─── Entrées de base de chaque schéma exporté ───────────────────────────────

const steps = fullManifest.steps as Record<string, unknown>[];
const step0 = steps[0] as Record<string, unknown> & { options: Record<string, unknown>; hotspots: unknown[] };
const opts = step0.options as Record<string, unknown> & {
  choices: { action: unknown }[];
  rules: { when: Record<string, unknown> }[];
};
const ds = fullManifest.dataset;
const quiz = fullManifest.quiz;

/** Entrées de base de chaque schéma exporté (tirées de la démo complète). */
export const SCHEMA_BASES: Record<string, unknown[]> = {
  rectSchema: [{ x: 0, y: 0.5, w: 1, h: 0.25 }],
  maskSchema: (step0.blurs as unknown[]).slice(),
  placementSchema: ['top'],
  hotspotActionSchema: step0.hotspots.map((h) => (h as { action: unknown }).action),
  ctaSchema: [step0.cta, { label: 'x', url: 'http://ko.example' }],
  hotspotSchema: step0.hotspots,
  zoomSchema: [step0.zoom],
  imageRefSchema: [step0.image],
  choiceActionSchema: opts.choices.map((c) => c.action),
  choiceSchema: opts.choices,
  condSchema: [{ source: 'var', key: 'role', stepId: 's1', op: 'contains', value: 'rh' }],
  ruleSchema: opts.rules,
  branchSchema: [opts.branch],
  imageLayerSchema: opts.images as unknown[],
  stepOptionsSchema: [opts, (steps[1] as { options: unknown }).options],
  beforeAfterSchema: [(steps[3] as { beforeAfter: unknown }).beforeAfter],
  glossaryTermSchema: fullManifest.glossary,
  htmlStyleSchema: [(html.ops[1] as { value: unknown }).value],
  htmlChartSchema: [(html.ops[2] as { value: unknown }).value],
  htmlOpSchema: html.ops,
  htmlStepSchema: [html],
  sandboxSchema: [fullManifest.sandbox],
  voiceSchema: [step0.voice],
  voiceSettingsSchema: [fullManifest.voice],
  freeSpotlightSchema: [fullManifest.spotlight],
  stepSchema: steps,
  quizQuestionSchema: quiz.questions,
  quizSchema: [quiz],
  chapterSchema: fullManifest.chapters,
  frameSchema: [fullManifest.theme.frame],
  themeSchema: [fullManifest.theme],
  variableSchema: fullManifest.variables,
  formFieldSchema: fullManifest.forms[0]?.fields ?? [],
  formSchema: fullManifest.forms,
  datasetBindingSchema: ds.bindings,
  datasetSchema: [ds],
  manifestSchema: [fullManifest, minimalManifest],
  eventTypeSchema: ['guide_done'],
  trackEventSchema: trackBatch.events,
  trackBatchSchema: [trackBatch],
  videoSchema: [(steps[4] as { video: unknown }).video],
};

// ─── Mutations ───────────────────────────────────────────────────────────────

/** Valeurs posées à la place d'un champ (repère `$absent` : champ retiré). */
export const MUTATIONS: Record<string, unknown> = {
  absent: '$absent',
  undefined: undefined,
  null: null,
  emptyString: '',
  string: 'x',
  longString: 'x'.repeat(5001),
  hex: '#abcdef',
  httpsUrl: 'https://ok.example/a',
  httpUrl: 'http://ko.example/a',
  jsUrl: 'javascript:alert(1)',
  zero: 0,
  negative: -1,
  half: 0.5,
  one: 1,
  twoAndHalf: 2.5,
  big: 100000,
  nan: Number.NaN,
  infinity: Number.POSITIVE_INFINITY,
  true: true,
  false: false,
  emptyArray: [],
  arrayOfJunk: [1, 'a', null],
  emptyObject: {},
  typeNone: { type: 'none' },
};

/** Jeu réduit pour la démo entière (chaque chemin profond y est aussi muté par le jeu complet, au niveau de son schéma). */
export const MUTATIONS_LIGHT: Record<string, unknown> = Object.fromEntries(
  ['absent', 'null', 'string', 'longString', 'httpUrl', 'negative', 'big', 'emptyArray', 'emptyObject'].map(
    (k) => [k, MUTATIONS[k]],
  ),
);

type Path = (string | number)[];

/** Chemins de toutes les valeurs (feuilles, objets et tableaux) d'une entrée. */
export function pathsOf(value: unknown, prefix: Path = []): Path[] {
  const out: Path[] = [];
  if (Array.isArray(value)) {
    value.forEach((v, i) => {
      out.push([...prefix, i], ...pathsOf(v, [...prefix, i]));
    });
  } else if (typeof value === 'object' && value !== null) {
    for (const [k, v] of Object.entries(value)) out.push([...prefix, k], ...pathsOf(v, [...prefix, k]));
  }
  return out;
}

/** Copie profonde (garde undefined, NaN et Infinity, contrairement à JSON). */
export function clone<T>(v: T): T {
  return structuredClone(v);
}

/** Copie de `root` où la valeur au chemin `path` est remplacée (ou retirée pour `$absent`). */
export function mutate(root: unknown, path: Path, replacement: unknown): unknown {
  const copy = clone(root) as Record<string | number, unknown>;
  let cur = copy;
  for (const key of path.slice(0, -1)) cur = cur[key] as Record<string | number, unknown>;
  const last = path[path.length - 1] as string | number;
  if (replacement === '$absent') {
    if (Array.isArray(cur)) cur.splice(last as number, 1);
    else delete cur[last];
  } else cur[last] = clone(replacement);
  return copy;
}

/** Cas d'un schéma : entrée de base, chaque chemin muté par chaque valeur, plus quelques entrées brutes. */
export function casesFor(
  base: unknown,
  mutations: Record<string, unknown> = MUTATIONS,
  maxDepth = Infinity,
): { id: string; input: unknown }[] {
  const cases: { id: string; input: unknown }[] = [{ id: 'base', input: clone(base) }];
  for (const raw of [undefined, null, {}, [], 'x', 1])
    cases.push({ id: `raw:${JSON.stringify(raw) ?? 'undefined'}`, input: raw });
  for (const path of pathsOf(base).filter((p) => p.length <= maxDepth))
    for (const [name, value] of Object.entries(mutations))
      cases.push({ id: `${path.join('.')}=${name}`, input: mutate(base, path, value) });
  return cases;
}
