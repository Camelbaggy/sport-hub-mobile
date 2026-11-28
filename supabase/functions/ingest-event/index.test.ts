import { assertEquals, assertFalse } from 'jsr:@std/assert';
import {
  evaluateMatchCriteria,
  formatNotificationContent,
  isWithinDndWindow,
  normalizeText,
  resolveField,
  type WebhookEventPayload,
} from './dsl.ts';
import { EXPO_PUSH_ENDPOINT, sendExpoPushMessages } from './expoPush.ts';
import {
  handleIngestRequest,
  type IngestRepository,
  type InsertSentEventResult,
  type NotificationRuleRecord,
  processIngestEvents,
  type ProfileRecord,
  type PushTokenRecord,
  type SentEventInsert,
} from './index.ts';

function createInMemoryRepo(seed: {
  rules?: NotificationRuleRecord[];
  profiles?: ProfileRecord[];
  tokens?: PushTokenRecord[];
}): IngestRepository & {
  sentEvents: SentEventInsert[];
  tokens: PushTokenRecord[];
} {
  const rules = seed.rules ?? [];
  const profiles = seed.profiles ?? [];
  const tokens: PushTokenRecord[] = (seed.tokens ?? []).map((t) => ({ ...t }));
  const sentEvents: SentEventInsert[] = [];
  const sentKeySet = new Set<string>();

  return {
    sentEvents,
    tokens,

    async getActiveRulesForSport(sport: string): Promise<NotificationRuleRecord[]> {
      return rules.filter((r) => r.enabled && r.sport === sport);
    },

    async getProfilesByUserIds(userIds: string[]): Promise<ProfileRecord[]> {
      const set = new Set(userIds);
      return profiles.filter((p) => set.has(p.id));
    },

    async getActivePushTokensByUserIds(userIds: string[]): Promise<PushTokenRecord[]> {
      const set = new Set(userIds);
      return tokens.filter((t) => set.has(t.user_id) && t.active);
    },

    async insertSentEvent(record: SentEventInsert): Promise<InsertSentEventResult> {
      const compositeKey = `${record.event_key}::${record.user_id}`;
      if (sentKeySet.has(compositeKey)) {
        return { inserted: false, duplicate: true };
      }
      sentKeySet.add(compositeKey);
      sentEvents.push(record);
      return { inserted: true, duplicate: false };
    },

    async deactivatePushTokens(tokensToDeactivate: string[]): Promise<void> {
      const set = new Set(tokensToDeactivate);
      for (const tokenRow of tokens) {
        if (set.has(tokenRow.token)) {
          tokenRow.active = false;
        }
      }
    },
  };
}

function makeFootballEvent(
  overrides: Partial<WebhookEventPayload> = {},
): WebhookEventPayload {
  return {
    event_key: 'ucl-2026-psg-arsenal-goal-1',
    sport: 'football',
    event_type: 'goal',
    title: 'But du PSG ! 1-0 contre Arsenal',
    body: 'Ousmane Dembélé ouvre le score à la 24e minute.',
    spoiler_safe_title: 'Événement en Ligue des champions',
    spoiler_safe_body: 'Un fait de match majeur vient de se produire dans PSG - Arsenal.',
    deep_link: 'sporthub://football/match/ucl-psg-arsenal',
    is_live: true,
    occurred_at: '2026-11-28T20:24:00Z',
    attributes: {
      competition: 'ucl',
      phase: 'poules',
      equipe: ['PSG', 'Arsenal'],
      teams: [
        { name: 'PSG', country: 'FRA' },
        { name: 'Arsenal', country: 'ENG' },
      ],
    },
    ...overrides,
  };
}

Deno.test('DSL: text normalization strips accents, trims, and lowercases', () => {
  assertEquals(normalizeText('  Tadej Pogačar '), 'tadej pogacar');
  assertEquals(normalizeText('Pogačar'), normalizeText('Pogacar'));
  assertEquals(normalizeText('Équipe de France'), 'equipe de france');
});

Deno.test('DSL: resolveField handles direct dotted keys and array-of-objects dotted paths', () => {
  const attrs = {
    'teams.country': ['ESP'],
    teams: [
      { name: 'PSG', country: 'FRA' },
      { name: 'Arsenal', country: 'ENG' },
    ],
    nested: { stage: { number: 12 } },
  };

  // Direct key wins when explicitly present
  assertEquals(resolveField(attrs, 'teams.country'), ['ESP']);

  // Dotted path over array of objects
  const attrsNested = {
    teams: [
      { name: 'PSG', country: 'FRA' },
      { name: 'Arsenal', country: 'ENG' },
    ],
    nested: { stage: { number: 12 } },
  };
  assertEquals(resolveField(attrsNested, 'teams.country'), ['FRA', 'ENG']);
  assertEquals(resolveField(attrsNested, 'nested.stage.number'), 12);
  assertEquals(resolveField(attrsNested, 'missing.path'), undefined);
});

Deno.test('DSL: all operators (eq, neq, in, includes, lte, gte, lt, gt) and array/accent handling', () => {
  const cyclingAttrs = {
    categorie: 'WT',
    francais_top: 4,
    coureur: ['Tadej Pogačar', 'Paul Seixas'],
    fed: ['FRA', 'SLO'],
    tournant_cp: 320,
    teams: [
      { name: 'PSG', country: 'FRA' },
      { name: 'Real Madrid', country: 'ESP' },
    ],
  };

  // Empty criteria matches all
  assertEquals(evaluateMatchCriteria({}, cyclingAttrs), true);

  // eq with accent-insensitive comparison on array
  assertEquals(
    evaluateMatchCriteria({ field: 'coureur', op: 'eq', value: 'Tadej Pogacar' }, cyclingAttrs),
    true,
  );
  assertEquals(
    evaluateMatchCriteria({ field: 'coureur', op: 'eq', value: 'Jonas Vingegaard' }, cyclingAttrs),
    false,
  );

  // neq on scalar & array
  assertEquals(
    evaluateMatchCriteria({ field: 'categorie', op: 'neq', value: 'Pro' }, cyclingAttrs),
    true,
  );
  assertEquals(
    evaluateMatchCriteria({ field: 'fed', op: 'neq', value: 'FRA' }, cyclingAttrs),
    false,
  );
  assertEquals(
    evaluateMatchCriteria({ field: 'fed', op: 'neq', value: 'ITA' }, cyclingAttrs),
    true,
  );

  // in operator (accent-insensitive)
  assertEquals(
    evaluateMatchCriteria(
      { field: 'coureur', op: 'in', value: ['Mathieu van der Poel', 'Tadej Pogacar'] },
      cyclingAttrs,
    ),
    true,
  );
  assertEquals(
    evaluateMatchCriteria(
      { field: 'categorie', op: 'in', value: ['WT', 'Pro'] },
      cyclingAttrs,
    ),
    true,
  );

  // includes on dotted array-of-objects path and substring match
  assertEquals(
    evaluateMatchCriteria({ field: 'teams.country', op: 'includes', value: 'FRA' }, cyclingAttrs),
    true,
  );
  assertEquals(
    evaluateMatchCriteria({ field: 'coureur', op: 'includes', value: 'pogacar' }, cyclingAttrs),
    true,
  );
  assertEquals(
    evaluateMatchCriteria({ field: 'teams.country', op: 'includes', value: 'GER' }, cyclingAttrs),
    false,
  );

  // Numeric operators
  assertEquals(
    evaluateMatchCriteria({ field: 'francais_top', op: 'lte', value: 10 }, cyclingAttrs),
    true,
  );
  assertEquals(
    evaluateMatchCriteria({ field: 'francais_top', op: 'lt', value: 4 }, cyclingAttrs),
    false,
  );
  assertEquals(
    evaluateMatchCriteria({ field: 'tournant_cp', op: 'gte', value: 300 }, cyclingAttrs),
    true,
  );
  assertEquals(
    evaluateMatchCriteria({ field: 'tournant_cp', op: 'gt', value: 320 }, cyclingAttrs),
    false,
  );

  // Invalid/null/NaN numeric values return false
  assertFalse(
    evaluateMatchCriteria({ field: 'missing', op: 'lte', value: 10 }, cyclingAttrs),
  );
  assertFalse(
    evaluateMatchCriteria({ field: 'nullVal', op: 'gte', value: 0 }, { nullVal: null }),
  );
  assertFalse(
    evaluateMatchCriteria({ field: 'nanVal', op: 'lt', value: 5 }, { nanVal: 'not-a-number' }),
  );

  // Recursive all / any groups
  assertEquals(
    evaluateMatchCriteria(
      {
        all: [
          { field: 'categorie', op: 'in', value: ['WT', 'Pro'] },
          {
            any: [
              { field: 'francais_top', op: 'lte', value: 3 },
              { field: 'coureur', op: 'includes', value: 'pogacar' },
            ],
          },
        ],
      },
      cyclingAttrs,
    ),
    true,
  );
});

Deno.test('DND: normal window, overnight midnight window, tzOffsetMinutes, and live exceptions', () => {
  // Same-day window 13:00 -> 15:00 UTC
  assertEquals(
    isWithinDndWindow(new Date('2026-11-28T13:30:00Z'), true, '13:00', '15:00', false, false),
    true,
  );
  assertEquals(
    isWithinDndWindow(new Date('2026-11-28T15:00:00Z'), true, '13:00', '15:00', false, false),
    false,
  );
  assertEquals(
    isWithinDndWindow(new Date('2026-11-28T12:59:00Z'), true, '13:00', '15:00', false, false),
    false,
  );

  // Overnight window 23:00 -> 07:00
  assertEquals(
    isWithinDndWindow(new Date('2026-11-28T23:45:00Z'), true, '23:00', '07:00', false, false),
    true,
  );
  assertEquals(
    isWithinDndWindow(new Date('2026-11-29T03:15:00Z'), true, '23:00', '07:00', false, false),
    true,
  );
  assertEquals(
    isWithinDndWindow(new Date('2026-11-29T07:00:00Z'), true, '23:00', '07:00', false, false),
    false,
  );
  assertEquals(
    isWithinDndWindow(new Date('2026-11-29T12:00:00Z'), true, '23:00', '07:00', false, false),
    false,
  );

  // Timezone offset (+60 min = UTC+1 -> 22:30 UTC is 23:30 local)
  assertEquals(
    isWithinDndWindow(new Date('2026-11-28T22:30:00Z'), true, '23:00', '07:00', false, false, 60),
    true,
  );

  // Live exception bypasses DND
  assertEquals(
    isWithinDndWindow(new Date('2026-11-28T23:45:00Z'), true, '23:00', '07:00', true, true),
    false,
  );

  // DND disabled always false
  assertEquals(
    isWithinDndWindow(new Date('2026-11-28T23:45:00Z'), false, '23:00', '07:00', false, false),
    false,
  );
});

Deno.test('Spoiler-free formatting selects spoiler-safe title & body when enabled', () => {
  const event = makeFootballEvent();
  assertEquals(formatNotificationContent(event, false), {
    title: event.title,
    body: event.body,
  });
  assertEquals(formatNotificationContent(event, true), {
    title: event.spoiler_safe_title,
    body: event.spoiler_safe_body,
  });
});

Deno.test('Auth & HTTP validation: 401 without/invalid secret, 200 with x-webhook-secret or Bearer', async () => {
  const repo = createInMemoryRepo({});
  const deps = {
    repo,
    webhookSecret: 'super-secret-token',
    fetchFn: (async () =>
      new Response(JSON.stringify({ data: [] }), { status: 200 })) as typeof fetch,
  };

  // Missing secret -> 401
  const resNoSecret = await handleIngestRequest(
    new Request('http://localhost/ingest-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(makeFootballEvent()),
    }),
    deps,
  );
  assertEquals(resNoSecret.status, 401);

  // Wrong secret -> 401
  const resWrongSecret = await handleIngestRequest(
    new Request('http://localhost/ingest-event', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-secret': 'wrong-secret',
      },
      body: JSON.stringify(makeFootballEvent()),
    }),
    deps,
  );
  assertEquals(resWrongSecret.status, 401);

  // Valid x-webhook-secret -> 200
  const resValidHeader = await handleIngestRequest(
    new Request('http://localhost/ingest-event', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-secret': 'super-secret-token',
      },
      body: JSON.stringify(makeFootballEvent()),
    }),
    deps,
  );
  assertEquals(resValidHeader.status, 200);
  const body1 = await resValidHeader.json();
  assertEquals(body1.ok, true);
  assertEquals(body1.processed, 1);

  // Valid Bearer secret with { events: [...] } -> 200
  const resValidBearer = await handleIngestRequest(
    new Request('http://localhost/ingest-event', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer super-secret-token',
      },
      body: JSON.stringify({ events: [makeFootballEvent(), makeFootballEvent({ event_key: 'e2' })] }),
    }),
    deps,
  );
  assertEquals(resValidBearer.status, 200);
  const body2 = await resValidBearer.json();
  assertEquals(body2.processed, 2);
});

Deno.test('Process pipeline: rule matching, spoiler-free (rule/profile/sport), DND skip, and strict deduplication', async () => {
  const repo = createInMemoryRepo({
    rules: [
      {
        id: 'rule-u1',
        user_id: 'user-1',
        name: 'Clubs FR en C1',
        sport: 'football',
        enabled: true,
        events: ['goal'],
        spoiler_free: false,
        match_criteria: {
          all: [
            { field: 'competition', op: 'eq', value: 'ucl' },
            { field: 'teams.country', op: 'includes', value: 'FRA' },
          ],
        },
      },
      {
        id: 'rule-u2',
        user_id: 'user-2',
        name: 'Clubs FR en C1 (Spoiler-free rule)',
        sport: 'football',
        enabled: true,
        events: [], // empty events matches any event_type
        spoiler_free: true,
        match_criteria: {
          all: [{ field: 'teams.country', op: 'includes', value: 'FRA' }],
        },
      },
      {
        id: 'rule-u3',
        user_id: 'user-3',
        name: 'Clubs FR en C1 (DND)',
        sport: 'football',
        enabled: true,
        events: ['goal'],
        spoiler_free: false,
        match_criteria: {
          all: [{ field: 'competition', op: 'eq', value: 'ucl' }],
        },
      },
      {
        id: 'rule-u4',
        user_id: 'user-4',
        name: 'Sport spoiler-free profile',
        sport: 'football',
        enabled: true,
        events: ['goal'],
        spoiler_free: false,
        match_criteria: {
          all: [{ field: 'equipe', op: 'eq', value: 'PSG' }],
        },
      },
    ],
    profiles: [
      {
        id: 'user-1',
        spoiler_free: false,
        spoiler_free_sports: [],
        dnd_enabled: false,
        dnd_start: '23:00',
        dnd_end: '07:00',
        dnd_allow_live_exceptions: true,
      },
      {
        id: 'user-2',
        spoiler_free: false,
        spoiler_free_sports: [],
        dnd_enabled: false,
        dnd_start: '23:00',
        dnd_end: '07:00',
        dnd_allow_live_exceptions: true,
      },
      {
        id: 'user-3',
        spoiler_free: true,
        spoiler_free_sports: [],
        dnd_enabled: true,
        dnd_start: '23:00',
        dnd_end: '07:00',
        dnd_allow_live_exceptions: false,
      },
      {
        id: 'user-4',
        spoiler_free: false,
        spoiler_free_sports: ['football'],
        dnd_enabled: false,
        dnd_start: '23:00',
        dnd_end: '07:00',
        dnd_allow_live_exceptions: true,
      },
    ],
    tokens: [
      { user_id: 'user-1', token: 'ExponentPushToken[u1]', active: true },
      { user_id: 'user-2', token: 'ExponentPushToken[u2]', active: true },
      { user_id: 'user-3', token: 'ExponentPushToken[u3]', active: true },
      { user_id: 'user-4', token: 'ExponentPushToken[u4]', active: true },
    ],
  });

  const dispatchedBatches: Array<Array<{ to: string; title: string; body: string; data: Record<string, unknown> }>> = [];
  const mockFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    const payload = JSON.parse(String(init?.body ?? '[]')) as Array<{
      to: string;
      title: string;
      body: string;
      data: Record<string, unknown>;
    }>;
    dispatchedBatches.push(payload);
    return new Response(
      JSON.stringify({
        data: payload.map(() => ({ status: 'ok', id: 'ticket-id' })),
      }),
      { status: 200 },
    );
  }) as typeof fetch;

  const event = makeFootballEvent();
  const deps = {
    repo,
    fetchFn: mockFetch,
    now: () => new Date('2026-11-28T23:30:00Z'), // inside DND for user-3 (no live exception)
  };

  // Non-matching event (no FRA club, not PSG)
  const nonMatching = makeFootballEvent({
    event_key: 'ucl-bayern-inter',
    attributes: {
      competition: 'ucl',
      equipe: ['Bayern', 'Inter'],
      teams: [
        { name: 'Bayern', country: 'GER' },
        { name: 'Inter', country: 'ITA' },
      ],
    },
  });
  // Note: user-3 only checks competition=ucl, so let's keep test focused on matching event first
  const res1 = await processIngestEvents([event], deps);
  assertEquals(res1.processed, 1);
  assertEquals(res1.matched, 4);
  assertEquals(res1.skippedDnd, 1); // user-3 skipped by DND
  assertEquals(res1.sent, 3); // user-1, user-2, user-4
  assertEquals(res1.skippedDuplicate, 0);

  assertEquals(dispatchedBatches.length, 1);
  assertEquals(dispatchedBatches[0].length, 3);

  const msgU1 = dispatchedBatches[0].find((m) => m.to === 'ExponentPushToken[u1]')!;
  const msgU2 = dispatchedBatches[0].find((m) => m.to === 'ExponentPushToken[u2]')!;
  const msgU4 = dispatchedBatches[0].find((m) => m.to === 'ExponentPushToken[u4]')!;

  assertEquals(msgU1.title, event.title); // normal
  assertEquals(msgU2.title, event.spoiler_safe_title); // rule.spoiler_free
  assertEquals(msgU4.title, event.spoiler_safe_title); // profile.spoiler_free_sports includes 'football'
  assertEquals(msgU1.data, {
    deepLink: event.deep_link,
    sport: 'football',
    eventKey: event.event_key,
  });

  // Second call with exact same event_key -> strict deduplication
  const res2 = await processIngestEvents([event], deps);
  assertEquals(res2.processed, 1);
  assertEquals(res2.matched, 4);
  assertEquals(res2.skippedDnd, 1);
  assertEquals(res2.skippedDuplicate, 3);
  assertEquals(res2.sent, 0);
  assertEquals(dispatchedBatches.length, 1); // no extra Expo Push HTTP request made

  // Check non-matching event against rule-u1/u2/u4
  const resNonMatch = await processIngestEvents(
    [
      {
        ...nonMatching,
        attributes: {
          competition: 'europa',
          equipe: ['Bayern', 'Inter'],
          teams: [
            { name: 'Bayern', country: 'GER' },
            { name: 'Inter', country: 'ITA' },
          ],
        },
      },
    ],
    deps,
  );
  assertEquals(resNonMatch.matched, 0);
  assertEquals(resNonMatch.sent, 0);
});

Deno.test('Expo Push batching (max 100 per request) & DeviceNotRegistered deactivation', async () => {
  const tokens: PushTokenRecord[] = [];
  for (let i = 0; i < 105; i++) {
    tokens.push({
      user_id: 'user-batch',
      token: `ExponentPushToken[t-${i}]`,
      active: true,
    });
  }

  const repo = createInMemoryRepo({
    rules: [
      {
        id: 'rule-batch',
        user_id: 'user-batch',
        name: 'All cycling',
        sport: 'cycling',
        enabled: true,
        events: ['stage_result'],
        spoiler_free: false,
        match_criteria: {},
      },
    ],
    profiles: [
      {
        id: 'user-batch',
        spoiler_free: false,
        spoiler_free_sports: [],
        dnd_enabled: false,
        dnd_start: '23:00',
        dnd_end: '07:00',
        dnd_allow_live_exceptions: true,
      },
    ],
    tokens,
  });

  const batchSizes: number[] = [];
  const calledEndpoints: string[] = [];

  const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calledEndpoints.push(String(url));
    const chunk = JSON.parse(String(init?.body ?? '[]')) as Array<{ to: string }>;
    batchSizes.push(chunk.length);

    return new Response(
      JSON.stringify({
        data: chunk.map((msg) => {
          if (msg.to === 'ExponentPushToken[t-3]' || msg.to === 'ExponentPushToken[t-102]') {
            return {
              status: 'error',
              message: 'Not registered',
              details: { error: 'DeviceNotRegistered' },
            };
          }
          return { status: 'ok', id: `id-${msg.to}` };
        }),
      }),
      { status: 200 },
    );
  }) as typeof fetch;

  const cyclingEvent: WebhookEventPayload = {
    event_key: 'tdf-2026-stage-1',
    sport: 'cycling',
    event_type: 'stage_result',
    title: 'Victoire de Tadej Pogačar',
    body: 'Étape 1 remportée au sprint.',
    spoiler_safe_title: 'Résultat étape 1',
    spoiler_safe_body: 'Le classement de l’étape 1 est disponible.',
    deep_link: 'sporthub://cycling/race/tdf-2026',
    is_live: false,
    attributes: {
      categorie: 'WT',
      coureur: ['Tadej Pogačar'],
    },
  };

  const summary = await processIngestEvents([cyclingEvent], {
    repo,
    fetchFn: mockFetch,
  });

  assertEquals(calledEndpoints, [EXPO_PUSH_ENDPOINT, EXPO_PUSH_ENDPOINT]);
  assertEquals(batchSizes, [100, 5]);
  assertEquals(summary.invalidatedTokens, [
    'ExponentPushToken[t-3]',
    'ExponentPushToken[t-102]',
  ]);

  const token3 = repo.tokens.find((t) => t.token === 'ExponentPushToken[t-3]')!;
  const token102 = repo.tokens.find((t) => t.token === 'ExponentPushToken[t-102]')!;
  const token0 = repo.tokens.find((t) => t.token === 'ExponentPushToken[t-0]')!;

  assertEquals(token3.active, false);
  assertEquals(token102.active, false);
  assertEquals(token0.active, true);
});

Deno.test('Expo Push helper handles empty messages cleanly', async () => {
  const res = await sendExpoPushMessages([]);
  assertEquals(res, {
    tickets: [],
    invalidTokens: [],
    failedTokens: [],
  });
});
