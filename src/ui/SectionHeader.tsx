import React from 'react';
import { Text, View, type ViewStyle } from 'react-native';

import { COLORS } from './theme';

export interface SectionHeaderProps {
  title: string;
  accentColor?: string;
  rightSlot?: React.ReactNode;
  style?: ViewStyle;
}

/**
 * Compact uppercase section heading matching courses-cyclistes (.h-sec::before)
 * and coupes-europe/Echecs (.section-title / .sec-title).
 */
export function SectionHeader({
  title,
  accentColor,
  rightSlot,
  style,
}: SectionHeaderProps) {
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 8,
        },
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
        {accentColor ? (
          <View
            style={{
              width: 3.5,
              height: 14,
              borderRadius: 2,
              backgroundColor: accentColor,
              marginRight: 7,
            }}
          />
        ) : null}
        <Text
          numberOfLines={1}
          style={{
            fontSize: 12,
            fontWeight: '700',
            textTransform: 'uppercase',
            letterSpacing: 0.7,
            color: COLORS.textMuted,
          }}
        >
          {title}
        </Text>
      </View>
      {rightSlot ? <View style={{ marginLeft: 8 }}>{rightSlot}</View> : null}
    </View>
  );
}
