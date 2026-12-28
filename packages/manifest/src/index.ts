/**
 * Contrat central entre l'éditeur, le player, l'extension et les Edge Functions.
 * Le manifeste publié est IMMUABLE : chaque publication produit une nouvelle version.
 * Toute évolution incompatible incrémente MANIFEST_SCHEMA_VERSION ; le player doit
 * continuer à lire les versions antérieures.
 *
 * Écrit avec zod/mini (fonctions au lieu de méthodes enchaînées) : le lecteur public n'embarque que ce qu'il
 * utilise de zod (plan « poids du lecteur », P3). L'ordre des enveloppes suit l'ancien enchaînement :
 * `z.catch(z._default(s, v), v)` vaut `s.default(v).catch(v)` de zod classique.
 */
import * as z from 'zod/mini';
import { videoSchema } from './video';

export const MANIFEST_SCHEMA_VERSION = 1 as const;

// ─── Briques communes ────────────────────────────────────────────────────────

type NoUndefined<T> = T extends undefined ? never : T;
/** Valeur par défaut si le champ manque, et même valeur s'il est invalide (`.default(v).catch(v)`). */
function fallback<T extends z.ZodMiniType>(schema: T, value: NoUndefined<z.output<T>>) {
  return z.catch(z._default(schema, value), value);
}
/** Champ facultatif, retiré s'il est invalide (`.optional().catch(undefined)`). */
function optionalOrDrop<T extends z.ZodMiniType>(schema: T) {
  return z.catch(z.optional(schema), undefined);
}
/** Champ nul par défaut, et nul s'il est invalide (`.nullable().default(null).catch(null)`). */
function nullOrDrop<T extends z.ZodMiniType>(schema: T) {
  return z.catch(z._default(z.nullable(schema), null), null);
}
/** Nombre borné (`z.number().min(a).max(b)`). */
const between = (min: number, max: number) => z.number().check(z.minimum(min), z.maximum(max));
/** Entier borné (`z.number().int().min(a).max(b)`). */
const intBetween = (min: number, max: number) => z.int().check(z.minimum(min), z.maximum(max));
/** Nombre strictement positif (`z.number().positive()`). */
const positive = () => z.number().check(z.positive());
/** Chaîne de longueur maximale (`z.string().max(n)`). */
const maxStr = (n: number) => z.string().check(z.maxLength(n));
/** Chaîne de longueur bornée (`z.string().min(a).max(b)`). */
const sizedStr = (min: number, max: number) => z.string().check(z.minLength(min), z.maxLength(max));
/** Chaîne au format (`z.string().regex(re)`). */
const matching = (re: RegExp) => z.string().check(z.regex(re));
/** Tableau de longueur maximale (`z.array(s).max(n)`). */
const maxArray = <T extends z.ZodMiniType>(item: T, n: number) => z.array(item).check(z.maxLength(n));
/** Adresse https (`z.string().url().startsWith('https://')`). */
const httpsUrl = () => z.string().check(z.url(), z.startsWith('https://'));
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const KEY = /^[a-z][a-z0-9_]{0,39}$/;

// ─── Zones, masques, bulles ──────────────────────────────────────────────────

/** Coordonnées relatives (0–1) au cadre de l'image de l'étape. */
export const rectSchema = z.object({
  x: between(0, 1),
  y: between(0, 1),
  w: between(0, 1),
  h: between(0, 1),
});
export type Rect = z.infer<typeof rectSchema>;

/** EXT-02 §6.2 : teintes d'un masque (couleurs de la capture, identiques en thème sombre), posées à 30 %. */
export const MASK_TINTS = {
  none: null,
  gray: '#8f8f8f',
  ink: '#1a1f26',
  plum: '#a3195b',
  blue: '#2f6fed',
  white: '#ffffff',
} as const;
export type MaskTint = keyof typeof MASK_TINTS;
export const MASK_TINT_ALPHA = 0.3;
export const MASK_SHAPES = ['rect', 'rounded', 'ellipse'] as const;
export type MaskShape = (typeof MASK_SHAPES)[number];
/** Intensité (px à l'échelle d'une capture de 1 280 px) : bornes du curseur et valeur d'une nouvelle zone. */
export const MASK_INTENSITY = { min: 2, max: 24, initial: 12 } as const;
/** Rayon d'une zone « Arrondi », à l'échelle d'une capture de 1 280 px. */
export const MASK_RADIUS = 12;

/** L12-01 : zone masquée d'une capture (flou, pixels ou aplat de couleur, texte facultatif). */
export const maskSchema = z.extend(rectSchema, {
  style: fallback(z.enum(['blur', 'pixels', 'solid']), 'blur'),
  /** EXT-02 §6.2 : forme de la zone (l'ellipse est inscrite dans le rectangle). */
  shape: fallback(z.enum(MASK_SHAPES), 'rect'),
  /** Douceur du flou ou taille des pavés ; absente : rendu d'origine (zones d'avant ce réglage). */
  intensity: optionalOrDrop(intBetween(MASK_INTENSITY.min, MASK_INTENSITY.max)),
  /** Teinte posée par-dessus le flou ou les pavés (jamais sur un aplat). */
  tint: fallback(z.enum(Object.keys(MASK_TINTS) as [MaskTint, ...MaskTint[]]), 'none'),
  color: fallback(matching(HEX_COLOR), '#2A2F3A'),
  text: fallback(maxStr(60), ''),
  /** Zones copiées sur toutes les étapes (même position) : même identifiant de groupe. */
  group: optionalOrDrop(maxStr(40)),
});
export type Mask = z.infer<typeof maskSchema>;

type MaskLook = { style?: string; shape?: string; intensity?: number; tint?: string };
/**
 * Intensité réellement rendue : le réglage, sinon celle du rendu d'origine (flou d'environ 6 px, pavés de
 * 12 px). Le curseur n'affiche jamais autre chose que ce qui est rendu.
 */
export function maskIntensity(m: MaskLook): number {
  if (typeof m.intensity === 'number')
    return Math.min(MASK_INTENSITY.max, Math.max(MASK_INTENSITY.min, Math.round(m.intensity)));
  return m.style === 'pixels' ? 12 : 6;
}
/**
 * Côté d'un pavé (px à l'échelle 1 280). Jamais sous 8 px : même au réglage le plus fin, un texte de
 * capture ne se relit pas. Une zone d'avant ce réglage garde ses pavés de 12 px.
 */
export function maskPixelBlock(m: MaskLook): number {
  return typeof m.intensity === 'number' ? 6 + maskIntensity(m) : 12;
}
/** Couleur de la teinte (null : aucune, ou aplat). */
export function maskTintColor(m: MaskLook): string | null {
  if (m.style === 'solid') return null;
  return MASK_TINTS[(m.tint ?? 'none') as MaskTint] ?? null;
}
/**
 * Arrondi d'une zone pour un aperçu en CSS, en pourcentages de la zone elle-même (l'aperçu suit ainsi la
 * taille affichée de la capture). `ratio` : largeur / hauteur de la capture.
 */
export function maskRadiusCss(m: MaskLook & { w: number; h: number }, ratio: number): string | undefined {
  if (m.shape === 'ellipse') return '50%';
  if (m.shape !== 'rounded' || !(m.w > 0) || !(m.h > 0)) return undefined;
  const r = MASK_RADIUS / 1280;
  const pct = (v: number) => `${Math.min(50, Math.round(v * 1000) / 10)}%`;
  return `${pct(r / m.w)} / ${pct((r * ratio) / m.h)}`;
}
/** Aperçu d'un masque (éditeur, lecteur avant publication) : arrondi, filtre de fond et teinte. */
export function maskPreviewStyle(
  m: MaskLook & { w: number; h: number; color?: string },
  ratio: number,
): { borderRadius?: string; backdropFilter?: string; background?: string } {
  const borderRadius = maskRadiusCss(m, ratio);
  if (m.style === 'solid') return { borderRadius, backdropFilter: 'none', background: m.color };
  const i = maskIntensity(m);
  const tint = maskTintColor(m);
  return {
    borderRadius,
    // Pavés : le navigateur ne sait pas pixelliser un fond ; flou court et contraste en tiennent lieu
    backdropFilter:
      m.style === 'pixels' ? `blur(${Math.max(3, Math.round(i / 2))}px) contrast(1.2)` : `blur(${i}px)`,
    background: tint
      ? `${tint}${Math.round(MASK_TINT_ALPHA * 255)
          .toString(16)
          .padStart(2, '0')}`
      : undefined,
  };
}

export const placementSchema = z.enum(['auto', 'top', 'bottom', 'left', 'right']);

/**
 * Adresse externe sûre : https uniquement (http accepté pour localhost, en développement). Rend l'adresse
 * telle quelle, ou null. Sert au schéma ET au rendu (lecteur, page publique, centre) : une adresse d'un
 * autre schéma (javascript:, data:, http distant…) n'est jamais ouverte ni posée dans un lien.
 */
export function safeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    return null;
  }
  if (u.protocol === 'https:') return value;
  if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return value;
  return null;
}
const safeUrl = z.string().check(
  z.url(),
  z.refine((v: string) => safeExternalUrl(v) !== null, { message: 'https attendu' }),
);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Lecture tolérante : une action « url » à l'adresse refusée (lien ancien) devient « aucune action ». */
export const hotspotActionSchema = z.pipe(
  z.transform((v: unknown) =>
    isRecord(v) && v.type === 'url' && safeExternalUrl(v.url) === null ? { type: 'none' } : v,
  ),
  z.discriminatedUnion('type', [
    z.object({ type: z.literal('next') }),
    z.object({ type: z.literal('goto'), stepId: z.string() }),
    z.object({ type: z.literal('url'), url: safeUrl, newTab: z._default(z.boolean(), true) }),
    /** Fin de la démo (le quiz s'il y en a un) : posé à la publication quand la bulle menait à une étape masquée. */
    z.object({ type: z.literal('end') }),
    z.object({ type: z.literal('none') }),
  ]),
);
export type HotspotAction = z.infer<typeof hotspotActionSchema>;

const ctaObject = z.object({
  label: maxStr(80),
  url: safeUrl,
});
/** Lecture tolérante : un bouton d'action à l'adresse refusée (lien ancien) est retiré (null). */
export const ctaSchema = z.pipe(
  z.transform((v: unknown) => (isRecord(v) && safeExternalUrl(v.url) === null ? null : v)),
  z.nullable(ctaObject),
);
export type Cta = z.infer<typeof ctaObject>;

export const hotspotSchema = z.extend(rectSchema, {
  id: z.string(),
  /** Titre et corps en texte riche restreint (voir @flowdsiml/core richText). */
  title: z._default(maxStr(200), ''),
  body: z._default(maxStr(4000), ''),
  placement: z._default(placementSchema, 'auto'),
  action: z._default(hotspotActionSchema, { type: 'next' }),
  cta: z._default(ctaSchema, null),
  pulse: z._default(z.boolean(), true),
  /** F1 : « beacon » = Walkthrough (pastille + bulle) ; « spotlight » = zone éclairée, reste assombri. */
  style: fallback(z.enum(['beacon', 'spotlight']), 'beacon'),
  /** A8 guide du Sandbox : sélecteur unique de l'élément visé sur une page HTML ; le rect sert de secours. */
  sel: nullOrDrop(maxStr(500)),
});
export type Hotspot = z.infer<typeof hotspotSchema>;

export const zoomSchema = z.object({
  x: between(0, 1),
  y: between(0, 1),
  scale: between(1, 4),
  /** L12-02 : « smooth » glisse depuis l'état précédent, « instant » saute directement. */
  transition: fallback(z.enum(['smooth', 'instant']), 'smooth'),
  /** L12-02 : l'étape suivante (sans zoom propre) garde ce zoom. */
  keep: fallback(z.boolean(), false),
});
export type Zoom = z.infer<typeof zoomSchema>;

export const imageRefSchema = z.object({
  url: z.string(),
  width: z.int().check(z.positive()),
  height: z.int().check(z.positive()),
});
export type ImageRef = z.infer<typeof imageRefSchema>;

// ─── Parcours : choix et règles de suite ─────────────────────────────────────

/**
 * F1 : destination d'un choix de parcours (étape, chapitre, fin de la démo ou lien).
 * L22-09 : « next » = étape suivante dans l'ordre courant (suit les réordonnancements).
 */
export const choiceActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('next') }),
  z.object({ type: z.literal('goto'), stepId: z.string() }),
  z.object({ type: z.literal('chapter'), chapterId: z.string() }),
  z.object({ type: z.literal('end') }),
  z.object({ type: z.literal('url'), url: httpsUrl() }),
]);
export type ChoiceAction = z.infer<typeof choiceActionSchema>;

/** F1 : choix de parcours (« Vous êtes conseiller → parcours A »). */
export const choiceSchema = z.object({ label: maxStr(80), action: choiceActionSchema });
export type Choice = z.infer<typeof choiceSchema>;

/**
 * L22 : règle de branchement automatique. En quittant l'étape (« Suivant »), la première règle dont
 * la condition est vraie choisit la destination ; sinon, étape suivante. Les conditions portent sur
 * les choix faits plus tôt dans la session (menu de choix) ou sur les réponses au quiz.
 */
/**
 * L25-10 : condition déclarative d'une règle de suite. Opérateurs en liste fermée ; aucune
 * expression n'est jamais évaluée (ni eval ni Function) : le lecteur compare des chaînes ou des nombres.
 * Sources : variable {{clé}}, réponse au menu de choix d'une étape, score du quiz (%), variante A/B.
 */
export const RULE_OPS = ['is', 'isNot', 'contains', 'lt', 'gt'] as const;
export type RuleOp = (typeof RULE_OPS)[number];
export const condSchema = z.strictObject({
  source: z.enum(['var', 'answer', 'score', 'ab']),
  key: z.optional(matching(KEY)),
  stepId: z.optional(maxStr(40)),
  op: z.enum(RULE_OPS),
  value: maxStr(200),
});
export type RuleCond = z.infer<typeof condSchema>;
export const ruleSchema = z.object({
  when: z.union([
    z.object({ choice: z.object({ stepId: z.string(), index: intBetween(0, 5) }) }),
    z.object({ quiz: z.object({ questionId: z.string(), answerId: z.string() }) }),
    z.object({ cond: condSchema }),
  ]),
  goto: choiceActionSchema,
});
export type Rule = z.infer<typeof ruleSchema>;

/**
 * L22-09 : règles de suite d'un menu de choix, telles que saisies dans l'éditeur. `rules` liste, dans
 * l'ordre, les réponses qui ont leur propre règle : leur destination est celle du choix (que la copie
 * d'une démo remappe déjà). Les autres réponses suivent `else`. Le lecteur lit seulement les choix.
 */
export const branchSchema = z.object({
  rules: z.catch(maxArray(intBetween(0, 5), 6), []),
  else: z.catch(choiceActionSchema, { type: 'next' }),
});
export type Branch = z.infer<typeof branchSchema>;

/** Liste dont chaque élément invalide est ignoré seul (un lien mal formé n'invalide pas la démo). */
function keepValid<T extends z.ZodMiniType>(item: T) {
  return (list: unknown[]): z.output<T>[] =>
    list.flatMap((c) => {
      const r = z.safeParse(item, c);
      return r.success ? [r.data] : [];
    });
}

// ─── Options d'une étape ─────────────────────────────────────────────────────

/** Image ajoutée par-dessus la capture d'une étape (position et taille relatives au cadre). */
export const imageLayerSchema = z.extend(rectSchema, {
  id: z.optional(maxStr(40)),
  path: z.optional(z.string()),
  url: z.optional(z.string()),
  name: z.optional(maxStr(120)),
  ratio: z.optional(positive()),
  keep: z.optional(z.boolean()),
  opacity: z.optional(between(10, 100)),
  rounded: z.optional(z.boolean()),
  shadow: z.optional(z.boolean()),
  alt: z.optional(maxStr(300)),
  decorative: z.optional(z.boolean()),
  hidden: z.optional(z.boolean()),
  group: z.optional(maxStr(40)),
});
export type ImageLayer = z.infer<typeof imageLayerSchema>;

/** Onglet de la capture (numéro d'ordre et titre). */
const tabSchema = z.object({ n: intBetween(1, 50), title: maxStr(120) });

/** F1 : options d'affichage d'une étape (pop-up, variante, menu de choix). */
export const stepOptionsSchema = z._default(
  z.object({
    /**
     * « popup » : carte centrée par-dessus l'écran précédent ; « screen » : écran plein ; « window » :
     * fenêtre image + texte sur la capture précédente voilée (EXT-02 §6.1).
     */
    display: fallback(z.enum(['screen', 'popup', 'window']), 'screen'),
    /** EXT-02 §6.1 : texte alternatif de l'image d'une étape « Fenêtre » (vide : image décorative). */
    imageAlt: fallback(maxStr(200), ''),
    variant: fallback(z.enum(['info', 'instruction']), 'info'),
    /** Fond d'une pop-up : capture précédente floutée, ou couleur unie. */
    background: fallback(z.enum(['blur', 'color']), 'blur'),
    bgColor: fallback(matching(HEX_COLOR), '#080808'),
    showIcon: fallback(z.boolean(), true),
    /** Libellé du bouton principal (vide = « Suivant »). */
    buttonLabel: fallback(maxStr(40), ''),
    /**
     * Lot B (recette UX §3.4) : adresse affichée dans le cadre du navigateur pour cette page (domaine et
     * chemin, lecture seule pour le visiteur). Préremplie à la capture, modifiable dans l'éditeur pour
     * masquer une adresse interne ; absente, l'adresse de la démo (cadre) s'affiche.
     */
    address: optionalOrDrop(maxStr(120)),
    /**
     * L30 / L64 §3 : textes rédigés par l'IA (génération, proposition appliquée ou rédaction automatique de
     * l'extension) : repère « IA » et « Généré par IA, à vérifier » dans l'éditeur jusqu'à la première saisie.
     */
    aiText: optionalOrDrop(z.boolean()),
    /** P2-3 : étape masquée, gardée dans l'éditeur et jamais publiée (absent du manifeste publié). */
    hidden: optionalOrDrop(z.boolean()),
    /**
     * Bulle sans emplacement : montrée au centre avec « Suivant », sans pastille, jamais pointée. « missing » : l'élément
     * cliqué était caché à la capture, l'auteur n'a pas encore placé la bulle ; « center » : il ne veut pas la placer.
     */
    anchor: optionalOrDrop(z.enum(['missing', 'center'])),
    /** L12-05 : libellé de « Précédent » dans la bulle (vide = thème) et affichage du bouton. */
    prevLabel: fallback(maxStr(24), ''),
    showPrev: fallback(z.boolean(), false),
    /** Écran de fin (dernière étape de texte) : bouton secondaire « Recommencer », affiché ou non, et son libellé (vide = « Recommencer »). */
    restartShow: fallback(z.boolean(), true),
    restartLabel: fallback(maxStr(30), ''),
    /** Choix invalides ignorés un par un (un lien mal formé n'invalide pas la démo). */
    choices: z.pipe(fallback(maxArray(z.unknown(), 6), []), z.transform(keepValid(choiceSchema))),
    /** L22-09 : règles de suite du menu de choix (absentes sur les menus créés avant L22). */
    branch: optionalOrDrop(branchSchema),
    /** L25-06 : onglet de la capture (numéro d'ordre et titre), écrit par l'extension. */
    tab: optionalOrDrop(tabSchema),
    /**
     * L25-02 : recadrage non destructif (zone gardée, relative à l'image d'origine). Hotspots,
     * flous, zoom et champ de la saisie sont relatifs au cadre recadré.
     */
    crop: optionalOrDrop(
      z.object({
        x: between(0, 1),
        y: between(0, 1),
        w: between(0.02, 1),
        h: between(0.02, 1),
      }),
    ),
    /**
     * Retours client du 24/11 §1 : images ajoutées par-dessus la capture, du dessous vers le dessus.
     * Éditeur : `path` (bucket captures) ; aperçu : `url` signée ; manifeste publié : les images sont
     * incrustées dans la capture, seuls la place et le texte alternatif restent (lecteurs d'écran).
     */
    images: optionalOrDrop(maxArray(imageLayerSchema, 10)),
    /**
     * L25-04/05 : animation jouée à l'arrivée sur l'étape, avant la bulle. Une seule par étape.
     * Saisie : texte (variables possibles) écrit dans le champ repéré ; défilement : la capture pleine
     * page défile jusqu'à la position d'arrivée (distance en pixels de l'image).
     */
    animation: optionalOrDrop(
      z.discriminatedUnion('type', [
        z.object({
          type: z.literal('typing'),
          text: maxStr(200),
          field: z._default(
            z.nullable(z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })),
            null,
          ),
          fieldLabel: z._default(maxStr(80), ''),
          speed: fallback(z.enum(['slow', 'normal', 'fast']), 'normal'),
        }),
        z.object({
          type: z.literal('scroll'),
          direction: fallback(z.enum(['down', 'up']), 'down'),
          distance: between(0, 30000),
          duration: fallback(z.union([z.literal(0.6), z.literal(1.2), z.literal(2)]), 1.2),
        }),
      ]),
    ),
    /** L25-06 : onglet d'origine de la capture, gardé quand l'éditeur rattache l'étape à un autre onglet. */
    tabCaptured: optionalOrDrop(tabSchema),
    /** L25-06 : onglets affichés dans la barre du navigateur (absent : affichés). */
    showTabs: optionalOrDrop(z.boolean()),
    /**
     * L25-01 : capture de la page entière (animation de défilement). `path` dans l'éditeur (stockage),
     * `url` dans le manifeste publié ; `top` et `viewportHeight` en pixels de l'image.
     */
    fullPage: optionalOrDrop(
      z.object({
        path: z.optional(z.string()),
        url: z.optional(z.string()),
        width: positive(),
        height: positive(),
        top: z.number().check(z.minimum(0)),
        viewportHeight: positive(),
        /** Zones masquées sur la page, places relatives à la page (éditeur ; incrustées dans l'image publiée). */
        masks: z.optional(z.array(maskSchema)),
      }),
    ),
    /** L25-10 : « Sinon, aller à » des règles de suite (absent : étape suivante). */
    rulesElse: optionalOrDrop(choiceActionSchema),
    /** L22 : règles de branchement automatique (une règle invalide est ignorée seule). */
    rules: z.pipe(fallback(maxArray(z.unknown(), 10), []), z.transform(keepValid(ruleSchema))),
  }),
  {
    display: 'screen',
    imageAlt: '',
    variant: 'info',
    background: 'blur',
    bgColor: '#080808',
    showIcon: true,
    buttonLabel: '',
    prevLabel: '',
    showPrev: false,
    restartShow: true,
    restartLabel: '',
    choices: [],
    rules: [],
  },
);
export type StepOptions = z.infer<typeof stepOptionsSchema>;
export type StepAnimation = NonNullable<StepOptions['animation']>;

// ─── Contenus d'une étape ────────────────────────────────────────────────────

/** Deux textes courts « Avant » et « Après », vides par défaut. */
const beforeAfterTexts = (max: number) =>
  fallback(z.object({ before: fallback(maxStr(max), ''), after: fallback(maxStr(max), '') }), {
    before: '',
    after: '',
  });

/**
 * L17 : étape Avant / Après. L'image principale de l'étape est « Maintenant » ; `before` est la
 * capture « Avant » (ses zones floutées dans `beforeBlurs`). Disposition : côte à côte, curseur ou
 * bascule (imposée sous 640 px par le lecteur).
 */
export const beforeAfterSchema = z.object({
  layout: fallback(z.enum(['side', 'slider', 'toggle']), 'side'),
  labels: beforeAfterTexts(20),
  notes: beforeAfterTexts(140),
  before: imageRefSchema,
  beforeBlurs: fallback(z.array(maskSchema), []),
});
export type BeforeAfter = z.infer<typeof beforeAfterSchema>;

/** L17 : terme du glossaire du workspace (nouveau terme, ancien terme barré, autres formes). */
export const glossaryTermSchema = z.object({
  term: sizedStr(1, 60),
  oldTerm: nullOrDrop(maxStr(60)),
  definition: sizedStr(1, 140),
  forms: fallback(maxArray(sizedStr(1, 60), 10), []),
});
export type GlossaryTerm = z.infer<typeof glossaryTermSchema>;

export { videoSchema, type VideoStep } from './video';

/** A8 : page HTML capturée (servie en iframe srcdoc sandbox) et ses opérations. */
/** L25-07 : style en liste blanche stricte (aucune chaîne CSS libre). */
export const htmlStyleSchema = z.strictObject({
  color: z.optional(matching(/^#[0-9A-Fa-f]{6}$/)),
  background: z.optional(matching(/^#[0-9A-Fa-f]{6}$/)),
  fontSize: z.optional(between(8, 96)),
  fontWeight: z.optional(z.enum(['400', '600', '700'])),
});
/** L25-08 : graphique redessiné par le lecteur (valeurs toujours écrites). */
export const htmlChartSchema = z.strictObject({
  type: z.enum(['bar', 'line', 'donut']),
  rows: z
    .array(z.strictObject({ label: maxStr(40), value: z.number() }))
    .check(z.minLength(1), z.maxLength(12)),
  title: z.optional(maxStr(120)),
});
export type HtmlChartValue = z.infer<typeof htmlChartSchema>;
export const htmlOpSchema = z.object({
  id: maxStr(40),
  sel: sizedStr(1, 500),
  op: z.enum(['text', 'hide', 'blur', 'link', 'image', 'remove', 'style', 'chart', 'mask', 'extlink']),
  fit: z.optional(z.enum(['contain', 'cover'])),
  sels: z.optional(z.array(sizedStr(1, 500)).check(z.minLength(1), z.maxLength(200))),
  value: z.optional(z.union([maxStr(5000), htmlStyleSchema, htmlChartSchema])),
  before: z.optional(maxStr(5000)),
  scope: z._default(z.enum(['step', 'all']), 'step'),
  group: z.optional(maxStr(40)),
});
export type HtmlOp = z.infer<typeof htmlOpSchema>;
export const htmlStepSchema = z.object({
  url: z.string(),
  ops: z.pipe(
    z._default(maxArray(z.catch(htmlOpSchema, null as never), 500), []),
    z.transform((a: HtmlOp[]) => a.filter(Boolean)),
  ),
  title: z._default(maxStr(200), ''),
  viewport: nullOrDrop(z.object({ w: z.number(), h: z.number() })),
  /** Défilement de la page à la capture, en px de la page ; absent : page ouverte en haut. */
  scroll: nullOrDrop(z.object({ x: z.number(), y: z.number() })),
  /** Liens de la page déjà résolus vers une autre page de la démo (liaison automatique). */
  links: fallback(maxArray(z.object({ sel: maxStr(500), step: maxStr(40) }), 300), []),
  /**
   * Enregistrement rejouable (document, scripts, réponses), démos guidées comprises (D16). `keep` : ancien
   * choix de l'auteur, ignoré à la lecture (tous les scripts s'exécutent). Absent : page inerte (défaut).
   */
  live: nullOrDrop(z.object({ url: z.string(), keep: z._default(maxArray(maxStr(8), 200), []) })),
  /** Page toujours montrée en copie fixe : le lecteur dit que certains éléments ne réagissent pas. */
  fixed: z.optional(z.catch(z.boolean(), false)),
});
export type HtmlStep = z.infer<typeof htmlStepSchema>;

/** A8 : réglages d'une démo Sandbox (navigation libre). */
export const sandboxSchema = z.object({
  start: z._default(z.nullable(z.string()), null),
  autoLink: z._default(z.boolean(), true),
  unlinked: fallback(z.enum(['toast', 'none', 'highlight']), 'toast'),
  guide: z._default(z.boolean(), false),
  keyPages: z._default(maxArray(z.string(), 200), []),
  /** A8 : ordre du guide optionnel, une bulle (hotspot d'une page HTML) par étape. */
  guideSteps: fallback(
    maxArray(
      z.object({
        page: maxStr(40),
        hotspot: maxStr(40),
        advance: fallback(z.enum(['click', 'next']), 'click'),
      }),
      30,
    ),
    [],
  ),
});
export type GuideStep = SandboxSettings['guideSteps'][number];
export type SandboxSettings = z.infer<typeof sandboxSchema>;

// ─── Voix off et projecteur ──────────────────────────────────────────────────

/** L28 035 : voix off d'une étape (piste publiée, sous-titres, lancement à l'arrivée sur l'étape). */
export const voiceSchema = z.object({
  // Chemin publié, ou adresse signée dans l'Aperçu de l'éditeur (plus longue)
  src: maxStr(2048),
  durationMs: intBetween(1, 120000),
  transcript: maxStr(4000),
  autoplay: z._default(z.boolean(), true),
});
export type Voice = z.infer<typeof voiceSchema>;

/**
 * EXT-02 §6.4 : réglages de la voix off pour toute la démo. `captions` : sous-titres affichés par défaut
 * (le visiteur garde son bouton et la touche C) ; `player` : lecteur dans la bulle, boutons de la barre, ou
 * orbe (Orbe v4) ; `orbLook` : affichage de l'orbe quand le lecteur est clair (Médaillon, Aura, Nacre) ;
 * `orbPlace` (L62) : coin du cadre où se pose l'orbe, sinon sa place automatique ; le visiteur peut le déplacer.
 */
export const ORB_PLACES = ['auto', 'top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;
export type OrbPlace = (typeof ORB_PLACES)[number];
export const voiceSettingsSchema = z.object({
  captions: fallback(z.boolean(), true),
  player: fallback(z.enum(['bubble', 'bar', 'orb']), 'bubble'),
  orbLook: fallback(z.enum(['medallion', 'aura', 'pearl']), 'aura'),
  orbPlace: fallback(z.enum(ORB_PLACES), 'auto'),
});
export type VoiceSettings = z.infer<typeof voiceSettingsSchema>;

/**
 * EXT-02 §6.3 : projecteur libre (réglage de toute la démo, absent s'il est désactivé). `size` : diamètre du
 * halo en px à l'échelle d'une capture de 1 280 px ; `dim` : assombrissement du reste, en % ;
 * `fixedOnReducedMotion` : halo fixe sur l'élément de l'étape si le visiteur préfère moins d'animations.
 */
export const FREE_SPOTLIGHT = {
  size: { min: 120, max: 400, initial: 220 },
  dim: { min: 20, max: 80, initial: 55 },
} as const;
export const freeSpotlightSchema = z.object({
  size: fallback(between(120, 400), 220),
  dim: fallback(between(20, 80), 55),
  fixedOnReducedMotion: fallback(z.boolean(), true),
});
export type FreeSpotlight = z.infer<typeof freeSpotlightSchema>;
/** Rayon du halo à l'écran : il rétrécit avec la capture, jamais sous 64 px de diamètre. */
export const freeSpotlightRadius = (size: number, shotWidth: number) =>
  Math.max(32, (size / 2) * (shotWidth / 1280));

// ─── Étape ───────────────────────────────────────────────────────────────────

export const stepSchema = z.object({
  id: z.string(),
  chapterId: z._default(z.nullable(z.string()), null),
  kind: z.enum(['image', 'text', 'html', 'before_after', 'video']),
  /** F7 : pour kind = video (null si le fichier manque). */
  video: nullOrDrop(videoSchema),
  /** L28 035 : voix off (toutes les étapes ; pour une vidéo, elle remplace la piste son). */
  voice: nullOrDrop(voiceSchema),
  /** A8 : pour kind = html (null si la page manque). */
  html: nullOrDrop(htmlStepSchema),
  /** L17 : pour kind = before_after (null si la capture « Avant » manque). */
  beforeAfter: nullOrDrop(beforeAfterSchema),
  /** Pour kind = image (MVP). */
  image: z._default(z.nullable(imageRefSchema), null),
  /** Pour kind = html (V2) : URL du snapshot assaini. */
  snapshotUrl: z._default(z.nullable(z.string()), null),
  /** L29 §3.5 : texte alternatif de la capture saisi dans l'éditeur (sinon texte construit). */
  alt: optionalOrDrop(maxStr(250)),
  /** Pour kind = text : écran de titre / transition. */
  title: z._default(maxStr(200), ''),
  body: z._default(maxStr(4000), ''),
  hotspots: z._default(z.array(hotspotSchema), []),
  blurs: z._default(z.array(maskSchema), []),
  zoom: z._default(z.nullable(zoomSchema), null),
  /** Formulaire de lead affiché avant cette étape. */
  gateFormId: z._default(z.nullable(z.string()), null),
  cta: z._default(ctaSchema, null),
  options: stepOptionsSchema,
});
export type Step = z.infer<typeof stepSchema>;

// ─── Quiz ────────────────────────────────────────────────────────────────────

/**
 * F2 : question de quiz (réponses : 2 à 6 ; vrai/faux : 2 réponses fixes). L19 : en mode Sondage,
 * note de 0 à 10 (nps) et réponse écrite (text, 500 caractères), sans réponses proposées.
 */
export const quizQuestionSchema = z.object({
  id: z.string(),
  type: z.enum(['single', 'multiple', 'truefalse', 'nps', 'text']),
  prompt: maxStr(200),
  answers: z._default(
    maxArray(z.object({ id: z.string(), label: maxStr(200), correct: z._default(z.boolean(), false) }), 6),
    [],
  ),
  explanation: z._default(maxStr(1000), ''),
  stepId: z._default(z.nullable(z.string()), null),
  points: z._default(intBetween(1, 100), 1),
});
export type QuizQuestion = z.infer<typeof quizQuestionSchema>;

/** F2 : quiz de validation du module (ou sondage : même moteur, sans bonne réponse ni seuil). */
export const quizSchema = z.object({
  mode: fallback(z.enum(['quiz', 'survey']), 'quiz'),
  threshold: z._default(intBetween(0, 100), 70),
  /** 0 = illimitées. */
  attempts: z._default(intBetween(0, 5), 3),
  feedback: fallback(z.enum(['each', 'end']), 'each'),
  shuffle: z._default(z.boolean(), true),
  required: z._default(z.boolean(), true),
  questions: z.array(quizQuestionSchema).check(z.minLength(1)),
});
export type Quiz = z.infer<typeof quizSchema>;

export const chapterSchema = z.object({ id: z.string(), title: maxStr(120) });
export type Chapter = z.infer<typeof chapterSchema>;

// ─── Thème et cadre ──────────────────────────────────────────────────────────

/** L25-03 : cadre du navigateur (style, barre d'adresse, onglets, boutons de fenêtre, téléphone). */
export const frameSchema = z.object({
  style: fallback(z.enum(['light', 'dark', 'minimal', 'none']), 'light'),
  addressBar: fallback(z.boolean(), true),
  address: fallback(maxStr(120), ''),
  tabs: fallback(z.boolean(), false),
  tabTitle: fallback(maxStr(80), ''),
  windowButtons: fallback(z.boolean(), true),
  /** Démo mobile (L21) : cadre du téléphone affiché. */
  phone: fallback(z.boolean(), true),
});
export type Frame = z.infer<typeof frameSchema>;
export const DEFAULT_FRAME: Frame = frameSchema.parse({});

export const themeSchema = z.object({
  // Valeurs par défaut = tokens --fd-player-* (packages/ui/src/tokens.ts)
  // Charte DSI des Missions Locales (refonte) : prune, framboise, fond ardoise 100
  primary: z._default(z.string(), '#A3195B'),
  hotspot: z._default(z.string(), '#D60B52'),
  background: z._default(z.string(), '#EEF2F6'),
  surface: z._default(z.string(), '#FFFFFF'),
  text: z._default(z.string(), '#080808'),
  /** L18 : texte des boutons sur la couleur principale (noir sur le Vert DSI, par exemple). */
  onPrimary: fallback(z.string(), '#FFFFFF'),
  fontFamily: z._default(z.string(), "'Plus Jakarta Sans', system-ui, sans-serif"),
  radius: z._default(between(0, 32), 20),
  /** L18 : arrondi des boutons (999 = pilule). */
  buttonRadius: fallback(between(0, 999), 999),
  logoUrl: z._default(z.nullable(z.string()), null),
  /** L18 : police importée dans la médiathèque (WOFF2, https), utilisée sous le nom CUSTOM_FONT. */
  fontUrl: nullOrDrop(z.string().check(z.startsWith('https://'))),
  showBranding: z._default(z.boolean(), true),
  /** Fond dégradé du lecteur (maquette editeur.html, onglet Design › Cadre). */
  backgroundGradient: z._default(z.boolean(), false),
  /**
   * Barre de progression du lecteur (éditeur › Réglages). false : le trait n'est plus affiché ; le
   * compteur « 2 / 8 » et l'annonce de l'avancement restent. Absent des manifestes plus anciens : affichée.
   */
  progress: fallback(z.boolean(), true),
  /**
   * L25-03 : cadre du navigateur autour des captures (toute la démo). Absent dans les manifestes
   * publiés avant L25 : pas de cadre. L'adresse affichée n'est jamais celle de la capture d'office :
   * seule une adresse saisie dans l'éditeur est publiée.
   */
  frame: optionalOrDrop(frameSchema),
});
export type Theme = z.infer<typeof themeSchema>;

// ─── Variables, formulaires, jeu de données ─────────────────────────────────

export const variableSchema = z.object({
  key: matching(KEY),
  label: z._default(maxStr(80), ''),
  default: z._default(maxStr(200), ''),
});
export type Variable = z.infer<typeof variableSchema>;

export const formFieldSchema = z.object({
  key: matching(KEY),
  label: maxStr(80),
  type: z.enum(['email', 'text', 'tel']),
  required: z._default(z.boolean(), false),
});
export const formSchema = z.object({
  id: z.string(),
  title: maxStr(120),
  description: z._default(maxStr(500), ''),
  submitLabel: z._default(maxStr(40), 'Continuer'),
  fields: z.array(formFieldSchema).check(z.minLength(1)),
  consentText: z._default(maxStr(500), ''),
  skippable: z._default(z.boolean(), false),
});
export type LeadForm = z.infer<typeof formSchema>;

/** L25-09 : liaison d'une colonne (élément d'une étape HTML, graphique, variable). */
export const datasetBindingSchema = z.object({
  column: maxStr(60),
  kind: z.enum(['element', 'chart', 'variable']),
  stepId: z.optional(maxStr(40)),
  sel: z.optional(maxStr(500)),
  opId: z.optional(maxStr(40)),
  key: z.optional(maxStr(40)),
  label: z.optional(maxStr(120)),
});
export type DatasetBinding = z.infer<typeof datasetBindingSchema>;
export const datasetSchema = z.object({
  columns: maxArray(maxStr(60), 20),
  rows: maxArray(maxArray(maxStr(200), 20), 1000),
  bindings: z.pipe(
    z._default(maxArray(z.catch(datasetBindingSchema, null as never), 40), []),
    z.transform((a: DatasetBinding[]) => a.filter(Boolean)),
  ),
  rowMode: fallback(z.enum(['link', 'first']), 'first'),
  linkColumn: z._default(z.nullable(maxStr(60)), null),
  /** Version publiée : lignes réduites à ce que tout visiteur voit ; la ligne d'un visiteur se demande au serveur (dataset_row). */
  remote: z.optional(z.boolean()),
});
export type Dataset = z.infer<typeof datasetSchema>;

// ─── Manifeste publié ────────────────────────────────────────────────────────

export const manifestSchema = z.object({
  schemaVersion: z.literal(MANIFEST_SCHEMA_VERSION),
  demoId: z.string(),
  versionId: z.string(),
  workspaceId: z.string(),
  /** PLY-01 : nom du workspace (en-tête du lecteur, « Données traitées par … »). Absent avant la migration 131500. */
  workspaceName: fallback(maxStr(120), ''),
  /** F7 : démo capturée au format mobile (cadre téléphone, feuille du bas, « Touchez »). */
  device: fallback(z.enum(['desktop', 'mobile']), 'desktop'),
  viewport: nullOrDrop(z.object({ w: z.number(), h: z.number() })),
  /** A8 : démo guidée ou Sandbox (navigation libre entre pages HTML reliées). */
  kind: fallback(z.enum(['guided', 'sandbox']), 'guided'),
  sandbox: nullOrDrop(sandboxSchema),
  /** r108 : vignette choisie (« assets/cover-… »), pour les catalogues ; absente : image de la 1re étape. */
  cover: nullOrDrop(z.string().check(z.regex(/^assets\/cover-[\w.-]+$/))),
  voice: fallback(voiceSettingsSchema, {
    captions: true,
    player: 'bubble',
    orbLook: 'aura',
    orbPlace: 'auto',
  }),
  spotlight: nullOrDrop(freeSpotlightSchema),
  title: z.string(),
  locale: z._default(z.string(), 'fr'),
  publishedAt: z.string(),
  theme: themeSchema,
  variables: z._default(z.array(variableSchema), []),
  chapters: z._default(z.array(chapterSchema), []),
  steps: z.array(stepSchema).check(z.minLength(1)),
  forms: z._default(z.array(formSchema), []),
  /** Sites autorisés à embarquer la démo (vide = tous), en empreintes une fois publiés. Contrôle côté player, contournable. */
  allowedEmbedOrigins: z._default(z.array(z.string()), []),
  /** F1 : checklist de progression (un élément par chapitre, sinon par étape) dans le player. */
  checklist: nullOrDrop(
    z.object({
      title: z._default(maxStr(80), ''),
      position: fallback(z.enum(['left', 'right', 'collapsed']), 'right'),
    }),
  ),
  /** F1 : lecture automatique (avance seule après delayMs, avec pause). */
  autoplay: nullOrDrop(
    z.object({
      enabled: z._default(z.boolean(), false),
      delayMs: z._default(intBetween(1500, 30000), 4000),
    }),
  ),
  /** F2 : quiz après la dernière étape (null si le module n'en a pas). */
  quiz: nullOrDrop(quizSchema),
  /** Bouton d'action du client, affiché en permanence dans la barre du player (P6). */
  cta: z._default(ctaSchema, null),
  /** P13 : politique de confidentialité du workspace (https), affichée sous les formulaires de lead. */
  privacyUrl: nullOrDrop(httpsUrl()),
  /**
   * L17 : termes du glossaire présents dans la démo (préfiltre serveur), null si le soulignement est
   * désactivé pour le workspace ou la démo. Un terme invalide est ignoré seul.
   */
  glossary: z.pipe(
    nullOrDrop(maxArray(z.unknown(), 500)),
    z.transform((list: unknown[] | null) => (list === null ? null : keepValid(glossaryTermSchema)(list))),
  ),
  /**
   * L18 : test A/B en cours (une seule bulle par démo). Le lecteur tire la variante une fois par
   * visiteur (A ou B, mémorisée localement) et marque ses événements (props.abt, props.abv).
   */
  ab: nullOrDrop(
    z.object({
      testId: z.string(),
      hotspotId: z.string(),
      splitB: intBetween(10, 90),
      b: z.object({
        title: z._default(maxStr(200), ''),
        body: z._default(maxStr(4000), ''),
        cta: z._default(ctaSchema, null),
      }),
    }),
  ),
  /**
   * L25-09 : jeu de données publié, réduit aux colonnes liées (et à la colonne de correspondance).
   * Ligne choisie selon le lien personnalisé (colonne = variable) ou toujours la première.
   */
  dataset: nullOrDrop(datasetSchema),
  /** URL de l'endpoint d'ingestion analytics. */
  trackUrl: z._default(z.nullable(z.string()), null),
});
export type Manifest = z.infer<typeof manifestSchema>;

export function parseManifest(input: unknown): Manifest {
  return manifestSchema.parse(input);
}

// ─── Événements analytics ────────────────────────────────────────────────────

/** Événements analytics émis par le player. */
export const eventTypeSchema = z.enum([
  'demo_view',
  'step_view',
  'hotspot_click',
  'cta_click',
  'form_view',
  'form_submit',
  'demo_complete',
  // A8 : guide optionnel du Sandbox
  'guide_step',
  'guide_done',
  'guide_skip',
]);
export type EventType = z.infer<typeof eventTypeSchema>;

export const trackEventSchema = z.object({
  type: eventTypeSchema,
  stepId: z.optional(z.nullable(z.string())),
  hotspotId: z.optional(z.nullable(z.string())),
  stepIndex: z.optional(z.int().check(z.minimum(0))),
  props: z.optional(z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]))),
  at: z.optional(z.string()),
});
const sessionKey = () => sizedStr(8, 64);
export const trackBatchSchema = z.object({
  demoId: z.uuid(),
  versionId: z.uuid(),
  linkToken: z.optional(z.nullable(maxStr(64))),
  visitorId: sessionKey(),
  sessionId: sessionKey(),
  referrer: z.optional(z.nullable(maxStr(500))),
  embedOrigin: z.optional(z.nullable(maxStr(300))),
  events: z.array(trackEventSchema).check(z.minLength(1), z.maxLength(50)),
});
export type TrackBatch = z.infer<typeof trackBatchSchema>;
