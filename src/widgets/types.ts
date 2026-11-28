/**
 * Shared Phase 6 contracts for:
 * - Supabase Edge Function `live-feed` (< 10 KB JSON payload, 30s cache)
 * - Android native widgets (`react-native-android-widget` S / M / L)
 * - Android persistent live notifications (`@notifee/react-native`)
 * - iOS WidgetKit & ActivityKit (`targets/widget-ios/`, App Group sync)
 */

export type LiveFeedSport = 'football' | 'cycling' | 'chess';

export type LiveFeedStatus = 'live' | 'upcoming' | 'finished';

export type WidgetSize = 'small' | 'medium' | 'large';

export const ANDROID_WIDGET_NAMES = {
  small: 'SportHubSmall',
  medium: 'SportHubMedium',
  large: 'SportHubLarge',
} as const;

export type AndroidWidgetName =
  (typeof ANDROID_WIDGET_NAMES)[keyof typeof ANDROID_WIDGET_NAMES];

export const IOS_APP_GROUP_ID = 'group.com.camelbaggy.sporthub';
export const IOS_WIDGET_SNAPSHOT_KEY = 'sporthub_live_feed_v1';

/** Strict payload size budget from PLAN.md (< 10 KB UTF-8). */
export const LIVE_FEED_MAX_BYTES = 10_000;
export const LIVE_FEED_CACHE_TTL_SECONDS = 30;
export const LIVE_FEED_MAX_ITEMS = 8;

export interface LiveFeedItem {
  id: string;
  sport: LiveFeedSport;
  status: LiveFeedStatus;
  /** Compact main title, e.g. "PSG – Arsenal", "Tour de France • É4", "Candidats • R7" */
  title: string;
  /** Compact metadata line, e.g. "LDC • 67'", "WT • Meilleur FR: 3e", "FIDE • En cours" */
  subtitle: string;
  /** Score / winner / Stockfish eval; null when masked by Spoiler-Free mode. */
  value: string | null;
  /** Safe replacement shown when Spoiler-Free mode is active. */
  spoilerSafeValue: string;
  /** Minute, kickoff time, or state label. */
  timeLabel: string | null;
  /** Portal accent hex color (#22C55E, #F59E0B, #A855F7). */
  accentColor: string;
  /** Deep link opened on tap (`sporthub://...`). */
  deepLink: string;
  /** Whether this item matches one of the user's favorites. */
  isFavorite: boolean;
  /** Higher value = higher priority in widgets. */
  priority: number;
}

export interface LiveFeedCounts {
  live: number;
  upcoming: number;
  finished: number;
}

export interface LiveFeedPayload {
  version: 1;
  generatedAt: string;
  cacheTtlSeconds: number;
  spoilerFree: boolean;
  spoilerFreeSports: string[];
  counts: LiveFeedCounts;
  items: LiveFeedItem[];
}

export interface LiveActivityFootballData {
  sport: 'football';
  matchId: string;
  competition: string;
  homeTeam: string;
  awayTeam: string;
  homeColor: string;
  awayColor: string;
  homeScore: number;
  awayScore: number;
  minute: string;
  lastScorer?: string | null;
  status: LiveFeedStatus;
  deepLink: string;
}

export interface LiveActivityChessData {
  sport: 'chess';
  gameId: string;
  tournamentName: string;
  whitePlayer: string;
  blackPlayer: string;
  whiteElo?: number | null;
  blackElo?: number | null;
  whiteClock?: string | null;
  blackClock?: string | null;
  evalText?: string | null;
  /** White win probability in [0, 100] for the Stockfish bar. */
  evalWhitePct?: number | null;
  moveNumber?: number | null;
  status: LiveFeedStatus;
  deepLink: string;
}

export interface LiveActivityCyclingData {
  sport: 'cycling';
  raceId: string;
  raceName: string;
  stageLabel: string;
  leaderName?: string | null;
  bestFrench?: string | null;
  kmRemaining?: number | null;
  status: LiveFeedStatus;
  deepLink: string;
}

export type LiveActivityData =
  | LiveActivityFootballData
  | LiveActivityChessData
  | LiveActivityCyclingData;

export interface LiveTrackingEvent {
  /** Stable identifier for the ongoing match/race/game (used as Notifee notification ID). */
  trackingId: string;
  /** Deterministic event key (e.g. `foot:ucl:2050132:goal:2-1`) to avoid vibrating twice. */
  eventKey: string;
  sport: LiveFeedSport;
  title: string;
  body: string;
  spoilerSafeTitle: string;
  spoilerSafeBody: string;
  deepLink: string;
  /** True when this event is a silent score/clock refresh (no sound/vibration). */
  silentUpdate: boolean;
  /** True if the event is finished and the persistent notification can be dismissed or unpinned. */
  finished?: boolean;
  updatedAt: string;
  activityData?: LiveActivityData;
}

export interface WidgetDisplayPreferences {
  spoilerFree: boolean;
  spoilerFreeSports: string[];
  enabledPortals: string[];
}
