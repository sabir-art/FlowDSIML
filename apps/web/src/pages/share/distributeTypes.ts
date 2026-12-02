import type { Tables } from '@flowdsiml/supabase-types';
import { type Manifest } from '@flowdsiml/manifest';
import type { ScormVersion } from './scormPackage';

/** Démo ouverte dans « Diffuser » : sa version publiée, son manifeste, les domaines autorisés. */
export interface DemoInfo {
  demo: Tables<'demos'>;
  version: { id: string; number: number; published_at: string | null } | null;
  manifest: Manifest | null;
  allowed: string[];
}

export interface ScormSettings {
  version: ScormVersion;
  criterion: 'steps' | 'quiz';
  min: number;
  stats: boolean;
}
