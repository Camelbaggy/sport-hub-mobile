import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  evaluateMatchCriteria,
  formatNotificationContent,
  isWithinDndWindow,
  type WebhookEventPayload,
} from './dsl.ts';
import {
  type ExpoPushMessage,
  sendExpoPushMessages,
} from './expoPush.ts';

export type { WebhookEventPayload };

export interface NotificationRuleRecord {
  id: string;
  user_id: string;
  name: string;
  sport: string;
  enabled: boolean;
  events: string[];
  spoiler_free: boolean;
  match_criteria: Record<string, unknown>;
}

export interface ProfileRecord {
  id: string;
  spoiler_free: boolean;
  spoiler_free_sports: string[];
  dnd_enabled: boolean;
  dnd_start: string;
  dnd_end: string;
  dnd_allow_live_exceptions: boolean;
  tz_offset_minutes?: number | null;
}

export interface PushTokenRecord {
  id?: string;
  user_id: string;
  token: string;
  active: boolean;
}

export interface SentEventInsert {
  event_key: string;
  user_id: string;
  rule_id: string | null;
  sport: string;
  title: string;
  body: string;
  deep_link: string | null;
  payload: Record<string, unknown>;
}

export interface InsertSentEventResult {
  inserted: boolean;
  duplicate: boolean;
  error?: string;
}

/**
 * Abstracted data-access layer so business logic can be unit-tested
 * cleanly without a live Supabase instance.
 */
export interface IngestRepository {
  getActiveRulesForSport(sport: string): Promise<NotificationRuleRecord[]>;
  getProfilesByUserIds(userIds: string[]): Promise<ProfileRecord[]>;
  getActivePushTokensByUserIds(userIds: string[]): Promise<PushTokenRecord[]>;
  insertSentEvent(record: SentEventInsert): Promise<InsertSentEventResult>;
  deactivatePushTokens(tokens: string[]): Promise<void>;
}

export interface IngestDeps {
  repo: IngestRepository;
  webhookSecret?: string;
  fetchFn?: typeof fetch;
  now?: () => Date;
  defaultTzOffsetMinutes?: number;
}

export interface IngestSummary {
  ok: true;
  processed: number;
  matched: number;
  sent: number;
  skippedDuplicate: number;
  skippedDnd: number;
  invalidatedTokens: string[];
}

/**
 * Constant-time string comparison to avoid timing side-channels when validating
 * the webhook secret.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const bufA = encoder.encode(a);
  const bufB = encoder.encode(b);

  const maxLen = Math.max(bufA.length, bufB.length);
  let diff = bufA.length ^ bufB.length;
  for (let i = 0; i < maxLen; i++) {
    const byteA = i < bufA.length ? bufA[i] : 0;
    const byteB = i < bufB.length ? bufB[i] : 0;
    diff |= byteA ^ byteB;
  }
  return diff === 0;
}

export function extractWebhookSecret(req: Request): string | null {
  const headerSecret = req.headers.get('x-webhook-secret');
  if (headerSecret !== null && headerSecret.length > 0) {
    return headerSecret;
  }

  const authHeader = req.headers.get('authorization');
  if (authHeader) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match && match[1]) {
      return match[1].trim();
    }
  }

  return null;
}

function isValidEventPayload(item: unknown): item is WebhookEventPayload {
  if (typeof item !== 'object' || item === null || Array.isArray(item)) {
    return false;
  }
  const obj = item as Record<string, unknown>;
  return (
    typeof obj.event_key === 'string' &&
    obj.event_key.trim().length > 0 &&
    typeof obj.sport === 'string' &&
    obj.sport.trim().length > 0 &&
    typeof obj.event_type === 'string' &&
    obj.event_type.trim().length > 0 &&
    typeof obj.title === 'string' &&
    typeof obj.body === 'string' &&
    typeof obj.spoiler_safe_title === 'string' &&
    typeof obj.spoiler_safe_body === 'string' &&
    typeof obj.attributes === 'object' &&
    obj.attributes !== null &&
    !Array.isArray(obj.attributes)
  );
}

export function parseWebhookEvents(body: unknown): WebhookEventPayload[] | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return null;
  }
  const obj = body as Record<string, unknown>;
  if (Array.isArray(obj.events)) {
    const events: WebhookEventPayload[] = [];
    for (const item of obj.events) {
      if (!isValidEventPayload(item)) {
        return null;
      }
      events.push(item);
    }
    return events;
  }

  if (isValidEventPayload(obj)) {
    return [obj];
  }

  return null;
}

function ruleMatchesEvent(rule: NotificationRuleRecord, event: WebhookEventPayload): boolean {
  if (!rule.enabled) {
    return false;
  }
  if (rule.sport !== event.sport) {
    return false;
  }
  if (Array.isArray(rule.events) && rule.events.length > 0) {
    if (!rule.events.includes(event.event_type)) {
      return false;
    }
  }
  return evaluateMatchCriteria(rule.match_criteria ?? {}, event.attributes);
}

/**
 * Core ingestion pipeline:
 * 1. Load active rules for event.sport where event_type matches (or rule.events is empty).
 * 2. Evaluate DSL `match_criteria` against `event.attributes`.
 * 3. Load matching users' profiles & active push tokens.
 * 4. Check DND window (`isWithinDndWindow`).
 * 5. Insert into `sent_events` (unique `(event_key, user_id)` constraint prevents duplicates).
 * 6. Format spoiler-safe or normal notification content.
 * 7. Dispatch Expo push notifications in batches of 100 and deactivate `DeviceNotRegistered` tokens.
 */
export async function processIngestEvents(
  events: WebhookEventPayload[],
  deps: IngestDeps,
): Promise<IngestSummary> {
  const nowFn = deps.now ?? (() => new Date());
  const fetchFn = deps.fetchFn ?? fetch;

  let processed = 0;
  let matched = 0;
  let sent = 0;
  let skippedDuplicate = 0;
  let skippedDnd = 0;
  const invalidatedTokenSet = new Set<string>();

  const rulesCacheBySport = new Map<string, NotificationRuleRecord[]>();
  const allPushMessages: ExpoPushMessage[] = [];

  for (const event of events) {
    processed++;

    let sportRules = rulesCacheBySport.get(event.sport);
    if (!sportRules) {
      sportRules = await deps.repo.getActiveRulesForSport(event.sport);
      rulesCacheBySport.set(event.sport, sportRules);
    }

    // Group matching rules by user_id
    const matchingRulesByUser = new Map<string, NotificationRuleRecord[]>();
    for (const rule of sportRules) {
      if (ruleMatchesEvent(rule, event)) {
        const list = matchingRulesByUser.get(rule.user_id) ?? [];
        list.push(rule);
        matchingRulesByUser.set(rule.user_id, list);
      }
    }

    if (matchingRulesByUser.size === 0) {
      continue;
    }

    const matchedUserIds = Array.from(matchingRulesByUser.keys());
    matched += matchedUserIds.length;

    const [profiles, tokens] = await Promise.all([
      deps.repo.getProfilesByUserIds(matchedUserIds),
      deps.repo.getActivePushTokensByUserIds(matchedUserIds),
    ]);

    const profileByUser = new Map<string, ProfileRecord>();
    for (const profile of profiles) {
      profileByUser.set(profile.id, profile);
    }

    const tokensByUser = new Map<string, PushTokenRecord[]>();
    for (const tokenRow of tokens) {
      if (!tokenRow.active) continue;
      const list = tokensByUser.get(tokenRow.user_id) ?? [];
      list.push(tokenRow);
      tokensByUser.set(tokenRow.user_id, list);
    }

    const nowUtc = nowFn();
    const isLive = Boolean(event.is_live);

    for (const userId of matchedUserIds) {
      const userRules = matchingRulesByUser.get(userId) ?? [];
      const primaryRule = userRules[0] ?? null;
      const profile = profileByUser.get(userId);

      if (profile) {
        const tzOffset =
          typeof profile.tz_offset_minutes === 'number'
            ? profile.tz_offset_minutes
            : (deps.defaultTzOffsetMinutes ?? 0);

        const inDnd = isWithinDndWindow(
          nowUtc,
          Boolean(profile.dnd_enabled),
          profile.dnd_start,
          profile.dnd_end,
          Boolean(profile.dnd_allow_live_exceptions),
          isLive,
          tzOffset,
        );

        if (inDnd) {
          skippedDnd++;
          continue;
        }
      }

      const ruleWantsSpoilerFree = userRules.some((r) => Boolean(r.spoiler_free));
      const profileWantsSpoilerFree = Boolean(profile?.spoiler_free);
      const sportWantsSpoilerFree = Array.isArray(profile?.spoiler_free_sports)
        ? profile.spoiler_free_sports.includes(event.sport)
        : false;

      const isSpoilerFree =
        ruleWantsSpoilerFree || profileWantsSpoilerFree || sportWantsSpoilerFree;

      const content = formatNotificationContent(event, isSpoilerFree);

      const dedupResult = await deps.repo.insertSentEvent({
        event_key: event.event_key,
        user_id: userId,
        rule_id: primaryRule ? primaryRule.id : null,
        sport: event.sport,
        title: content.title,
        body: content.body,
        deep_link: event.deep_link ?? null,
        payload: {
          event_type: event.event_type,
          is_live: isLive,
          occurred_at: event.occurred_at ?? null,
          attributes: event.attributes,
        },
      });

      if (dedupResult.duplicate || !dedupResult.inserted) {
        if (dedupResult.duplicate) {
          skippedDuplicate++;
        } else if (dedupResult.error) {
          throw new Error(
            `Failed to record sent_event for user ${userId}: ${dedupResult.error}`,
          );
        }
        continue;
      }

      const userTokens = tokensByUser.get(userId) ?? [];
      if (userTokens.length === 0) {
        continue;
      }

      for (const tokenRec of userTokens) {
        allPushMessages.push({
          to: tokenRec.token,
          title: content.title,
          body: content.body,
          sound: 'default',
          priority: isLive ? 'high' : 'default',
          data: {
            deepLink: event.deep_link,
            sport: event.sport,
            eventKey: event.event_key,
          },
        });
      }
      sent++;
    }
  }

  if (allPushMessages.length > 0) {
    const pushResult = await sendExpoPushMessages(allPushMessages, fetchFn);
    for (const invalidToken of pushResult.invalidTokens) {
      invalidatedTokenSet.add(invalidToken);
    }
    if (pushResult.invalidTokens.length > 0) {
      await deps.repo.deactivatePushTokens(pushResult.invalidTokens);
    }
  }

  return {
    ok: true,
    processed,
    matched,
    sent,
    skippedDuplicate,
    skippedDnd,
    invalidatedTokens: Array.from(invalidatedTokenSet),
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  });
}

/**
 * HTTP handler for the `ingest-event` Edge Function.
 */
export async function handleIngestRequest(
  req: Request,
  deps: IngestDeps,
): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405);
  }

  const expectedSecret = deps.webhookSecret ?? '';
  const providedSecret = extractWebhookSecret(req);
  if (
    expectedSecret.length === 0 ||
    providedSecret === null ||
    !constantTimeEqual(providedSecret, expectedSecret)
  ) {
    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
  }

  let parsedBody: unknown;
  try {
    parsedBody = await req.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON payload' }, 400);
  }

  const events = parseWebhookEvents(parsedBody);
  if (!events) {
    return jsonResponse(
      {
        ok: false,
        error: 'Payload must be a WebhookEventPayload or { events: WebhookEventPayload[] }',
      },
      400,
    );
  }

  try {
    const summary = await processIngestEvents(events, deps);
    return jsonResponse(summary, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return jsonResponse({ ok: false, error: message }, 500);
  }
}

export function createSupabaseRepository(
  supabaseUrl: string,
  serviceRoleKey: string,
): IngestRepository {
  const client = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return {
    async getActiveRulesForSport(sport: string): Promise<NotificationRuleRecord[]> {
      const { data, error } = await client
        .from('notification_rules')
        .select('id, user_id, name, sport, enabled, events, spoiler_free, match_criteria')
        .eq('enabled', true)
        .eq('sport', sport);

      if (error) {
        throw new Error(`Error fetching notification_rules: ${error.message}`);
      }
      return (data ?? []) as NotificationRuleRecord[];
    },

    async getProfilesByUserIds(userIds: string[]): Promise<ProfileRecord[]> {
      if (userIds.length === 0) return [];
      const { data, error } = await client
        .from('profiles')
        .select(
          'id, spoiler_free, spoiler_free_sports, dnd_enabled, dnd_start, dnd_end, dnd_allow_live_exceptions',
        )
        .in('id', userIds);

      if (error) {
        throw new Error(`Error fetching profiles: ${error.message}`);
      }
      return (data ?? []) as ProfileRecord[];
    },

    async getActivePushTokensByUserIds(userIds: string[]): Promise<PushTokenRecord[]> {
      if (userIds.length === 0) return [];
      const { data, error } = await client
        .from('push_tokens')
        .select('id, user_id, token, active')
        .in('user_id', userIds)
        .eq('active', true);

      if (error) {
        throw new Error(`Error fetching push_tokens: ${error.message}`);
      }
      return (data ?? []) as PushTokenRecord[];
    },

    async insertSentEvent(record: SentEventInsert): Promise<InsertSentEventResult> {
      const { error } = await client.from('sent_events').insert(record);
      if (!error) {
        return { inserted: true, duplicate: false };
      }
      if (error.code === '23505') {
        return { inserted: false, duplicate: true };
      }
      return { inserted: false, duplicate: false, error: error.message };
    },

    async deactivatePushTokens(tokens: string[]): Promise<void> {
      if (tokens.length === 0) return;
      const { error } = await client
        .from('push_tokens')
        .update({ active: false })
        .in('token', tokens);

      if (error) {
        throw new Error(`Error deactivating push_tokens: ${error.message}`);
      }
    },
  };
}

if (import.meta.main) {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const webhookSecret = Deno.env.get('APP_WEBHOOK_SECRET') ?? '';

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }

  const repo = createSupabaseRepository(supabaseUrl, serviceRoleKey);

  Deno.serve((req: Request) =>
    handleIngestRequest(req, {
      repo,
      webhookSecret,
    }),
  );
}
