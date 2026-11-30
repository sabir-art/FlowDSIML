import { getOrbLook, isOrbLook, setOrbLook } from '../lib/orbLook';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { Tables } from '@flowdsiml/supabase-types';
import { supabase } from '../lib/supabase';
import { setLocale } from '../i18n';
import { getTheme, isThemePref, setTheme } from '../lib/theme';

interface AuthState {
  loading: boolean;
  session: Session | null;
  user: User | null;
  profile: Tables<'profiles'> | null;
  recovery: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Tables<'profiles'> | null>(null);
  const [recovery, setRecovery] = useState(false);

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
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    setProfile(data);
    if (data?.locale === 'en' || data?.locale === 'fr') setLocale(data.locale);
  }

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      syncTheme(data.session);
      await loadProfile(data.session?.user.id);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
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
    refreshProfile: () => loadProfile(session?.user.id),
    signOut: async () => {
      await supabase.auth.signOut();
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
