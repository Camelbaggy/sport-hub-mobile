import React, { useMemo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Star } from 'lucide-react-native';

import { Card, COLORS, TABULAR_NUMS } from '@/ui';
import { flagCodeToEmoji } from '../api';
import type { StandingRow } from '../types';
import { TeamBadge } from './TeamBadge';

export interface StandingsTableProps {
  rows: StandingRow[];
  title?: string;
  subtitle?: string;
  onSelectTeam?: (row: StandingRow) => void;
  favoriteTeamIds?: Set<string>;
  highlightFrench?: boolean;
}

interface ZoneMeta {
  key: string;
  color: string;
  label: string;
}

function getZoneKey(row: StandingRow): string {
  const raw = (row.zone ?? '').toLowerCase().trim();
  if (raw) return raw;
  if (row.qualifie === true) return 'qualifie';
  return '';
}

function getZoneAccentColor(zone: string): string {
  switch (zone) {
    case 'top8':
    case 'promotion':
    case 'promo':
    case 'qualifie':
      return '#10B981';
    case 'ucl':
      return '#38BDF8';
    case 'uel':
      return '#FB923C';
    case 'uecl':
      return '#34D399';
    case 'playoff':
    case 'barrage':
    case 'meilleur_troisieme':
      return '#F59E0B';
    case 'barrage_promo':
      return '#A78BFA';
    case 'elim':
    case 'eliminated':
    case 'elimine':
    case 'rel':
    case 'relegation':
      return '#EF4444';
    default:
      break;
  }

  if (zone.includes('ucl')) return '#38BDF8';
  if (zone.includes('uecl')) return '#34D399';
  if (zone.includes('uel')) return '#FB923C';
  if (zone.includes('promo')) return '#10B981';
  if (zone.includes('playoff') || zone.includes('barrage')) return '#F59E0B';
  if (zone.includes('elim') || zone.includes('rel')) return '#EF4444';

  return 'transparent';
}

function getZoneLegendLabel(zone: string, rowLabel?: string): string {
  switch (zone) {
    case 'top8':
      return '1-8 : 8es directs';
    case 'playoff':
      return '9-24 : Barrages';
    case 'elim':
    case 'eliminated':
      return '25-36 : Élimination';
    case 'ucl':
      return rowLabel?.trim() || 'Ligue des Champions';
    case 'uel':
      return rowLabel?.trim() || 'Ligue Europa';
    case 'uecl':
      return rowLabel?.trim() || 'Ligue Conférence';
    case 'promotion':
    case 'promo':
      return rowLabel?.trim() || 'Montée';
    case 'barrage_promo':
      return rowLabel?.trim() || 'Barrage montée';
    case 'barrage':
      return rowLabel?.trim() || 'Barrage';
    case 'relegation':
    case 'rel':
      return rowLabel?.trim() || 'Relégation';
    case 'qualifie':
      return rowLabel?.trim() || 'Qualifié';
    case 'meilleur_troisieme':
      return rowLabel?.trim() || 'Meilleur 3e';
    case 'elimine':
      return rowLabel?.trim() || 'Éliminé';
    default:
      return rowLabel?.trim() || zone;
  }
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
  highlightFrench = true,
}: StandingsTableProps) {
  const legendItems = useMemo<ZoneMeta[]>(() => {
    const seen = new Set<string>();
    const items: ZoneMeta[] = [];

    for (const row of rows) {
      const zone = getZoneKey(row);
      if (!zone || seen.has(zone)) continue;
      const color = getZoneAccentColor(zone);
      if (color === 'transparent') continue;
      seen.add(zone);
      items.push({
        key: zone,
        color,
        label: getZoneLegendLabel(zone, row.zone_libelle),
      });
    }

    return items;
  }, [rows]);

  return (
    <View>
      {legendItems.length > 0 && (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 8,
            paddingHorizontal: 2,
          }}
        >
          {legendItems.map((item) => (
            <View
              key={item.key}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: item.color,
                }}
              />
              <Text style={{ fontSize: 11.5, color: '#94A3B8' }}>{item.label}</Text>
            </View>
          ))}
        </View>
      )}

      <Card
        noPadding
        style={{
          backgroundColor: '#151C28',
          borderColor: '#263248',
          borderRadius: 12,
          overflow: 'hidden',
        }}
      >
        {(Boolean(title) || Boolean(subtitle)) && (
          <View
            style={{
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderBottomWidth: 1,
              borderBottomColor: '#263248',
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

        {/* Table Header: 5 clean columns (# | Club | MJ | Diff | Pts) */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingRight: 12,
            paddingVertical: 9,
            backgroundColor: 'rgba(255, 255, 255, 0.03)',
            borderBottomWidth: 1,
            borderBottomColor: '#263248',
          }}
        >
          <View style={{ width: 4, marginRight: 6 }} />
          <Text
            style={{
              width: 30,
              fontSize: 11,
              fontWeight: '700',
              textTransform: 'uppercase',
              color: '#94A3B8',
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
              color: '#94A3B8',
              marginLeft: 6,
            }}
          >
            Club
          </Text>
          <Text
            style={{
              width: 30,
              fontSize: 11,
              fontWeight: '700',
              textTransform: 'uppercase',
              color: '#94A3B8',
              textAlign: 'center',
            }}
          >
            MJ
          </Text>
          <Text
            style={{
              width: 38,
              fontSize: 11,
              fontWeight: '700',
              textTransform: 'uppercase',
              color: '#94A3B8',
              textAlign: 'center',
            }}
          >
            Diff
          </Text>
          <Text
            style={{
              width: 36,
              fontSize: 11,
              fontWeight: '800',
              textTransform: 'uppercase',
              color: '#CBD5E1',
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
            const isFrenchRow = highlightFrench !== false && Boolean(row.is_french);
            const rowFlag =
              highlightFrench !== false
                ? flagCodeToEmoji(row.country) || flagCodeToEmoji(row.flag)
                : '';
            const currentZone = getZoneKey(row);
            const nextRow = index < rows.length - 1 ? rows[index + 1] : null;
            const nextZone = nextRow ? getZoneKey(nextRow) : '';
            const isLast = index === rows.length - 1;
            const isZoneCutoff =
              !isLast &&
              currentZone !== nextZone &&
              (currentZone.length > 0 || nextZone.length > 0);

            const zoneColor = getZoneAccentColor(currentZone);

            const rowBg = isFrenchRow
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
                  borderBottomWidth: isLast ? 0 : isZoneCutoff ? 1.5 : 1,
                  borderStyle: isZoneCutoff ? 'dashed' : 'solid',
                  borderBottomColor: isZoneCutoff
                    ? 'rgba(148, 163, 184, 0.45)'
                    : 'rgba(255, 255, 255, 0.04)',
                }}
              >
                {/* 4px left vertical zone bar */}
                <View
                  style={{
                    width: 4,
                    alignSelf: 'stretch',
                    marginVertical: 3,
                    borderTopRightRadius: 3,
                    borderBottomRightRadius: 3,
                    backgroundColor: zoneColor,
                    marginRight: 6,
                  }}
                />

                <Text
                  style={[
                    TABULAR_NUMS,
                    {
                      width: 30,
                      fontSize: 12.5,
                      fontWeight: '700',
                      color: '#94A3B8',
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
                    marginLeft: 6,
                    minWidth: 0,
                    paddingRight: 6,
                    paddingVertical: 8,
                  }}
                >
                  <TeamBadge
                    name={row.team}
                    shortName={row.short_name}
                    logo={row.logo}
                    size={20}
                    isFrench={isFrenchRow}
                  />
                  <Text
                    numberOfLines={1}
                    style={{
                      marginLeft: 8,
                      fontSize: 13,
                      flexShrink: 1,
                      fontWeight: isFrenchRow || isFavorite ? '700' : '500',
                      color: isFrenchRow || isFavorite ? '#F1F5F9' : '#E2E8F0',
                    }}
                  >
                    {row.team}
                  </Text>
                  {rowFlag ? (
                    <Text style={{ marginLeft: 5, fontSize: 12 }}>{rowFlag}</Text>
                  ) : null}
                  {isFrenchRow && (
                    <View
                      style={{
                        marginLeft: 5,
                        paddingHorizontal: 5,
                        paddingVertical: 1,
                        borderRadius: 4,
                        backgroundColor: 'rgba(96, 165, 250, 0.18)',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 9.5,
                          fontWeight: '800',
                          color: '#60A5FA',
                          letterSpacing: 0.3,
                        }}
                      >
                        FRA
                      </Text>
                    </View>
                  )}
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
                      width: 30,
                      fontSize: 12.5,
                      color: '#CBD5E1',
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
                      width: 38,
                      fontSize: 12.5,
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
                      width: 36,
                      fontSize: 13,
                      fontWeight: '800',
                      color: '#F1F5F9',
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
                <TouchableOpacity
                  key={`${row.team_id}-${row.rank}`}
                  onPress={() => onSelectTeam(row)}
                  activeOpacity={0.78}
                >
                  {rowContent}
                </TouchableOpacity>
              );
            }

            return <View key={`${row.team_id}-${row.rank}`}>{rowContent}</View>;
          })
        )}
      </Card>
    </View>
  );
}
