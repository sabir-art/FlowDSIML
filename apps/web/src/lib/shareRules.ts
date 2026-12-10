/**
 * L27 §4 : règles de partage de l'espace (table share_rules, lisible par les membres). Sans ligne, les
 * valeurs par défaut s'appliquent. Les contrôles sont faits par la base ; l'interface les reflète
 * (mode désactivé et expliqué, durée maximale, publication réservée, exports désactivés).
 */
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export interface ShareRules {
  modes: string[];
  max_link_days: number | null;
  publish_role: 'editor' | 'admin';
  exports_allowed: boolean;
}
export const DEFAULT_RULES: ShareRules = {
  modes: ['link', 'password', 'invite', 'domain'],
  max_link_days: null,
  publish_role: 'editor',
  exports_allowed: true,
};
export const LINK_DAYS = [7, 30, 90] as const;

const cache = new Map<string, Promise<ShareRules>>();
const EVENT = 'fd:share-rules';

function fetchRules(wsId: string): Promise<ShareRules> {
  let p = cache.get(wsId);
  if (!p) {
    p = Promise.resolve(
      supabase
        .from('share_rules')
        .select('modes, max_link_days, publish_role, exports_allowed')
        .eq('workspace_id', wsId)
        .maybeSingle(),
    ).then(({ data, error }) => {
      // ERR-01 : un échec n'est pas une absence de règles ; il n'est pas gardé (Réessayer relit)
      if (error) {
        cache.delete(wsId);
        throw error;
      }
      return data ? { ...DEFAULT_RULES, ...(data as ShareRules) } : DEFAULT_RULES;
    });
    cache.set(wsId, p);
  }
  return p;
}

/** Après un enregistrement : relire les règles partout. */
export function shareRulesChanged(wsId: string) {
  cache.delete(wsId);
  dispatchEvent(new CustomEvent(EVENT, { detail: wsId }));
}

export function useShareRules(wsId: string | undefined): ShareRules {
  const [rules, setRules] = useState<ShareRules>(DEFAULT_RULES);
  useEffect(() => {
    if (!wsId) return;
    let alive = true;
    // Lecture en échec : valeurs par défaut, comme avant (l'écran de réglage utilise useShareRulesLoad)
    const load = () =>
      void fetchRules(wsId).then(
        (r) => alive && setRules(r),
        () => undefined,
      );
    load();
    const on = (e: Event) => (e as CustomEvent<string>).detail === wsId && load();
    addEventListener(EVENT, on);
    return () => {
      alive = false;
      removeEventListener(EVENT, on);
    };
  }, [wsId]);
  return rules;
}

/**
 * ERR-01 §1.2 : règles de partage pour l'écran qui les modifie. `rules` reste null tant qu'elles ne sont pas
 * lues, et en cas d'échec (`failed`) : le formulaire n'est jamais rendu sur les valeurs par défaut.
 */
export function useShareRulesLoad(wsId: string) {
  const [state, setState] = useState<{ rules: ShareRules | null; failed: boolean }>({
    rules: null,
    failed: false,
  });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () =>
      void fetchRules(wsId).then(
        (rules) => alive && setState({ rules, failed: false }),
        () => alive && setState({ rules: null, failed: true }),
      );
    load();
    const on = (e: Event) => (e as CustomEvent<string>).detail === wsId && load();
    addEventListener(EVENT, on);
    return () => {
      alive = false;
      removeEventListener(EVENT, on);
    };
  }, [wsId, attempt]);
  // LoadError reste affiché jusqu'à la réponse : le contenu le remplace à son arrivée (focus, ERR-01)
  const retry = () => setAttempt((n) => n + 1);
  return { ...state, retry };
}

/** Le rôle peut-il publier et diffuser avec ces règles ? */
export const canPublishWith = (rules: ShareRules, role: string | undefined) =>
  rules.publish_role === 'editor' ? role !== 'viewer' && !!role : role === 'admin' || role === 'owner';
