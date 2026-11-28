import React from 'react';
import { Pressable, ScrollView, Text } from 'react-native';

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
        gap: 6,
        alignItems: 'center',
      }}
    >
      {options.map((opt) => {
        const isActive = opt.key === activeKey;
        const color = opt.accentColor ?? accentColor;
        return (
          <Pressable
            key={opt.key}
            onPress={() => onChange(opt.key)}
            style={({ pressed }) => ({
              minHeight: 34,
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: RADIUS.pill,
              borderWidth: 1,
              backgroundColor: isActive
                ? `${color}22`
                : pressed
                  ? COLORS.surfaceHover
                  : COLORS.surface,
              borderColor: isActive ? `${color}80` : COLORS.border,
              justifyContent: 'center',
            })}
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
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
