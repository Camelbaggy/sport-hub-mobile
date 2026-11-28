import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { deleteStorageKey, getStorageString, setStorageString } from './mmkv';

export interface ProfileRow {
  id: string;
  display_name: string;
  avatar_color: string;
  spoiler_free: boolean;
  spoiler_free_sports: string[];
  dnd_enabled: boolean;
  dnd_start: string;
  dnd_end: string;
  dnd_allow_live_exceptions: boolean;
  enabled_portals: string[];
  invited_by_code: string | null;
  created_at: string;
  updated_at: string;
}

export interface FavoriteRow {
  id: string;
  user_id: string;
  sport: string;
  entity_type: string;
  entity_id: string;
  entity_name: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface NotificationRuleRow {
  id: string;
  user_id: string;
  name: string;
  sport: string;
  enabled: boolean;
  events: string[];
  spoiler_free: boolean;
  match_criteria: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface PushTokenRow {
  id: string;
  user_id: string;
  token: string;
  platform: 'android' | 'ios' | 'web';
  device_name: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SentEventRow {
  id: string;
  event_key: string;
  user_id: string;
  rule_id: string | null;
  sport: string;
  title: string;
  body: string;
  deep_link: string | null;
  payload: Record<string, unknown>;
  sent_at: string;
}

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

export const isSupabaseConfigured: boolean = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http') &&
    !supabaseUrl.includes('your-project-ref') &&
    supabaseAnonKey !== 'your-anon-key-here'
);

function sanitizeSecureStoreKey(key: string): string {
  const sanitized = key.replace(/[^a-zA-Z0-9._-]/g, '_');
  return sanitized.length > 0 ? sanitized : 'sb_auth_key';
}

async function canUseNativeSecureStore(): Promise<boolean> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    return false;
  }

  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
}

const supabaseAuthStorage: SupportedStorage = {
  getItem: async (key: string): Promise<string | null> => {
    if (await canUseNativeSecureStore()) {
      try {
        const value = await SecureStore.getItemAsync(sanitizeSecureStoreKey(key));
        if (value !== null) {
          return value;
        }
      } catch {
        // Fall through to MMKV/memory fallback
      }
    }

    return getStorageString(key) ?? null;
  },

  setItem: async (key: string, value: string): Promise<void> => {
    if (await canUseNativeSecureStore()) {
      try {
        await SecureStore.setItemAsync(sanitizeSecureStoreKey(key), value);
        // Remove any prior fallback entry so SecureStore remains the source of truth
        deleteStorageKey(key);
        return;
      } catch {
        // Fall through to MMKV/memory fallback (e.g. if SecureStore rejects value size)
      }
    }

    setStorageString(key, value);
  },

  removeItem: async (key: string): Promise<void> => {
    if (await canUseNativeSecureStore()) {
      try {
        await SecureStore.deleteItemAsync(sanitizeSecureStoreKey(key));
      } catch {
        // Ignore SecureStore deletion errors
      }
    }

    deleteStorageKey(key);
  },
};

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: supabaseAuthStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;
