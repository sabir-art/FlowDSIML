import { getOrbLook, isOrbLook, setOrbLook } from '../lib/orbLook';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { Tables } from '@flowdsiml/supabase-types';
import { currentSession, onAuthChange, profileOf, signOutSession, updateProfilePrefs } from './api';
import { prefsJson, readPrefs, type ProfilePrefs } from '../lib/profilePrefs';
import { setLocale } from '../i18n';
import { getTheme, isThemePref, setTheme } from '../lib/theme';

interface AuthState {
  loading: boolean;
  session: Session | null;
  user: User | null;
  profile: Tables<'profiles'> | null;
  recovery: boolean;
  /** AGENT-01 §6.4 : préférences d'affichage gardées dans le profil (largeur du panneau, modèle et effort). */
  prefs: ProfilePrefs;
  /** Fusionne et enregistre ; l'écran suit tout de suite, l'enregistrement part en arrière-plan. */
  savePrefs: (patch: ProfilePrefs) => void;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Tables<'profiles'> | null>(null);
  const [recovery, setRecovery] = useState(false);
  const prefs = readPrefs(profile?.prefs);
  // Dernières préférences connues : deux enregistrements rapprochés ne s'écrasent pas
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  /** Thème mémorisé sur le compte (user_metadata.theme) : prioritaire sur le choix local à la connexion. */
  function syncTheme(s: Session | null) {
    const remote = s?.user.user_metadata?.theme;
    if (isThemePref(remote) && remote !== getTheme()) setTheme(remote);
    // Orbe v4 : affichage de l'orbe sur fond clair, mémorisé sur le compte comme le thème
    const look = s?.user.user_metadata?.orbLook;
    if (isOrbLook(look) && look !== getOrbLook()) setOrbLook(look);
  }

  async function loadProfile(userId: string | undefined) {
    if (!userId) return setProfile(null);
    const { data } = await profileOf(userId);
    setProfile(data);
    if (data?.locale === 'en' || data?.locale === 'fr') setLocale(data.locale);
  }

  useEffect(() => {
    let active = true;
    void currentSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      syncTheme(data.session);
      await loadProfile(data.session?.user.id);
      setLoading(false);
    });
    const { data: sub } = onAuthChange((event, s) => {
      setSession(s);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'SIGNED_IN') syncTheme(s);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        // Hors du callback (recommandation supabase-js : pas d'await dans onAuthStateChange)
        setTimeout(() => void loadProfile(s?.user.id), 0);
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const value: AuthState = {
    loading,
    session,
    user: session?.user ?? null,
    profile,
    recovery,
    prefs,
    savePrefs: (patch) => {
      const uid = session?.user.id;
      if (!uid) return;
      const next = { ...prefsRef.current, ...patch };
      prefsRef.current = next;
      const json = prefsJson(next);
      setProfile((p) => (p ? { ...p, prefs: json } : p));
      // La requête ne part qu'une fois attendue ; un échec garde l'écran tel quel (relu au prochain chargement)
      void updateProfilePrefs(uid, json).then(() => undefined);
    },
    refreshProfile: () => loadProfile(session?.user.id),
    signOut: async () => {
      await signOutSession();
      setRecovery(false);
    },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth hors AuthProvider');
  return ctx;
}
