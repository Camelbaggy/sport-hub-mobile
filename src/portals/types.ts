export type PortalId = 'football' | 'cycling' | 'chess' | (string & {});

export interface UserFavoriteRef {
  sport: string;
  entityType: string;
  entityId: string;
  entityName: string;
}

export type UserFavorites = UserFavoriteRef[];

export type TodayEventStatus = 'live' | 'upcoming' | 'finished';

export interface TodayEventItem {
  id: string;
  sport: PortalId;
  status: TodayEventStatus;
  title: string;
  subtitle: string;
  scoreOrResult?: string;
  spoilerSafeLabel: string;
  timeLabel?: string;
  deepLink: string;
  highlight?: boolean;
}

export interface PortalSummary {
  portalId: PortalId;
  updatedAt: string | null;
  liveCount: number;
  todayCount: number;
  headline: string;
  spoilerSafeHeadline: string;
  events: TodayEventItem[];
}

export interface SearchableEntity {
  id: string;
  sport: PortalId;
  entityType: string;
  name: string;
  subtitle?: string;
  flag?: string;
  badge?: string;
  deepLink: string;
  metadata?: Record<string, unknown>;
}

export type NotificationFieldOperator =
  | 'eq'
  | 'neq'
  | 'in'
  | 'includes'
  | 'lte'
  | 'gte'
  | 'lt'
  | 'gt';

export type NotificationFieldType = 'string' | 'number' | 'boolean' | 'enum';

export interface NotificationFieldOption {
  value: string;
  label: string;
}

export interface NotificationFieldSchema {
  key: string;
  label: string;
  type: NotificationFieldType;
  operators: NotificationFieldOperator[];
  options?: NotificationFieldOption[];
  placeholder?: string;
  unit?: string;
}

export interface NotificationRuleCondition {
  field: string;
  op: NotificationFieldOperator;
  value: string | number | boolean | string[];
}

export interface NotificationPreset {
  id: string;
  name: string;
  description: string;
  events: string[];
  spoilerFreeDefault?: boolean;
  match: {
    all?: NotificationRuleCondition[];
    any?: NotificationRuleCondition[];
  };
}

export interface SportNotificationSchema {
  availableEvents: Array<{ key: string; label: string }>;
  fields: NotificationFieldSchema[];
  presets: NotificationPreset[];
}

export interface SportPortal {
  id: PortalId;
  name: string;
  shortName: string;
  description: string;
  icon: string;
  accentColor: string;
  route: string;
  dataSources: Record<string, string>;
  fetchTodaySummary: (favorites: UserFavorites) => Promise<PortalSummary>;
  searchEntities: (query: string) => Promise<SearchableEntity[]>;
  notificationSchema: SportNotificationSchema;
}
