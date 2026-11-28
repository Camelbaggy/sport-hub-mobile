import React, { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';

import { COLORS } from '@/ui';

export interface TeamBadgeProps {
  name: string;
  shortName?: string;
  logo?: string;
  color?: string;
  textColor?: string;
  borderColor?: string | null;
  size?: number;
  isFrench?: boolean;
}

function getInitials(name: string, shortName?: string): string {
  const trimmedShort = shortName?.trim();
  if (trimmedShort && trimmedShort.length > 0) {
    return trimmedShort.slice(0, 3).toUpperCase();
  }

  const words = name
    .trim()
    .split(/[\s\-']+/)
    .filter((word) => word.length > 0);

  if (words.length === 0) {
    return '?';
  }

  if (words.length === 1) {
    return words[0].slice(0, 3).toUpperCase();
  }

  return words
    .slice(0, 3)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
}

export function TeamBadge({
  name,
  shortName,
  logo,
  color,
  textColor,
  borderColor,
  size = 28,
  isFrench = false,
}: TeamBadgeProps) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [logo]);

  const trimmedLogo = logo?.trim();
  const showLogo = Boolean(trimmedLogo && !imageFailed);
  const initials = getInitials(name, shortName);

  const badgeBg = color?.trim() || COLORS.surfaceElevated;
  const badgeText = textColor?.trim() || COLORS.text;
  const resolvedBorder =
    borderColor !== undefined && borderColor !== null && borderColor.trim().length > 0
      ? borderColor
      : showLogo
        ? COLORS.border
        : 'rgba(241, 245, 249, 0.18)';

  const fontSize = Math.max(8, Math.round(size * (initials.length >= 3 ? 0.31 : 0.37)));
  const frenchDotSize = Math.max(7, Math.round(size * 0.28));

  return (
    <View
      style={{
        width: size,
        height: size,
        position: 'relative',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {showLogo ? (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: resolvedBorder,
            borderWidth: 1,
            backgroundColor: COLORS.surfaceInset,
            padding: Math.max(2, Math.round(size * 0.1)),
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          <Image
            source={{ uri: trimmedLogo }}
            style={{ width: '100%', height: '100%' }}
            resizeMode="contain"
            onError={() => setImageFailed(true)}
            accessibilityLabel={name}
          />
        </View>
      ) : (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: badgeBg,
            borderColor: resolvedBorder,
            borderWidth: 1,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
          accessibilityLabel={name}
        >
          <Text
            numberOfLines={1}
            style={{
              color: badgeText,
              fontSize,
              lineHeight: fontSize + 2,
              fontWeight: '700',
              letterSpacing: -0.2,
            }}
          >
            {initials}
          </Text>
        </View>
      )}

      {isFrench && (
        <View
          style={{
            position: 'absolute',
            bottom: -1,
            right: -1,
            width: frenchDotSize,
            height: frenchDotSize,
            borderRadius: frenchDotSize / 2,
            borderWidth: 1.5,
            borderColor: COLORS.bg,
            backgroundColor: COLORS.french,
          }}
        />
      )}
    </View>
  );
}
