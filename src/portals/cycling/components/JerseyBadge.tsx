import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { COLORS, RADIUS } from '@/ui';
import { JERSEY_META, flagCodeToEmoji } from '../api';

export type JerseyType = 'gc' | 'points' | 'mountain' | 'youth';

export interface JerseyBadgeProps {
  type: JerseyType;
  riderName?: string | null;
  flag?: string | null;
  nationality?: string | null;
  compact?: boolean;
  onPress?: () => void;
}

const JERSEY_ACCENT: Record<JerseyType, string> = {
  gc: '#FACC15',
  points: '#22C55E',
  mountain: '#EF4444',
  youth: '#F8FAFC',
};

function JerseySwatch({
  type,
  colorHex,
  borderHex,
  isPolkaDot,
  size,
}: {
  type: JerseyType;
  colorHex: string;
  borderHex: string;
  isPolkaDot?: boolean;
  size: number;
}) {
  const showPolkaDots = Boolean(isPolkaDot || type === 'mountain');

  if (showPolkaDots) {
    const dotSize = Math.max(3, Math.round(size * 0.25));
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: '#FFFFFF',
          borderColor: '#EF4444',
          borderWidth: 1.5,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <View
            style={{
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              backgroundColor: '#EF4444',
            }}
          />
          <View
            style={{
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              backgroundColor: '#EF4444',
            }}
          />
        </View>
        <View
          style={{
            width: dotSize,
            height: dotSize,
            borderRadius: dotSize / 2,
            backgroundColor: '#EF4444',
            marginTop: 1.5,
          }}
        />
      </View>
    );
  }

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colorHex,
        borderColor: borderHex,
        borderWidth: 1.5,
      }}
    />
  );
}

export function JerseyBadge({
  type,
  riderName,
  flag,
  nationality,
  compact = false,
  onPress,
}: JerseyBadgeProps) {
  const meta = JERSEY_META[type];
  const accentColor = JERSEY_ACCENT[type];
  const flagEmoji = flagCodeToEmoji(flag ?? nationality);
  const label = compact ? meta.shortLabel : meta.label;
  const swatchSize = compact ? 13 : 16;

  const renderContent = (pressed = false) => (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: pressed ? COLORS.surfaceHover : COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderLeftWidth: 3,
        borderLeftColor: accentColor,
        borderRadius: compact ? RADIUS.md : RADIUS.tile,
        paddingHorizontal: compact ? 9 : 11,
        paddingVertical: compact ? 6 : 9,
        gap: compact ? 7 : 9,
      }}
    >
      <JerseySwatch
        type={type}
        colorHex={meta.colorHex}
        borderHex={meta.borderHex}
        isPolkaDot={meta.isPolkaDot}
        size={swatchSize}
      />

      <View
        style={
          compact
            ? { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }
            : { flex: 1, minWidth: 0 }
        }
      >
        <Text
          style={{
            fontSize: compact ? 10 : 10.5,
            fontWeight: '700',
            textTransform: 'uppercase',
            letterSpacing: 0.4,
            color: COLORS.textMuted,
          }}
          numberOfLines={1}
        >
          {label}
        </Text>

        {riderName ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              flexShrink: 1,
              marginTop: compact ? 0 : 1,
            }}
          >
            {flagEmoji ? (
              <Text style={{ fontSize: compact ? 12 : 13 }}>{flagEmoji}</Text>
            ) : null}
            <Text
              style={{
                fontSize: compact ? 12 : 13,
                fontWeight: '700',
                color: COLORS.text,
                flexShrink: 1,
              }}
              numberOfLines={1}
            >
              {riderName}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={
          riderName ? `${meta.label} : ${riderName}` : meta.label
        }
      >
        {({ pressed }) => renderContent(pressed)}
      </Pressable>
    );
  }

  return renderContent(false);
}
