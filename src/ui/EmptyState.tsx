import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { PortalIcon } from './PortalIcon';
import { COLORS, RADIUS } from './theme';

export interface EmptyStateProps {
  icon?: string;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  icon = 'trophy',
  title,
  description,
  actionLabel,
  onAction,
  className = '',
}: EmptyStateProps) {
  return (
    <View
      style={{
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
        paddingVertical: 28,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: RADIUS.card,
      }}
      className={className}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: COLORS.surfaceElevated,
          borderWidth: 1,
          borderColor: COLORS.border,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 12,
        }}
      >
        <PortalIcon icon={icon} color={COLORS.textMuted} size={20} />
      </View>
      <Text
        style={{
          fontSize: 15,
          fontWeight: '700',
          color: COLORS.text,
          textAlign: 'center',
        }}
      >
        {title}
      </Text>
      <Text
        style={{
          fontSize: 13,
          color: COLORS.textMuted,
          textAlign: 'center',
          marginTop: 6,
          lineHeight: 19,
        }}
      >
        {description}
      </Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          style={({ pressed }) => ({
            marginTop: 14,
            backgroundColor: COLORS.primary,
            paddingHorizontal: 16,
            paddingVertical: 9,
            borderRadius: RADIUS.md,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.onBright }}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
