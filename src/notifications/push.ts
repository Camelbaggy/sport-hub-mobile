import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export const SPORT_ALERTS_CHANNEL_ID = 'sport-alerts';

export interface PushTokenRegistrationResult {
  token: string | null;
  platform: 'android' | 'ios' | 'web';
  deviceName: string | null;
  permissionStatus: string;
}

function resolvePlatform(): 'android' | 'ios' | 'web' {
  if (Platform.OS === 'android') {
    return 'android';
  }
  if (Platform.OS === 'ios') {
    return 'ios';
  }
  return 'web';
}

function resolveEasProjectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as
    | { eas?: { projectId?: unknown } }
    | undefined;
  const projectId = extra?.eas?.projectId;
  if (typeof projectId === 'string' && projectId.trim().length > 0) {
    return projectId.trim();
  }

  const easConfig = (Constants as unknown as { easConfig?: { projectId?: unknown } }).easConfig;
  if (typeof easConfig?.projectId === 'string' && easConfig.projectId.trim().length > 0) {
    return easConfig.projectId.trim();
  }

  return undefined;
}

export async function setupAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }

  try {
    if (typeof Notifications.setNotificationChannelAsync !== 'function') {
      return;
    }

    await Notifications.setNotificationChannelAsync(SPORT_ALERTS_CHANNEL_ID, {
      name: 'Alertes sportives',
      description: 'Notifications en direct pour vos règles et favoris sportifs.',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#3B82F6',
      enableLights: true,
      enableVibrate: true,
      showBadge: true,
      sound: 'default',
    });
  } catch {
    // Safe no-op in unsupported/test environments
  }
}

export async function registerForExpoPushToken(): Promise<PushTokenRegistrationResult> {
  const platform = resolvePlatform();
  const deviceName = typeof Device.modelName === 'string' ? Device.modelName : null;

  if (platform === 'web' || !Device.isDevice) {
    return {
      token: null,
      platform,
      deviceName,
      permissionStatus: 'unavailable',
    };
  }

  try {
    await setupAndroidNotificationChannel();

    const existing = await Notifications.getPermissionsAsync();
    let finalStatus: string = existing.status;

    if (finalStatus !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }

    if (finalStatus !== 'granted') {
      return {
        token: null,
        platform,
        deviceName,
        permissionStatus: finalStatus,
      };
    }

    const projectId = resolveEasProjectId();
    const tokenResponse = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();

    const token =
      typeof tokenResponse?.data === 'string' && tokenResponse.data.trim().length > 0
        ? tokenResponse.data.trim()
        : null;

    return {
      token,
      platform,
      deviceName,
      permissionStatus: finalStatus,
    };
  } catch {
    return {
      token: null,
      platform,
      deviceName,
      permissionStatus: 'error',
    };
  }
}
