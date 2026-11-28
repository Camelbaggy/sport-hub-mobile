import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { useAuth } from './auth';
import { getStorageJSON, setStorageJSON } from './mmkv';
import { supabase, type ProfileRow } from './supabase';

const PREFERENCES_STORAGE_KEY = 'sporthub:preferences';

export interface UserPreferences {
  spoilerFree: boolean;
  spoilerFreeSports: string[];
  dndEnabled: boolean;
  dndStart: string;
  dndEnd: string;
  dndAllowLiveExceptions: boolean;
  enabledPortals: string[];
}

export interface DndPatch {
  dndEnabled?: boolean;
  dndStart?: string;
  dndEnd?: string;
  dndAllowLiveExceptions?: boolean;
}

export interface PreferencesContextValue extends UserPreferences {
  isSpoilerHidden: (sportId?: string) => boolean;
  toggleSpoilerFree: () => Promise<void>;
  toggleSportSpoilerFree: (sportId: string) => Promise<void>;
  togglePortalEnabled: (sportId: string) => Promise<void>;
  updateDnd: (patch: DndPatch) => Promise<void>;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  spoilerFree: false,
  spoilerFreeSports: [],
  dndEnabled: false,
  dndStart: '23:00',
  dndEnd: '07:00',
  dndAllowLiveExceptions: true,
  enabledPortals: ['football', 'cycling', 'chess'],
};

function normalizeTimeHHMM(value: string | null | undefined, fallback: string): string {
  if (!value) return fallback;
  return value.length >= 5 ? value.slice(0, 5) : value;
}

function normalizePreferences(raw: Partial<UserPreferences>): UserPreferences {
  return {
    spoilerFree: typeof raw.spoilerFree === 'boolean' ? raw.spoilerFree : DEFAULT_PREFERENCES.spoilerFree,
    spoilerFreeSports: Array.isArray(raw.spoilerFreeSports)
      ? raw.spoilerFreeSports
      : DEFAULT_PREFERENCES.spoilerFreeSports,
    dndEnabled: typeof raw.dndEnabled === 'boolean' ? raw.dndEnabled : DEFAULT_PREFERENCES.dndEnabled,
    dndStart: normalizeTimeHHMM(raw.dndStart, DEFAULT_PREFERENCES.dndStart),
    dndEnd: normalizeTimeHHMM(raw.dndEnd, DEFAULT_PREFERENCES.dndEnd),
    dndAllowLiveExceptions:
      typeof raw.dndAllowLiveExceptions === 'boolean'
        ? raw.dndAllowLiveExceptions
        : DEFAULT_PREFERENCES.dndAllowLiveExceptions,
    enabledPortals: Array.isArray(raw.enabledPortals)
      ? raw.enabledPortals
      : DEFAULT_PREFERENCES.enabledPortals,
  };
}

function profileToPreferences(profile: ProfileRow): UserPreferences {
  return {
    spoilerFree: profile.spoiler_free,
    spoilerFreeSports: Array.isArray(profile.spoiler_free_sports) ? profile.spoiler_free_sports : [],
    dndEnabled: profile.dnd_enabled,
    dndStart: normalizeTimeHHMM(profile.dnd_start, DEFAULT_PREFERENCES.dndStart),
    dndEnd: normalizeTimeHHMM(profile.dnd_end, DEFAULT_PREFERENCES.dndEnd),
    dndAllowLiveExceptions: profile.dnd_allow_live_exceptions,
    enabledPortals: Array.isArray(profile.enabled_portals)
      ? profile.enabled_portals
      : DEFAULT_PREFERENCES.enabledPortals,
  };
}

function preferencesToProfilePatch(prefs: UserPreferences) {
  return {
    spoiler_free: prefs.spoilerFree,
    spoiler_free_sports: prefs.spoilerFreeSports,
    dnd_enabled: prefs.dndEnabled,
    dnd_start: prefs.dndStart,
    dnd_end: prefs.dndEnd,
    dnd_allow_live_exceptions: prefs.dndAllowLiveExceptions,
    enabled_portals: prefs.enabledPortals,
  };
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const { user, profile } = useAuth();
  const [preferences, setPreferences] = useState<UserPreferences>(() => {
    const stored = getStorageJSON<Partial<UserPreferences>>(
      PREFERENCES_STORAGE_KEY,
      DEFAULT_PREFERENCES
    );
    return normalizePreferences(stored);
  });

  const preferencesRef = useRef<UserPreferences>(preferences);
  preferencesRef.current = preferences;

  useEffect(() => {
    if (!profile) {
      return;
    }

    const synced = profileToPreferences(profile);
    preferencesRef.current = synced;
    setPreferences(synced);
    setStorageJSON(PREFERENCES_STORAGE_KEY, synced);
  }, [profile]);

  useEffect(() => {
    if (!supabase || !user?.id) {
      return;
    }

    const client = supabase;
    const channel = client
      .channel(`profile-preferences:${user.id}`)
      .on<ProfileRow>(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${user.id}`,
        },
        (payload) => {
          const updatedRow = payload.new;
          if (!updatedRow || typeof updatedRow.id !== 'string') {
            return;
          }

          const synced = profileToPreferences(updatedRow);
          preferencesRef.current = synced;
          setPreferences(synced);
          setStorageJSON(PREFERENCES_STORAGE_KEY, synced);
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [user?.id]);

  const commitPreferences = useCallback(
    async (next: UserPreferences): Promise<void> => {
      preferencesRef.current = next;
      setPreferences(next);
      setStorageJSON(PREFERENCES_STORAGE_KEY, next);

      if (!supabase || !user?.id) {
        return;
      }

      try {
        await supabase
          .from('profiles')
          .update(preferencesToProfilePatch(next))
          .eq('id', user.id);
      } catch {
        // Keep local preferences persisted offline; Realtime/profile refresh reconciles later
      }
    },
    [user?.id]
  );

  const isSpoilerHidden = useCallback(
    (sportId?: string): boolean => {
      if (preferences.spoilerFree) {
        return true;
      }
      if (sportId && preferences.spoilerFreeSports.includes(sportId)) {
        return true;
      }
      return false;
    },
    [preferences.spoilerFree, preferences.spoilerFreeSports]
  );

  const toggleSpoilerFree = useCallback(async (): Promise<void> => {
    const current = preferencesRef.current;
    await commitPreferences({
      ...current,
      spoilerFree: !current.spoilerFree,
    });
  }, [commitPreferences]);

  const toggleSportSpoilerFree = useCallback(
    async (sportId: string): Promise<void> => {
      const current = preferencesRef.current;
      const exists = current.spoilerFreeSports.includes(sportId);
      const nextSports = exists
        ? current.spoilerFreeSports.filter((id) => id !== sportId)
        : [...current.spoilerFreeSports, sportId];

      await commitPreferences({
        ...current,
        spoilerFreeSports: nextSports,
      });
    },
    [commitPreferences]
  );

  const togglePortalEnabled = useCallback(
    async (sportId: string): Promise<void> => {
      const current = preferencesRef.current;
      const exists = current.enabledPortals.includes(sportId);
      const nextPortals = exists
        ? current.enabledPortals.filter((id) => id !== sportId)
        : [...current.enabledPortals, sportId];

      await commitPreferences({
        ...current,
        enabledPortals: nextPortals,
      });
    },
    [commitPreferences]
  );

  const updateDnd = useCallback(
    async (patch: DndPatch): Promise<void> => {
      const current = preferencesRef.current;
      await commitPreferences({
        ...current,
        dndEnabled: patch.dndEnabled ?? current.dndEnabled,
        dndStart: patch.dndStart ?? current.dndStart,
        dndEnd: patch.dndEnd ?? current.dndEnd,
        dndAllowLiveExceptions: patch.dndAllowLiveExceptions ?? current.dndAllowLiveExceptions,
      });
    },
    [commitPreferences]
  );

  const value: PreferencesContextValue = {
    ...preferences,
    isSpoilerHidden,
    toggleSpoilerFree,
    toggleSportSpoilerFree,
    togglePortalEnabled,
    updateDnd,
  };

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used within a PreferencesProvider');
  }
  return ctx;
}
