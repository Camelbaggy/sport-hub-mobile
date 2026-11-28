import type {
  AndroidImportance as NotifeeAndroidImportance,
  Event as NotifeeEvent,
  EventType as NotifeeEventType,
  Notification as NotifeeNotification,
} from '@notifee/react-native';
import type { ModuleWithStatics as NotifeeModule } from '@notifee/react-native/dist/types/Module';
import { Platform } from 'react-native';

import { deleteStorageKey, getStorageJSON, setStorageJSON } from '../../store/mmkv';
import type { LiveFeedSport, LiveTrackingEvent } from '../types';

export const LIVE_NOTIF_SEEN_KEYS_STORAGE_KEY = 'widgets:live_notif_seen_keys';

export const LIVE_NOTIFICATION_CHANNELS = {
  ongoing: 'sport-live-ongoing',
  silent: 'sport-live-silent',
} as const;

export const OPEN_LIVE_ITEM_ACTION_ID = 'open_live_item';

export interface LiveNotificationSpoilerPrefs {
  spoilerFree: boolean;
  spoilerFreeSports: string[];
}

export interface ResolvedLiveNotificationContent {
  title: string;
  body: string;
  spoilerMasked: boolean;
}

export interface DisplayLiveNotificationResult {
  displayed: boolean;
  reason?: string;
}

interface LoadedNotifee {
  notifee: NotifeeModule;
  AndroidImportance: typeof NotifeeAndroidImportance;
  EventType: typeof NotifeeEventType;
}

type SeenKeysMap = Record<string, string>;

const SPORT_ACCENT_COLORS: Record<LiveFeedSport, string> = {
  football: '#22C55E',
  cycling: '#F59E0B',
  chess: '#A855F7',
};

let channelsEnsured = false;

function loadNotifee(): LoadedNotifee | null {
  if (Platform.OS !== 'android') {
    return null;
  }

  try {
    // Load dynamically so Jest, web, and iOS environments without native Notifee bindings never crash.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@notifee/react-native') as {
      default?: NotifeeModule;
      AndroidImportance?: typeof NotifeeAndroidImportance;
      EventType?: typeof NotifeeEventType;
    };

    if (!mod.default || typeof mod.default.displayNotification !== 'function') {
      return null;
    }

    return {
      notifee: mod.default,
      AndroidImportance: mod.AndroidImportance as typeof NotifeeAndroidImportance,
      EventType: mod.EventType as typeof NotifeeEventType,
    };
  } catch {
    return null;
  }
}

function getSeenKeysMap(): SeenKeysMap {
  const raw = getStorageJSON<unknown>(LIVE_NOTIF_SEEN_KEYS_STORAGE_KEY, {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  return { ...(raw as SeenKeysMap) };
}

function saveSeenKeysMap(map: SeenKeysMap): void {
  setStorageJSON(LIVE_NOTIF_SEEN_KEYS_STORAGE_KEY, map);
}

export function resolveLiveNotificationContent(
  event: LiveTrackingEvent,
  prefs: LiveNotificationSpoilerPrefs,
): ResolvedLiveNotificationContent {
  const spoilerMasked = prefs.spoilerFree || prefs.spoilerFreeSports.includes(event.sport);
  if (spoilerMasked) {
    return {
      title: event.spoilerSafeTitle,
      body: event.spoilerSafeBody,
      spoilerMasked: true,
    };
  }

  return {
    title: event.title,
    body: event.body,
    spoilerMasked: false,
  };
}

export function shouldSuppressDuplicateLiveEvent(trackingId: string, eventKey: string): boolean {
  if (!trackingId || !eventKey) {
    return false;
  }
  const map = getSeenKeysMap();
  return map[trackingId] === eventKey;
}

export function recordLiveEventKey(trackingId: string, eventKey: string): void {
  if (!trackingId || !eventKey) {
    return;
  }
  const map = getSeenKeysMap();
  map[trackingId] = eventKey;
  saveSeenKeysMap(map);
}

export function clearLiveEventTracking(trackingId?: string): void {
  if (!trackingId) {
    deleteStorageKey(LIVE_NOTIF_SEEN_KEYS_STORAGE_KEY);
    return;
  }

  const map = getSeenKeysMap();
  if (trackingId in map) {
    delete map[trackingId];
    saveSeenKeysMap(map);
  }
}

async function ensureLiveNotificationChannels(loaded: LoadedNotifee): Promise<void> {
  if (channelsEnsured) {
    return;
  }

  const highImportance = loaded.AndroidImportance?.HIGH ?? (4 as NotifeeAndroidImportance);
  const lowImportance = loaded.AndroidImportance?.LOW ?? (2 as NotifeeAndroidImportance);

  await loaded.notifee.createChannel({
    id: LIVE_NOTIFICATION_CHANNELS.ongoing,
    name: 'Directs sportifs (alertes)',
    description: 'Première alerte et événements majeurs en direct',
    importance: highImportance,
    vibration: true,
    sound: 'default',
  });

  await loaded.notifee.createChannel({
    id: LIVE_NOTIFICATION_CHANNELS.silent,
    name: 'Directs sportifs (mises à jour silencieuses)',
    description: 'Actualisation silencieuse du score, du chrono ou de la pendule',
    importance: lowImportance,
    vibration: false,
  });

  channelsEnsured = true;
}

export async function displayOrUpdateLiveNotification(
  event: LiveTrackingEvent,
  prefs: LiveNotificationSpoilerPrefs,
): Promise<DisplayLiveNotificationResult> {
  if (shouldSuppressDuplicateLiveEvent(event.trackingId, event.eventKey)) {
    return { displayed: false, reason: 'duplicate_event_key' };
  }

  if (Platform.OS !== 'android') {
    return { displayed: false, reason: 'unsupported_platform' };
  }

  const loaded = loadNotifee();
  if (!loaded) {
    return { displayed: false, reason: 'notifee_unavailable' };
  }

  try {
    await ensureLiveNotificationChannels(loaded);

    const seenMap = getSeenKeysMap();
    const hasActiveNotification = Boolean(seenMap[event.trackingId]);
    const useSilentChannel = event.silentUpdate && hasActiveNotification ? true : event.silentUpdate;

    const channelId = useSilentChannel
      ? LIVE_NOTIFICATION_CHANNELS.silent
      : LIVE_NOTIFICATION_CHANNELS.ongoing;

    const { title, body } = resolveLiveNotificationContent(event, prefs);
    const isFinished = Boolean(event.finished);

    const notification: NotifeeNotification = {
      id: event.trackingId,
      title,
      body,
      data: {
        deepLink: event.deepLink,
        trackingId: event.trackingId,
        sport: event.sport,
        eventKey: event.eventKey,
      },
      android: {
        channelId,
        ongoing: !isFinished,
        autoCancel: isFinished,
        onlyAlertOnce: useSilentChannel,
        color: SPORT_ACCENT_COLORS[event.sport] ?? '#38BDF8',
        pressAction: {
          id: OPEN_LIVE_ITEM_ACTION_ID,
          launchActivity: 'default',
        },
        actions: [
          {
            title: 'Ouvrir',
            pressAction: {
              id: OPEN_LIVE_ITEM_ACTION_ID,
              launchActivity: 'default',
            },
          },
        ],
      },
    };

    await loaded.notifee.displayNotification(notification);
    recordLiveEventKey(event.trackingId, event.eventKey);

    return { displayed: true };
  } catch {
    return { displayed: false, reason: 'display_error' };
  }
}

export async function dismissLiveNotification(trackingId: string): Promise<void> {
  clearLiveEventTracking(trackingId);

  if (Platform.OS !== 'android') {
    return;
  }

  const loaded = loadNotifee();
  if (!loaded) {
    return;
  }

  try {
    await loaded.notifee.cancelNotification(trackingId);
  } catch {
    // Ignore cancellation errors if notification was already dismissed.
  }
}

function handleNotifeeEvent(
  event: NotifeeEvent,
  eventTypes: typeof NotifeeEventType,
  onOpenDeepLink?: (url: string) => void,
): void {
  const pressType = eventTypes?.PRESS ?? (1 as NotifeeEventType);
  const actionPressType = eventTypes?.ACTION_PRESS ?? (2 as NotifeeEventType);
  const dismissedType = eventTypes?.DISMISSED ?? (0 as NotifeeEventType);

  const data = event.detail.notification?.data;
  const trackingId = typeof data?.trackingId === 'string' ? data.trackingId : undefined;
  const deepLink = typeof data?.deepLink === 'string' ? data.deepLink : undefined;

  if (event.type === dismissedType) {
    if (trackingId) {
      clearLiveEventTracking(trackingId);
    }
    return;
  }

  if (event.type === pressType || event.type === actionPressType) {
    const actionId = event.detail.pressAction?.id;
    if (
      deepLink &&
      onOpenDeepLink &&
      (!actionId || actionId === OPEN_LIVE_ITEM_ACTION_ID || actionId === 'default')
    ) {
      onOpenDeepLink(deepLink);
    }
  }
}

export function setupLiveNotificationBackgroundHandler(
  onOpenDeepLink?: (url: string) => void,
): () => void {
  if (Platform.OS !== 'android') {
    return () => {};
  }

  const loaded = loadNotifee();
  if (!loaded) {
    return () => {};
  }

  try {
    loaded.notifee.onBackgroundEvent(async (event) => {
      handleNotifeeEvent(event, loaded.EventType, onOpenDeepLink);
    });

    const unsubscribeForeground = loaded.notifee.onForegroundEvent((event) => {
      handleNotifeeEvent(event, loaded.EventType, onOpenDeepLink);
    });

    return () => {
      try {
        unsubscribeForeground();
      } catch {
        // Ignore cleanup failures
      }
    };
  } catch {
    return () => {};
  }
}
