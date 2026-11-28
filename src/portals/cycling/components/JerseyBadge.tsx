import React from 'react';
import { Pressable, Text, View } from 'react-native';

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
    const dotSize = Math.max(3, Math.round(size * 0.24));
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: '#FFFFFF',
          borderColor: borderHex || '#EF4444',
          borderWidth: 1.5,
        }}
        className="items-center justify-center overflow-hidden"
      >
        <View className="flex-row items-center justify-center gap-[2px]">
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
  const flagEmoji = flagCodeToEmoji(flag ?? nationality);
  const label = compact ? meta.shortLabel : meta.label;
  const swatchSize = compact ? 12 : 16;

  const content = (
    <View
      className={`flex-row items-center rounded-xl border border-slate-800 bg-slate-900 ${
        compact ? 'px-2.5 py-1.5 gap-1.5' : 'px-3 py-2 gap-2.5'
      }`}
    >
      <JerseySwatch
        type={type}
        colorHex={meta.colorHex}
        borderHex={meta.borderHex}
        isPolkaDot={meta.isPolkaDot}
        size={swatchSize}
      />

      <View className={compact ? 'flex-row items-center gap-1.5 shrink' : 'flex-1 min-w-0'}>
        <Text
          className={`font-semibold uppercase tracking-wide text-slate-400 ${
            compact ? 'text-[10px]' : 'text-[11px]'
          }`}
          numberOfLines={1}
        >
          {label}
        </Text>

        {riderName ? (
          <View className="flex-row items-center gap-1 shrink">
            {flagEmoji ? (
              <Text className={compact ? 'text-xs' : 'text-sm'}>{flagEmoji}</Text>
            ) : null}
            <Text
              className={`font-semibold text-slate-100 shrink ${
                compact ? 'text-xs' : 'text-sm'
              }`}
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
        style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
        accessibilityRole="button"
        accessibilityLabel={
          riderName ? `${meta.label} : ${riderName}` : meta.label
        }
      >
        {content}
      </Pressable>
    );
  }

  return content;
}
