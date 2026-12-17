/**
 * Lot 2 (F4 §3) : sections du centre (Parcours, Collection, Automatique), sans rendu. Même format que
 * `draft.sections` validé en base par center_draft_valid (migration 20261217170000).
 */
import type { CenterDraft } from './centerDraft';

export type AutoRule = { by: 'tag'; tagIds: string[] } | { by: 'recent'; days: number };
export type DraftSection =
  | { id: string; type: 'path'; pathId: string; visible: boolean }
  | { id: string; type: 'collection'; title: string; visible: boolean; demoIds: string[] }
  | { id: string; type: 'auto'; title: string; visible: boolean; rule: AutoRule; limit?: number };
export type ModuleSection = Exclude<DraftSection, { type: 'path' }>;

/** Bornes de la base (center_draft_valid). */
export const SECTION_LIMITS = {
  sections: 30,
  title: 120,
  demos: 60,
  tags: 10,
  days: [1, 365],
  limit: [1, 24],
} as const;
export const AUTO_DEFAULT = { days: 30, limit: 12 } as const;

/**
 * Sections du brouillon. Un centre d'avant le lot 2 n'a que `paths` : chaque formation devient une section
 * Parcours (son identifiant de section est celui de la formation, comme côté serveur).
 */
export function sectionsOf(d: CenterDraft): DraftSection[] {
  if (d.sections) return d.sections;
  return (d.paths ?? []).map((p) => ({ id: p.id, type: 'path', pathId: p.id, visible: p.visible }));
}

/**
 * Applique une liste de sections au brouillon. `paths` suit toujours l'ordre et la visibilité des Parcours.
 * Tant qu'il n'y a que des Parcours et que le brouillon n'avait pas de `sections`, seule `paths` change : un centre
 * existant n'écrit pas de nouvelle clé pour un simple réordonnancement.
 */
export function applySections(d: CenterDraft, secs: DraftSection[]): Partial<CenterDraft> {
  const paths = secs.flatMap((s) => (s.type === 'path' ? [{ id: s.pathId, visible: s.visible }] : []));
  if (!d.sections && secs.every((s) => s.type === 'path')) return { paths };
  return { sections: secs, paths };
}

/** Recale les Parcours sur les formations de l'espace : formation supprimée retirée, nouvelle ajoutée masquée. */
export function syncPathSections(secs: DraftSection[], pathIds: string[]): DraftSection[] {
  const kept = secs.filter((s) => s.type !== 'path' || pathIds.includes(s.pathId));
  const known = new Set(kept.flatMap((s) => (s.type === 'path' ? [s.pathId] : [])));
  return [
    ...kept,
    ...pathIds
      .filter((id) => !known.has(id))
      .map((id) => ({ id, type: 'path' as const, pathId: id, visible: false })),
  ];
}

/** Déplace la section `i` d'un cran (Alt + flèches, boutons) ou à la position `to` (glisser). */
export function moveSection<T>(list: T[], i: number, to: number): T[] {
  if (to < 0 || to >= list.length || to === i) return list;
  const next = [...list];
  const [it] = next.splice(i, 1);
  next.splice(to, 0, it!);
  return next;
}

/** Section Collection ou Automatique enregistrable (mêmes règles que la base). */
export function sectionValid(s: ModuleSection): boolean {
  const title = s.title.trim();
  if (!title || title.length > SECTION_LIMITS.title) return false;
  if (s.type === 'collection')
    return s.demoIds.length <= SECTION_LIMITS.demos && new Set(s.demoIds).size === s.demoIds.length;
  if (s.limit !== undefined && !(Number.isInteger(s.limit) && s.limit >= 1 && s.limit <= 24)) return false;
  if (s.rule.by === 'tag') return s.rule.tagIds.length >= 1 && s.rule.tagIds.length <= SECTION_LIMITS.tags;
  return Number.isInteger(s.rule.days) && s.rule.days >= 1 && s.rule.days <= 365;
}

/** Nouvel identifiant de section (format uuid attendu par la base). */
export const newSectionId = () => crypto.randomUUID();
