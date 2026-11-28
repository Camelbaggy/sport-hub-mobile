import React from 'react';
import { Platform } from 'react-native';
import type {
  RequestWidgetUpdateProps,
  WidgetTaskHandler,
  WidgetTaskHandlerProps,
} from 'react-native-android-widget';

import { fetchLiveFeed, getCachedLiveFeed } from '../client';
import {
  ANDROID_WIDGET_NAMES,
  LIVE_FEED_CACHE_TTL_SECONDS,
  type AndroidWidgetName,
  type LiveFeedPayload,
} from '../types';
import {
  SportHubLargeWidget,
  SportHubMediumWidget,
  SportHubSmallWidget,
} from './SportHubWidgets';

interface AndroidWidgetNativeModule {
  registerWidgetTaskHandler?: (handler: WidgetTaskHandler) => void;
  requestWidgetUpdate?: (props: RequestWidgetUpdateProps) => Promise<void>;
}

const ALL_ANDROID_WIDGET_NAMES: readonly AndroidWidgetName[] = [
  ANDROID_WIDGET_NAMES.small,
  ANDROID_WIDGET_NAMES.medium,
  ANDROID_WIDGET_NAMES.large,
];

function createEmptyLiveFeedPayload(): LiveFeedPayload {
  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    cacheTtlSeconds: LIVE_FEED_CACHE_TTL_SECONDS,
    spoilerFree: false,
    spoilerFreeSports: [],
    counts: { live: 0, upcoming: 0, finished: 0 },
    items: [],
  };
}

function loadAndroidWidgetModule(): AndroidWidgetNativeModule | null {
  if (Platform.OS !== 'android') {
    return null;
  }

  try {
    // Load dynamically so iOS, web, and Jest environments without native bindings never crash.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-android-widget') as AndroidWidgetNativeModule;
  } catch {
    return null;
  }
}

export function renderAndroidWidget(
  widgetName: string,
  payload: LiveFeedPayload,
): React.JSX.Element {
  switch (widgetName) {
    case ANDROID_WIDGET_NAMES.small:
      return <SportHubSmallWidget payload={payload} />;
    case ANDROID_WIDGET_NAMES.large:
      return <SportHubLargeWidget payload={payload} />;
    case ANDROID_WIDGET_NAMES.medium:
    default:
      return <SportHubMediumWidget payload={payload} />;
  }
}

async function resolveWidgetPayload(): Promise<LiveFeedPayload> {
  try {
    return await fetchLiveFeed();
  } catch {
    return getCachedLiveFeed() ?? createEmptyLiveFeedPayload();
  }
}

export async function sportHubWidgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
    case 'WIDGET_CLICK': {
      const payload = await resolveWidgetPayload();
      props.renderWidget(renderAndroidWidget(props.widgetInfo.widgetName, payload));
      return;
    }
    case 'WIDGET_DELETED':
    default:
      return;
  }
}

export function registerAndroidWidgetHandler(): void {
  if (Platform.OS !== 'android') {
    return;
  }

  const nativeModule = loadAndroidWidgetModule();
  if (typeof nativeModule?.registerWidgetTaskHandler !== 'function') {
    return;
  }

  try {
    nativeModule.registerWidgetTaskHandler(sportHubWidgetTaskHandler);
  } catch {
    // Ignore registration failures in environments without Android widget bridge.
  }
}

export async function refreshAllAndroidWidgets(payload?: LiveFeedPayload): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }

  const nativeModule = loadAndroidWidgetModule();
  if (typeof nativeModule?.requestWidgetUpdate !== 'function') {
    return;
  }

  const resolvedPayload = payload ?? (await resolveWidgetPayload());
  const requestUpdate = nativeModule.requestWidgetUpdate;

  await Promise.all(
    ALL_ANDROID_WIDGET_NAMES.map(async (widgetName) => {
      try {
        await requestUpdate({
          widgetName,
          renderWidget: () => renderAndroidWidget(widgetName, resolvedPayload),
          widgetNotFound: () => {
            // No widget of this size is currently pinned on the home screen.
          },
        });
      } catch {
        // Ignore individual widget update errors so other sizes still refresh.
      }
    }),
  );
}
