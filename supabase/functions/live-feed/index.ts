import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  aggregateLiveFeed,
  ALL_LIVE_FEED_SPORTS,
  LIVE_FEED_CACHE_TTL_SECONDS,
  type LiveFeedSport,
  type LiveFeedUserPreferences,
  type UpstreamCache,
  type UserFavoriteRecord,
} from './aggregator.ts';

export interface UserContextProvider {
  getUserPreferencesByJwt(jwt: string): Promise<LiveFeedUserPreferences | null>;
}

export interface LiveFeedHandlerDeps {
  userContextProvider?: UserContextProvider;
  fetchFn?: typeof fetch;
  now?: () => Date;
  cache?: UpstreamCache;
  cacheTtlSeconds?: number;
  timeoutMs?: number;
}

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

const VALID_SPORTS_SET = new Set<string>(ALL_LIVE_FEED_SPORTS);

function isLiveFeedSport(value: string): value is LiveFeedSport {
  return VALID_SPORTS_SET.has(value);
}

function parseSportsList(raw: string | null): LiveFeedSport[] | null {
  if (raw === null) return null;
  const parsed = raw
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter(isLiveFeedSport);
  return Array.from(new Set(parsed));
}

function parseTruthyFlag(raw: string | null): boolean | null {
  if (raw === null) return null;
  const norm = raw.trim().toLowerCase();
  if (norm === '1' || norm === 'true' || norm === 'yes') return true;
  if (norm === '0' || norm === 'false' || norm === 'no') return false;
  return null;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.get('authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

export function parseQueryPreferences(url: URL): {
  enabledPortals: LiveFeedSport[] | null;
  spoilerFree: boolean | null;
  spoilerFreeSports: LiveFeedSport[] | null;
} {
  return {
    enabledPortals: parseSportsList(url.searchParams.get('sports')),
    spoilerFree: parseTruthyFlag(url.searchParams.get('spoilerFree')),
    spoilerFreeSports: parseSportsList(url.searchParams.get('spoilerFreeSports')),
  };
}

function buildDefaultPreferences(): LiveFeedUserPreferences {
  return {
    enabledPortals: [...ALL_LIVE_FEED_SPORTS],
    spoilerFree: false,
    spoilerFreeSports: [],
    favorites: [],
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

/**
 * Factory for the `GET /live-feed` HTTP handler with full dependency injection.
 */
export function createLiveFeedHandler(
  deps: LiveFeedHandlerDeps = {},
): (req: Request) => Promise<Response> {
  const cacheTtlSeconds = deps.cacheTtlSeconds ?? LIVE_FEED_CACHE_TTL_SECONDS;

  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: CORS_HEADERS,
      });
    }

    if (req.method !== 'GET') {
      return jsonResponse({ error: 'Method Not Allowed' }, 405);
    }

    const url = new URL(req.url);
    const queryPrefs = parseQueryPreferences(url);

    let preferences = buildDefaultPreferences();
    const jwt = extractBearerToken(req);

    if (jwt && deps.userContextProvider) {
      try {
        const userPrefs = await deps.userContextProvider.getUserPreferencesByJwt(jwt);
        if (userPrefs) {
          preferences = userPrefs;
        }
      } catch {
        // Fail-soft to anonymous/preview defaults if user lookup fails
      }
    }

    // Apply explicit query parameter overrides (used in anonymous/preview mode or widget overrides)
    if (queryPrefs.enabledPortals !== null) {
      preferences = {
        ...preferences,
        enabledPortals: queryPrefs.enabledPortals,
      };
    }

    if (queryPrefs.spoilerFree !== null) {
      preferences = {
        ...preferences,
        spoilerFree: preferences.spoilerFree || queryPrefs.spoilerFree,
      };
    }

    if (queryPrefs.spoilerFreeSports !== null) {
      const merged = new Set<string>([
        ...preferences.spoilerFreeSports,
        ...queryPrefs.spoilerFreeSports,
      ]);
      preferences = {
        ...preferences,
        spoilerFreeSports: Array.from(merged),
      };
    }

    try {
      const payload = await aggregateLiveFeed({
        preferences,
        fetchFn: deps.fetchFn,
        now: deps.now,
        cache: deps.cache,
        cacheTtlSeconds,
        timeoutMs: deps.timeoutMs,
      });

      return jsonResponse(payload, 200, {
        'Cache-Control': `private, max-age=${cacheTtlSeconds}`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Internal Server Error';
      return jsonResponse({ error: message }, 500);
    }
  };
}

interface ProfileRow {
  spoiler_free?: boolean | null;
  spoiler_free_sports?: string[] | null;
  enabled_portals?: string[] | null;
}

/**
 * Production Supabase-backed user context provider.
 * Verifies the user's Supabase JWT and loads their `profiles` and `favorites` rows.
 */
export function createSupabaseUserContextProvider(
  supabaseUrl: string,
  serviceRoleKey: string,
): UserContextProvider {
  const client = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return {
    async getUserPreferencesByJwt(jwt: string): Promise<LiveFeedUserPreferences | null> {
      const { data: userData, error: userError } = await client.auth.getUser(jwt);
      if (userError || !userData?.user?.id) {
        return null;
      }

      const userId = userData.user.id;
      const [profileRes, favoritesRes] = await Promise.all([
        client
          .from('profiles')
          .select('spoiler_free, spoiler_free_sports, enabled_portals')
          .eq('id', userId)
          .maybeSingle(),
        client
          .from('favorites')
          .select('sport, entity_type, entity_id, entity_name')
          .eq('user_id', userId),
      ]);

      const profile = (profileRes.data ?? null) as ProfileRow | null;
      const rawPortals = Array.isArray(profile?.enabled_portals)
        ? profile.enabled_portals.map((p) => p.trim().toLowerCase()).filter(isLiveFeedSport)
        : [...ALL_LIVE_FEED_SPORTS];

      const enabledPortals: LiveFeedSport[] =
        rawPortals.length > 0 ? Array.from(new Set(rawPortals)) : [...ALL_LIVE_FEED_SPORTS];

      const spoilerFree = Boolean(profile?.spoiler_free);
      const spoilerFreeSports = Array.isArray(profile?.spoiler_free_sports)
        ? profile.spoiler_free_sports
        : [];
      const favorites = Array.isArray(favoritesRes.data)
        ? (favoritesRes.data as UserFavoriteRecord[])
        : [];

      return {
        enabledPortals,
        spoilerFree,
        spoilerFreeSports,
        favorites,
      };
    },
  };
}

if (import.meta.main) {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  const userContextProvider =
    supabaseUrl && serviceRoleKey
      ? createSupabaseUserContextProvider(supabaseUrl, serviceRoleKey)
      : undefined;

  Deno.serve(
    createLiveFeedHandler({
      userContextProvider,
    }),
  );
}
