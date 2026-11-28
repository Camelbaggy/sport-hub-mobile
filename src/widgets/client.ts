import { getAllPortals } from '../portals/registry';
import type { PortalId, TodayEventItem, UserFavorites } from '../portals/types';
import { getStorageJSON, setStorageJSON } from '../store/mmkv';
import { isSupabaseConfigured, supabase } from '../store/supabase';
import {
  LIVE_FEED_CACHE_TTL_SECONDS,
  LIVE_FEED_MAX_BYTES,
  LIVE_FEED_MAX_ITEMS,
  type LiveFeedCounts,
  type LiveFeedItem,
  type LiveFeedPayload,
  type LiveFeedSport,
  type WidgetDisplayPreferences,
  type WidgetSize,
} from './types';

export const WIDGET_LIVE_FEED_SNAPSHOT_KEY = 'widgets:live_feed_snapshot';
export const WIDGET_DISPLAY_PREFS_KEY = 'widgets:display_prefs';

const DEFAULT_ENABLED_PORTALS: string[] = ['football', 'cycling', 'chess'];

const DEFAULT_WIDGET_DISPLAY_PREFS: WidgetDisplayPreferences = {
  spoilerFree: false,
  spoilerFreeSports: [],
  enabledPortals: [...DEFAULT_ENABLED_PORTALS],
};

const LIVE_FEED_SPORTS = new Set<LiveFeedSport>(['football', 'cycling', 'chess']);

function isLiveFeedSport(sport: PortalId): sport is LiveFeedSport {
  return LIVE_FEED_SPORTS.has(sport as LiveFeedSport);
}

function isValidLiveFeedPayload(value: unknown): value is LiveFeedPayload {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<LiveFeedPayload>;
  return (
    candidate.version === 1 &&
    typeof candidate.generatedAt === 'string' &&
    Array.isArray(candidate.items) &&
    candidate.counts !== undefined &&
    typeof candidate.counts === 'object'
  );
}

function utf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  // Fallback for environments without TextEncoder
  return encodeURIComponent(text).replace(/%[A-F\d]{2}/gi, '_').length;
}

function enforcePayloadBudget(payload: LiveFeedPayload): LiveFeedPayload {
  const trimmedItems = payload.items.slice(0, LIVE_FEED_MAX_ITEMS);
  let candidate: LiveFeedPayload = { ...payload, items: trimmedItems };

  while (
    candidate.items.length > 0 &&
    utf8ByteLength(JSON.stringify(candidate)) > LIVE_FEED_MAX_BYTES
  ) {
    candidate = {
      ...candidate,
      items: candidate.items.slice(0, candidate.items.length - 1),
    };
  }

  return candidate;
}

export function getCachedLiveFeed(): LiveFeedPayload | null {
  const cached = getStorageJSON<LiveFeedPayload | null>(WIDGET_LIVE_FEED_SNAPSHOT_KEY, null);
  return isValidLiveFeedPayload(cached) ? cached : null;
}

export function saveCachedLiveFeed(payload: LiveFeedPayload): void {
  const bounded = enforcePayloadBudget(payload);
  setStorageJSON(WIDGET_LIVE_FEED_SNAPSHOT_KEY, bounded);
}

export function saveWidgetDisplayPreferences(prefs: WidgetDisplayPreferences): void {
  const normalized: WidgetDisplayPreferences = {
    spoilerFree: Boolean(prefs.spoilerFree),
    spoilerFreeSports: Array.isArray(prefs.spoilerFreeSports)
      ? Array.from(new Set(prefs.spoilerFreeSports.filter((s) => typeof s === 'string')))
      : [],
    enabledPortals: Array.isArray(prefs.enabledPortals)
      ? Array.from(new Set(prefs.enabledPortals.filter((p) => typeof p === 'string')))
      : [...DEFAULT_ENABLED_PORTALS],
  };
  setStorageJSON(WIDGET_DISPLAY_PREFS_KEY, normalized);
}

export function getWidgetDisplayPreferences(): WidgetDisplayPreferences {
  const stored = getStorageJSON<Partial<WidgetDisplayPreferences> | null>(
    WIDGET_DISPLAY_PREFS_KEY,
    null,
  );
  if (!stored || typeof stored !== 'object') {
    return {
      spoilerFree: DEFAULT_WIDGET_DISPLAY_PREFS.spoilerFree,
      spoilerFreeSports: [...DEFAULT_WIDGET_DISPLAY_PREFS.spoilerFreeSports],
      enabledPortals: [...DEFAULT_WIDGET_DISPLAY_PREFS.enabledPortals],
    };
  }

  return {
    spoilerFree: Boolean(stored.spoilerFree),
    spoilerFreeSports: Array.isArray(stored.spoilerFreeSports)
      ? stored.spoilerFreeSports.filter((s): s is string => typeof s === 'string')
      : [],
    enabledPortals: Array.isArray(stored.enabledPortals)
      ? stored.enabledPortals.filter((p): p is string => typeof p === 'string')
      : [...DEFAULT_ENABLED_PORTALS],
  };
}

export function isItemSpoilerMasked(
  item: LiveFeedItem,
  prefs: { spoilerFree: boolean; spoilerFreeSports: string[] },
): boolean {
  if (prefs.spoilerFree) {
    return true;
  }
  return prefs.spoilerFreeSports.includes(item.sport);
}

export function getDisplayValueForItem(
  item: LiveFeedItem,
  prefs: { spoilerFree: boolean; spoilerFreeSports: string[] },
): string {
  if (isItemSpoilerMasked(item, prefs) || item.value === null) {
    return item.spoilerSafeValue;
  }
  return item.value;
}

export function selectWidgetItems(payload: LiveFeedPayload, size: WidgetSize): LiveFeedItem[] {
  const limit = size === 'small' ? 1 : size === 'medium' ? 3 : 6;
  const sorted = [...payload.items].sort((a, b) => b.priority - a.priority);
  return sorted.slice(0, limit);
}

function matchesUserFavorite(event: TodayEventItem, favorites: UserFavorites): boolean {
  if (event.highlight) {
    return true;
  }
  if (favorites.length === 0) {
    return false;
  }
  const haystack = `${event.title} ${event.subtitle} ${event.id}`.toLowerCase();
  return favorites.some((fav) => {
    if (fav.sport !== event.sport) {
      return false;
    }
    const name = fav.entityName.trim().toLowerCase();
    const id = fav.entityId.trim().toLowerCase();
    return (name.length > 0 && haystack.includes(name)) || (id.length > 0 && haystack.includes(id));
  });
}

function computePriority(status: TodayEventItem['status'], isFavorite: boolean): number {
  const base = status === 'live' ? 100 : status === 'upcoming' ? 50 : 20;
  return base + (isFavorite ? 30 : 0);
}

export async function buildLocalLiveFeed(
  favorites: UserFavorites,
  prefs: WidgetDisplayPreferences,
): Promise<LiveFeedPayload> {
  const enabledSet = new Set(prefs.enabledPortals);
  const allPortals = getAllPortals();
  const activePortals =
    enabledSet.size > 0
      ? allPortals.filter((portal) => enabledSet.has(portal.id))
      : allPortals;

  const summaries = await Promise.all(
    activePortals.map(async (portal) => {
      try {
        const summary = await portal.fetchTodaySummary(favorites);
        return { portal, summary };
      } catch {
        return null;
      }
    }),
  );

  const counts: LiveFeedCounts = {
    live: 0,
    upcoming: 0,
    finished: 0,
  };

  const items: LiveFeedItem[] = [];

  for (const entry of summaries) {
    if (!entry) {
      continue;
    }
    const { portal, summary } = entry;
    for (const event of summary.events) {
      if (!isLiveFeedSport(event.sport)) {
        continue;
      }

      counts[event.status] += 1;

      const isFavorite = matchesUserFavorite(event, favorites);
      const masked = prefs.spoilerFree || prefs.spoilerFreeSports.includes(event.sport);
      const spoilerSafeValue = event.spoilerSafeLabel || 'Score masqué';

      items.push({
        id: event.id,
        sport: event.sport,
        status: event.status,
        title: event.title,
        subtitle: event.subtitle,
        value: masked ? null : (event.scoreOrResult ?? null),
        spoilerSafeValue,
        timeLabel: event.timeLabel ?? null,
        accentColor: portal.accentColor,
        deepLink: event.deepLink || 'sporthub://',
        isFavorite,
        priority: computePriority(event.status, isFavorite),
      });
    }
  }

  items.sort((a, b) => b.priority - a.priority);

  const payload: LiveFeedPayload = {
    version: 1,
    generatedAt: new Date().toISOString(),
    cacheTtlSeconds: LIVE_FEED_CACHE_TTL_SECONDS,
    spoilerFree: prefs.spoilerFree,
    spoilerFreeSports: [...prefs.spoilerFreeSports],
    counts,
    items: items.slice(0, LIVE_FEED_MAX_ITEMS),
  };

  return enforcePayloadBudget(payload);
}

export interface FetchLiveFeedOptions {
  accessToken?: string | null;
  favorites?: UserFavorites;
  prefs?: WidgetDisplayPreferences;
  fetchFn?: typeof fetch;
}

async function resolveAccessToken(explicitToken?: string | null): Promise<string | null> {
  if (explicitToken !== undefined) {
    return explicitToken;
  }
  if (!supabase) {
    return null;
  }
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

export async function fetchLiveFeed(options?: FetchLiveFeedOptions): Promise<LiveFeedPayload> {
  const prefs = options?.prefs ?? getWidgetDisplayPreferences();
  const favorites = options?.favorites ?? [];
  const fetchImpl = options?.fetchFn ?? globalThis.fetch;

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';
  const hasRemoteEndpoint =
    Boolean(supabaseUrl) &&
    supabaseUrl.startsWith('http') &&
    !supabaseUrl.includes('your-project-ref');

  if (hasRemoteEndpoint && typeof fetchImpl === 'function') {
    try {
      const url = new URL(`${supabaseUrl.replace(/\/+$/, '')}/functions/v1/live-feed`);
      url.searchParams.set('spoilerFree', prefs.spoilerFree ? 'true' : 'false');
      if (prefs.enabledPortals.length > 0) {
        url.searchParams.set('sports', prefs.enabledPortals.join(','));
      }
      if (prefs.spoilerFreeSports.length > 0) {
        url.searchParams.set('spoilerFreeSports', prefs.spoilerFreeSports.join(','));
      }

      const headers: Record<string, string> = {
        Accept: 'application/json',
      };

      const token = await resolveAccessToken(options?.accessToken);
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      } else if (isSupabaseConfigured && supabaseAnonKey) {
        headers.apikey = supabaseAnonKey;
      }

      const response = await fetchImpl(url.toString(), {
        method: 'GET',
        headers,
      });

      if (response.ok) {
        const json: unknown = await response.json();
        if (isValidLiveFeedPayload(json)) {
          const bounded = enforcePayloadBudget(json);
          saveCachedLiveFeed(bounded);
          return bounded;
        }
      }
    } catch {
      // Fall back to local aggregator or cached MMKV snapshot
    }
  }

  try {
    const localPayload = await buildLocalLiveFeed(favorites, prefs);
    if (localPayload.items.length > 0) {
      saveCachedLiveFeed(localPayload);
      return localPayload;
    }

    const cached = getCachedLiveFeed();
    if (cached) {
      return cached;
    }

    saveCachedLiveFeed(localPayload);
    return localPayload;
  } catch {
    const cached = getCachedLiveFeed();
    if (cached) {
      return cached;
    }

    return {
      version: 1,
      generatedAt: new Date().toISOString(),
      cacheTtlSeconds: LIVE_FEED_CACHE_TTL_SECONDS,
      spoilerFree: prefs.spoilerFree,
      spoilerFreeSports: [...prefs.spoilerFreeSports],
      counts: { live: 0, upcoming: 0, finished: 0 },
      items: [],
    };
  }
}
