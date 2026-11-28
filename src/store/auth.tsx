import type { Session, User } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

import { deleteStorageKey, getStorageString, setStorageString } from './mmkv';
import { isSupabaseConfigured, supabase, type ProfileRow } from './supabase';

const GUEST_MODE_STORAGE_KEY = 'sporthub:guest-mode';
const PENDING_INVITE_CODE_KEY = 'sporthub:pending-invite-code';

export interface SendMagicLinkParams {
  email: string;
  inviteCode?: string;
  displayName?: string;
}

export interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: ProfileRow | null;
  isLoading: boolean;
  isGuestMode: boolean;
  isSupabaseConfigured: boolean;
  validateInviteCode: (code: string) => Promise<boolean>;
  sendMagicLink: (params: SendMagicLinkParams) => Promise<{ error: string | null }>;
  handleAuthCallbackUrl: (url: string) => Promise<{ error: string | null }>;
  continueAsGuest: () => void;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchProfileRow(userId: string): Promise<ProfileRow | null> {
  if (!supabase) {
    return null;
  }

  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return data as ProfileRow;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isGuestMode, setIsGuestMode] = useState<boolean>(() => {
    return getStorageString(GUEST_MODE_STORAGE_KEY) === 'true';
  });

  const refreshProfile = useCallback(async () => {
    if (!supabase || !user?.id) {
      setProfile(null);
      return;
    }

    const fetched = await fetchProfileRow(user.id);
    setProfile(fetched);
  }, [user?.id]);

  useEffect(() => {
    let isMounted = true;

    const storedGuest = getStorageString(GUEST_MODE_STORAGE_KEY) === 'true';
    setIsGuestMode(storedGuest);

    if (!supabase) {
      setIsLoading(false);
      return () => {
        isMounted = false;
      };
    }

    const client = supabase;

    const initSession = async () => {
      try {
        const { data } = await client.auth.getSession();
        if (!isMounted) return;

        const currentSession = data.session ?? null;
        setSession(currentSession);
        setUser(currentSession?.user ?? null);

        if (currentSession?.user) {
          setIsGuestMode(false);
          deleteStorageKey(GUEST_MODE_STORAGE_KEY);
          const fetchedProfile = await fetchProfileRow(currentSession.user.id);
          if (isMounted) {
            setProfile(fetchedProfile);
          }
        } else {
          setProfile(null);
        }
      } catch {
        if (isMounted) {
          setSession(null);
          setUser(null);
          setProfile(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void initSession();

    const { data: authListener } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;

      setSession(nextSession);
      setUser(nextSession?.user ?? null);

      if (nextSession?.user) {
        setIsGuestMode(false);
        deleteStorageKey(GUEST_MODE_STORAGE_KEY);
        void fetchProfileRow(nextSession.user.id).then((fetchedProfile) => {
          if (isMounted) {
            setProfile(fetchedProfile);
          }
        });
      } else {
        setProfile(null);
      }
    });

    return () => {
      isMounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const validateInviteCode = useCallback(async (code: string): Promise<boolean> => {
    const normalized = code.trim().toUpperCase();
    if (!supabase || !normalized) {
      return false;
    }

    try {
      const { data, error } = await supabase.rpc('validate_invite_code', {
        p_code: normalized,
      });

      if (error) {
        return false;
      }

      return data === true;
    } catch {
      return false;
    }
  }, []);

  const sendMagicLink = useCallback(
    async ({
      email,
      inviteCode,
      displayName,
    }: SendMagicLinkParams): Promise<{ error: string | null }> => {
      if (!supabase) {
        return { error: 'Supabase non configuré.' };
      }

      const trimmedEmail = email.trim();
      if (!trimmedEmail) {
        return { error: 'Veuillez saisir une adresse e-mail valide.' };
      }

      const normalizedCode = inviteCode?.trim().toUpperCase() ?? '';
      if (normalizedCode) {
        const isValid = await validateInviteCode(normalizedCode);
        if (!isValid) {
          return { error: "Code d'invitation invalide ou expiré." };
        }
        setStorageString(PENDING_INVITE_CODE_KEY, normalizedCode);
      } else {
        deleteStorageKey(PENDING_INVITE_CODE_KEY);
      }

      try {
        const { error } = await supabase.auth.signInWithOtp({
          email: trimmedEmail,
          options: {
            emailRedirectTo: 'sporthub://auth/callback',
            data: {
              display_name: displayName?.trim() || '',
              invited_by_code: normalizedCode || null,
            },
          },
        });

        if (error) {
          return { error: error.message };
        }

        return { error: null };
      } catch (err) {
        return {
          error:
            err instanceof Error
              ? err.message
              : "Impossible d'envoyer le lien de connexion.",
        };
      }
    },
    [validateInviteCode]
  );

  const handleAuthCallbackUrl = useCallback(
    async (url: string): Promise<{ error: string | null }> => {
      if (!supabase) {
        return { error: 'Supabase non configuré.' };
      }

      try {
        const parsed = new URL(url);
        const hashRaw = parsed.hash.startsWith('#') ? parsed.hash.slice(1) : parsed.hash;
        const hashParams = new URLSearchParams(hashRaw);
        const queryParams = parsed.searchParams;

        const errorDescription =
          hashParams.get('error_description') ??
          queryParams.get('error_description') ??
          hashParams.get('error') ??
          queryParams.get('error');

        if (errorDescription) {
          return { error: errorDescription };
        }

        const code = queryParams.get('code');
        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');

        let authedUserId: string | null = null;

        if (code) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            return { error: error.message };
          }
          authedUserId = data.session?.user?.id ?? data.user?.id ?? null;
        } else if (accessToken && refreshToken) {
          const { data, error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) {
            return { error: error.message };
          }
          authedUserId = data.session?.user?.id ?? data.user?.id ?? null;
        } else {
          return { error: 'Lien de connexion invalide ou incomplet.' };
        }

        const pendingInviteCode = getStorageString(PENDING_INVITE_CODE_KEY);
        if (pendingInviteCode) {
          try {
            await supabase.rpc('redeem_invite_code', { p_code: pendingInviteCode });
          } catch {
            // Non-blocking if already redeemed or handled by trigger
          } finally {
            deleteStorageKey(PENDING_INVITE_CODE_KEY);
          }
        }

        setIsGuestMode(false);
        deleteStorageKey(GUEST_MODE_STORAGE_KEY);

        if (authedUserId) {
          const fetchedProfile = await fetchProfileRow(authedUserId);
          setProfile(fetchedProfile);
        }

        return { error: null };
      } catch (err) {
        return {
          error:
            err instanceof Error
              ? err.message
              : 'Erreur lors du traitement du lien de connexion.',
        };
      }
    },
    []
  );

  const continueAsGuest = useCallback(() => {
    setIsGuestMode(true);
    setStorageString(GUEST_MODE_STORAGE_KEY, 'true');
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Ensure local state still clears even if offline
      }
    }

    setSession(null);
    setUser(null);
    setProfile(null);
    setIsGuestMode(false);
    deleteStorageKey(GUEST_MODE_STORAGE_KEY);
    deleteStorageKey(PENDING_INVITE_CODE_KEY);
  }, []);

  const value: AuthContextValue = {
    session,
    user,
    profile,
    isLoading,
    isGuestMode,
    isSupabaseConfigured,
    validateInviteCode,
    sendMagicLink,
    handleAuthCallbackUrl,
    continueAsGuest,
    signOut,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
