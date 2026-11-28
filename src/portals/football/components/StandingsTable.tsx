import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Star } from 'lucide-react-native';

import { Card } from '@/ui';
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

  if (zone === 'top8' || zone === 'ucl' || zone.includes('ucl')) {
    return '#10B981';
  }
  if (
    zone === 'playoff' ||
    zone === 'uel' ||
    zone === 'barrage' ||
    zone.includes('playoff') ||
    zone.includes('barrage') ||
    zone.includes('uel')
  ) {
    return '#38BDF8';
  }
  if (zone === 'uecl' || zone.includes('uecl')) {
    return '#F59E0B';
  }
  if (zone === 'rel' || zone === 'relegation' || zone.includes('rel')) {
    return '#F43F5E';
  }
  if (row.qualifie === true) {
    return '#10B981';
  }

  return 'transparent';
}

function getGoalDiffColorClass(gd: string): string {
  const trimmed = gd.trim();
  if (trimmed.startsWith('+') || (trimmed.length > 0 && Number(trimmed) > 0)) {
    return 'text-emerald-400';
  }
  if (trimmed.startsWith('-') || (trimmed.length > 0 && Number(trimmed) < 0)) {
    return 'text-rose-400';
  }
  return 'text-slate-400';
}

export function StandingsTable({
  rows,
  title,
  subtitle,
  onSelectTeam,
  favoriteTeamIds,
}: StandingsTableProps) {
  return (
    <Card className="p-0 overflow-hidden">
      {(Boolean(title) || Boolean(subtitle)) && (
        <View className="px-4 py-3 border-b border-slate-800">
          {Boolean(title) && (
            <Text className="text-sm font-bold text-slate-100">{title}</Text>
          )}
          {Boolean(subtitle) && (
            <Text className="text-xs text-slate-400 mt-0.5">{subtitle}</Text>
          )}
        </View>
      )}

      {/* Table Header */}
      <View className="flex-row items-center px-3 py-2 bg-slate-950/60 border-b border-slate-800">
        <View className="w-1 mr-2" />
        <Text className="w-6 text-[11px] font-semibold text-slate-400 text-center">#</Text>
        <Text className="flex-1 text-[11px] font-semibold text-slate-400 ml-2">Équipe</Text>
        <Text className="w-7 text-[11px] font-semibold text-slate-400 text-center">J</Text>
        <Text className="w-7 text-[11px] font-semibold text-slate-400 text-center">V</Text>
        <Text className="w-7 text-[11px] font-semibold text-slate-400 text-center">N</Text>
        <Text className="w-7 text-[11px] font-semibold text-slate-400 text-center">D</Text>
        <Text className="w-9 text-[11px] font-semibold text-slate-400 text-center">Diff</Text>
        <Text className="w-8 text-[11px] font-bold text-slate-200 text-right">Pts</Text>
      </View>

      {/* Table Rows */}
      {rows.length === 0 ? (
        <View className="px-4 py-6 items-center justify-center">
          <Text className="text-xs text-slate-400">Classement indisponible</Text>
        </View>
      ) : (
        rows.map((row, index) => {
          const isFavorite = favoriteTeamIds?.has(row.team_id) ?? false;
          const zoneColor = getZoneAccentColor(row);
          const isLast = index === rows.length - 1;

          const rowHighlightClass = isFavorite
            ? 'bg-amber-500/10'
            : row.is_french
              ? 'bg-emerald-500/10'
              : '';

          const rowContent = (
            <View
              className={`flex-row items-center px-3 py-2.5 ${rowHighlightClass} ${
                !isLast ? 'border-b border-slate-800/60' : ''
              }`}
            >
              <View
                style={{ backgroundColor: zoneColor }}
                className="w-1 h-5 rounded-full mr-2"
              />

              <Text
                style={{ fontVariant: ['tabular-nums'] }}
                className="w-6 text-xs font-semibold text-slate-400 text-center"
              >
                {row.rank}
              </Text>

              <View className="flex-1 flex-row items-center ml-2 min-w-0 pr-1">
                <TeamBadge
                  name={row.team}
                  shortName={row.short_name}
                  logo={row.logo}
                  size={20}
                  isFrench={row.is_french}
                />
                <Text
                  numberOfLines={1}
                  className={`ml-2 text-xs flex-shrink ${
                    isFavorite || row.is_french
                      ? 'font-bold text-slate-50'
                      : 'font-medium text-slate-200'
                  }`}
                >
                  {row.team}
                </Text>
                {isFavorite && (
                  <View className="ml-1">
                    <Star size={11} color="#F59E0B" fill="#F59E0B" />
                  </View>
                )}
              </View>

              <Text
                style={{ fontVariant: ['tabular-nums'] }}
                className="w-7 text-xs text-slate-300 text-center"
              >
                {row.played}
              </Text>
              <Text
                style={{ fontVariant: ['tabular-nums'] }}
                className="w-7 text-xs text-slate-300 text-center"
              >
                {row.won}
              </Text>
              <Text
                style={{ fontVariant: ['tabular-nums'] }}
                className="w-7 text-xs text-slate-400 text-center"
              >
                {row.drawn}
              </Text>
              <Text
                style={{ fontVariant: ['tabular-nums'] }}
                className="w-7 text-xs text-slate-400 text-center"
              >
                {row.lost}
              </Text>
              <Text
                style={{ fontVariant: ['tabular-nums'] }}
                className={`w-9 text-xs font-medium text-center ${getGoalDiffColorClass(row.gd)}`}
              >
                {row.gd}
              </Text>
              <Text
                style={{ fontVariant: ['tabular-nums'] }}
                className="w-8 text-xs font-bold text-slate-50 text-right"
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
                style={({ pressed }) => (pressed ? { opacity: 0.75 } : undefined)}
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
