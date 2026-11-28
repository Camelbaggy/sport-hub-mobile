import React from 'react';
import { Text, View } from 'react-native';

import { COLORS } from '@/ui';

export interface TitleBadgeProps {
  title?: string | null;
  compact?: boolean;
}

const WOMENS_TITLES = new Set(['WGM', 'WIM', 'WFM', 'WCM']);
const OPEN_TITLES = new Set(['GM', 'IM', 'FM', 'CM']);

export function TitleBadge({ title, compact = false }: TitleBadgeProps) {
  const normalized = title?.trim().toUpperCase();
  if (!normalized) {
    return null;
  }

  const isWomens = WOMENS_TITLES.has(normalized);
  const isOpen = OPEN_TITLES.has(normalized);

  const backgroundColor = isWomens
    ? 'rgba(244, 114, 182, 0.16)'
    : isOpen
      ? 'rgba(251, 191, 36, 0.16)'
      : 'rgba(148, 163, 184, 0.14)';

  const borderColor = isWomens
    ? 'rgba(244, 114, 182, 0.38)'
    : isOpen
      ? 'rgba(251, 191, 36, 0.38)'
      : 'rgba(148, 163, 184, 0.32)';

  const textColor = isWomens
    ? COLORS.fide
    : isOpen
      ? COLORS.elo
      : COLORS.textSecondary;

  return (
    <View
      style={{
        alignSelf: 'flex-start',
        borderRadius: 4,
        borderWidth: 1,
        backgroundColor,
        borderColor,
        paddingHorizontal: compact ? 4 : 6,
        paddingVertical: 1.5,
      }}
    >
      <Text
        style={{
          color: textColor,
          fontSize: compact ? 9 : 10,
          lineHeight: compact ? 11 : 12,
          fontWeight: '800',
          letterSpacing: 0.3,
        }}
      >
        {normalized}
      </Text>
    </View>
  );
}
