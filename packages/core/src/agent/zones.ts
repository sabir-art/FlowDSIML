/**
 * Assistant agent (docs/tech/assistant-agent.md §1.8, AGENT-01 §1.6) : matrice des droits par zone de la démo ouverte.
 * Fixée par le produit ; la Console (« Modèles IA › Droits de l'agent ») peut baisser un niveau, et le monter seulement
 * jusqu'au plafond du code (`max`). Ni l'espace ni la personne ne la règlent.
 */

/** Niveaux d'une zone, du plus faible au plus fort. */
export const ZONE_LEVELS = ['none', 'L', 'M', 'C'] as const;
export type ZoneLevel = (typeof ZONE_LEVELS)[number];
export const levelRank = (l: ZoneLevel) => ZONE_LEVELS.indexOf(l);

export const ZONE_IDS = [
  'editor.content',
  'editor.media',
  'editor.blur',
  'editor.links',
  'editor.quiz_form',
  'editor.voice',
  'editor.design',
  'editor.variables',
  'comments',
  'preview',
  'analytics',
  'leads',
  'visitors',
  'share',
  'publish',
  'outside',
] as const;
export type ZoneId = (typeof ZONE_IDS)[number];

export interface Zone {
  id: ZoneId;
  /** Niveau par défaut (AGENT-01 §1.6). Le niveau d'une zone est celui de son action la plus forte. */
  level: ZoneLevel;
  /** Plafond que la Console ne peut pas dépasser. `none` ou égal au défaut : zone « dure ». */
  max: ZoneLevel;
  /** Outils C permis quand la zone est au niveau M (suppressions annulables de la zone, §1.8). */
  namedC: readonly string[];
  /** Gestes toujours interdits ou « explique seulement » : identifiants de chemins d'interface (paths.ts). */
  never: readonly string[];
}

export const ZONES: readonly Zone[] = [
  {
    id: 'editor.content',
    level: 'M',
    max: 'M',
    namedC: ['delete_steps', 'delete_chapter', 'delete_hotspots', 'delete_cta', 'move_steps', 'set_texts'],
    never: [],
  },
  { id: 'editor.media', level: 'M', max: 'M', namedC: ['delete_image_layer'], never: ['capture.new'] },
  { id: 'editor.blur', level: 'M', max: 'M', namedC: [], never: ['editor.blur.remove'] },
  { id: 'editor.links', level: 'M', max: 'M', namedC: ['unlink'], never: [] },
  {
    id: 'editor.quiz_form',
    level: 'M',
    max: 'M',
    namedC: ['delete_questions', 'delete_quiz', 'delete_form'],
    never: ['editor.form.personalField'],
  },
  { id: 'editor.voice', level: 'C', max: 'C', namedC: [], never: [] },
  { id: 'editor.design', level: 'M', max: 'M', namedC: [], never: [] },
  { id: 'editor.variables', level: 'M', max: 'M', namedC: ['delete_variable'], never: [] },
  { id: 'comments', level: 'L', max: 'L', namedC: [], never: ['comments.publish'] },
  { id: 'preview', level: 'L', max: 'L', namedC: [], never: ['preview.open'] },
  { id: 'analytics', level: 'L', max: 'L', namedC: [], never: ['analytics.export'] },
  { id: 'leads', level: 'M', max: 'M', namedC: [], never: ['leads.export', 'leads.delete'] },
  { id: 'visitors', level: 'L', max: 'L', namedC: [], never: ['visitors.export'] },
  { id: 'share', level: 'C', max: 'C', namedC: [], never: ['share.invite'] },
  { id: 'publish', level: 'C', max: 'C', namedC: [], never: ['demo.delete'] },
  {
    id: 'outside',
    level: 'none',
    max: 'none',
    namedC: [],
    never: ['workspace.members', 'workspace.settings'],
  },
];

export const zoneById = (id: ZoneId): Zone => ZONES.find((z) => z.id === id)!;

/** Niveaux effectifs : défaut du code, puis réglage de la Console borné par le plafond `max`. */
export type ZonePolicy = Partial<Record<ZoneId, ZoneLevel>>;
export function effectiveLevels(policy: ZonePolicy = {}): Record<ZoneId, ZoneLevel> {
  const out = {} as Record<ZoneId, ZoneLevel>;
  for (const z of ZONES) {
    const set = policy[z.id];
    out[z.id] = set && levelRank(set) <= levelRank(z.max) ? set : z.level;
  }
  return out;
}
