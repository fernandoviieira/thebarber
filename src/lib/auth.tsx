// Sessão do Supabase + perfil do usuário (papel e barbearia vinculada), compartilhados via contexto.
// As decisões de navegação ficam nas rotas (App.tsx); aqui só se carrega o estado.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

export interface ShopInfo {
  name: string;
  slug: string;
  subscription_status: string | null;
  trial_ends_at: string | null;
  expires_at: string | null;
  current_plan: string | null;
  logo_path: string | null;
  logo_prompt_dismissed_at: string | null;
  pix_mode: string | null;
  pix_prompt_dismissed_at: string | null;
}

export interface Profile {
  role: string;
  full_name: string | null;
  barbershop_id: string | null;
  shop: ShopInfo | null;
}

interface AuthState {
  /** true até saber se há sessão e, havendo, até o perfil carregar */
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  isAdmin: boolean;
  /** licença da barbearia vencida (sem trial nem assinatura ativa) */
  isBlocked: boolean;
  userName: string;
  reloadProfile: () => Promise<Profile | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

const SHOP_COLUMNS = 'name, slug, subscription_status, trial_ends_at, expires_at, current_plan, logo_path, logo_prompt_dismissed_at, pix_mode, pix_prompt_dismissed_at';

async function fetchProfileRow(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(`role, full_name, barbershop_id, barbershops:barbershop_id(${SHOP_COLUMNS})`)
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const shop = (data as any).barbershops as ShopInfo | null;
  return {
    role: data.role ?? 'client',
    full_name: data.full_name,
    barbershop_id: data.barbershop_id,
    shop: shop ? { ...shop, slug: (shop.slug || '').trim().toLowerCase() } : null,
  };
}

export function isLicenseBlocked(shop: ShopInfo | null): boolean {
  if (!shop) return false;
  const now = new Date();
  const trialActive = !!shop.trial_ends_at && new Date(shop.trial_ends_at) > now;
  const subscriptionActive =
    shop.subscription_status === 'active' && !!shop.expires_at && new Date(shop.expires_at) > now;
  return !trialActive && !subscriptionActive;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const userIdRef = useRef<string | null | undefined>(undefined);

  const loadProfile = useCallback(async (userId: string) => {
    let p = await fetchProfileRow(userId);
    if (!p) {
      // Logo após o cadastro o trigger handle_new_user pode ainda não ter criado o perfil.
      await new Promise((r) => setTimeout(r, 2000));
      p = await fetchProfileRow(userId);
    }
    if (userIdRef.current === userId) setProfile(p);
    return p;
  }, []);

  useEffect(() => {
    // INITIAL_SESSION é emitido na inscrição, cobrindo o carregamento inicial.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      const uid = s?.user?.id ?? null;
      if (uid === userIdRef.current) return; // refresh de token etc.
      userIdRef.current = uid;
      if (!uid) {
        setProfile(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      // fora do callback para não travar o lock interno do supabase-js
      setTimeout(() => {
        loadProfile(uid)
          .catch((err) => console.error('Erro ao carregar perfil:', err))
          .finally(() => {
            if (userIdRef.current === uid) setLoading(false);
          });
      }, 0);
    });
    return () => subscription.unsubscribe();
  }, [loadProfile]);

  const reloadProfile = useCallback(async () => {
    const uid = userIdRef.current;
    return uid ? loadProfile(uid) : null;
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const value = useMemo<AuthState>(() => ({
    loading,
    session,
    profile,
    isAdmin: profile?.role === 'admin',
    isBlocked: isLicenseBlocked(profile?.shop ?? null),
    userName: profile?.full_name || session?.user?.email?.split('@')[0] || '',
    reloadProfile,
    signOut,
  }), [loading, session, profile, reloadProfile, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>');
  return ctx;
}

/** Caminho "casa" do usuário logado. */
export function homePathFor(profile: Profile | null): string {
  if (profile?.shop?.slug) {
    return profile.role === 'admin' ? `/${profile.shop.slug}/admin` : `/${profile.shop.slug}`;
  }
  if (profile?.role === 'admin') return '/registrar';
  return '/profile';
}
