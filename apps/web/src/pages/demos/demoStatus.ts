import type { StatusTone } from '@flowdsiml/ui';

/** Statuts affichés d'une démo (BADGE-01). « scheduled » et « expired » sont prévus par l'UX, pas encore produits. */
export type DemoStatusKey = 'draft' | 'published' | 'archived' | 'modified' | 'scheduled' | 'expired';

/** BADGE-01 : famille de la pastille de chaque statut de démo (spec INVITE-01 §8, inventaire). */
export const DEMO_STATUS_TONE: Record<DemoStatusKey, StatusTone> = {
  published: 'success',
  scheduled: 'info',
  modified: 'attention',
  expired: 'danger',
  draft: 'neutral',
  archived: 'neutral',
};
