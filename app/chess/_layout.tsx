import React from 'react';
import { Stack } from 'expo-router';

import { COLORS } from '@/ui';

export default function ChessLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: COLORS.bg },
      }}
    />
  );
}
