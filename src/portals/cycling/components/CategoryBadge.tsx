import React from 'react';
import { Text, View } from 'react-native';

import { getCategoryMeta } from '../api';

export interface CategoryBadgeProps {
  category?: string | null;
  uciClass?: string | null;
  size?: 'sm' | 'md';
}

export function CategoryBadge({
  category,
  uciClass,
  size = 'sm',
}: CategoryBadgeProps) {
  const meta = getCategoryMeta(category);
  const label = (uciClass && uciClass.trim()) || meta.shortLabel;

  const isMd = size === 'md';

  return (
    <View
      style={{
        alignSelf: 'flex-start',
        backgroundColor: meta.bgHex,
        borderRadius: 6,
        paddingHorizontal: isMd ? 8 : 6,
        paddingVertical: isMd ? 3 : 2,
      }}
    >
      <Text
        style={{
          color: meta.textHex,
          fontSize: isMd ? 11.5 : 11,
          fontWeight: '700',
          letterSpacing: 0.3,
        }}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
}
