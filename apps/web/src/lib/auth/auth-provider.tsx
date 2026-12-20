'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { UserProfile } from '@tradelog/shared-types';
import { getSupabaseClient, dataMode } from '@/lib/supabase/client';

interface DemoUser {
  email: string;
  password: string;
  fullName: string;
}

const DEMO_USER_KEY = 'tradelog_demo_user';
const DEMO_SIGNED_OUT_KEY = 'tradelog_demo_signed_out';
const PUBLIC_GUEST_KEY = 'lejurnal_public_guest';

function defaultDemoUser(): DemoUser {
  return {
    email: process.env.NEXT_PUBLIC_DEMO_EMAIL ?? 'demo@lejurnal.trading',
    password: process.env.NEXT_PUBLIC_DEMO_PASSWORD ?? 'changeme',
    fullName: 'Demo Trader',
  };
}

function readDemoUser(): DemoUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DEMO_USER_KEY);
    return raw ? (JSON.parse(raw) as DemoUser) : null;
  } catch {
    return null;
  }
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  mode: 'demo' | 'supabase';
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Public/guest mode: everyone can explore the app with local sample data. */
  isGuest: boolean;
  enterGuest: () => void;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function demoProfile(email: string, fullName: string): UserProfile {
  return {
    id: 'demo-user-0000-0000-0000-000000000001',
    email,
    fullName,
    timezone: 'UTC',
    baseCurrency: 'USD',
    createdAt: new Date().toISOString(),
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);

  useEffect(() => {
    let active = true;

    // Public guest access — no credentials, local sample data only.
    let guest = false;
    try {
      guest = window.localStorage.getItem(PUBLIC_GUEST_KEY) === '1';
    } catch {
      /* storage unavailable */
    }
    if (guest) {
      setIsGuest(true);
      setUser(demoProfile('tamu@lejurnal.trading', 'Tamu'));
      setLoading(false);
      return () => { active = false; };
    }

    const supabase = getSupabaseClient();
    if (dataMode === 'demo') {
      const signedOut = window.localStorage.getItem(DEMO_SIGNED_OUT_KEY) === '1';
      const stored = readDemoUser() ?? defaultDemoUser();
      // In demo mode the visitor starts as the demo trader unless they signed out.
      if (!readDemoUser()) window.localStorage.setItem(DEMO_USER_KEY, JSON.stringify(stored));
      if (active) {
        setUser(signedOut ? null : demoProfile(stored.email, stored.fullName));
        setLoading(false);
      }
      return () => {
        active = false;
      };
    }
    if (!supabase) {
      setLoading(false);
      return () => {
        active = false;
      };
    }
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const u = data.session?.user;
      setUser(
        u
          ? {
              id: u.id,
              email: u.email ?? '',
              fullName: (u.user_metadata?.full_name as string) ?? null,
              timezone: 'UTC',
              baseCurrency: 'USD',
              createdAt: u.created_at,
            }
          : null,
      );
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user;
      setUser(
        u
          ? {
              id: u.id,
              email: u.email ?? '',
              fullName: (u.user_metadata?.full_name as string) ?? null,
              timezone: 'UTC',
              baseCurrency: 'USD',
              createdAt: u.created_at,
            }
          : null,
      );
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (dataMode === 'demo') {
      const stored = readDemoUser() ?? defaultDemoUser();
      if (email.trim().toLowerCase() !== stored.email.toLowerCase() || password !== stored.password) {
        throw new Error('Invalid demo credentials. See the login screen for details.');
      }
      window.localStorage.setItem(DEMO_USER_KEY, JSON.stringify(stored));
      window.localStorage.removeItem(DEMO_SIGNED_OUT_KEY);
      setUser(demoProfile(stored.email, stored.fullName));
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, []);

  const signUp = useCallback(async (email: string, password: string, fullName: string) => {
    if (dataMode === 'demo') {
      const next = { email: email.trim(), password, fullName };
      window.localStorage.setItem(DEMO_USER_KEY, JSON.stringify(next));
      window.localStorage.removeItem(DEMO_SIGNED_OUT_KEY);
      setUser(demoProfile(next.email, next.fullName));
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    if (error) throw error;
  }, []);

  const enterGuest = useCallback(() => {
    try {
      window.localStorage.setItem(PUBLIC_GUEST_KEY, '1');
    } catch {
      /* storage unavailable — keep in-memory guest */
    }
    setIsGuest(true);
    setUser(demoProfile('tamu@lejurnal.trading', 'Tamu'));
    setLoading(false);
  }, []);

  const signOut = useCallback(async () => {
    try {
      window.localStorage.removeItem(PUBLIC_GUEST_KEY);
    } catch {
      /* ignore */
    }
    setIsGuest(false);
    if (dataMode === 'demo') {
      window.localStorage.removeItem(DEMO_USER_KEY);
      window.localStorage.removeItem('tradelog_demo_dataset_v2');
      window.localStorage.setItem(DEMO_SIGNED_OUT_KEY, '1');
      setUser(null);
      return;
    }
    const supabase = getSupabaseClient();
    await supabase?.auth.signOut();
    setUser(null);
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    if (dataMode === 'demo') return; // No real email is sent in demo mode.
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw error;
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    if (dataMode === 'demo') return;
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
  }, []);

  const value = useMemo(
    () => ({ user, loading, mode: dataMode, signIn, signUp, signOut, isGuest, enterGuest, sendPasswordReset, updatePassword }),
    [user, loading, signIn, signUp, signOut, isGuest, enterGuest, sendPasswordReset, updatePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
