/** Orbe v4 : les dix états (spec d'intégration §4) et les trois affichages sur fond clair. */
export const ORB_STATES = [
  'stopped',
  'connecting',
  'listening',
  'moving',
  'receiving',
  'thinking',
  'searching',
  'speaking',
  'paused',
  'error',
] as const;
export type OrbState = (typeof ORB_STATES)[number];
/** B : Médaillon, C : Aura (par défaut), D : Nacre. */
export type OrbLook = 'B' | 'C' | 'D';
/** Valeur enregistrée (manifeste, profil) → affichage de la v4. */
export const ORB_LOOKS = { medallion: 'B', aura: 'C', pearl: 'D' } as const;
export type OrbLookName = keyof typeof ORB_LOOKS;
export const lookOf = (name: string | null | undefined): OrbLook =>
  ORB_LOOKS[(name ?? 'aura') as OrbLookName] ?? 'C';
/** Le globe occupe 56 % de la largeur du canvas (SPHERE_NDC de la v4) : le reste est pour le halo. */
export const SPHERE_NDC = 0.56;
export const stageSize = (size: number) => Math.round(size / SPHERE_NDC);
