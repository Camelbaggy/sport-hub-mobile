import React from 'react';
import { ScrollView, Text, TouchableOpacity } from 'react-native';

import { COLORS, RADIUS } from './theme';

export interface FilterChipOption<T extends string = string> {
  key: T;
  label: string;
  accentColor?: string;
}

export interface FilterChipsProps<T extends string = string> {
  options: FilterChipOption<T>[];
  activeKey: T;
  onChange: (key: T) => void;
  accentColor?: string;
  contentPaddingHorizontal?: number;
}

/**
 * Horizontal scrollable filter chip strip matching courses-cyclistes (.chips) & Echecs (.seg-bar).
 */
export function FilterChips<T extends string = string>({
  options,
  activeKey,
  onChange,
  accentColor = COLORS.primary,
  contentPaddingHorizontal = 14,
}: FilterChipsProps<T>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{
        paddingHorizontal: contentPaddingHorizontal,
        gap: 8,
        alignItems: 'center',
      }}
    >
      {options.map((opt) => {
        const isActive = opt.key === activeKey;
        const color = opt.accentColor ?? accentColor;
        return (
          <TouchableOpacity
            key={opt.key}
            activeOpacity={0.75}
            onPress={() => onChange(opt.key)}
            style={{
              minHeight: 34,
              paddingHorizontal: 13,
              paddingVertical: 7,
              borderRadius: RADIUS.pill,
              borderWidth: 1,
              backgroundColor: isActive ? `${color}24` : COLORS.surface,
              borderColor: isActive ? `${color}88` : COLORS.border,
              justifyContent: 'center',
            }}
          >
            <Text
              numberOfLines={1}
              style={{
                fontSize: 12.5,
                fontWeight: isActive ? '700' : '600',
                color: isActive ? color : COLORS.textSecondary,
              }}
            >
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}
