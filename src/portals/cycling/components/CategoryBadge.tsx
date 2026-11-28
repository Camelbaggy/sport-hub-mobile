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

  const containerPadding = size === 'md' ? 'px-2.5 py-1' : 'px-2 py-0.5';
  const textSize = size === 'md' ? 'text-xs' : 'text-[10px]';

  return (
    <View
      style={{
        backgroundColor: `${meta.bgHex}30`,
        borderColor: `${meta.bgHex}80`,
      }}
      className={`self-start rounded-full border ${containerPadding}`}
    >
      <Text
        style={{ color: meta.textHex }}
        className={`font-bold uppercase tracking-wider ${textSize}`}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
}
