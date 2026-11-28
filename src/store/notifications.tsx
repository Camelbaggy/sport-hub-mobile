import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

import {
  registerForExpoPushToken,
  validateRuleInput,
  type MatchCriteria,
  type NotificationRule,
  type NotificationRuleInput,
  type SentEventItem,
} from '@/notifications';
import type { NotificationPreset, PortalId } from '@/portals';

import { useAuth } from './auth';
import { getStorageJSON, setStorageJSON } from './mmkv';
import { supabase, type NotificationRuleRow, type SentEventRow } from './supabase';

const RULES_STORAGE_KEY = 'sporthub.notifications.rules.v1';
const SENT_EVENTS_STORAGE_KEY = 'sporthub.notifications.sent_events.v1';

export interface NotificationsContextValue {
  rules: NotificationRule[];
  sentEvents: SentEventItem[];
  isLoading: boolean;
  pushToken: string | null;
  pushPermissionStatus: string;
  createRule: (input: NotificationRuleInput) => Promise<NotificationRule | null>;
  addFromPreset: (sport: PortalId, preset: NotificationPreset) => Promise<NotificationRule | null>;
  updateRule: (id: string, patch: Partial<NotificationRuleInput>) => Promise<void>;
  toggleRule: (id: string, enabled: boolean) => Promise<void>;
  toggleRuleSpoilerFree: (id: string, spoilerFree: boolean) => Promise<void>;
  deleteRule: (id: string) => Promise<void>;
  hasPreset: (sport: PortalId, preset: NotificationPreset) => boolean;
  refreshHistory: () => Promise<void>;
  syncPushToken: () => Promise<string | null>;
}

function normalizeMatchCriteria(raw: unknown): MatchCriteria {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const obj = raw as Record<string, unknown>;
  const result: MatchCriteria = {};
  if (Array.isArray(obj.all)) {
    result.all = obj.all as MatchCriteria['all'];
  }
  if (Array.isArray(obj.any)) {
    result.any = obj.any as MatchCriteria['any'];
  }
  return result;
}

function rowToNotificationRule(row: NotificationRuleRow): NotificationRule {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    sport: row.sport,
    enabled: Boolean(row.enabled),
    events: Array.isArray(row.events) ? row.events : [],
    spoilerFree: Boolean(row.spoiler_free),
    matchCriteria: normalizeMatchCriteria(row.match_criteria),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToSentEventItem(row: SentEventRow): SentEventItem {
  return {
    id: row.id,
    eventKey: row.event_key,
    sport: row.sport,
    ruleId: row.rule_id ?? null,
    title: row.title,
    body: row.body,
    deepLink: row.deep_link ?? null,
    sentAt: row.sent_at,
  };
}

function createLocalRuleId(sport: PortalId): string {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `local:${sport}:${Date.now()}:${randomSuffix}`;
}

function areCriteriaEqual(a: MatchCriteria, b: MatchCriteria): boolean {
  try {
    return JSON.stringify(a ?? {}) === JSON.stringify(b ?? {});
  } catch {
    return false;
  }
}

function areEventsEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((val, idx) => val === sortedB[idx]);
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [rules, setRules] = useState<NotificationRule[]>(() => {
    return getStorageJSON<NotificationRule[]>(RULES_STORAGE_KEY, []);
  });
  const [sentEvents, setSentEvents] = useState<SentEventItem[]>(() => {
    return getStorageJSON<SentEventItem[]>(SENT_EVENTS_STORAGE_KEY, []);
  });
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [pushPermissionStatus, setPushPermissionStatus] = useState<string>('undetermined');

  const rulesRef = useRef<NotificationRule[]>(rules);
  rulesRef.current = rules;

  const sentEventsRef = useRef<SentEventItem[]>(sentEvents);
  sentEventsRef.current = sentEvents;

  const setAndPersistRules = useCallback((next: NotificationRule[]) => {
    rulesRef.current = next;
    setRules(next);
    setStorageJSON(RULES_STORAGE_KEY, next);
  }, []);

  const setAndPersistSentEvents = useCallback((next: SentEventItem[]) => {
    sentEventsRef.current = next;
    setSentEvents(next);
    setStorageJSON(SENT_EVENTS_STORAGE_KEY, next);
  }, []);

  const refreshHistory = useCallback(async (): Promise<void> => {
    if (!supabase || !user?.id) {
      return;
    }

    try {
      const { data, error } = await supabase
        .from('sent_events')
        .select('*')
        .eq('user_id', user.id)
        .order('sent_at', { ascending: false })
        .limit(50);

      if (!error && Array.isArray(data)) {
        setAndPersistSentEvents((data as SentEventRow[]).map(rowToSentEventItem));
      }
    } catch {
      // Retain cached MMKV sent events on network error
    }
  }, [setAndPersistSentEvents, user?.id]);

  useEffect(() => {
    if (!supabase || !user?.id) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    const client = supabase;

    const loadInitial = async () => {
      setIsLoading(true);
      try {
        const [rulesResult, eventsResult] = await Promise.all([
          client
            .from('notification_rules')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false }),
          client
            .from('sent_events')
            .select('*')
            .eq('user_id', user.id)
            .order('sent_at', { ascending: false })
            .limit(50),
        ]);

        if (isMounted && !rulesResult.error && Array.isArray(rulesResult.data)) {
          setAndPersistRules((rulesResult.data as NotificationRuleRow[]).map(rowToNotificationRule));
        }

        if (isMounted && !eventsResult.error && Array.isArray(eventsResult.data)) {
          setAndPersistSentEvents((eventsResult.data as SentEventRow[]).map(rowToSentEventItem));
        }
      } catch {
        // Keep MMKV offline cache
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void loadInitial();

    const channel = client
      .channel(`notification_rules:${user.id}`)
      .on<NotificationRuleRow>(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notification_rules',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          if (!isMounted) return;

          const current = rulesRef.current;

          if (payload.eventType === 'INSERT' && payload.new) {
            const incoming = rowToNotificationRule(payload.new);
            const existingIndex = current.findIndex((r) => r.id === incoming.id);
            if (existingIndex >= 0) {
              const next = [...current];
              next[existingIndex] = incoming;
              setAndPersistRules(next);
            } else {
              setAndPersistRules([incoming, ...current]);
            }
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            const incoming = rowToNotificationRule(payload.new);
            const existingIndex = current.findIndex((r) => r.id === incoming.id);
            if (existingIndex >= 0) {
              const next = [...current];
              next[existingIndex] = incoming;
              setAndPersistRules(next);
            } else {
              setAndPersistRules([incoming, ...current]);
            }
          } else if (payload.eventType === 'DELETE' && payload.old) {
            const deletedId = payload.old.id;
            if (!deletedId) return;
            const next = current.filter((r) => r.id !== deletedId);
            if (next.length !== current.length) {
              setAndPersistRules(next);
            }
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      void client.removeChannel(channel);
    };
  }, [setAndPersistRules, setAndPersistSentEvents, user?.id]);

  const createRule = useCallback(
    async (input: NotificationRuleInput): Promise<NotificationRule | null> => {
      const validation = validateRuleInput(input);
      if (!validation.valid) {
        return null;
      }

      const nowIso = new Date().toISOString();
      const trimmedName = input.name.trim();
      const normalizedEvents = Array.from(new Set(input.events));
      const enabled = input.enabled ?? true;
      const spoilerFree = input.spoilerFree ?? false;

      const previous = rulesRef.current;
      const optimisticRule: NotificationRule = {
        id: createLocalRuleId(input.sport),
        userId: user?.id ?? 'guest',
        name: trimmedName,
        sport: input.sport,
        enabled,
        events: normalizedEvents,
        spoilerFree,
        matchCriteria: input.matchCriteria,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setAndPersistRules([optimisticRule, ...previous]);

      if (!supabase || !user?.id) {
        return optimisticRule;
      }

      try {
        const { data, error } = await supabase
          .from('notification_rules')
          .insert({
            user_id: user.id,
            name: trimmedName,
            sport: input.sport,
            enabled,
            events: normalizedEvents,
            spoiler_free: spoilerFree,
            match_criteria: input.matchCriteria,
          })
          .select('*')
          .single();

        if (error || !data) {
          setAndPersistRules(previous);
          return null;
        }

        const persisted = rowToNotificationRule(data as NotificationRuleRow);
        const latest = rulesRef.current;
        const replaced = latest.map((rule) =>
          rule.id === optimisticRule.id ? persisted : rule
        );
        setAndPersistRules(replaced);
        return persisted;
      } catch {
        setAndPersistRules(previous);
        return null;
      }
    },
    [setAndPersistRules, user?.id]
  );

  const hasPreset = useCallback(
    (sport: PortalId, preset: NotificationPreset): boolean => {
      const presetCriteria: MatchCriteria = {
        ...(preset.match.all ? { all: preset.match.all } : {}),
        ...(preset.match.any ? { any: preset.match.any } : {}),
      };

      return rules.some(
        (rule) =>
          rule.sport === sport &&
          (rule.name === preset.name ||
            (areEventsEqual(rule.events, preset.events) &&
              areCriteriaEqual(rule.matchCriteria, presetCriteria)))
      );
    },
    [rules]
  );

  const addFromPreset = useCallback(
    async (sport: PortalId, preset: NotificationPreset): Promise<NotificationRule | null> => {
      const existing = rulesRef.current.find(
        (rule) =>
          rule.sport === sport &&
          (rule.name === preset.name ||
            (areEventsEqual(rule.events, preset.events) &&
              areCriteriaEqual(rule.matchCriteria, preset.match)))
      );

      if (existing) {
        return existing;
      }

      return createRule({
        name: preset.name,
        sport,
        enabled: true,
        events: preset.events,
        spoilerFree: preset.spoilerFreeDefault ?? false,
        matchCriteria: {
          ...(preset.match.all ? { all: preset.match.all } : {}),
          ...(preset.match.any ? { any: preset.match.any } : {}),
        },
      });
    },
    [createRule]
  );

  const updateRule = useCallback(
    async (id: string, patch: Partial<NotificationRuleInput>): Promise<void> => {
      const previous = rulesRef.current;
      const target = previous.find((r) => r.id === id);
      if (!target) {
        return;
      }

      const nowIso = new Date().toISOString();
      const nextRule: NotificationRule = {
        ...target,
        name: patch.name !== undefined ? patch.name.trim() : target.name,
        sport: patch.sport ?? target.sport,
        enabled: patch.enabled ?? target.enabled,
        events: patch.events ? Array.from(new Set(patch.events)) : target.events,
        spoilerFree: patch.spoilerFree ?? target.spoilerFree,
        matchCriteria: patch.matchCriteria ?? target.matchCriteria,
        updatedAt: nowIso,
      };

      const validation = validateRuleInput({
        name: nextRule.name,
        sport: nextRule.sport,
        enabled: nextRule.enabled,
        events: nextRule.events,
        spoilerFree: nextRule.spoilerFree,
        matchCriteria: nextRule.matchCriteria,
      });

      if (!validation.valid) {
        return;
      }

      setAndPersistRules(previous.map((r) => (r.id === id ? nextRule : r)));

      if (!supabase || !user?.id || id.startsWith('local:')) {
        return;
      }

      const dbPatch: Record<string, unknown> = {};
      if (patch.name !== undefined) dbPatch.name = nextRule.name;
      if (patch.sport !== undefined) dbPatch.sport = nextRule.sport;
      if (patch.enabled !== undefined) dbPatch.enabled = nextRule.enabled;
      if (patch.events !== undefined) dbPatch.events = nextRule.events;
      if (patch.spoilerFree !== undefined) dbPatch.spoiler_free = nextRule.spoilerFree;
      if (patch.matchCriteria !== undefined) dbPatch.match_criteria = nextRule.matchCriteria;

      try {
        const { data, error } = await supabase
          .from('notification_rules')
          .update(dbPatch)
          .eq('id', id)
          .eq('user_id', user.id)
          .select('*')
          .single();

        if (error || !data) {
          setAndPersistRules(previous);
          return;
        }

        const persisted = rowToNotificationRule(data as NotificationRuleRow);
        setAndPersistRules(rulesRef.current.map((r) => (r.id === id ? persisted : r)));
      } catch {
        setAndPersistRules(previous);
      }
    },
    [setAndPersistRules, user?.id]
  );

  const toggleRule = useCallback(
    async (id: string, enabled: boolean): Promise<void> => {
      await updateRule(id, { enabled });
    },
    [updateRule]
  );

  const toggleRuleSpoilerFree = useCallback(
    async (id: string, spoilerFree: boolean): Promise<void> => {
      await updateRule(id, { spoilerFree });
    },
    [updateRule]
  );

  const deleteRule = useCallback(
    async (id: string): Promise<void> => {
      const previous = rulesRef.current;
      const next = previous.filter((r) => r.id !== id);
      if (next.length === previous.length) {
        return;
      }

      setAndPersistRules(next);

      if (!supabase || !user?.id || id.startsWith('local:')) {
        return;
      }

      try {
        const { error } = await supabase
          .from('notification_rules')
          .delete()
          .eq('id', id)
          .eq('user_id', user.id);

        if (error) {
          setAndPersistRules(previous);
        }
      } catch {
        setAndPersistRules(previous);
      }
    },
    [setAndPersistRules, user?.id]
  );

  const syncPushToken = useCallback(async (): Promise<string | null> => {
    const registration = await registerForExpoPushToken();
    setPushPermissionStatus(registration.permissionStatus);
    setPushToken(registration.token);

    if (!registration.token) {
      return null;
    }

    if (supabase && user?.id) {
      try {
        await supabase.from('push_tokens').upsert(
          {
            user_id: user.id,
            token: registration.token,
            platform: registration.platform,
            device_name: registration.deviceName,
            active: true,
          },
          {
            onConflict: 'user_id,token',
          }
        );
      } catch {
        // Non-blocking: token remains available locally
      }
    }

    return registration.token;
  }, [user?.id]);

  const value: NotificationsContextValue = {
    rules,
    sentEvents,
    isLoading,
    pushToken,
    pushPermissionStatus,
    createRule,
    addFromPreset,
    updateRule,
    toggleRule,
    toggleRuleSpoilerFree,
    deleteRule,
    hasPreset,
    refreshHistory,
    syncPushToken,
  };

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsContextValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within a NotificationsProvider');
  }
  return ctx;
}
