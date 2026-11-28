import React from 'react';
import { Text, View } from 'react-native';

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
        backgroundColor: meta.bgColor,
        borderColor: meta.borderColor,
      }}
      className={`self-start rounded-full border ${
        compact ? 'px-2 py-0.5' : 'px-2.5 py-1'
      }`}
    >
      <Text
        style={{ color: meta.color }}
        className={`font-semibold uppercase tracking-wider ${
          compact ? 'text-[10px]' : 'text-xs'
        }`}
        numberOfLines={1}
      >
        {compact ? meta.shortLabel : meta.label}
      </Text>
    </View>
  );
}
