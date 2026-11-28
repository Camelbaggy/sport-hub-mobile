export {
  deleteStorageKey,
  getStorageJSON,
  getStorageString,
  mmkvStorageAdapter,
  setStorageJSON,
  setStorageString,
  type SyncStorageAdapter,
} from './mmkv';

export { queryClient, queryPersister } from './queryClient';

export {
  isSupabaseConfigured,
  supabase,
  type FavoriteRow,
  type NotificationRuleRow,
  type ProfileRow,
  type PushTokenRow,
  type SentEventRow,
} from './supabase';

export {
  AuthProvider,
  useAuth,
  type AuthContextValue,
  type SendMagicLinkParams,
} from './auth';

export {
  DEFAULT_PREFERENCES,
  PreferencesProvider,
  usePreferences,
  type DndPatch,
  type PreferencesContextValue,
  type UserPreferences,
} from './preferences';

export {
  FavoritesProvider,
  useFavorites,
  type FavoriteItem,
  type FavoritesContextValue,
} from './favorites';

export {
  NotificationsProvider,
  useNotifications,
  type NotificationsContextValue,
} from './notifications';
