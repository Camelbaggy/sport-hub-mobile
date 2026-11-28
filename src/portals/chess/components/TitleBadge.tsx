import React from 'react';
import { Text, View } from 'react-native';

export interface TitleBadgeProps {
  title?: string | null;
  compact?: boolean;
}

const WOMENS_TITLES = new Set(['WGM', 'WIM', 'WFM', 'WCM']);
const OPEN_TITLES = new Set(['GM', 'IM', 'FM', 'CM']);

export function TitleBadge({ title, compact = false }: TitleBadgeProps) {
  const normalized = title?.trim().toUpperCase();
  if (!normalized) {
    return null;
  }

  const isWomens = WOMENS_TITLES.has(normalized);
  const isOpen = OPEN_TITLES.has(normalized);

  const backgroundColor = isWomens
    ? 'rgba(244,114,182,0.16)'
    : isOpen
      ? 'rgba(251,191,36,0.16)'
      : 'rgba(148,163,184,0.16)';

  const borderColor = isWomens
    ? 'rgba(244,114,182,0.35)'
    : isOpen
      ? 'rgba(251,191,36,0.35)'
      : 'rgba(148,163,184,0.35)';

  const textColor = isWomens ? '#F472B6' : isOpen ? '#FBBF24' : '#CBD5E1';

  return (
    <View
      style={{ backgroundColor, borderColor }}
      className={`self-start rounded border ${
        compact ? 'px-1 py-0.5' : 'px-1.5 py-0.5'
      }`}
    >
      <Text
        style={{ color: textColor }}
        className={`font-bold tracking-wide ${
          compact ? 'text-[9px] leading-[11px]' : 'text-[10px] leading-[12px]'
        }`}
      >
        {normalized}
      </Text>
    </View>
  );
}
