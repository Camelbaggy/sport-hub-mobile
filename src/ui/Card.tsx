import React from 'react';
import { Pressable, View, ViewStyle } from 'react-native';

export interface CardProps {
  children: React.ReactNode;
  className?: string;
  onPress?: () => void;
  accentColor?: string;
  style?: ViewStyle;
}

export function Card({
  children,
  className = '',
  onPress,
  accentColor,
  style,
}: CardProps) {
  const baseClassName = `bg-slate-900 border border-slate-800 rounded-2xl p-4 overflow-hidden ${className}`;
  const accentStyle = accentColor ? { borderLeftWidth: 4, borderLeftColor: accentColor } : undefined;

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          accentStyle,
          style,
          pressed ? { opacity: 0.9, transform: [{ scale: 0.995 }] } : undefined,
        ]}
        className={baseClassName}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <View style={[accentStyle, style]} className={baseClassName}>
      {children}
    </View>
  );
}
