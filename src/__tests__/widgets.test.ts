jest.mock('react-native', () => ({
  Platform: { OS: 'web' },
}));

jest.mock('expo-secure-store', () => ({
  isAvailableAsync: jest.fn(async () => false),
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('react-native-url-polyfill/auto', () => ({}));

import { Platform } from 'react-native';

import { deleteStorageKey, getStorageString, setStorageString } from '../store/mmkv';
import {
  clearLiveEventTracking,
  displayOrUpdateLiveNotification,
  recordLiveEventKey,
  resolveLiveNotificationContent,
  shouldSuppressDuplicateLiveEvent,
} from '../widgets/android/liveNotification';
import {
  fetchLiveFeed,
  getCachedLiveFeed,
  getDisplayValueForItem,
  getWidgetDisplayPreferences,
  isItemSpoilerMasked,
  saveCachedLiveFeed,
  saveWidgetDisplayPreferences,
  selectWidgetItems,
  WIDGET_DISPLAY_PREFS_KEY,
  WIDGET_LIVE_FEED_SNAPSHOT_KEY,
} from '../widgets/client';
import {
  buildIosLiveActivityPayload,
  getUtf8ByteLength,
  IOS_LIVE_ACTIVITY_CACHE_PREFIX,
  serializeIosWidgetSnapshot,
  syncIosLiveActivity,
  syncIosWidgetSnapshot,
} from '../widgets/ios/bridge';
import {
  IOS_WIDGET_SNAPSHOT_KEY,
  LIVE_FEED_CACHE_TTL_SECONDS,
  LIVE_FEED_MAX_BYTES,
  LIVE_FEED_MAX_ITEMS,
  type LiveFeedItem,
  type LiveFeedPayload,
  type LiveTrackingEvent,
} from '../widgets/types';

function makeItem(overrides: Partial<LiveFeedItem> = {}): LiveFeedItem {
  return {
    id: 'foot-ucl-1',
    sport: 'football',
    status: 'live',
    title: 'PSG – Arsenal',
    subtitle: "LDC • 67'",
    value: '2 - 1',
    spoilerSafeValue: 'En cours',
    timeLabel: "67'",
    accentColor: '#22C55E',
    deepLink: 'sporthub://football/match/2050132',
    isFavorite: true,
    priority: 130,
    ...overrides,
  };
}

function makePayload(overrides: Partial<LiveFeedPayload> = {}): LiveFeedPayload {
  return {
    version: 1,
    generatedAt: '2026-05-30T19:45:00.000Z',
    cacheTtlSeconds: LIVE_FEED_CACHE_TTL_SECONDS,
    spoilerFree: false,
    spoilerFreeSports: [],
    counts: { live: 1, upcoming: 0, finished: 0 },
    items: [makeItem()],
    ...overrides,
  };
}

function makeFootballEvent(overrides: Partial<LiveTrackingEvent> = {}): LiveTrackingEvent {
  return {
    trackingId: 'foot:ucl:2050132',
    eventKey: 'foot:ucl:2050132:goal:2-1',
    sport: 'football',
    title: 'PSG 2 - 1 Arsenal',
    body: "67' • But de Dembélé",
    spoilerSafeTitle: 'PSG – Arsenal',
    spoilerSafeBody: 'Match en direct • 67e minute',
    deepLink: 'sporthub://football/match/2050132',
    silentUpdate: false,
    updatedAt: '2026-05-30T20:15:00.000Z',
    activityData: {
      sport: 'football',
      matchId: '2050132',
      competition: 'LDC',
      homeTeam: 'PSG',
      awayTeam: 'Arsenal',
      homeColor: '#004170',
      awayColor: '#EF0107',
      homeScore: 2,
      awayScore: 1,
      minute: "67'",
      lastScorer: 'O. Dembélé',
      status: 'live',
      deepLink: 'sporthub://football/match/2050132',
    },
    ...overrides,
  };
}

function makeChessEvent(overrides: Partial<LiveTrackingEvent> = {}): LiveTrackingEvent {
  return {
    trackingId: 'chess:cand:g7',
    eventKey: 'chess:cand:g7:move:42',
    sport: 'chess',
    title: 'Firouzja +2.4 vs Carlsen',
    body: 'Coup 42 • Stockfish +2.4 (78%)',
    spoilerSafeTitle: 'Firouzja – Carlsen',
    spoilerSafeBody: 'Partie en cours • Coup 42',
    deepLink: 'sporthub://chess/game/cand-g7',
    silentUpdate: true,
    updatedAt: '2026-05-30T16:30:00.000Z',
    activityData: {
      sport: 'chess',
      gameId: 'cand-g7',
      tournamentName: 'Candidats FIDE',
      whitePlayer: 'Alireza Firouzja',
      blackPlayer: 'Magnus Carlsen',
      whiteElo: 2803,
      blackElo: 2831,
      whiteClock: '00:18:42',
      blackClock: '00:09:15',
      evalText: '+2.4',
      evalWhitePct: 78,
      moveNumber: 42,
      status: 'live',
      deepLink: 'sporthub://chess/game/cand-g7',
    },
    ...overrides,
  };
}

function makeCyclingEvent(overrides: Partial<LiveTrackingEvent> = {}): LiveTrackingEvent {
  return {
    trackingId: 'cycling:tdf:e4',
    eventKey: 'cycling:tdf:e4:km:12',
    sport: 'cycling',
    title: 'Tour de France • Pogačar en tête',
    body: '12 km restants • Meilleur FR: Vauquelin (3e)',
    spoilerSafeTitle: 'Tour de France • Étape 4',
    spoilerSafeBody: 'Course en direct • 12 km restants',
    deepLink: 'sporthub://cycling/race/tdf-2026',
    silentUpdate: true,
    updatedAt: '2026-05-30T15:00:00.000Z',
    activityData: {
      sport: 'cycling',
      raceId: 'tdf-2026',
      raceName: 'Tour de France',
      stageLabel: 'Étape 4',
      leaderName: 'Tadej Pogačar',
      bestFrench: 'Kévin Vauquelin (3e)',
      kmRemaining: 12,
      status: 'live',
      deepLink: 'sporthub://cycling/race/tdf-2026',
    },
    ...overrides,
  };
}

describe('Phase 6 Widgets & Live-Feed Unit Tests', () => {
  const originalSupabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const originalSupabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

  beforeEach(() => {
    jest.restoreAllMocks();
    deleteStorageKey(WIDGET_LIVE_FEED_SNAPSHOT_KEY);
    deleteStorageKey(WIDGET_DISPLAY_PREFS_KEY);
    deleteStorageKey(IOS_WIDGET_SNAPSHOT_KEY);
    clearLiveEventTracking();
    (Platform as { OS: string }).OS = 'web';
    delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  });

  afterAll(() => {
    if (originalSupabaseUrl === undefined) {
      delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    } else {
      process.env.EXPO_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
    }

    if (originalSupabaseAnonKey === undefined) {
      delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    } else {
      process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = originalSupabaseAnonKey;
    }
  });

  describe('1. selectWidgetItems', () => {
    test('returns 1 for small, 3 for medium, 6 for large sorted by descending priority', () => {
      const items: LiveFeedItem[] = [
        makeItem({ id: 'p20', priority: 20 }),
        makeItem({ id: 'p130', priority: 130 }),
        makeItem({ id: 'p50', priority: 50 }),
        makeItem({ id: 'p100', priority: 100 }),
        makeItem({ id: 'p80', priority: 80 }),
        makeItem({ id: 'p15', priority: 15 }),
        makeItem({ id: 'p120', priority: 120 }),
        makeItem({ id: 'p60', priority: 60 }),
      ];
      const originalOrder = items.map((i) => i.id);
      const payload = makePayload({ items });

      const small = selectWidgetItems(payload, 'small');
      expect(small).toHaveLength(1);
      expect(small.map((i) => i.id)).toEqual(['p130']);

      const medium = selectWidgetItems(payload, 'medium');
      expect(medium).toHaveLength(3);
      expect(medium.map((i) => i.id)).toEqual(['p130', 'p120', 'p100']);

      const large = selectWidgetItems(payload, 'large');
      expect(large).toHaveLength(6);
      expect(large.map((i) => i.id)).toEqual(['p130', 'p120', 'p100', 'p80', 'p60', 'p50']);

      // Input array must not be mutated
      expect(payload.items.map((i) => i.id)).toEqual(originalOrder);
    });

    test('returns all available items when payload has fewer items than the widget limit', () => {
      const payload = makePayload({
        items: [
          makeItem({ id: 'low', priority: 10 }),
          makeItem({ id: 'high', priority: 90 }),
        ],
      });

      expect(selectWidgetItems(payload, 'large').map((i) => i.id)).toEqual(['high', 'low']);
      expect(selectWidgetItems(makePayload({ items: [] }), 'small')).toEqual([]);
    });
  });

  describe('2. isItemSpoilerMasked & getDisplayValueForItem', () => {
    const footballItem = makeItem({
      sport: 'football',
      value: '2 - 1',
      spoilerSafeValue: 'En cours',
    });
    const cyclingItem = makeItem({
      id: 'cyc-1',
      sport: 'cycling',
      value: 'Pogačar',
      spoilerSafeValue: 'Résultat masqué',
    });
    const chessItem = makeItem({
      id: 'chess-1',
      sport: 'chess',
      value: '+2.4',
      spoilerSafeValue: 'Partie en cours',
    });

    test('normal mode exposes real values and falls back to spoilerSafeValue when value is null', () => {
      const prefs = { spoilerFree: false, spoilerFreeSports: [] };

      expect(isItemSpoilerMasked(footballItem, prefs)).toBe(false);
      expect(getDisplayValueForItem(footballItem, prefs)).toBe('2 - 1');

      const nullValueItem = makeItem({ value: null, spoilerSafeValue: 'À venir' });
      expect(isItemSpoilerMasked(nullValueItem, prefs)).toBe(false);
      expect(getDisplayValueForItem(nullValueItem, prefs)).toBe('À venir');
    });

    test('global spoilerFree masks all sports', () => {
      const prefs = { spoilerFree: true, spoilerFreeSports: [] };

      expect(isItemSpoilerMasked(footballItem, prefs)).toBe(true);
      expect(isItemSpoilerMasked(cyclingItem, prefs)).toBe(true);
      expect(isItemSpoilerMasked(chessItem, prefs)).toBe(true);

      expect(getDisplayValueForItem(footballItem, prefs)).toBe('En cours');
      expect(getDisplayValueForItem(cyclingItem, prefs)).toBe('Résultat masqué');
      expect(getDisplayValueForItem(chessItem, prefs)).toBe('Partie en cours');
    });

    test('per-sport spoilerFreeSports masks only selected sports', () => {
      const prefs = { spoilerFree: false, spoilerFreeSports: ['cycling', 'chess'] };

      expect(isItemSpoilerMasked(footballItem, prefs)).toBe(false);
      expect(isItemSpoilerMasked(cyclingItem, prefs)).toBe(true);
      expect(isItemSpoilerMasked(chessItem, prefs)).toBe(true);

      expect(getDisplayValueForItem(footballItem, prefs)).toBe('2 - 1');
      expect(getDisplayValueForItem(cyclingItem, prefs)).toBe('Résultat masqué');
      expect(getDisplayValueForItem(chessItem, prefs)).toBe('Partie en cours');
    });
  });

  describe('3. MMKV snapshot & preferences persistence', () => {
    test('saveCachedLiveFeed / getCachedLiveFeed round-trips valid payloads and ignores corrupt entries', () => {
      expect(getCachedLiveFeed()).toBeNull();

      const payload = makePayload({
        counts: { live: 2, upcoming: 1, finished: 0 },
        items: [
          makeItem({ id: 'a', priority: 130 }),
          makeItem({ id: 'b', priority: 100 }),
        ],
      });

      saveCachedLiveFeed(payload);
      expect(getCachedLiveFeed()).toEqual(payload);

      // Corrupt or invalid schema returns null
      setStorageString(WIDGET_LIVE_FEED_SNAPSHOT_KEY, JSON.stringify({ version: 2, items: [] }));
      expect(getCachedLiveFeed()).toBeNull();
    });

    test('saveCachedLiveFeed trims items to respect LIVE_FEED_MAX_ITEMS and LIVE_FEED_MAX_BYTES', () => {
      const hugeItems: LiveFeedItem[] = Array.from({ length: 12 }, (_, idx) =>
        makeItem({
          id: `item-${idx}`,
          title: `Match ${idx} ${'X'.repeat(1800)}`,
          priority: 100 - idx,
        })
      );

      saveCachedLiveFeed(makePayload({ items: hugeItems }));
      const cached = getCachedLiveFeed();
      expect(cached).not.toBeNull();
      expect(cached!.items.length).toBeLessThanOrEqual(LIVE_FEED_MAX_ITEMS);
      expect(getUtf8ByteLength(JSON.stringify(cached))).toBeLessThanOrEqual(LIVE_FEED_MAX_BYTES);
    });

    test('saveWidgetDisplayPreferences / getWidgetDisplayPreferences returns defaults and deduplicates saved values', () => {
      expect(getWidgetDisplayPreferences()).toEqual({
        spoilerFree: false,
        spoilerFreeSports: [],
        enabledPortals: ['football', 'cycling', 'chess'],
      });

      saveWidgetDisplayPreferences({
        spoilerFree: true,
        spoilerFreeSports: ['cycling', 'cycling', 'chess'],
        enabledPortals: ['football', 'chess', 'football'],
      });

      expect(getWidgetDisplayPreferences()).toEqual({
        spoilerFree: true,
        spoilerFreeSports: ['cycling', 'chess'],
        enabledPortals: ['football', 'chess'],
      });
    });
  });

  describe('4. fetchLiveFeed (remote Edge Function & graceful fallback)', () => {
    test('calls remote live-feed Edge Function with Bearer token and query params, then caches result', async () => {
      process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://sporthub-test.supabase.co/';

      const remotePayload = makePayload({
        spoilerFree: true,
        spoilerFreeSports: ['chess'],
        counts: { live: 1, upcoming: 0, finished: 0 },
        items: [makeItem({ id: 'remote-1', value: null, spoilerSafeValue: 'Score masqué' })],
      });

      const mockFetch = jest.fn(async () => {
        return new Response(JSON.stringify(remotePayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as unknown as typeof fetch;

      const result = await fetchLiveFeed({
        accessToken: 'jwt-secret-token',
        prefs: {
          spoilerFree: true,
          spoilerFreeSports: ['chess'],
          enabledPortals: ['football', 'chess'],
        },
        fetchFn: mockFetch,
      });

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [calledUrl, calledInit] = (mockFetch as jest.Mock).mock.calls[0] as [
        string,
        RequestInit,
      ];

      const parsedUrl = new URL(calledUrl);
      expect(parsedUrl.origin).toBe('https://sporthub-test.supabase.co');
      expect(parsedUrl.pathname).toBe('/functions/v1/live-feed');
      expect(parsedUrl.searchParams.get('spoilerFree')).toBe('true');
      expect(parsedUrl.searchParams.get('sports')).toBe('football,chess');
      expect(parsedUrl.searchParams.get('spoilerFreeSports')).toBe('chess');

      expect(calledInit.method).toBe('GET');
      expect(calledInit.headers).toMatchObject({
        Accept: 'application/json',
        Authorization: 'Bearer jwt-secret-token',
      });

      expect(result).toEqual(remotePayload);
      expect(getCachedLiveFeed()).toEqual(remotePayload);
    });

    test('falls back gracefully to cached MMKV snapshot when remote fetch fails and local portals have no data', async () => {
      process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://sporthub-test.supabase.co';

      const cachedSnapshot = makePayload({
        generatedAt: '2026-05-30T19:00:00.000Z',
        items: [makeItem({ id: 'cached-fallback-item' })],
      });
      saveCachedLiveFeed(cachedSnapshot);

      // Ensure local portal aggregation performs no real network calls
      jest.spyOn(global, 'fetch').mockRejectedValue(new Error('Offline'));
      const failingRemoteFetch = jest.fn(async () => {
        throw new Error('Edge Function timeout');
      }) as unknown as typeof fetch;

      const result = await fetchLiveFeed({
        accessToken: 'jwt-token',
        fetchFn: failingRemoteFetch,
      });

      expect(failingRemoteFetch).toHaveBeenCalledTimes(1);
      expect(result).toEqual(cachedSnapshot);
    });

    test('returns safe empty payload when remote returns HTTP 500 and no cache exists', async () => {
      process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://sporthub-test.supabase.co';

      jest.spyOn(global, 'fetch').mockRejectedValue(new Error('Offline'));
      const errorRemoteFetch = jest.fn(async () => {
        return new Response('Internal Server Error', { status: 500 });
      }) as unknown as typeof fetch;

      const result = await fetchLiveFeed({
        accessToken: null,
        prefs: {
          spoilerFree: false,
          spoilerFreeSports: ['cycling'],
          enabledPortals: ['football'],
        },
        fetchFn: errorRemoteFetch,
      });

      expect(result.version).toBe(1);
      expect(result.items).toEqual([]);
      expect(result.counts).toEqual({ live: 0, upcoming: 0, finished: 0 });
      expect(result.spoilerFree).toBe(false);
      expect(result.spoilerFreeSports).toEqual(['cycling']);
    });
  });

  describe('5. Android Notifee live notification logic', () => {
    test('resolveLiveNotificationContent handles normal, global spoiler-free, and per-sport spoiler-free modes', () => {
      const footEvent = makeFootballEvent();
      const chessEvent = makeChessEvent();

      // Normal mode
      expect(
        resolveLiveNotificationContent(footEvent, { spoilerFree: false, spoilerFreeSports: [] })
      ).toEqual({
        title: footEvent.title,
        body: footEvent.body,
        spoilerMasked: false,
      });

      // Global spoiler-free
      expect(
        resolveLiveNotificationContent(footEvent, { spoilerFree: true, spoilerFreeSports: [] })
      ).toEqual({
        title: footEvent.spoilerSafeTitle,
        body: footEvent.spoilerSafeBody,
        spoilerMasked: true,
      });

      // Per-sport spoiler-free
      const perSportPrefs = { spoilerFree: false, spoilerFreeSports: ['football'] };
      expect(resolveLiveNotificationContent(footEvent, perSportPrefs)).toEqual({
        title: footEvent.spoilerSafeTitle,
        body: footEvent.spoilerSafeBody,
        spoilerMasked: true,
      });
      expect(resolveLiveNotificationContent(chessEvent, perSportPrefs)).toEqual({
        title: chessEvent.title,
        body: chessEvent.body,
        spoilerMasked: false,
      });
    });

    test('shouldSuppressDuplicateLiveEvent / recordLiveEventKey / clearLiveEventTracking deduplicates identical eventKey while allowing new eventKey', () => {
      const trackingId = 'foot:ucl:2050132';
      const firstGoalKey = 'foot:ucl:2050132:goal:1-0';
      const secondGoalKey = 'foot:ucl:2050132:goal:2-0';

      // Empty keys are never suppressed
      expect(shouldSuppressDuplicateLiveEvent('', firstGoalKey)).toBe(false);
      expect(shouldSuppressDuplicateLiveEvent(trackingId, '')).toBe(false);

      // Initially not suppressed
      expect(shouldSuppressDuplicateLiveEvent(trackingId, firstGoalKey)).toBe(false);

      // Record first event -> identical eventKey is suppressed (never vibrates twice)
      recordLiveEventKey(trackingId, firstGoalKey);
      expect(shouldSuppressDuplicateLiveEvent(trackingId, firstGoalKey)).toBe(true);

      // A new eventKey for the same trackingId is allowed
      expect(shouldSuppressDuplicateLiveEvent(trackingId, secondGoalKey)).toBe(false);

      // Recording a second trackingId does not interfere with the first
      recordLiveEventKey('chess:cand:g7', 'chess:cand:g7:move:42');
      expect(shouldSuppressDuplicateLiveEvent('chess:cand:g7', 'chess:cand:g7:move:42')).toBe(true);

      // Clearing a single trackingId keeps others intact
      clearLiveEventTracking(trackingId);
      expect(shouldSuppressDuplicateLiveEvent(trackingId, firstGoalKey)).toBe(false);
      expect(shouldSuppressDuplicateLiveEvent('chess:cand:g7', 'chess:cand:g7:move:42')).toBe(true);

      // Clearing all removes remaining keys
      clearLiveEventTracking();
      expect(shouldSuppressDuplicateLiveEvent('chess:cand:g7', 'chess:cand:g7:move:42')).toBe(
        false
      );
    });

    test('displayOrUpdateLiveNotification fails safely in non-Android/Node environments and suppresses duplicates', async () => {
      const event = makeFootballEvent();
      const prefs = { spoilerFree: false, spoilerFreeSports: [] };

      // Non-Android platform (web/Node)
      (Platform as { OS: string }).OS = 'web';
      await expect(displayOrUpdateLiveNotification(event, prefs)).resolves.toEqual({
        displayed: false,
        reason: 'unsupported_platform',
      });

      // Android platform without native Notifee bindings in Jest/Node
      (Platform as { OS: string }).OS = 'android';
      await expect(displayOrUpdateLiveNotification(event, prefs)).resolves.toEqual({
        displayed: false,
        reason: 'notifee_unavailable',
      });

      // Duplicate eventKey is suppressed regardless of platform
      recordLiveEventKey(event.trackingId, event.eventKey);
      await expect(displayOrUpdateLiveNotification(event, prefs)).resolves.toEqual({
        displayed: false,
        reason: 'duplicate_event_key',
      });
    });
  });

  describe('6. iOS App Group & ActivityKit bridge', () => {
    test('serializeIosWidgetSnapshot strictly enforces < 10_000 UTF-8 bytes even with huge multi-byte items', () => {
      const hugeItems: LiveFeedItem[] = Array.from({ length: 10 }, (_, idx) =>
        makeItem({
          id: `huge-${idx}`,
          title: `🏆 Événement ${idx} ${'é⚽🚴♟️'.repeat(400)}`,
          subtitle: `Détails ${'à'.repeat(500)}`,
          priority: 100 + idx,
        })
      );

      const serialized = serializeIosWidgetSnapshot(makePayload({ items: hugeItems }));
      expect(getUtf8ByteLength(serialized)).toBeLessThan(LIVE_FEED_MAX_BYTES);

      const parsed = JSON.parse(serialized) as LiveFeedPayload;
      expect(parsed.version).toBe(1);
      expect(parsed.items.length).toBeLessThanOrEqual(LIVE_FEED_MAX_ITEMS);
      // Highest-priority items are retained first
      if (parsed.items.length >= 2) {
        expect(parsed.items[0].priority).toBeGreaterThanOrEqual(parsed.items[1].priority);
      }

      // Extreme case: single item larger than the entire 10 KB budget
      const singleOversized = makePayload({
        items: [makeItem({ id: 'giant', title: '🔥'.repeat(4000) })],
      });
      const fallbackSerialized = serializeIosWidgetSnapshot(singleOversized);
      expect(getUtf8ByteLength(fallbackSerialized)).toBeLessThan(LIVE_FEED_MAX_BYTES);
      expect((JSON.parse(fallbackSerialized) as LiveFeedPayload).items).toEqual([]);
    });

    test('buildIosLiveActivityPayload formats Football in normal and spoiler-free modes', () => {
      const event = makeFootballEvent();

      const normal = buildIosLiveActivityPayload(event, false);
      expect(normal.attributes).toEqual({
        trackingId: event.trackingId,
        sport: 'football',
        deepLink: 'sporthub://football/match/2050132',
      });
      expect(normal.contentState.spoilerFree).toBe(false);
      expect(normal.contentState.title).toBe('PSG 2 - 1 Arsenal');
      expect(normal.contentState.subtitle).toBe("67' • But de Dembélé");
      expect(normal.contentState.football).toMatchObject({
        homeTeam: 'PSG',
        awayTeam: 'Arsenal',
        homeScore: 2,
        awayScore: 1,
        minute: "67'",
        lastScorer: 'O. Dembélé',
      });
      expect(normal.contentState.chess).toBeNull();
      expect(normal.contentState.cycling).toBeNull();
      expect(normal.apns.aps.event).toBe('update');
      expect(normal.apns.aps['dismissal-date']).toBeUndefined();

      const spoilerFree = buildIosLiveActivityPayload(event, true);
      expect(spoilerFree.contentState.spoilerFree).toBe(true);
      expect(spoilerFree.contentState.title).toBe(event.spoilerSafeTitle);
      expect(spoilerFree.contentState.subtitle).toBe(event.spoilerSafeBody);
      expect(spoilerFree.contentState.football).toMatchObject({
        homeTeam: 'PSG',
        awayTeam: 'Arsenal',
        homeScore: 0,
        awayScore: 0,
        minute: "67'",
        lastScorer: null,
      });
    });

    test('buildIosLiveActivityPayload formats Chess in normal and spoiler-free modes', () => {
      const event = makeChessEvent();

      const normal = buildIosLiveActivityPayload(event, false);
      expect(normal.contentState.chess).toMatchObject({
        whitePlayer: 'Alireza Firouzja',
        blackPlayer: 'Magnus Carlsen',
        whiteClock: '00:18:42',
        blackClock: '00:09:15',
        evalText: '+2.4',
        evalWhitePct: 78,
        moveNumber: 42,
      });
      expect(normal.contentState.football).toBeNull();
      expect(normal.contentState.cycling).toBeNull();

      const spoilerFree = buildIosLiveActivityPayload(event, true);
      expect(spoilerFree.contentState.title).toBe(event.spoilerSafeTitle);
      expect(spoilerFree.contentState.subtitle).toBe(event.spoilerSafeBody);
      expect(spoilerFree.contentState.chess).toMatchObject({
        whitePlayer: 'Alireza Firouzja',
        blackPlayer: 'Magnus Carlsen',
        whiteClock: null,
        blackClock: null,
        evalText: null,
        evalWhitePct: null,
        moveNumber: 42,
      });
    });

    test('buildIosLiveActivityPayload formats Cycling in normal and spoiler-free modes, plus finished APNs end event', () => {
      const event = makeCyclingEvent();

      const normal = buildIosLiveActivityPayload(event, false);
      expect(normal.contentState.cycling).toMatchObject({
        raceName: 'Tour de France',
        stageLabel: 'Étape 4',
        leaderName: 'Tadej Pogačar',
        bestFrench: 'Kévin Vauquelin (3e)',
        kmRemaining: 12,
      });

      const spoilerFree = buildIosLiveActivityPayload(event, true);
      expect(spoilerFree.contentState.title).toBe(event.spoilerSafeTitle);
      expect(spoilerFree.contentState.subtitle).toBe(event.spoilerSafeBody);
      expect(spoilerFree.contentState.cycling).toMatchObject({
        raceName: 'Tour de France',
        stageLabel: 'Étape 4',
        leaderName: null,
        bestFrench: null,
        kmRemaining: 12,
      });

      // Finished event emits APNs `end` with dismissal-date (+300s)
      const finishedEvent = makeCyclingEvent({ finished: true });
      const finishedPayload = buildIosLiveActivityPayload(finishedEvent, false);
      expect(finishedPayload.contentState.status).toBe('finished');
      expect(finishedPayload.apns.aps.event).toBe('end');
      expect(finishedPayload.apns.aps['dismissal-date']).toBe(
        finishedPayload.apns.aps.timestamp + 300
      );
    });

    test('syncIosWidgetSnapshot and syncIosLiveActivity cache in MMKV and return false safely outside iOS', async () => {
      const payload = makePayload();
      await expect(syncIosWidgetSnapshot(payload)).resolves.toBe(false);
      expect(getStorageString(IOS_WIDGET_SNAPSHOT_KEY)).toBeDefined();

      const event = makeFootballEvent();
      await expect(syncIosLiveActivity(event, true)).resolves.toBe(false);
      const cachedActivity = getStorageString(`${IOS_LIVE_ACTIVITY_CACHE_PREFIX}${event.trackingId}`);
      expect(cachedActivity).toBeDefined();
      expect(JSON.parse(cachedActivity!).contentState.spoilerFree).toBe(true);
    });
  });
});
