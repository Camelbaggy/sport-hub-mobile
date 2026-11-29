import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, type StyleProp, type TextStyle } from 'react-native';
import { EyeOff } from 'lucide-react-native';

import { COLORS, RADIUS, TABULAR_NUMS } from './theme';

export interface SpoilerTextProps {
  value: string;
  hidden: boolean;
  placeholder?: string;
  className?: string;
  style?: StyleProp<TextStyle>;
}

export function SpoilerText({
  value,
  hidden,
  placeholder = 'Toucher pour révéler',
  className = '',
  style,
}: SpoilerTextProps) {
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (!hidden) {
      setRevealed(false);
    }
  }, [hidden]);

  if (!hidden || revealed) {
    return (
      <Text
        className={className}
        style={[TABULAR_NUMS, { color: COLORS.text }, style]}
      >
        {value}
      </Text>
    );
  }

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={() => setRevealed(true)}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        backgroundColor: COLORS.surfaceElevated,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: RADIUS.sm,
        paddingHorizontal: 8,
        paddingVertical: 3,
      }}
    >
      <EyeOff size={12} color={COLORS.warnText} style={{ marginRight: 5 }} />
      <Text
        style={{
          fontSize: 11,
          fontWeight: '700',
          color: COLORS.textSecondary,
        }}
      >
        {placeholder}
      </Text>
    </TouchableOpacity>
  );
}
