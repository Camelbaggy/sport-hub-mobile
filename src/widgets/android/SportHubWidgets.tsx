import React from 'react';
import { FlexWidget, TextWidget, type HexColor } from 'react-native-android-widget';

import { getDisplayValueForItem, isItemSpoilerMasked, selectWidgetItems } from '../client';
import type { LiveFeedItem, LiveFeedPayload } from '../types';

const PALETTE = {
  bg: '#0B0F17' as HexColor,
  card: '#151C28' as HexColor,
  surfaceElevated: '#202B3D' as HexColor,
  border: '#263248' as HexColor,
  textPrimary: '#F1F5F9' as HexColor,
  textSecondary: '#B3BFD3' as HexColor,
  textMuted: '#94A3B8' as HexColor,
  primary: '#38BDF8' as HexColor,
  french: '#60A5FA' as HexColor,
  live: '#EF4444' as HexColor,
  liveText: '#FCA5A5' as HexColor,
  liveBg: '#450A0A' as HexColor,
  liveBorder: '#7F1D1D' as HexColor,
  spoilerBg: '#202B3D' as HexColor,
  accentFallback: '#38BDF8' as HexColor,
} as const;

const ROOT_DEEP_LINK = 'sporthub://';

export interface SportHubWidgetProps {
  payload: LiveFeedPayload;
}

function toHexColor(color: string | undefined, fallback: HexColor = PALETTE.accentFallback): HexColor {
  if (color && /^#[0-9A-Fa-f]{3,8}$/.test(color)) {
    return color as HexColor;
  }
  return fallback;
}

function formatUpdatedTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function getSportShortTag(sport: LiveFeedItem['sport']): string {
  switch (sport) {
    case 'football':
      return 'FOOT';
    case 'cycling':
      return 'CYCL';
    case 'chess':
      return 'ÉCH';
    default:
      return 'SPORT';
  }
}

function LiveDotBadge({ compact = false }: { compact?: boolean }) {
  return (
    <FlexWidget
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: PALETTE.liveBg,
        borderColor: PALETTE.liveBorder,
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: compact ? 5 : 6,
        paddingVertical: 2,
        flexGap: 4,
      }}
    >
      <FlexWidget
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: PALETTE.live,
        }}
      />
      <TextWidget
        text="LIVE"
        style={{
          color: PALETTE.liveText,
          fontSize: compact ? 9 : 10,
          fontWeight: 'bold',
          letterSpacing: 0.4,
        }}
      />
    </FlexWidget>
  );
}

interface WidgetRowProps {
  item: LiveFeedItem;
  payload: LiveFeedPayload;
  compact?: boolean;
}

function WidgetEventRow({ item, payload, compact = false }: WidgetRowProps) {
  const accent = toHexColor(item.accentColor);
  const displayValue = getDisplayValueForItem(item, payload);
  const masked = isItemSpoilerMasked(item, payload);
  const isLive = item.status === 'live';

  const metaParts: string[] = [item.subtitle];
  if (item.timeLabel && !item.subtitle.includes(item.timeLabel)) {
    metaParts.push(item.timeLabel);
  }
  const metaText = metaParts.filter(Boolean).join(' • ');

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: item.deepLink || ROOT_DEEP_LINK }}
      style={{
        width: 'match_parent',
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: PALETTE.card,
        borderColor: PALETTE.border,
        borderWidth: 1,
        borderRadius: 10,
        paddingHorizontal: 8,
        paddingVertical: compact ? 5 : 7,
        flexGap: 8,
      }}
    >
      <FlexWidget
        style={{
          width: 4,
          height: compact ? 24 : 28,
          borderRadius: 2,
          backgroundColor: accent,
        }}
      />

      <FlexWidget
        style={{
          flex: 1,
          flexDirection: 'column',
          justifyContent: 'center',
          flexGap: 2,
        }}
      >
        <FlexWidget
          style={{
            width: 'match_parent',
            flexDirection: 'row',
            alignItems: 'center',
            flexGap: 5,
          }}
        >
          {isLive ? (
            <FlexWidget
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: PALETTE.live,
              }}
            />
          ) : null}
          <TextWidget
            text={item.title}
            maxLines={1}
            truncate="END"
            style={{
              color: PALETTE.textPrimary,
              fontSize: compact ? 12 : 13,
              fontWeight: 'bold',
            }}
          />
        </FlexWidget>

        <TextWidget
          text={metaText || getSportShortTag(item.sport)}
          maxLines={1}
          truncate="END"
          style={{
            color: PALETTE.textSecondary,
            fontSize: 10,
          }}
        />
      </FlexWidget>

      <FlexWidget
        style={{
          flexDirection: 'column',
          alignItems: 'flex-end',
          justifyContent: 'center',
          backgroundColor: masked ? PALETTE.spoilerBg : PALETTE.surfaceElevated,
          borderColor: PALETTE.border,
          borderWidth: 1,
          borderRadius: 8,
          paddingHorizontal: 8,
          paddingVertical: 3,
        }}
      >
        <TextWidget
          text={displayValue}
          maxLines={1}
          truncate="END"
          style={{
            color: masked ? PALETTE.textMuted : PALETTE.textPrimary,
            fontSize: compact ? 11 : 12,
            fontWeight: masked ? 'normal' : 'bold',
          }}
        />
      </FlexWidget>
    </FlexWidget>
  );
}

/**
 * 2x2 Android Widget — top #1 priority event card.
 */
export function SportHubSmallWidget({ payload }: SportHubWidgetProps) {
  const [item] = selectWidgetItems(payload, 'small');

  if (!item) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: ROOT_DEEP_LINK }}
        style={{
          width: 'match_parent',
          height: 'match_parent',
          backgroundColor: PALETTE.bg,
          borderColor: PALETTE.border,
          borderWidth: 1,
          borderRadius: 16,
          padding: 12,
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexGap: 6,
          }}
        >
          <FlexWidget
            style={{
              width: 4,
              height: 14,
              borderRadius: 2,
              backgroundColor: PALETTE.primary,
            }}
          />
          <TextWidget
            text="Iriscore"
            style={{
              color: PALETTE.textPrimary,
              fontSize: 13,
              fontWeight: 'bold',
            }}
          />
        </FlexWidget>
        <TextWidget
          text="Aucun direct en cours"
          maxLines={2}
          truncate="END"
          style={{
            color: PALETTE.textMuted,
            fontSize: 11,
          }}
        />
      </FlexWidget>
    );
  }

  const accent = toHexColor(item.accentColor);
  const displayValue = getDisplayValueForItem(item, payload);
  const masked = isItemSpoilerMasked(item, payload);
  const isLive = item.status === 'live';
  const footerText = [item.subtitle, item.timeLabel].filter(Boolean).join(' • ');

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: item.deepLink || ROOT_DEEP_LINK }}
      style={{
        width: 'match_parent',
        height: 'match_parent',
        backgroundColor: PALETTE.bg,
        borderColor: PALETTE.border,
        borderWidth: 1,
        borderRadius: 16,
        padding: 12,
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexGap: 6,
          }}
        >
          <FlexWidget
            style={{
              width: 4,
              height: 14,
              borderRadius: 2,
              backgroundColor: accent,
            }}
          />
          <TextWidget
            text={getSportShortTag(item.sport)}
            style={{
              color: accent,
              fontSize: 10,
              fontWeight: 'bold',
              letterSpacing: 0.5,
            }}
          />
        </FlexWidget>

        {isLive ? (
          <LiveDotBadge compact />
        ) : (
          <TextWidget
            text={item.timeLabel ?? ''}
            maxLines={1}
            style={{
              color: PALETTE.textMuted,
              fontSize: 10,
            }}
          />
        )}
      </FlexWidget>

      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'column',
          alignItems: 'flex-start',
          flexGap: 6,
        }}
      >
        <TextWidget
          text={item.title}
          maxLines={2}
          truncate="END"
          style={{
            color: PALETTE.textPrimary,
            fontSize: 13,
            fontWeight: 'bold',
          }}
        />
        <FlexWidget
          style={{
            backgroundColor: masked ? PALETTE.spoilerBg : PALETTE.surfaceElevated,
            borderColor: PALETTE.border,
            borderWidth: 1,
            borderRadius: 8,
            paddingHorizontal: 8,
            paddingVertical: 4,
          }}
        >
          <TextWidget
            text={displayValue}
            maxLines={1}
            truncate="END"
            style={{
              color: masked ? PALETTE.textMuted : PALETTE.textPrimary,
              fontSize: masked ? 12 : 16,
              fontWeight: 'bold',
            }}
          />
        </FlexWidget>
      </FlexWidget>

      <TextWidget
        text={footerText || 'Ouvrir Iriscore'}
        maxLines={1}
        truncate="END"
        style={{
          color: PALETTE.textSecondary,
          fontSize: 10,
        }}
      />
    </FlexWidget>
  );
}

/**
 * 4x2 Android Widget — compact header + up to 3 clickable rows.
 */
export function SportHubMediumWidget({ payload }: SportHubWidgetProps) {
  const items = selectWidgetItems(payload, 'medium');
  const liveCount = payload.counts.live;

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: ROOT_DEEP_LINK }}
      style={{
        width: 'match_parent',
        height: 'match_parent',
        backgroundColor: PALETTE.bg,
        borderColor: PALETTE.border,
        borderWidth: 1,
        borderRadius: 16,
        padding: 10,
        flexDirection: 'column',
        flexGap: 6,
      }}
    >
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 2,
        }}
      >
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexGap: 6,
          }}
        >
          <FlexWidget
            style={{
              width: 4,
              height: 14,
              borderRadius: 2,
              backgroundColor: PALETTE.primary,
            }}
          />
          <TextWidget
            text="Iriscore"
            style={{
              color: PALETTE.textPrimary,
              fontSize: 13,
              fontWeight: 'bold',
            }}
          />
        </FlexWidget>

        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: liveCount > 0 ? PALETTE.liveBg : PALETTE.surfaceElevated,
            borderColor: liveCount > 0 ? PALETTE.liveBorder : PALETTE.border,
            borderWidth: 1,
            borderRadius: 999,
            paddingHorizontal: 7,
            paddingVertical: 2,
            flexGap: 4,
          }}
        >
          {liveCount > 0 ? (
            <FlexWidget
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: PALETTE.live,
              }}
            />
          ) : null}
          <TextWidget
            text={liveCount > 0 ? `${liveCount} LIVE` : `${payload.counts.upcoming} à venir`}
            style={{
              color: liveCount > 0 ? PALETTE.liveText : PALETTE.textSecondary,
              fontSize: 10,
              fontWeight: 'bold',
            }}
          />
        </FlexWidget>
      </FlexWidget>

      {items.length === 0 ? (
        <FlexWidget
          style={{
            flex: 1,
            width: 'match_parent',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: PALETTE.card,
            borderColor: PALETTE.border,
            borderWidth: 1,
            borderRadius: 10,
          }}
        >
          <TextWidget
            text="Aucun événement sportif pour le moment"
            style={{
              color: PALETTE.textMuted,
              fontSize: 12,
            }}
          />
        </FlexWidget>
      ) : (
        <FlexWidget
          style={{
            flex: 1,
            width: 'match_parent',
            flexDirection: 'column',
            flexGap: 5,
          }}
        >
          {items.map((item) => (
            <WidgetEventRow key={item.id} item={item} payload={payload} compact />
          ))}
        </FlexWidget>
      )}
    </FlexWidget>
  );
}

/**
 * 4x4 Android Widget — multi-sport header + up to 6 clickable rows.
 */
export function SportHubLargeWidget({ payload }: SportHubWidgetProps) {
  const items = selectWidgetItems(payload, 'large');
  const liveCount = payload.counts.live;
  const upcomingCount = payload.counts.upcoming;
  const updatedTime = formatUpdatedTime(payload.generatedAt);

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: ROOT_DEEP_LINK }}
      style={{
        width: 'match_parent',
        height: 'match_parent',
        backgroundColor: PALETTE.bg,
        borderColor: PALETTE.border,
        borderWidth: 1,
        borderRadius: 16,
        padding: 12,
        flexDirection: 'column',
        flexGap: 8,
      }}
    >
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 2,
        }}
      >
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexGap: 8,
          }}
        >
          <FlexWidget
            style={{
              width: 4,
              height: 26,
              borderRadius: 2,
              backgroundColor: PALETTE.primary,
            }}
          />
          <FlexWidget
            style={{
              flexDirection: 'column',
              flexGap: 2,
            }}
          >
            <TextWidget
              text="Iriscore • En direct"
              style={{
                color: PALETTE.textPrimary,
                fontSize: 14,
                fontWeight: 'bold',
              }}
            />
            <TextWidget
              text={`${liveCount} en direct • ${upcomingCount} à venir${updatedTime ? ` • ${updatedTime}` : ''}`}
              style={{
                color: PALETTE.textMuted,
                fontSize: 10,
              }}
            />
          </FlexWidget>
        </FlexWidget>

        {liveCount > 0 ? <LiveDotBadge /> : null}
      </FlexWidget>

      {items.length === 0 ? (
        <FlexWidget
          style={{
            flex: 1,
            width: 'match_parent',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: PALETTE.card,
            borderColor: PALETTE.border,
            borderWidth: 1,
            borderRadius: 12,
            padding: 16,
          }}
        >
          <TextWidget
            text="Aucun événement actif"
            style={{
              color: PALETTE.textMuted,
              fontSize: 12,
            }}
          />
        </FlexWidget>
      ) : (
        <FlexWidget
          style={{
            flex: 1,
            width: 'match_parent',
            flexDirection: 'column',
            flexGap: 6,
          }}
        >
          {items.map((item) => (
            <WidgetEventRow key={item.id} item={item} payload={payload} />
          ))}
        </FlexWidget>
      )}
    </FlexWidget>
  );
}
