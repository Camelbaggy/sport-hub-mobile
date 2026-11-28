import React from 'react';
import { Text, View } from 'react-native';
import { EyeOff } from 'lucide-react-native';

import { COLORS, RADIUS, TABULAR_NUMS } from './theme';

export interface ScorePillProps {
  value: string;
  live?: boolean;
  spoilerHidden?: boolean;
  minWidth?: number;
}

/**
 * Compact elevated tabular-nums score/result pill matching coupes-europe (.sc) & Echecs (.res-pill).
 */
export function ScorePill({
  value,
  live = false,
  spoilerHidden = false,
  minWidth = 52,
}: ScorePillProps) {
  if (spoilerHidden) {
    return (
      <View
        style={{
          minWidth,
          paddingHorizontal: 8,
          paddingVertical: 5,
          borderRadius: RADIUS.sm,
          backgroundColor: COLORS.surfaceElevated,
          borderWidth: 1,
          borderColor: COLORS.border,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <EyeOff size={12} color={COLORS.warnText} />
      </View>
    );
  }

  return (
    <View
      style={{
        minWidth,
        paddingHorizontal: 9,
        paddingVertical: 5,
        borderRadius: RADIUS.sm,
        backgroundColor: live ? COLORS.liveSoft : COLORS.surfaceElevated,
        borderWidth: 1,
        borderColor: live ? COLORS.liveBorder : COLORS.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        numberOfLines={1}
        style={[
          TABULAR_NUMS,
          {
            fontSize: 13,
            fontWeight: '800',
            color: live ? COLORS.liveText : COLORS.text,
            letterSpacing: 0.3,
          },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}
