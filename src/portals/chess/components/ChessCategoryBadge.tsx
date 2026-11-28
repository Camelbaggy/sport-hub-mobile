import React from 'react';
import { Text, View } from 'react-native';

import { RADIUS } from '@/ui';
import { getCategoryMeta } from '../api';
import type { ChessCategory } from '../types';

export interface ChessCategoryBadgeProps {
  category?: ChessCategory | string;
  compact?: boolean;
}

export function ChessCategoryBadge({
  category,
  compact = false,
}: ChessCategoryBadgeProps) {
  const meta = getCategoryMeta(category);

  return (
    <View
      style={{
        alignSelf: 'flex-start',
        borderRadius: RADIUS.pill,
        borderWidth: 1,
        backgroundColor: meta.bgColor,
        borderColor: meta.borderColor,
        paddingHorizontal: compact ? 7 : 10,
        paddingVertical: compact ? 2 : 3.5,
      }}
    >
      <Text
        style={{
          color: meta.color,
          fontSize: compact ? 10 : 11,
          fontWeight: '700',
          textTransform: 'uppercase',
          letterSpacing: 0.5,
        }}
        numberOfLines={1}
      >
        {compact ? meta.shortLabel : meta.label}
      </Text>
    </View>
  );
}
