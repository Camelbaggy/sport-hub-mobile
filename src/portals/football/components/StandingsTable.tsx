import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Star } from 'lucide-react-native';

import { Card, COLORS, RADIUS, TABULAR_NUMS } from '@/ui';
import type { StandingRow } from '../types';
import { TeamBadge } from './TeamBadge';

export interface StandingsTableProps {
  rows: StandingRow[];
  title?: string;
  subtitle?: string;
  onSelectTeam?: (row: StandingRow) => void;
  favoriteTeamIds?: Set<string>;
}

function getZoneAccentColor(row: StandingRow): string {
  const zone = (row.zone ?? '').toLowerCase().trim();

  if (
    zone === 'top8' ||
    zone === 'ucl' ||
    zone === 'promo' ||
    zone.includes('ucl') ||
    zone.includes('promo')
  ) {
    return '#10B981';
  }
  if (
    zone === 'playoff' ||
    zone === 'uel' ||
    zone === 'uecl' ||
    zone === 'barrage' ||
    zone.includes('playoff') ||
    zone.includes('barrage') ||
    zone.includes('uel') ||
    zone.includes('uecl')
  ) {
    return '#F59E0B';
  }
  if (
    zone === 'elim' ||
    zone === 'rel' ||
    zone === 'relegation' ||
    zone.includes('elim') ||
    zone.includes('rel')
  ) {
    return '#EF4444';
  }
  if (row.qualifie === true) {
    return '#10B981';
  }

  return 'transparent';
}

function getGoalDiffColor(gd: string): string {
  const trimmed = gd.trim();
  if (trimmed.startsWith('+') || (trimmed.length > 0 && Number(trimmed) > 0)) {
    return COLORS.winText;
  }
  if (trimmed.startsWith('-') || (trimmed.length > 0 && Number(trimmed) < 0)) {
    return COLORS.lossText;
  }
  return COLORS.textMuted;
}

export function StandingsTable({
  rows,
  title,
  subtitle,
  onSelectTeam,
  favoriteTeamIds,
}: StandingsTableProps) {
  return (
    <Card
      noPadding
      style={{
        borderRadius: RADIUS.tile,
        overflow: 'hidden',
      }}
    >
      {(Boolean(title) || Boolean(subtitle)) && (
        <View
          style={{
            paddingHorizontal: 14,
            paddingVertical: 11,
            borderBottomWidth: 1,
            borderBottomColor: COLORS.border,
          }}
        >
          {Boolean(title) && (
            <Text style={{ fontSize: 14, fontWeight: '700', color: COLORS.text }}>{title}</Text>
          )}
          {Boolean(subtitle) && (
            <Text style={{ fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 }}>
              {subtitle}
            </Text>
          )}
        </View>
      )}

      {/* Table Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingRight: 12,
          paddingVertical: 8,
          backgroundColor: COLORS.surfaceInset,
          borderBottomWidth: 1,
          borderBottomColor: COLORS.border,
        }}
      >
        <View style={{ width: 4, marginRight: 8 }} />
        <Text
          style={{
            width: 24,
            fontSize: 11,
            fontWeight: '700',
            textTransform: 'uppercase',
            color: COLORS.textMuted,
            textAlign: 'center',
          }}
        >
          #
        </Text>
        <Text
          style={{
            flex: 1,
            fontSize: 11,
            fontWeight: '700',
            textTransform: 'uppercase',
            color: COLORS.textMuted,
            marginLeft: 8,
          }}
        >
          Équipe
        </Text>
        <Text
          style={{
            width: 26,
            fontSize: 11,
            fontWeight: '700',
            textTransform: 'uppercase',
            color: COLORS.textMuted,
            textAlign: 'center',
          }}
        >
          J
        </Text>
        <Text
          style={{
            width: 26,
            fontSize: 11,
            fontWeight: '700',
            textTransform: 'uppercase',
            color: COLORS.textMuted,
            textAlign: 'center',
          }}
        >
          G
        </Text>
        <Text
          style={{
            width: 26,
            fontSize: 11,
            fontWeight: '700',
            textTransform: 'uppercase',
            color: COLORS.textMuted,
            textAlign: 'center',
          }}
        >
          N
        </Text>
        <Text
          style={{
            width: 26,
            fontSize: 11,
            fontWeight: '700',
            textTransform: 'uppercase',
            color: COLORS.textMuted,
            textAlign: 'center',
          }}
        >
          P
        </Text>
        <Text
          style={{
            width: 34,
            fontSize: 11,
            fontWeight: '700',
            textTransform: 'uppercase',
            color: COLORS.textMuted,
            textAlign: 'center',
          }}
        >
          Diff
        </Text>
        <Text
          style={{
            width: 30,
            fontSize: 11,
            fontWeight: '800',
            textTransform: 'uppercase',
            color: COLORS.textSecondary,
            textAlign: 'right',
          }}
        >
          Pts
        </Text>
      </View>

      {/* Table Rows */}
      {rows.length === 0 ? (
        <View style={{ paddingHorizontal: 16, paddingVertical: 24, alignItems: 'center' }}>
          <Text style={{ fontSize: 12, color: COLORS.textMuted }}>Classement indisponible</Text>
        </View>
      ) : (
        rows.map((row, index) => {
          const isFavorite = favoriteTeamIds?.has(row.team_id) ?? false;
          const zoneColor = getZoneAccentColor(row);
          const isLast = index === rows.length - 1;

          const rowBg = row.is_french
            ? 'rgba(56, 189, 248, 0.11)'
            : isFavorite
              ? 'rgba(245, 158, 11, 0.10)'
              : 'transparent';

          const rowContent = (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingRight: 12,
                minHeight: 40,
                backgroundColor: rowBg,
                borderBottomWidth: isLast ? 0 : 1,
                borderBottomColor: COLORS.borderSubtle,
              }}
            >
              {/* 4px left vertical zone bar */}
              <View
                style={{
                  width: 4,
                  alignSelf: 'stretch',
                  backgroundColor: zoneColor,
                  marginRight: 8,
                }}
              />

              <Text
                style={[
                  TABULAR_NUMS,
                  {
                    width: 24,
                    fontSize: 12,
                    fontWeight: '700',
                    color: COLORS.textMuted,
                    textAlign: 'center',
                  },
                ]}
              >
                {row.rank}
              </Text>

              <View
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  marginLeft: 8,
                  minWidth: 0,
                  paddingRight: 4,
                  paddingVertical: 8,
                }}
              >
                <TeamBadge
                  name={row.team}
                  shortName={row.short_name}
                  logo={row.logo}
                  size={20}
                  isFrench={row.is_french}
                />
                <Text
                  numberOfLines={1}
                  style={{
                    marginLeft: 8,
                    fontSize: 12.5,
                    flexShrink: 1,
                    fontWeight: isFavorite || row.is_french ? '700' : '500',
                    color: isFavorite || row.is_french ? COLORS.text : COLORS.textSecondary,
                  }}
                >
                  {row.team}
                </Text>
                {isFavorite && (
                  <View style={{ marginLeft: 4 }}>
                    <Star size={11} color={COLORS.warn} fill={COLORS.warn} />
                  </View>
                )}
              </View>

              <Text
                style={[
                  TABULAR_NUMS,
                  {
                    width: 26,
                    fontSize: 12,
                    color: COLORS.textSecondary,
                    textAlign: 'center',
                  },
                ]}
              >
                {row.played}
              </Text>
              <Text
                style={[
                  TABULAR_NUMS,
                  {
                    width: 26,
                    fontSize: 12,
                    color: COLORS.textSecondary,
                    textAlign: 'center',
                  },
                ]}
              >
                {row.won}
              </Text>
              <Text
                style={[
                  TABULAR_NUMS,
                  {
                    width: 26,
                    fontSize: 12,
                    color: COLORS.textMuted,
                    textAlign: 'center',
                  },
                ]}
              >
                {row.drawn}
              </Text>
              <Text
                style={[
                  TABULAR_NUMS,
                  {
                    width: 26,
                    fontSize: 12,
                    color: COLORS.textMuted,
                    textAlign: 'center',
                  },
                ]}
              >
                {row.lost}
              </Text>
              <Text
                style={[
                  TABULAR_NUMS,
                  {
                    width: 34,
                    fontSize: 12,
                    fontWeight: '600',
                    color: getGoalDiffColor(row.gd),
                    textAlign: 'center',
                  },
                ]}
              >
                {row.gd}
              </Text>
              <Text
                style={[
                  TABULAR_NUMS,
                  {
                    width: 30,
                    fontSize: 12.5,
                    fontWeight: '800',
                    color: COLORS.text,
                    textAlign: 'right',
                  },
                ]}
              >
                {row.points}
              </Text>
            </View>
          );

          if (onSelectTeam) {
            return (
              <Pressable
                key={`${row.team_id}-${row.rank}`}
                onPress={() => onSelectTeam(row)}
                style={({ pressed }) =>
                  pressed ? { backgroundColor: COLORS.surfaceHover } : undefined
                }
              >
                {rowContent}
              </Pressable>
            );
          }

          return <View key={`${row.team_id}-${row.rank}`}>{rowContent}</View>;
        })
      )}
    </Card>
  );
}
