import type { NotificationRuleCondition, PortalId } from '@/portals';

export interface MatchCriteria {
  all?: Array<NotificationRuleCondition | MatchCriteria>;
  any?: Array<NotificationRuleCondition | MatchCriteria>;
}

export interface NotificationRule {
  id: string;
  userId: string;
  name: string;
  sport: PortalId;
  enabled: boolean;
  events: string[];
  spoilerFree: boolean;
  matchCriteria: MatchCriteria;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationRuleInput {
  name: string;
  sport: PortalId;
  enabled?: boolean;
  events: string[];
  spoilerFree?: boolean;
  matchCriteria: MatchCriteria;
}

export interface SentEventItem {
  id: string;
  eventKey: string;
  sport: PortalId;
  ruleId: string | null;
  title: string;
  body: string;
  deepLink: string | null;
  sentAt: string;
}

export interface WebhookEventPayload {
  event_key: string;
  sport: PortalId;
  event_type: string;
  title: string;
  body: string;
  spoiler_safe_title: string;
  spoiler_safe_body: string;
  deep_link?: string;
  is_live?: boolean;
  occurred_at?: string;
  attributes: Record<string, unknown>;
}
