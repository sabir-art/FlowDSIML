/** L19b : « page » = lecteur affiché dans la page publique. */
export type Source = 'direct' | 'embed' | 'link' | 'page';
export interface WsAnalytics {
  views: number;
  visitors: number;
  completions: number;
  ctaClicks: number;
  leads: number;
  daily: Array<{ day: string; views: number; completions: number }>;
  sources: Record<Exclude<Source, 'page'>, number> & { page?: number };
  /** L48-D : vues par type d'appareil et par navigateur (migration 150000). */
  devices?: Record<string, number>;
  browsers?: Record<string, number>;
  /** L19 : visiteurs du segment appliqué (null sans segment). */
  segmentVisitors?: number | null;
}
export interface Session {
  session_id: string;
  demo_id: string;
  source: Source;
  started_at: string;
  duration_s: number;
  max_step: number | null;
  completed: boolean;
  steps_total: number;
  has_lead?: boolean;
  lead_email: string | null;
  lead_fields: Record<string, unknown> | null;
}
export type Tab = 'overview' | 'demos' | 'sessions' | 'leads' | 'live' | 'tests' | 'segments' | 'alerts';
/** L48-D §1 : onglets rangés dans le menu « Plus » (routes inchangées). */
export const MORE: Tab[] = ['live', 'tests', 'segments', 'alerts'];
/** Onglets où la barre de filtres (segment) s'applique. */
// Lot 3 (L19 §1) : « Sondages et tests » lit aussi la barre de filtres (Temps réel et Alertes restent hors filtres)
export const FILTERED: Tab[] = ['overview', 'demos', 'sessions', 'leads', 'tests', 'segments'];
export const PERIODS = [7, 30, 90] as const;
export const PAGE = 25;
/** L48-D §2 : au-delà, le menu Démo a un champ de recherche. */
export const SEARCH_MIN = 10;
