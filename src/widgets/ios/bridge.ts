import { setStorageString } from '@/store/mmkv';
import {
  IOS_APP_GROUP_ID,
  IOS_WIDGET_SNAPSHOT_KEY,
  LIVE_FEED_MAX_BYTES,
  LIVE_FEED_MAX_ITEMS,
  type LiveActivityChessData,
  type LiveActivityCyclingData,
  type LiveActivityFootballData,
  type LiveFeedPayload,
  type LiveFeedSport,
  type LiveFeedStatus,
  type LiveTrackingEvent,
} from '@/widgets/types';

export const IOS_LIVE_ACTIVITY_CACHE_PREFIX = 'sporthub_ios_live_activity_v1:';

export interface IosLiveActivityAttributesPayload {
  trackingId: string;
  sport: LiveFeedSport;
  deepLink: string;
}

export interface IosFootballActivityState {
  matchId: string;
  competition: string;
  homeTeam: string;
  awayTeam: string;
  homeColor: string;
  awayColor: string;
  homeScore: number;
  awayScore: number;
  minute: string;
  lastScorer: string | null;
}

export interface IosChessActivityState {
  gameId: string;
  tournamentName: string;
  whitePlayer: string;
  blackPlayer: string;
  whiteElo: number | null;
  blackElo: number | null;
  whiteClock: string | null;
  blackClock: string | null;
  evalText: string | null;
  evalWhitePct: number | null;
  moveNumber: number | null;
}

export interface IosCyclingActivityState {
  raceId: string;
  raceName: string;
  stageLabel: string;
  leaderName: string | null;
  bestFrench: string | null;
  kmRemaining: number | null;
}

/**
 * Mirrors `SportHubLiveActivityAttributes.ContentState` in `targets/widget-ios/Models.swift`.
 */
export interface IosLiveActivityContentState {
  status: LiveFeedStatus;
  spoilerFree: boolean;
  title: string;
  subtitle: string;
  spoilerSafeTitle: string;
  spoilerSafeBody: string;
  deepLink: string;
  updatedAt: string;
  football: IosFootballActivityState | null;
  chess: IosChessActivityState | null;
  cycling: IosCyclingActivityState | null;
}

export interface IosApnsLiveActivityEnvelope {
  aps: {
    timestamp: number;
    event: 'update' | 'end';
    'content-state': IosLiveActivityContentState;
    'dismissal-date'?: number;
  };
}

export interface IosLiveActivityPayload {
  attributes: IosLiveActivityAttributesPayload;
  contentState: IosLiveActivityContentState;
  apns: IosApnsLiveActivityEnvelope;
}

interface NativeSportHubWidgetBridge {
  setSnapshot?: (
    appGroupId: string,
    key: string,
    jsonPayload: string
  ) => Promise<void> | void;
  reloadAllTimelines?: () => Promise<void> | void;
}

interface NativeSportHubLiveActivityBridge {
  startOrUpdateActivity?: (
    attributesJson: string,
    contentStateJson: string
  ) => Promise<void> | void;
  endActivity?: (
    trackingId: string,
    contentStateJson: string
  ) => Promise<void> | void;
}

interface ReactNativeRuntime {
  Platform?: { OS?: string };
  NativeModules?: {
    SportHubWidgetBridge?: NativeSportHubWidgetBridge;
    SportHubLiveActivityBridge?: NativeSportHubLiveActivityBridge;
  };
}

function getReactNativeRuntime(): ReactNativeRuntime | null {
  try {
    // Load dynamically so Node/Jest tests without react-native mocks remain safe no-ops.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native') as ReactNativeRuntime;
  } catch {
    return null;
  }
}

function isIosRuntime(runtime: ReactNativeRuntime | null): boolean {
  return runtime?.Platform?.OS === 'ios';
}

/**
 * Computes exact UTF-8 byte length across Hermes, JSC, Node, and Web runtimes.
 */
export function getUtf8ByteLength(input: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(input).length;
  }

  let bytes = 0;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      // Surrogate pair represents a 4-byte UTF-8 code point.
      bytes += 4;
      i += 1;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/**
 * Serializes a `LiveFeedPayload` for iOS WidgetKit App Group storage,
 * strictly enforcing the `< 10_000` UTF-8 bytes budget (`LIVE_FEED_MAX_BYTES`).
 */
export function serializeIosWidgetSnapshot(payload: LiveFeedPayload): string {
  const sortedItems = [...payload.items]
    .sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
      return a.id.localeCompare(b.id);
    })
    .slice(0, LIVE_FEED_MAX_ITEMS);

  let candidate: LiveFeedPayload = {
    ...payload,
    items: sortedItems,
  };

  let serialized = JSON.stringify(candidate);
  if (getUtf8ByteLength(serialized) < LIVE_FEED_MAX_BYTES) {
    return serialized;
  }

  // Progressively trim lowest-priority items from the tail until under budget.
  const trimmedItems = [...sortedItems];
  while (trimmedItems.length > 0) {
    trimmedItems.pop();
    candidate = {
      ...candidate,
      items: trimmedItems,
    };
    serialized = JSON.stringify(candidate);
    if (getUtf8ByteLength(serialized) < LIVE_FEED_MAX_BYTES) {
      return serialized;
    }
  }

  // Extreme fallback: trim spoilerFreeSports if metadata alone exceeded budget.
  candidate = {
    ...candidate,
    spoilerFreeSports: candidate.spoilerFreeSports.slice(0, 3),
    items: [],
  };
  serialized = JSON.stringify(candidate);
  return serialized;
}

/**
 * Persists the serialized `LiveFeedPayload` to MMKV and, when running on iOS with
 * the native App Group bridge linked, writes to `UserDefaults(suiteName:)` and
 * reloads WidgetKit timelines. Safe no-op returning `false` on Android/Web/Jest.
 */
export async function syncIosWidgetSnapshot(
  payload: LiveFeedPayload
): Promise<boolean> {
  const serialized = serializeIosWidgetSnapshot(payload);
  setStorageString(IOS_WIDGET_SNAPSHOT_KEY, serialized);

  const runtime = getReactNativeRuntime();
  if (!isIosRuntime(runtime)) {
    return false;
  }

  const bridge = runtime?.NativeModules?.SportHubWidgetBridge;
  if (!bridge?.setSnapshot) {
    return false;
  }

  try {
    await bridge.setSnapshot(
      IOS_APP_GROUP_ID,
      IOS_WIDGET_SNAPSHOT_KEY,
      serialized
    );
    if (bridge.reloadAllTimelines) {
      await bridge.reloadAllTimelines();
    }
    return true;
  } catch {
    return false;
  }
}

function mapFootballState(
  data: LiveActivityFootballData,
  spoilerFree: boolean
): IosFootballActivityState {
  return {
    matchId: data.matchId,
    competition: data.competition,
    homeTeam: data.homeTeam,
    awayTeam: data.awayTeam,
    homeColor: data.homeColor,
    awayColor: data.awayColor,
    homeScore: spoilerFree ? 0 : data.homeScore,
    awayScore: spoilerFree ? 0 : data.awayScore,
    minute: data.minute,
    lastScorer: spoilerFree ? null : (data.lastScorer ?? null),
  };
}

function mapChessState(
  data: LiveActivityChessData,
  spoilerFree: boolean
): IosChessActivityState {
  return {
    gameId: data.gameId,
    tournamentName: data.tournamentName,
    whitePlayer: data.whitePlayer,
    blackPlayer: data.blackPlayer,
    whiteElo: data.whiteElo ?? null,
    blackElo: data.blackElo ?? null,
    whiteClock: spoilerFree ? null : (data.whiteClock ?? null),
    blackClock: spoilerFree ? null : (data.blackClock ?? null),
    evalText: spoilerFree ? null : (data.evalText ?? null),
    evalWhitePct: spoilerFree ? null : (data.evalWhitePct ?? null),
    moveNumber: data.moveNumber ?? null,
  };
}

function mapCyclingState(
  data: LiveActivityCyclingData,
  spoilerFree: boolean
): IosCyclingActivityState {
  return {
    raceId: data.raceId,
    raceName: data.raceName,
    stageLabel: data.stageLabel,
    leaderName: spoilerFree ? null : (data.leaderName ?? null),
    bestFrench: spoilerFree ? null : (data.bestFrench ?? null),
    kmRemaining: data.kmRemaining ?? null,
  };
}

function resolveStatus(event: LiveTrackingEvent): LiveFeedStatus {
  if (event.finished) {
    return 'finished';
  }
  return event.activityData?.status ?? 'live';
}

/**
 * Formats an ActivityKit `ContentState` and APNs `liveactivity` envelope
 * matching `SportHubLiveActivityAttributes` in `targets/widget-ios/Models.swift`.
 */
export function buildIosLiveActivityPayload(
  event: LiveTrackingEvent,
  spoilerFree: boolean
): IosLiveActivityPayload {
  const status = resolveStatus(event);
  const deepLink = event.activityData?.deepLink || event.deepLink;

  let football: IosFootballActivityState | null = null;
  let chess: IosChessActivityState | null = null;
  let cycling: IosCyclingActivityState | null = null;

  if (event.activityData) {
    switch (event.activityData.sport) {
      case 'football':
        football = mapFootballState(event.activityData, spoilerFree);
        break;
      case 'chess':
        chess = mapChessState(event.activityData, spoilerFree);
        break;
      case 'cycling':
        cycling = mapCyclingState(event.activityData, spoilerFree);
        break;
    }
  }

  const contentState: IosLiveActivityContentState = {
    status,
    spoilerFree,
    title: spoilerFree ? event.spoilerSafeTitle : event.title,
    subtitle: spoilerFree ? event.spoilerSafeBody : event.body,
    spoilerSafeTitle: event.spoilerSafeTitle,
    spoilerSafeBody: event.spoilerSafeBody,
    deepLink,
    updatedAt: event.updatedAt,
    football,
    chess,
    cycling,
  };

  const parsedMs = Date.parse(event.updatedAt);
  const timestamp = Number.isFinite(parsedMs)
    ? Math.floor(parsedMs / 1000)
    : Math.floor(Date.now() / 1000);

  const apns: IosApnsLiveActivityEnvelope = {
    aps: {
      timestamp,
      event: event.finished ? 'end' : 'update',
      'content-state': contentState,
      ...(event.finished ? { 'dismissal-date': timestamp + 300 } : {}),
    },
  };

  return {
    attributes: {
      trackingId: event.trackingId,
      sport: event.sport,
      deepLink,
    },
    contentState,
    apns,
  };
}

/**
 * Cross-platform wrapper that caches the latest iOS Live Activity payload in MMKV
 * and forwards start/update/end calls to the native iOS ActivityKit bridge when available.
 * Safe no-op returning `false` on Android/Web/Jest.
 */
export async function syncIosLiveActivity(
  event: LiveTrackingEvent,
  spoilerFree: boolean
): Promise<boolean> {
  const payload = buildIosLiveActivityPayload(event, spoilerFree);
  setStorageString(
    `${IOS_LIVE_ACTIVITY_CACHE_PREFIX}${event.trackingId}`,
    JSON.stringify(payload)
  );

  const runtime = getReactNativeRuntime();
  if (!isIosRuntime(runtime)) {
    return false;
  }

  const bridge = runtime?.NativeModules?.SportHubLiveActivityBridge;
  if (!bridge) {
    return false;
  }

  try {
    const contentStateJson = JSON.stringify(payload.contentState);
    if (event.finished) {
      if (!bridge.endActivity) {
        return false;
      }
      await bridge.endActivity(event.trackingId, contentStateJson);
      return true;
    }

    if (!bridge.startOrUpdateActivity) {
      return false;
    }
    await bridge.startOrUpdateActivity(
      JSON.stringify(payload.attributes),
      contentStateJson
    );
    return true;
  } catch {
    return false;
  }
}
