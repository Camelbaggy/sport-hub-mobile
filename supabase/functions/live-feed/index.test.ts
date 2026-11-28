import { assert, assertEquals, assertExists } from 'jsr:@std/assert';
import {
  aggregateLiveFeed,
  compactPayloadToBudget,
  computeItemPriority,
  createInMemoryCache,
  getUtf8ByteLength,
  LIVE_FEED_CACHE_TTL_SECONDS,
  LIVE_FEED_MAX_BYTES,
  LIVE_FEED_MAX_ITEMS,
  type LiveFeedPayload,
  type LiveFeedUserPreferences,
  UPSTREAM_URLS,
} from './aggregator.ts';
import { createLiveFeedHandler, type UserContextProvider } from './index.ts';

function makeMockPayloads() {
  return {
    [UPSTREAM_URLS.footballEtat]: {
      '2026-11-28': {
        statut: 'en_cours',
        maj: '2026-11-28T20:15:00Z',
        ligues: {
          fl1: { statut: 'en_cours', matchs: 4, termines: 2 },
          pl: { statut: 'a_venir', matchs: 5, termines: 0 },
          liga: { statut: 'complet', matchs: 3, termines: 3 },
        },
      },
    },
    [UPSTREAM_URLS.footballSoirees]: [
      {
        date: '2026-11-28',
        statut: 'en_cours',
        matchs: 9,
        termines: 2,
        francais: [
          {
            comp: 'ucl',
            match_id: 'ucl-2026-psg-ars',
            home: 'PSG',
            away: 'Arsenal',
            home_fr: true,
            away_fr: false,
            score: '2 - 1',
            statut: 'En cours',
          },
          {
            comp: 'uel',
            match_id: 'uel-2026-ol-roma',
            home: 'Lyon',
            away: 'AS Roma',
            home_fr: true,
            away_fr: false,
            score: '1 - 0',
            statut: 'Terminé',
          },
        ],
      },
    ],
    [UPSTREAM_URLS.cyclingIndex]: {
      generated_at: '2026-11-28T16:00:00Z',
      races: [
        {
          id: 'tour-de-france-2026',
          name: 'Tour de France',
          country: 'France',
          category: 'WT',
          uci_class: '2.UWT',
          start_date: '2026-11-25',
          end_date: '2026-12-10',
          status: 'ongoing',
          stages_done: 4,
          leader: { id: 'tadej-pogacar', name: 'Tadej Pogačar' },
          best_french: {
            rider: { id: 'paul-seixas', name: 'Paul Seixas' },
            rank: 3,
          },
        },
      ],
      upcoming: [
        {
          id: 'paris-roubaix-2026',
          name: 'Paris-Roubaix',
          country: 'France',
          category: 'WT',
          start_date: '2026-12-02',
        },
      ],
      latest: [
        {
          race_id: 'strade-bianche-2026',
          race_name: 'Strade Bianche',
          date: '2026-11-27',
          label: 'Classique',
          winner: { id: 'wout-van-aert', name: 'Wout van Aert' },
          best_french: {
            rider: { id: 'romain-gregoire', name: 'Romain Grégoire' },
            rank: 4,
          },
        },
      ],
    },
    [UPSTREAM_URLS.chessTournois]: {
      maj: '2026-11-28T18:00:00Z',
      tournois: [
        {
          id: 'candidats-2026',
          nom: 'Tournoi des Candidats',
          categorie: 'fide',
          statut: 'en_cours',
          debut: '2026-11-20',
          lieu: 'Madrid',
          ronde_courante: 'Ronde 7',
          leader: { nom: 'Firouzja, Alireza', score: 5.5 },
        },
        {
          id: 'tata-steel-2026',
          nom: 'Tata Steel Masters',
          categorie: 'super',
          statut: 'a_venir',
          debut: '2026-12-15',
          lieu: 'Wijk aan Zee',
          ronde_courante: '',
          leader: null,
        },
        {
          id: 'europe-2026',
          nom: 'Championnat d’Europe',
          categorie: 'europe',
          statut: 'termine',
          debut: '2026-11-01',
          lieu: 'Paris',
          ronde_courante: 'Ronde 11',
          leader: { nom: 'Vachier-Lagrave, Maxime', score: 8.5 },
        },
      ],
    },
    [UPSTREAM_URLS.lichessBroadcastTop]: {
      active: [
        {
          tour: {
            id: 'lichess-wr-2026',
            name: 'World Rapid Live',
            info: { location: 'New York' },
          },
          round: { id: 'r3', name: 'Round 3', ongoing: true },
        },
      ],
    },
  } as Record<string, unknown>;
}

function createMockFetch(
  responses: Record<string, unknown>,
  options: { failUrls?: Set<string>; throwUrls?: Set<string> } = {},
): { fetchFn: typeof fetch; calls: string[] } {
  const calls: string[] = [];

  const fetchFn: typeof fetch = async (input: string | URL | Request) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof URL
      ? input.toString()
      : input.url;
    calls.push(url);

    if (options.throwUrls?.has(url)) {
      throw new Error(`Simulated network error for ${url}`);
    }
    if (options.failUrls?.has(url)) {
      return new Response('Upstream Error', { status: 502 });
    }
    if (url in responses) {
      return new Response(JSON.stringify(responses[url]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response('Not Found', { status: 404 });
  };

  return { fetchFn, calls };
}

const DEFAULT_PREFS: LiveFeedUserPreferences = {
  enabledPortals: ['football', 'cycling', 'chess'],
  spoilerFree: false,
  spoilerFreeSports: [],
  favorites: [],
};

Deno.test('aggregates all 3 sports from real-schema payloads and matches wire contract', async () => {
  const { fetchFn } = createMockFetch(makeMockPayloads());
  const fixedNow = new Date('2026-11-28T20:30:00Z');

  const payload = await aggregateLiveFeed({
    preferences: DEFAULT_PREFS,
    fetchFn,
    now: () => fixedNow,
    cache: createInMemoryCache(),
  });

  assertEquals(payload.version, 1);
  assertEquals(payload.generatedAt, '2026-11-28T20:30:00.000Z');
  assertEquals(payload.cacheTtlSeconds, LIVE_FEED_CACHE_TTL_SECONDS);
  assertEquals(payload.spoilerFree, false);
  assert(payload.items.length <= LIVE_FEED_MAX_ITEMS);
  assert(getUtf8ByteLength(payload) < LIVE_FEED_MAX_BYTES);

  const sports = new Set(payload.items.map((i) => i.sport));
  assert(sports.has('football'), 'should include football items');
  assert(sports.has('cycling'), 'should include cycling items');
  assert(sports.has('chess'), 'should include chess items');

  // Verify live items from each sport + Lichess enrichment
  const psgItem = payload.items.find((i) => i.id === 'football-ce-ucl-2026-psg-ars');
  assertExists(psgItem);
  assertEquals(psgItem.title, 'PSG – Arsenal');
  assertEquals(psgItem.value, '2 - 1');
  assertEquals(psgItem.accentColor, '#22C55E');

  const tdfItem = payload.items.find((i) => i.id === 'cycling-live-tour-de-france-2026');
  assertExists(tdfItem);
  assertEquals(tdfItem.value, 'Leader: Tadej Pogačar');
  assertEquals(tdfItem.accentColor, '#F59E0B');

  const chessItem = payload.items.find((i) => i.id === 'chess-candidats-2026');
  assertExists(chessItem);
  assertEquals(chessItem.value, 'Alireza Firouzja (5.5)');
  assertEquals(chessItem.accentColor, '#A855F7');

  const lichessItem = payload.items.find((i) => i.id === 'chess-lichess-lichess-wr-2026');
  assertExists(lichessItem);
  assertEquals(lichessItem.status, 'live');
});

Deno.test('enforces favorite prioritization and accent/case-insensitive matching', async () => {
  assertEquals(computeItemPriority('live', true), 100);
  assertEquals(computeItemPriority('live', false), 80);
  assertEquals(computeItemPriority('upcoming', true), 60);
  assertEquals(computeItemPriority('finished', true), 45);
  assertEquals(computeItemPriority('upcoming', false), 30);
  assertEquals(computeItemPriority('finished', false), 15);

  const { fetchFn } = createMockFetch(makeMockPayloads());
  const fixedNow = new Date('2026-11-28T20:30:00Z');

  const payload = await aggregateLiveFeed({
    preferences: {
      enabledPortals: ['football', 'cycling', 'chess'],
      spoilerFree: false,
      spoilerFreeSports: [],
      favorites: [
        // Accent/case-insensitive match on "Tadej Pogačar" (live cycling -> 100)
        { sport: 'cycling', entity_id: 'pogacar', entity_name: 'tadej pogacar' },
        // Formatted chess name match on "Firouzja, Alireza" (live chess -> 100)
        { sport: 'chess', entity_id: 'fide-firouzja', entity_name: 'Alireza Firouzja' },
        // Upcoming favorite (Paris-Roubaix -> 60)
        { sport: 'cycling', entity_id: 'paris-roubaix-2026', entity_name: 'Paris-Roubaix' },
        // Finished favorite (Lyon -> 45)
        { sport: 'football', entity_id: 'ol', entity_name: 'lyon' },
      ],
    },
    fetchFn,
    now: () => fixedNow,
    cache: createInMemoryCache(),
    maxItems: 12,
  });

  // Priorities must be strictly non-increasing
  for (let i = 1; i < payload.items.length; i++) {
    assert(
      payload.items[i - 1].priority >= payload.items[i].priority,
      `Expected priority[${i - 1}] >= priority[${i}]`,
    );
  }

  const tdf = payload.items.find((i) => i.id === 'cycling-live-tour-de-france-2026');
  assertExists(tdf);
  assertEquals(tdf.isFavorite, true);
  assertEquals(tdf.priority, 100);

  const candidats = payload.items.find((i) => i.id === 'chess-candidats-2026');
  assertExists(candidats);
  assertEquals(candidats.isFavorite, true);
  assertEquals(candidats.priority, 100);

  const roubaix = payload.items.find((i) => i.id === 'cycling-upcoming-paris-roubaix-2026');
  assertExists(roubaix);
  assertEquals(roubaix.isFavorite, true);
  assertEquals(roubaix.priority, 60);

  const lyon = payload.items.find((i) => i.id === 'football-ce-uel-2026-ol-roma');
  assertExists(lyon);
  assertEquals(lyon.isFavorite, true);
  assertEquals(lyon.priority, 45);
});

Deno.test('masks values and prevents subtitle leaks in global and per-sport Spoiler-Free modes', async () => {
  const { fetchFn } = createMockFetch(makeMockPayloads());
  const fixedNow = new Date('2026-11-28T20:30:00Z');

  // 1) Global spoiler-free
  const globalSafe = await aggregateLiveFeed({
    preferences: {
      ...DEFAULT_PREFS,
      spoilerFree: true,
    },
    fetchFn,
    now: () => fixedNow,
    cache: createInMemoryCache(),
    maxItems: 12,
  });

  assertEquals(globalSafe.spoilerFree, true);
  for (const item of globalSafe.items) {
    assertEquals(item.value, null, `value must be null for ${item.id} in global spoiler-free`);
    assert(!item.subtitle.includes('2 - 1'), 'subtitle must not leak football score');
    assert(!item.subtitle.includes('Meilleur FR'), 'subtitle must not leak cycling rank');
    assert(!item.subtitle.includes('Grégoire'), 'subtitle must not leak cycling rider result');
    assert(!item.subtitle.includes('Firouzja'), 'subtitle must not leak chess leader');
  }

  // 2) Per-sport spoiler-free (cycling only)
  const cyclingSafe = await aggregateLiveFeed({
    preferences: {
      ...DEFAULT_PREFS,
      spoilerFree: false,
      spoilerFreeSports: ['cycling'],
    },
    fetchFn,
    now: () => fixedNow,
    cache: createInMemoryCache(),
    maxItems: 12,
  });

  const tdf = cyclingSafe.items.find((i) => i.id === 'cycling-live-tour-de-france-2026');
  assertExists(tdf);
  assertEquals(tdf.value, null);
  assert(!tdf.subtitle.includes('Meilleur FR'));

  const psg = cyclingSafe.items.find((i) => i.id === 'football-ce-ucl-2026-psg-ars');
  assertExists(psg);
  assertEquals(psg.value, '2 - 1');
});

Deno.test('reuses 30-second in-memory cache and refetches after TTL expires', async () => {
  const { fetchFn, calls } = createMockFetch(makeMockPayloads());
  const cache = createInMemoryCache();
  let currentTimeMs = Date.parse('2026-11-28T20:00:00Z');

  // First call populates cache (5 upstream URLs)
  await aggregateLiveFeed({
    preferences: DEFAULT_PREFS,
    fetchFn,
    now: () => new Date(currentTimeMs),
    cache,
  });
  assertEquals(calls.length, 5);

  // Second call 15s later hits cache -> still 5 total upstream calls
  currentTimeMs += 15_000;
  await aggregateLiveFeed({
    preferences: DEFAULT_PREFS,
    fetchFn,
    now: () => new Date(currentTimeMs),
    cache,
  });
  assertEquals(calls.length, 5);

  // Third call at +31s expires TTL -> refetches (10 total upstream calls)
  currentTimeMs += 16_000;
  await aggregateLiveFeed({
    preferences: DEFAULT_PREFS,
    fetchFn,
    now: () => new Date(currentTimeMs),
    cache,
  });
  assertEquals(calls.length, 10);
});

Deno.test('enforces strict < 10_000 byte UTF-8 payload budget even with oversized input', () => {
  const hugeString = 'É'.repeat(1_500); // 2 bytes per UTF-8 char = 3,000 bytes each
  const oversizedPayload: LiveFeedPayload = {
    version: 1,
    generatedAt: '2026-11-28T20:30:00.000Z',
    cacheTtlSeconds: LIVE_FEED_CACHE_TTL_SECONDS,
    spoilerFree: false,
    spoilerFreeSports: [],
    counts: { live: 8, upcoming: 0, finished: 0 },
    items: Array.from({ length: 8 }, (_, idx) => ({
      id: `oversized-item-${idx}`,
      sport: 'football' as const,
      status: 'live' as const,
      title: `Match ${idx} ${hugeString}`,
      subtitle: `Comp ${hugeString}`,
      value: `Score ${hugeString}`,
      spoilerSafeValue: `Safe ${hugeString}`,
      timeLabel: `90+5'`,
      accentColor: '#22C55E',
      deepLink: `sporthub://football/match/${idx}?extra=${'a'.repeat(500)}`,
      isFavorite: idx === 0,
      priority: 100 - idx,
    })),
  };

  assert(getUtf8ByteLength(oversizedPayload) > LIVE_FEED_MAX_BYTES);

  const compacted = compactPayloadToBudget(oversizedPayload, LIVE_FEED_MAX_BYTES);
  const finalBytes = getUtf8ByteLength(compacted);
  assert(
    finalBytes < LIVE_FEED_MAX_BYTES,
    `Expected compacted payload (${finalBytes} B) < ${LIVE_FEED_MAX_BYTES} B`,
  );
  assert(compacted.items.length > 0, 'should retain highest-priority items after truncation');
  assertEquals(compacted.items[0].id, 'oversized-item-0');
});

Deno.test('fails soft when some upstream sources error or throw', async () => {
  const { fetchFn } = createMockFetch(makeMockPayloads(), {
    failUrls: new Set([UPSTREAM_URLS.footballEtat, UPSTREAM_URLS.lichessBroadcastTop]),
    throwUrls: new Set([UPSTREAM_URLS.cyclingIndex]),
  });

  const payload = await aggregateLiveFeed({
    preferences: DEFAULT_PREFS,
    fetchFn,
    now: () => new Date('2026-11-28T20:30:00Z'),
    cache: createInMemoryCache(),
  });

  // Football soirees & Chess tournois still succeeded
  const sports = new Set(payload.items.map((i) => i.sport));
  assert(sports.has('football'));
  assert(sports.has('chess'));
  assert(!sports.has('cycling'));
});

Deno.test('HTTP handler returns CORS, Cache-Control, status codes, JWT prefs, and anonymous query params', async () => {
  const { fetchFn } = createMockFetch(makeMockPayloads());
  const cache = createInMemoryCache();
  const fixedNow = new Date('2026-11-28T20:30:00Z');

  const userContextProvider: UserContextProvider = {
    async getUserPreferencesByJwt(jwt: string): Promise<LiveFeedUserPreferences | null> {
      if (jwt !== 'valid-user-jwt') return null;
      return {
        enabledPortals: ['football', 'chess'],
        spoilerFree: false,
        spoilerFreeSports: ['chess'],
        favorites: [{ sport: 'football', entity_id: 'psg', entity_name: 'PSG' }],
      };
    },
  };

  const handler = createLiveFeedHandler({
    userContextProvider,
    fetchFn,
    now: () => fixedNow,
    cache,
  });

  // 1) OPTIONS preflight
  const optRes = await handler(new Request('https://example.supabase.co/functions/v1/live-feed', {
    method: 'OPTIONS',
  }));
  assertEquals(optRes.status, 204);
  assertEquals(optRes.headers.get('access-control-allow-origin'), '*');

  // 2) POST rejected with 405
  const postRes = await handler(new Request('https://example.supabase.co/functions/v1/live-feed', {
    method: 'POST',
  }));
  assertEquals(postRes.status, 405);

  // 3) Authenticated GET uses user profile + favorites
  const authRes = await handler(
    new Request('https://example.supabase.co/functions/v1/live-feed', {
      method: 'GET',
      headers: { Authorization: 'Bearer valid-user-jwt' },
    }),
  );
  assertEquals(authRes.status, 200);
  assertEquals(authRes.headers.get('cache-control'), 'private, max-age=30');
  assertEquals(authRes.headers.get('access-control-allow-origin'), '*');

  const authBody = (await authRes.json()) as LiveFeedPayload;
  assert(authBody.items.every((i) => i.sport !== 'cycling'), 'cycling disabled in profile');
  const psg = authBody.items.find((i) => i.id === 'football-ce-ucl-2026-psg-ars');
  assertExists(psg);
  assertEquals(psg.isFavorite, true);
  assertEquals(psg.priority, 100);
  const chessItem = authBody.items.find((i) => i.sport === 'chess');
  assertExists(chessItem);
  assertEquals(chessItem.value, null, 'chess masked via profile spoiler_free_sports');

  // 4) Anonymous preview mode via query params (?spoilerFree=1&sports=cycling)
  const anonRes = await handler(
    new Request(
      'https://example.supabase.co/functions/v1/live-feed?spoilerFree=1&sports=cycling',
      { method: 'GET' },
    ),
  );
  assertEquals(anonRes.status, 200);
  assertEquals(anonRes.headers.get('cache-control'), 'private, max-age=30');
  const anonBody = (await anonRes.json()) as LiveFeedPayload;
  assertEquals(anonBody.spoilerFree, true);
  assert(anonBody.items.length > 0);
  assert(anonBody.items.every((i) => i.sport === 'cycling' && i.value === null));
});
