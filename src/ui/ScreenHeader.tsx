import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronLeft } from 'lucide-react-native';

import { COLORS, RADIUS } from './theme';

export interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  accentColor?: string;
  rightSlot?: React.ReactNode;
  /** Render bottom border hairline (default true, set false when directly followed by TabsBar). */
  bordered?: boolean;
}

/**
 * Compact sticky-feel top header matching coupes-europe & Echecs mobile web headers:
 * 36x36 back button, tight 17px bold title (-0.3 tracking), crisp right action slot.
 */
export function ScreenHeader({
  title,
  subtitle,
  onBack,
  accentColor,
  rightSlot,
  bordered = true,
}: ScreenHeaderProps) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 14,
        paddingVertical: 10,
        backgroundColor: COLORS.bg,
        borderBottomWidth: bordered ? 1 : 0,
        borderBottomColor: COLORS.border,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            hitSlop={8}
            style={({ pressed }) => ({
              width: 36,
              height: 36,
              borderRadius: RADIUS.md,
              backgroundColor: pressed ? COLORS.surfaceElevated : COLORS.surface,
              borderWidth: 1,
              borderColor: COLORS.border,
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: 10,
            })}
            accessibilityRole="button"
            accessibilityLabel="Retour"
          >
            <ChevronLeft size={20} color={COLORS.text} />
          </Pressable>
        ) : null}

        {accentColor ? (
          <View
            style={{
              width: 4,
              height: 20,
              borderRadius: 2,
              backgroundColor: accentColor,
              marginRight: 9,
            }}
          />
        ) : null}

        <View style={{ flex: 1 }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 17,
              fontWeight: '700',
              letterSpacing: -0.3,
              color: COLORS.text,
            }}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              numberOfLines={1}
              style={{
                fontSize: 12,
                color: COLORS.textMuted,
                marginTop: 1,
              }}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>

      {rightSlot ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {rightSlot}
        </View>
      ) : null}
    </View>
  );
}
