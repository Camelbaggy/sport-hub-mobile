import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronDown, ChevronUp } from 'lucide-react-native';

import {
  LEAGUE_CATALOG,
  buildMatchDeepLink,
  fetchEuropeClubsIndex,
  fetchEuropeProgramme,
  fetchInternationalClassements,
  fetchInternationalDay,
  fetchInternationalEditionIndex,
  fetchInternationalProgramme,
  fetchInternationalesIndex,
  fetchLeagueDay,
  fetchLeagueDayIndex,
  fetchLeagueProgramme,
  fetchLeagueSeasons,
  fetchSoiree,
  fetchSoireesIndex,
  flagCodeToEmoji,
  getLeagueMeta,
} from '@/portals/football/api';
import { resolveMatchColors } from '@/portals/football/colors';
import {
  FollowEntityButton,
  MatchCard,
  StandingsTable,
  TeamBadge,
} from '@/portals/football/components';
import type {
  CompetitionBlock,
  EuropeClubIndexItem,
  EuropeCompKey,
  FootballMatch,
  FrenchClubFocus,
  InternationalCompetition,
  InternationalEdition,
  MatchGoal,
  MatchTeam,
  StandingRow,
  UpcomingMatchItem,
} from '@/portals/football/types';
import { useFavorites, usePreferences } from '@/store';
import {
  Badge,
  Card,
  COLORS,
  EmptyState,
  RADIUS,
  ScorePill,
  ScreenHeader,
  SectionHeader,
  SpoilerText,
  TabsBar,
  TABULAR_NUMS,
  type TabBarItem,
} from '@/ui';

type MainSpace = 'europe' | 'leagues' | 'international';

const EUROPE_COMP_LABELS: Record<EuropeCompKey, { short: string; full: string }> = {
  ucl: { short: 'LDC', full: 'Ligue des Champions' },
  uel: { short: 'UEL', full: 'Ligue Europa' },
  uecl: { short: 'UECL', full: 'Ligue Conférence' },
};

const COMPETITION_ACCENTS: Record<string, string> = {
  ucl: '#38BDF8',
  uel: '#FB923C',
  uecl: '#34D399',
  fl1: '#FACC15',
  l1: '#FACC15',
  fl2: '#FB7185',
  l2: '#FB7185',
  pl: '#C084FC',
  epl: '#C084FC',
  liga: '#F87171',
  laliga: '#F87171',
  sa: '#22D3EE',
  seriea: '#22D3EE',
  bl: '#A3E635',
  bundesliga: '#A3E635',
  por: '#4ADE80',
  ned: '#FB923C',
  bel: '#FDE047',
  tur: '#F87171',
  aut: '#FCA5A5',
  gre: '#60A5FA',
  nor: '#93C5FD',
  cdm: '#F472B6',
  euro: '#818CF8',
  ldn: '#2DD4BF',
  cdmc: '#E0A96D',
  ci: '#C4B5FD',
};

const LEAGUE_TAB_SHORT: Record<string, string> = {
  fl1: 'Ligue 1',
  fl2: 'Ligue 2',
  pl: 'Premier L.',
  liga: 'Liga',
  sa: 'Serie A',
  bl: 'Bundesliga',
  por: 'Portugal',
  ned: 'Pays-Bas',
  bel: 'Belgique',
  tur: 'Turquie',
  gre: 'Grèce',
  aut: 'Autriche',
  nor: 'Norvège',
};

const DEFAULT_INTL_TABS: Array<{ code: string; label: string; accent: string }> = [
  { code: 'cdm', label: 'Coupe du monde', accent: '#F472B6' },
  { code: 'euro', label: 'Euro', accent: '#818CF8' },
  { code: 'ldn', label: 'Ligue des nations', accent: '#2DD4BF' },
];

const DEFAULT_CLUB_CUP_INTL_TABS: Array<{ code: string; label: string; accent: string }> = [
  { code: 'cdmc', label: 'CdM clubs', accent: '#E0A96D' },
  { code: 'ci', label: 'Intercont.', accent: '#C4B5FD' },
];

const CLUB_CUP_TAB_LABELS: Record<string, string> = {
  cdmc: 'CdM clubs',
  cdm_clubs: 'CdM clubs',
  ci: 'Intercont.',
  intercontinentale: 'Intercont.',
};

const CLUB_CUP_INTL_CODES = new Set(['cdmc', 'cdm_clubs', 'ci', 'intercontinentale']);

function isClubCupIntlCode(code: string): boolean {
  return CLUB_CUP_INTL_CODES.has(code.trim().toLowerCase());
}

function isClubInternationalComp(compCode: string, comp?: InternationalCompetition): boolean {
  if (comp?.famille?.trim().toLowerCase() === 'clubs') {
    return true;
  }
  if (isClubCupIntlCode(compCode)) {
    return true;
  }
  const nom = (comp?.nom ?? '').toLowerCase();
  return nom.includes('clubs') || nom.includes('intercontinentale');
}

function getCompetitionAccent(code?: string): string {
  if (!code) return COLORS.primary;
  const norm = code.toLowerCase().trim();
  if (COMPETITION_ACCENTS[norm]) return COMPETITION_ACCENTS[norm];
  if (norm.includes('ucl') || norm.includes('ldc')) return '#38BDF8';
  if (norm.includes('uecl')) return '#34D399';
  if (norm.includes('uel')) return '#FB923C';
  if (norm.includes('cdmc') || norm.includes('club')) return '#E0A96D';
  if (norm.includes('intercont') || norm === 'ci') return '#C4B5FD';
  if (norm.includes('cdm') || norm.includes('world')) return '#F472B6';
  if (norm.includes('euro')) return '#818CF8';
  if (norm.includes('ldn') || norm.includes('nations')) return '#2DD4BF';
  return COLORS.primary;
}

const LEAGUE_OPTIONS = LEAGUE_CATALOG.filter(
  (item) => item.tier === 'major' || item.tier === 'secondary',
);

const MONTHS_FR = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

function isEuropeCompKey(value: string): value is EuropeCompKey {
  return value === 'ucl' || value === 'uel' || value === 'uecl';
}

function formatShortDate(dateStr: string): string {
  const parts = dateStr.trim().split('-');
  if (parts.length !== 3) return dateStr;
  const day = Number.parseInt(parts[2], 10);
  const monthIndex = Number.parseInt(parts[1], 10) - 1;
  if (Number.isNaN(day) || monthIndex < 0 || monthIndex >= MONTHS_FR.length) {
    return dateStr;
  }
  return `${day} ${MONTHS_FR[monthIndex]}`;
}

function formatKickoff(
  debut?: string,
  fallbackDate?: string,
): { dateLabel: string; timeLabel: string } {
  const raw = debut?.trim();
  if (raw) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      const day = parsed.getDate();
      const month = MONTHS_FR[parsed.getMonth()] ?? '';
      const hours = String(parsed.getHours()).padStart(2, '0');
      const mins = String(parsed.getMinutes()).padStart(2, '0');
      return {
        dateLabel: `${day} ${month}`.trim(),
        timeLabel: `${hours}:${mins}`,
      };
    }
  }
  return {
    dateLabel: fallbackDate ? formatShortDate(fallbackDate) : 'À venir',
    timeLabel: '',
  };
}

function getZonePillInfo(
  zone: string | null | undefined,
): { label: string; bg: string; border: string; text: string } | null {
  if (!zone) return null;
  const norm = zone.toLowerCase().trim();
  if (norm === 'top8' || norm.includes('ucl')) {
    return {
      label: 'Top 8',
      bg: COLORS.winSoft,
      border: 'rgba(16, 185, 129, 0.38)',
      text: COLORS.winText,
    };
  }
  if (norm === 'playoff' || norm.includes('barrage') || norm.includes('uel')) {
    return {
      label: 'Barrages',
      bg: COLORS.warnSoft,
      border: 'rgba(245, 158, 11, 0.38)',
      text: COLORS.warnText,
    };
  }
  if (norm === 'elim' || norm.includes('rel')) {
    return {
      label: 'Zone élim.',
      bg: COLORS.lossSoft,
      border: 'rgba(239, 68, 68, 0.38)',
      text: COLORS.lossText,
    };
  }
  return {
    label: zone,
    bg: COLORS.surfaceElevated,
    border: COLORS.border,
    text: COLORS.textSecondary,
  };
}

function formatRankOrdinal(rank: number): string {
  return rank === 1 ? '1er' : `${rank}e`;
}

function formatFocusGoalChip(goal: MatchGoal): string {
  const rawMin = goal.minute?.trim() || (goal.base_minute ? `${goal.base_minute}'` : '');
  const minLabel = rawMin ? (rawMin.endsWith("'") ? rawMin : `${rawMin}'`) : '';
  const kind = (goal.kind ?? '').toLowerCase().trim();
  const kindSuffix = kind === 'pen' ? ' p.' : kind === 'csc' ? ' csc' : '';
  const detail = [minLabel, kindSuffix.trim()].filter(Boolean).join(' ');
  return detail ? `⚽ ${goal.scorer} (${detail})` : `⚽ ${goal.scorer}`;
}

interface DropdownOption {
  key: string;
  title: string;
  subtitle?: string;
  countLabel: string;
}

interface RoundDropdownProps {
  selected: DropdownOption;
  options: DropdownOption[];
  accentColor: string;
  isOpen: boolean;
  onToggle: () => void;
  onSelect: (key: string) => void;
  rightSlot?: React.ReactNode;
}

function RoundDropdownSelector({
  selected,
  options,
  accentColor,
  isOpen,
  onToggle,
  onSelect,
  rightSlot,
}: RoundDropdownProps) {
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TouchableOpacity
          onPress={onToggle}
          activeOpacity={0.78}
          accessibilityRole="button"
          accessibilityLabel="Sélectionner une journée ou un tour"
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: isOpen ? '#1C2536' : '#151C28',
            borderWidth: 1,
            borderColor: '#263248',
            borderLeftWidth: 4,
            borderLeftColor: accentColor,
            borderRadius: 12,
            paddingVertical: 10,
            paddingHorizontal: 13,
            minHeight: 52,
          }}
        >
          <View style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
            <Text
              numberOfLines={1}
              style={[
                TABULAR_NUMS,
                { fontSize: 15, fontWeight: '800', color: '#F1F5F9' },
              ]}
            >
              {selected.title}
            </Text>
            <Text
              numberOfLines={1}
              style={[
                TABULAR_NUMS,
                { fontSize: 12, color: '#94A3B8', marginTop: 1 },
              ]}
            >
              {selected.subtitle
                ? `${selected.subtitle} · ${selected.countLabel}`
                : selected.countLabel}
            </Text>
          </View>
          {isOpen ? (
            <ChevronUp size={18} color="#94A3B8" />
          ) : (
            <ChevronDown size={18} color="#94A3B8" />
          )}
        </TouchableOpacity>
        {rightSlot}
      </View>

      {isOpen && options.length > 0 && (
        <View
          style={{
            marginTop: 6,
            backgroundColor: '#151C28',
            borderWidth: 1,
            borderColor: '#263248',
            borderRadius: 12,
            overflow: 'hidden',
          }}
        >
          {options.map((opt, idx) => {
            const isActive = opt.key === selected.key;
            return (
              <TouchableOpacity
                key={opt.key}
                onPress={() => onSelect(opt.key)}
                activeOpacity={0.78}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 11,
                  paddingHorizontal: 14,
                  backgroundColor: isActive ? `${accentColor}22` : 'transparent',
                  borderBottomWidth: idx < options.length - 1 ? 1 : 0,
                  borderBottomColor: '#263248',
                }}
              >
                <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                  <Text
                    numberOfLines={1}
                    style={[
                      TABULAR_NUMS,
                      {
                        fontSize: 13.5,
                        fontWeight: isActive ? '700' : '600',
                        color: isActive ? accentColor : '#F1F5F9',
                      },
                    ]}
                  >
                    {opt.title}
                  </Text>
                  {Boolean(opt.subtitle) && (
                    <Text
                      numberOfLines={1}
                      style={{ fontSize: 11.5, color: '#94A3B8', marginTop: 1 }}
                    >
                      {opt.subtitle}
                    </Text>
                  )}
                </View>
                <Text
                  style={[
                    TABULAR_NUMS,
                    {
                      fontSize: 12,
                      fontWeight: '600',
                      color: isActive ? accentColor : '#94A3B8',
                    },
                  ]}
                >
                  {opt.countLabel}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

interface UpcomingMatchesGroupCardProps {
  items: UpcomingMatchItem[];
  accentColor: string;
  highlightFrench?: boolean;
}

function UpcomingMatchesGroupCard({
  items,
  accentColor,
  highlightFrench = true,
}: UpcomingMatchesGroupCardProps) {
  const [expanded, setExpanded] = useState(false);
  const INITIAL_LIMIT = 6;
  const visibleItems = expanded ? items : items.slice(0, INITIAL_LIMIT);
  const remaining = items.length - INITIAL_LIMIT;

  return (
    <Card
      noPadding
      style={{
        backgroundColor: '#151C28',
        borderWidth: 1,
        borderColor: '#263248',
        borderLeftWidth: 4,
        borderLeftColor: accentColor,
        borderRadius: 14,
        overflow: 'hidden',
      }}
    >
      {visibleItems.map((item, idx) => {
        const { dateLabel, timeLabel } = formatKickoff(item.debut, item.date);
        const roundLabel =
          item.tour_court?.trim() ||
          item.tour?.trim() ||
          item.stage?.trim() ||
          item.phase?.trim() ||
          (item.journee ? `J${item.journee}` : '');

        const homeName = item.home_team?.name || item.a_determiner?.[0] || 'À déterminer';
        const awayName = item.away_team?.name || item.a_determiner?.[1] || 'À déterminer';
        const homeShort = item.home_team?.short || 'TBD';
        const awayShort = item.away_team?.short || 'TBD';
        const homeIsFr = highlightFrench && Boolean(item.home_team?.is_french);
        const awayIsFr = highlightFrench && Boolean(item.away_team?.is_french);
        const homeFlag = highlightFrench
          ? flagCodeToEmoji(item.home_team?.country) || flagCodeToEmoji(item.home_team?.flag)
          : '';
        const awayFlag = highlightFrench
          ? flagCodeToEmoji(item.away_team?.country) || flagCodeToEmoji(item.away_team?.flag)
          : '';

        const centerPill = timeLabel || dateLabel;
        const metaLine = [timeLabel ? dateLabel : '', roundLabel].filter(Boolean).join(' · ');

        return (
          <View
            key={item.id || `${idx}-${homeName}-${awayName}`}
            style={{
              paddingVertical: 10,
              paddingHorizontal: 12,
              borderTopWidth: idx === 0 ? 0 : 1,
              borderTopColor: '#263248',
            }}
          >
            {/* 3-column .acc-m row */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              {/* Home team (right-aligned, logo left + name + flag right) */}
              <View
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: 5,
                  minWidth: 0,
                }}
              >
                <TeamBadge
                  name={homeName}
                  shortName={homeShort}
                  logo={item.home_team?.logo}
                  color={item.home_team?.shirt_color || '#202B3D'}
                  size={18}
                  isFrench={homeIsFr}
                />
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 13,
                    flexShrink: 1,
                    textAlign: 'right',
                    fontWeight: homeIsFr ? '700' : item.home_team ? '600' : '400',
                    fontStyle: item.home_team ? 'normal' : 'italic',
                    color: homeIsFr
                      ? '#60A5FA'
                      : item.home_team
                        ? '#F1F5F9'
                        : '#94A3B8',
                  }}
                >
                  {homeName}
                </Text>
                {homeFlag ? <Text style={{ fontSize: 12 }}>{homeFlag}</Text> : null}
              </View>

              {/* Center kickoff/date pill */}
              <View
                style={{
                  backgroundColor: '#202B3D',
                  borderRadius: 8,
                  paddingHorizontal: 9,
                  paddingVertical: 3,
                  minWidth: 52,
                  alignItems: 'center',
                }}
              >
                <Text
                  style={[
                    TABULAR_NUMS,
                    {
                      fontSize: 12,
                      fontWeight: '700',
                      color: '#F1F5F9',
                    },
                  ]}
                >
                  {centerPill}
                </Text>
              </View>

              {/* Away team (left-aligned, logo left + name + flag right) */}
              <View
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'flex-start',
                  gap: 5,
                  minWidth: 0,
                }}
              >
                <TeamBadge
                  name={awayName}
                  shortName={awayShort}
                  logo={item.away_team?.logo}
                  color={item.away_team?.shirt_color || '#202B3D'}
                  size={18}
                  isFrench={awayIsFr}
                />
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 13,
                    flexShrink: 1,
                    textAlign: 'left',
                    fontWeight: awayIsFr ? '700' : item.away_team ? '600' : '400',
                    fontStyle: item.away_team ? 'normal' : 'italic',
                    color: awayIsFr
                      ? '#60A5FA'
                      : item.away_team
                        ? '#F1F5F9'
                        : '#94A3B8',
                  }}
                >
                  {awayName}
                </Text>
                {awayFlag ? <Text style={{ fontSize: 12 }}>{awayFlag}</Text> : null}
              </View>
            </View>

            {Boolean(metaLine) && (
              <Text
                numberOfLines={1}
                style={[
                  TABULAR_NUMS,
                  {
                    fontSize: 10.5,
                    fontWeight: '600',
                    color: '#94A3B8',
                    textAlign: 'center',
                    marginTop: 4,
                  },
                ]}
              >
                {metaLine}
              </Text>
            )}
          </View>
        );
      })}

      {remaining > 0 && (
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => setExpanded((prev) => !prev)}
          style={{
            minHeight: 42,
            borderTopWidth: 1,
            borderTopColor: '#263248',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: 13, fontWeight: '700', color: accentColor }}>
            {expanded
              ? 'Réduire'
              : `Voir ${remaining} autre${remaining > 1 ? 's' : ''} match${remaining > 1 ? 's' : ''}`}
          </Text>
        </TouchableOpacity>
      )}
    </Card>
  );
}

interface FrenchClubFocusCardProps {
  focus: FrenchClubFocus;
  comp: EuropeCompKey;
  homeColor: string;
  awayColor: string;
  spoilerHidden: boolean;
  onPress: () => void;
}

function FrenchClubFocusCard({
  focus,
  comp,
  homeColor,
  awayColor,
  spoilerHidden,
  onPress,
}: FrenchClubFocusCardProps) {
  const zoneInfo = getZonePillInfo(focus.club_zone);
  const compColor = getCompetitionAccent(comp);
  const scoreDisplay =
    focus.home_team.score !== null && focus.away_team.score !== null
      ? `${focus.home_team.score} - ${focus.away_team.score}`
      : focus.status || 'À venir';

  const zonePillText =
    focus.club_rank !== null && zoneInfo
      ? `${formatRankOrdinal(focus.club_rank)} · ${zoneInfo.label}`
      : focus.club_rank !== null
        ? `#${focus.club_rank}`
        : zoneInfo
          ? zoneInfo.label
          : null;

  const visibleGoals = !spoilerHidden && Array.isArray(focus.goals) ? focus.goals : [];
  const homeFlag =
    flagCodeToEmoji(focus.home_team.country) || flagCodeToEmoji(focus.home_team.flag);
  const awayFlag =
    flagCodeToEmoji(focus.away_team.country) || flagCodeToEmoji(focus.away_team.flag);

  return (
    <Card
      highlightFrench
      accentColor={COLORS.french}
      compact
      onPress={onPress}
      style={{
        borderRadius: RADIUS.tile,
        paddingVertical: 12,
        paddingHorizontal: 13,
      }}
    >
      {/* Header: club name in #60A5FA bold on left + zone pill on right */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginBottom: 10,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 7, minWidth: 0 }}>
          <Badge label={EUROPE_COMP_LABELS[comp].short} color={compColor} />
          <Text
            numberOfLines={1}
            style={{ fontSize: 14.5, fontWeight: '800', color: '#60A5FA', flexShrink: 1 }}
          >
            {focus.club_name}
          </Text>
        </View>

        {zonePillText && (
          <View
            style={{
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: RADIUS.pill,
              backgroundColor: zoneInfo ? zoneInfo.bg : COLORS.surfaceElevated,
              borderWidth: 1,
              borderColor: zoneInfo ? zoneInfo.border : COLORS.border,
            }}
          >
            <Text
              style={[
                TABULAR_NUMS,
                {
                  fontSize: 10.5,
                  fontWeight: '700',
                  color: zoneInfo ? zoneInfo.text : COLORS.textSecondary,
                },
              ]}
            >
              {zonePillText}
            </Text>
          </View>
        )}
      </View>

      {/* Inset #0E1420 Scoreline Box with centered full team names + badges left & flags right */}
      <View
        style={{
          backgroundColor: '#0E1420',
          borderWidth: 1,
          borderColor: COLORS.border,
          borderRadius: 10,
          paddingVertical: 10,
          paddingHorizontal: 12,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 6,
              minWidth: 0,
            }}
          >
            <TeamBadge
              name={focus.home_team.name}
              shortName={focus.home_team.short}
              logo={focus.home_team.logo}
              color={homeColor}
              size={22}
              isFrench={focus.home_team.is_french}
            />
            <Text
              numberOfLines={2}
              style={{
                fontSize: 12.5,
                fontWeight: '700',
                color: COLORS.text,
                flexShrink: 1,
                textAlign: 'right',
              }}
            >
              {focus.home_team.name}
            </Text>
            {homeFlag ? <Text style={{ fontSize: 12 }}>{homeFlag}</Text> : null}
          </View>

          <View style={{ paddingHorizontal: 8 }}>
            <ScorePill value={scoreDisplay} spoilerHidden={spoilerHidden} minWidth={52} />
          </View>

          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'flex-start',
              gap: 6,
              minWidth: 0,
            }}
          >
            <TeamBadge
              name={focus.away_team.name}
              shortName={focus.away_team.short}
              logo={focus.away_team.logo}
              color={awayColor}
              size={22}
              isFrench={focus.away_team.is_french}
            />
            <Text
              numberOfLines={2}
              style={{
                fontSize: 12.5,
                fontWeight: '700',
                color: COLORS.text,
                flexShrink: 1,
                textAlign: 'left',
              }}
            >
              {focus.away_team.name}
            </Text>
            {awayFlag ? <Text style={{ fontSize: 12 }}>{awayFlag}</Text> : null}
          </View>
        </View>
      </View>

      {/* Thin 3px duo team-color bar (50% home / 50% away) */}
      <View
        style={{
          flexDirection: 'row',
          height: 3,
          borderRadius: 2,
          overflow: 'hidden',
          marginTop: 6,
        }}
      >
        <View style={{ flex: 1, backgroundColor: homeColor }} />
        <View style={{ flex: 1, backgroundColor: awayColor }} />
      </View>

      {/* Goal chips row */}
      {visibleGoals.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {visibleGoals.map((goal, idx) => (
            <View
              key={`${goal.scorer}-${goal.minute}-${idx}`}
              style={{
                backgroundColor: '#202B3D',
                borderRadius: RADIUS.pill,
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderWidth: 1,
                borderColor: 'rgba(148, 163, 184, 0.16)',
              }}
            >
              <Text style={[TABULAR_NUMS, { fontSize: 11, fontWeight: '600', color: '#E2E8F0' }]}>
                {formatFocusGoalChip(goal)}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Clean AI Summary Box */}
      {Boolean(focus.ai_summary?.trim()) && (
        <View
          style={{
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            borderWidth: 1,
            borderColor: 'rgba(56, 189, 248, 0.16)',
            borderRadius: RADIUS.sm,
            paddingHorizontal: 10,
            paddingVertical: 8,
            marginTop: 8,
          }}
        >
          <SpoilerText
            value={focus.ai_summary.trim()}
            hidden={spoilerHidden}
            placeholder="Résumé masqué — toucher pour révéler"
            style={{ fontSize: 12, lineHeight: 17.5, color: '#DBEAFE' }}
          />
        </View>
      )}

      {/* Footer row */}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'flex-end',
          alignItems: 'center',
          marginTop: 8,
        }}
      >
        <Text style={{ fontSize: 11.5, fontWeight: '600', color: '#94A3B8' }}>
          Fiche complète →
        </Text>
      </View>
    </Card>
  );
}

interface IntlCompEntry {
  compCode: string;
  comp: InternationalCompetition;
  editions: InternationalEdition[];
}

export default function FootballHubScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    tab?: string;
    league?: string;
    competition?: string;
    date?: string;
  }>();

  const { isSpoilerHidden } = usePreferences();
  const { getFavoritesBySport } = useFavorites();

  const spoilerHidden = isSpoilerHidden('football');
  const footballFavorites = getFavoritesBySport('football');

  const favoriteTeamIds = useMemo(() => {
    const ids = new Set<string>();
    for (const fav of footballFavorites) {
      if (fav.entityType === 'club' || fav.entityType === 'selection') {
        ids.add(fav.entityId);
      }
    }
    return ids;
  }, [footballFavorites]);

  // --- Navigation / Selection State ---
  const [activeSpace, setActiveSpace] = useState<MainSpace>('europe');

  // Coupes state (UEFA club cups + international club cups like CdM clubs / Intercont.)
  const [selectedEuropeComp, setSelectedEuropeComp] = useState<string>('ucl');
  const [selectedEuropeDate, setSelectedEuropeDate] = useState<string | null>(null);
  const [europeDateDropdownOpen, setEuropeDateDropdownOpen] = useState(false);

  // Leagues state
  const [selectedLeague, setSelectedLeague] = useState<string>('fl1');
  const [selectedLeagueDate, setSelectedLeagueDate] = useState<string | null>(null);
  const [leagueDateDropdownOpen, setLeagueDateDropdownOpen] = useState(false);

  // Internationales / Sélections state
  const [selectedIntlComp, setSelectedIntlComp] = useState<string>('cdm');
  const [selectedIntlEdition, setSelectedIntlEdition] = useState<number | null>(null);
  const [selectedIntlDate, setSelectedIntlDate] = useState<string | null>(null);
  const [intlDateDropdownOpen, setIntlDateDropdownOpen] = useState(false);

  const isSelectedUefaComp = isEuropeCompKey(selectedEuropeComp);
  const isEuropeIntlClubCup = activeSpace === 'europe' && !isSelectedUefaComp;
  const isShowingIntlData = activeSpace === 'international' || isEuropeIntlClubCup;

  // Sync URL search params (deep links from Home / Universal Search)
  useEffect(() => {
    const rawLeague = typeof params.league === 'string' ? params.league.trim().toLowerCase() : '';
    const rawComp =
      typeof params.competition === 'string' ? params.competition.trim().toLowerCase() : '';
    const rawTab = typeof params.tab === 'string' ? params.tab.trim().toLowerCase() : '';
    const rawDate = typeof params.date === 'string' ? params.date.trim() : '';

    if (rawLeague) {
      const canonical = getLeagueMeta(rawLeague)?.code ?? rawLeague;
      if (isEuropeCompKey(canonical)) {
        setActiveSpace('europe');
        setSelectedEuropeComp(canonical);
        setSelectedEuropeDate(rawDate || null);
      } else if (isClubCupIntlCode(canonical)) {
        setActiveSpace('europe');
        setSelectedEuropeComp(canonical);
        setSelectedIntlEdition(null);
        setSelectedIntlDate(rawDate || null);
      } else {
        setActiveSpace('leagues');
        setSelectedLeague(canonical);
        setSelectedLeagueDate(rawDate || null);
      }
      return;
    }

    if (rawComp) {
      if (isEuropeCompKey(rawComp)) {
        setActiveSpace('europe');
        setSelectedEuropeComp(rawComp);
        setSelectedEuropeDate(rawDate || null);
      } else if (isClubCupIntlCode(rawComp)) {
        setActiveSpace('europe');
        setSelectedEuropeComp(rawComp);
        setSelectedIntlEdition(null);
        setSelectedIntlDate(rawDate || null);
      } else {
        setActiveSpace('international');
        setSelectedIntlComp(rawComp);
        setSelectedIntlEdition(null);
        setSelectedIntlDate(rawDate || null);
      }
      return;
    }

    if (rawTab === 'europe' || rawTab === 'leagues' || rawTab === 'international') {
      setActiveSpace(rawTab);
      if (rawDate) {
        if (rawTab === 'europe') setSelectedEuropeDate(rawDate);
        if (rawTab === 'leagues') setSelectedLeagueDate(rawDate);
        if (rawTab === 'international') setSelectedIntlDate(rawDate);
      }
    }
  }, [params.tab, params.league, params.competition, params.date]);

  // ===========================================================================
  // Space 1: Coupes d'Europe Queries
  // ===========================================================================

  const activeUefaComp: EuropeCompKey = isEuropeCompKey(selectedEuropeComp)
    ? selectedEuropeComp
    : 'ucl';

  const soireesIndexQuery = useQuery({
    queryKey: ['football', 'europe', 'soirees-index'],
    queryFn: fetchSoireesIndex,
    enabled: activeSpace === 'europe' && isSelectedUefaComp,
  });

  const europeClubsIndexQuery = useQuery({
    queryKey: ['football', 'europe', 'clubs-index'],
    queryFn: fetchEuropeClubsIndex,
  });

  const clubsById = useMemo(() => {
    const map = new Map<string, EuropeClubIndexItem>();
    for (const club of europeClubsIndexQuery.data?.clubs ?? []) {
      map.set(club.id, club);
    }
    return map;
  }, [europeClubsIndexQuery.data]);

  const sortedSoirees = useMemo(() => {
    const list = [...(soireesIndexQuery.data ?? [])];
    list.sort((a, b) => b.date.localeCompare(a.date));
    return list;
  }, [soireesIndexQuery.data]);

  const compSoirees = useMemo(() => {
    const filtered = sortedSoirees.filter(
      (entry) => (entry.competitions?.[activeUefaComp]?.matchs ?? 0) > 0,
    );
    return (filtered.length > 0 ? filtered : sortedSoirees).slice(0, 12);
  }, [sortedSoirees, activeUefaComp]);

  const effectiveEuropeDate = useMemo(() => {
    if (selectedEuropeDate) {
      return selectedEuropeDate;
    }
    return compSoirees[0]?.date ?? sortedSoirees[0]?.date ?? null;
  }, [selectedEuropeDate, compSoirees, sortedSoirees]);

  const soireeQuery = useQuery({
    queryKey: ['football', 'europe', 'soiree', effectiveEuropeDate],
    queryFn: () => fetchSoiree(effectiveEuropeDate!),
    enabled: activeSpace === 'europe' && isSelectedUefaComp && Boolean(effectiveEuropeDate),
  });

  const europeProgrammeQuery = useQuery({
    queryKey: ['football', 'europe', 'programme'],
    queryFn: fetchEuropeProgramme,
    enabled: activeSpace === 'europe' && isSelectedUefaComp,
  });

  // ===========================================================================
  // Space 2: Championnats Queries
  // ===========================================================================

  const leagueSeasonsQuery = useQuery({
    queryKey: ['football', 'leagues', 'seasons'],
    queryFn: fetchLeagueSeasons,
    enabled: activeSpace === 'leagues',
  });

  const activeLeagueSeason = leagueSeasonsQuery.data?.[selectedLeague] ?? null;

  const leagueDayIndexQuery = useQuery({
    queryKey: ['football', 'leagues', 'day-index', selectedLeague, activeLeagueSeason],
    queryFn: () => fetchLeagueDayIndex(selectedLeague, activeLeagueSeason!),
    enabled: activeSpace === 'leagues' && Boolean(activeLeagueSeason),
  });

  const sortedLeagueDays = useMemo(() => {
    const list = [...(leagueDayIndexQuery.data ?? [])];
    list.sort((a, b) => b.date.localeCompare(a.date));
    return list;
  }, [leagueDayIndexQuery.data]);

  const visibleLeagueDays = useMemo(() => sortedLeagueDays.slice(0, 12), [sortedLeagueDays]);

  const effectiveLeagueDate = useMemo(() => {
    if (
      selectedLeagueDate &&
      (sortedLeagueDays.length === 0 ||
        sortedLeagueDays.some((entry) => entry.date === selectedLeagueDate))
    ) {
      return selectedLeagueDate;
    }
    return sortedLeagueDays[0]?.date ?? null;
  }, [selectedLeagueDate, sortedLeagueDays]);

  const leagueDayQuery = useQuery({
    queryKey: [
      'football',
      'leagues',
      'day',
      selectedLeague,
      activeLeagueSeason,
      effectiveLeagueDate,
    ],
    queryFn: () => fetchLeagueDay(selectedLeague, activeLeagueSeason!, effectiveLeagueDate!),
    enabled:
      activeSpace === 'leagues' && Boolean(activeLeagueSeason) && Boolean(effectiveLeagueDate),
  });

  const leagueProgrammeQuery = useQuery({
    queryKey: ['football', 'leagues', 'programme', selectedLeague, activeLeagueSeason],
    queryFn: () => fetchLeagueProgramme(selectedLeague, activeLeagueSeason!),
    enabled: activeSpace === 'leagues' && Boolean(activeLeagueSeason),
  });

  // ===========================================================================
  // Space 3: Sélections & Internationales Club Cups Queries
  // ===========================================================================

  const internationalesIndexQuery = useQuery({
    queryKey: ['football', 'international', 'index'],
    queryFn: fetchInternationalesIndex,
    enabled: activeSpace === 'europe' || activeSpace === 'international',
  });

  const { clubCupIntlCompetitions, selectionIntlCompetitions } = useMemo(() => {
    const comps = internationalesIndexQuery.data?.competitions;
    if (!comps) {
      return {
        clubCupIntlCompetitions: [] as IntlCompEntry[],
        selectionIntlCompetitions: [] as IntlCompEntry[],
      };
    }

    const clubOrderPriority: Record<string, number> = {
      cdmc: 0,
      cdm_clubs: 0,
      ci: 1,
      intercontinentale: 1,
    };
    const selectionOrderPriority: Record<string, number> = {
      cdm: 0,
      euro: 1,
      ldn: 2,
    };

    const clubEntries: IntlCompEntry[] = [];
    const selectionEntries: IntlCompEntry[] = [];

    for (const [compCode, comp] of Object.entries(comps)) {
      const editions = [...(comp.editions ?? [])].sort((a, b) => b.edition - a.edition);
      if (editions.length === 0) continue;
      const entry: IntlCompEntry = { compCode, comp, editions };
      if (isClubInternationalComp(compCode, comp)) {
        clubEntries.push(entry);
      } else {
        selectionEntries.push(entry);
      }
    }

    clubEntries.sort((a, b) => {
      const pA = clubOrderPriority[a.compCode] ?? 10;
      const pB = clubOrderPriority[b.compCode] ?? 10;
      if (pA !== pB) return pA - pB;
      return a.compCode.localeCompare(b.compCode);
    });

    selectionEntries.sort((a, b) => {
      const pA = selectionOrderPriority[a.compCode] ?? (a.comp.majeure ? 10 : 20);
      const pB = selectionOrderPriority[b.compCode] ?? (b.comp.majeure ? 10 : 20);
      if (pA !== pB) return pA - pB;
      return a.compCode.localeCompare(b.compCode);
    });

    return {
      clubCupIntlCompetitions: clubEntries,
      selectionIntlCompetitions: selectionEntries,
    };
  }, [internationalesIndexQuery.data]);

  const activeIntlEntry = useMemo<IntlCompEntry | null>(() => {
    if (isEuropeIntlClubCup) {
      if (clubCupIntlCompetitions.length === 0) return null;
      const found = clubCupIntlCompetitions.find((c) => c.compCode === selectedEuropeComp);
      return found ?? clubCupIntlCompetitions[0];
    }
    if (selectionIntlCompetitions.length === 0) return null;
    const found = selectionIntlCompetitions.find((c) => c.compCode === selectedIntlComp);
    return found ?? selectionIntlCompetitions[0];
  }, [
    isEuropeIntlClubCup,
    clubCupIntlCompetitions,
    selectedEuropeComp,
    selectionIntlCompetitions,
    selectedIntlComp,
  ]);

  const activeIntlEdition = useMemo<InternationalEdition | null>(() => {
    if (!activeIntlEntry) return null;
    if (selectedIntlEdition !== null) {
      const match = activeIntlEntry.editions.find((e) => e.edition === selectedIntlEdition);
      if (match) return match;
    }
    return activeIntlEntry.editions[0] ?? null;
  }, [activeIntlEntry, selectedIntlEdition]);

  const intlEditionIndexQuery = useQuery({
    queryKey: [
      'football',
      'international',
      'edition-index',
      activeIntlEntry?.compCode,
      activeIntlEdition?.edition,
    ],
    queryFn: () =>
      fetchInternationalEditionIndex(activeIntlEntry!.compCode, activeIntlEdition!.edition),
    enabled:
      isShowingIntlData && Boolean(activeIntlEntry) && Boolean(activeIntlEdition),
  });

  const sortedIntlDays = useMemo(() => {
    const list = [...(intlEditionIndexQuery.data ?? [])];
    list.sort((a, b) => b.date.localeCompare(a.date));
    return list;
  }, [intlEditionIndexQuery.data]);

  const visibleIntlDays = useMemo(() => sortedIntlDays.slice(0, 12), [sortedIntlDays]);

  const effectiveIntlDate = useMemo(() => {
    if (
      selectedIntlDate &&
      (sortedIntlDays.length === 0 ||
        sortedIntlDays.some((entry) => entry.date === selectedIntlDate))
    ) {
      return selectedIntlDate;
    }
    return sortedIntlDays[0]?.date ?? null;
  }, [selectedIntlDate, sortedIntlDays]);

  const intlDayQuery = useQuery({
    queryKey: [
      'football',
      'international',
      'day',
      activeIntlEntry?.compCode,
      activeIntlEdition?.edition,
      effectiveIntlDate,
    ],
    queryFn: () =>
      fetchInternationalDay(
        activeIntlEntry!.compCode,
        activeIntlEdition!.edition,
        effectiveIntlDate!,
      ),
    enabled:
      isShowingIntlData &&
      Boolean(activeIntlEntry) &&
      Boolean(activeIntlEdition) &&
      Boolean(effectiveIntlDate),
  });

  const intlClassementsQuery = useQuery({
    queryKey: [
      'football',
      'international',
      'classements',
      activeIntlEntry?.compCode,
      activeIntlEdition?.edition,
    ],
    queryFn: () =>
      fetchInternationalClassements(activeIntlEntry!.compCode, activeIntlEdition!.edition),
    enabled:
      isShowingIntlData && Boolean(activeIntlEntry) && Boolean(activeIntlEdition),
  });

  const intlProgrammeQuery = useQuery({
    queryKey: [
      'football',
      'international',
      'programme',
      activeIntlEntry?.compCode,
      activeIntlEdition?.edition,
    ],
    queryFn: () =>
      fetchInternationalProgramme(activeIntlEntry!.compCode, activeIntlEdition!.edition),
    enabled:
      isShowingIntlData && Boolean(activeIntlEntry) && Boolean(activeIntlEdition),
  });

  // ===========================================================================
  // Helpers
  // ===========================================================================

  const getTeamPairColors = useCallback(
    (homeTeam: MatchTeam, awayTeam: MatchTeam) => {
      const homeClub = clubsById.get(homeTeam.id);
      const awayClub = clubsById.get(awayTeam.id);
      const resolved = resolveMatchColors(
        {
          maillot: homeTeam.shirt_color,
          principale: homeClub?.couleurs?.principale,
          secondaire: homeClub?.couleurs?.secondaire,
        },
        {
          maillot: awayTeam.shirt_color,
          principale: awayClub?.couleurs?.principale,
          secondaire: awayClub?.couleurs?.secondaire,
        },
      );
      return {
        homeColor: resolved.dom.fond,
        awayColor: resolved.ext.fond,
      };
    },
    [clubsById],
  );

  const getMatchCardColors = useCallback(
    (match: FootballMatch) => getTeamPairColors(match.home_team, match.away_team),
    [getTeamPairColors],
  );

  const isRefreshing =
    (activeSpace === 'europe' &&
      isSelectedUefaComp &&
      (soireesIndexQuery.isRefetching ||
        soireeQuery.isRefetching ||
        europeProgrammeQuery.isRefetching)) ||
    (activeSpace === 'leagues' &&
      (leagueSeasonsQuery.isRefetching ||
        leagueDayIndexQuery.isRefetching ||
        leagueDayQuery.isRefetching ||
        leagueProgrammeQuery.isRefetching)) ||
    (isShowingIntlData &&
      (internationalesIndexQuery.isRefetching ||
        intlEditionIndexQuery.isRefetching ||
        intlDayQuery.isRefetching ||
        intlClassementsQuery.isRefetching ||
        intlProgrammeQuery.isRefetching));

  const handleRefresh = useCallback(() => {
    if (activeSpace === 'europe' && isSelectedUefaComp) {
      void soireesIndexQuery.refetch();
      void europeClubsIndexQuery.refetch();
      if (effectiveEuropeDate) void soireeQuery.refetch();
      void europeProgrammeQuery.refetch();
      return;
    }

    if (activeSpace === 'leagues') {
      void leagueSeasonsQuery.refetch();
      if (activeLeagueSeason) {
        void leagueDayIndexQuery.refetch();
        if (effectiveLeagueDate) void leagueDayQuery.refetch();
        void leagueProgrammeQuery.refetch();
      }
      return;
    }

    void internationalesIndexQuery.refetch();
    if (activeIntlEntry && activeIntlEdition) {
      void intlEditionIndexQuery.refetch();
      if (effectiveIntlDate) void intlDayQuery.refetch();
      void intlClassementsQuery.refetch();
      void intlProgrammeQuery.refetch();
    }
  }, [
    activeIntlEdition,
    activeIntlEntry,
    activeLeagueSeason,
    activeSpace,
    effectiveEuropeDate,
    effectiveIntlDate,
    effectiveLeagueDate,
    europeClubsIndexQuery,
    europeProgrammeQuery,
    internationalesIndexQuery,
    intlClassementsQuery,
    intlDayQuery,
    intlEditionIndexQuery,
    intlProgrammeQuery,
    isSelectedUefaComp,
    leagueDayIndexQuery,
    leagueDayQuery,
    leagueProgrammeQuery,
    leagueSeasonsQuery,
    soireeQuery,
    soireesIndexQuery,
  ]);

  const navigateToClub = useCallback(
    (teamId: string) => {
      if (!teamId) return;
      router.push(`/football/club/${encodeURIComponent(teamId)}` as Href);
    },
    [router],
  );

  const navigateToSelection = useCallback(
    (countryCode: string) => {
      if (!countryCode) return;
      router.push(`/football/selection/${encodeURIComponent(countryCode)}` as Href);
    },
    [router],
  );

  // ===========================================================================
  // Derived Data for Rendering
  // ===========================================================================

  const europeCompAccent = getCompetitionAccent(activeUefaComp);
  const europeCompBlock: CompetitionBlock | undefined =
    soireeQuery.data?.competitions?.[activeUefaComp];
  const europeFocusItems: FrenchClubFocus[] = europeCompBlock?.french_clubs_focus ?? [];
  const europeMatches: FootballMatch[] = europeCompBlock?.matches ?? [];
  const europeStandings: StandingRow[] = europeCompBlock?.standings ?? [];
  const europeUpcoming: UpcomingMatchItem[] =
    europeProgrammeQuery.data?.competitions?.[activeUefaComp] ?? [];

  const selectedLeagueMeta = useMemo(
    () =>
      getLeagueMeta(selectedLeague) ?? {
        code: selectedLeague,
        name: selectedLeague.toUpperCase(),
        shortName: selectedLeague.toUpperCase(),
        country: '',
        flag: '⚽',
        flagCode: '',
        tier: 'secondary' as const,
      },
    [selectedLeague],
  );

  const activeLeagueAccent = getCompetitionAccent(selectedLeague);

  const activeLeagueBlock = useMemo<CompetitionBlock | null>(() => {
    const comps = leagueDayQuery.data?.competitions;
    if (!comps) return null;
    if (comps[selectedLeague]) return comps[selectedLeague];
    const firstKey = Object.keys(comps)[0];
    return firstKey ? comps[firstKey] : null;
  }, [leagueDayQuery.data, selectedLeague]);

  const activeIntlBlock = useMemo<CompetitionBlock | null>(() => {
    const comps = intlDayQuery.data?.competitions;
    if (!comps || !activeIntlEntry) return null;
    if (comps[activeIntlEntry.compCode]) return comps[activeIntlEntry.compCode];
    const firstKey = Object.keys(comps)[0];
    return firstKey ? comps[firstKey] : null;
  }, [activeIntlEntry, intlDayQuery.data]);

  // Competition TabsBar items
  const europeTabs = useMemo<TabBarItem<string>[]>(() => {
    const uefaTabs: TabBarItem<string>[] = [
      { key: 'ucl', label: 'Ligue des Champions', accentColor: '#38BDF8' },
      { key: 'uel', label: 'Ligue Europa', accentColor: '#FB923C' },
      { key: 'uecl', label: 'Ligue Conférence', accentColor: '#34D399' },
    ];
    const clubCupTabs: TabBarItem<string>[] =
      clubCupIntlCompetitions.length > 0
        ? clubCupIntlCompetitions.map(({ compCode, comp }) => ({
            key: compCode,
            label: CLUB_CUP_TAB_LABELS[compCode] ?? comp.court ?? comp.nom,
            accentColor: getCompetitionAccent(compCode),
          }))
        : DEFAULT_CLUB_CUP_INTL_TABS.map((item) => ({
            key: item.code,
            label: item.label,
            accentColor: item.accent,
          }));
    return [...uefaTabs, ...clubCupTabs];
  }, [clubCupIntlCompetitions]);

  const leagueTabs = useMemo<TabBarItem<string>[]>(
    () =>
      LEAGUE_OPTIONS.map((league) => ({
        key: league.code,
        label: `${league.flag} ${LEAGUE_TAB_SHORT[league.code] ?? league.name}`,
        accentColor: getCompetitionAccent(league.code),
      })),
    [],
  );

  const intlTabs = useMemo<TabBarItem<string>[]>(() => {
    if (selectionIntlCompetitions.length === 0) {
      return DEFAULT_INTL_TABS.map((item) => ({
        key: item.code,
        label: item.label,
        accentColor: item.accent,
      }));
    }
    return selectionIntlCompetitions.map(({ compCode, comp }) => ({
      key: compCode,
      label: comp.nom || comp.court,
      accentColor: getCompetitionAccent(compCode),
    }));
  }, [selectionIntlCompetitions]);

  // ===========================================================================
  // Render Helpers
  // ===========================================================================

  const renderLoadingCard = (message: string) => (
    <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
      <ActivityIndicator size="small" color={COLORS.primary} />
      <Text style={{ fontSize: 12, color: COLORS.textMuted, marginTop: 10 }}>{message}</Text>
    </Card>
  );

  // ===========================================================================
  // Space 1: Coupes d'Europe (1:1 single-scroll parity with coupes-europe)
  // ===========================================================================

  const renderEuropeSpace = () => {
    const isIndexLoading = soireesIndexQuery.isLoading && !soireesIndexQuery.data;
    const isSoireeLoading = soireeQuery.isLoading && !soireeQuery.data;

    const dropdownOptions: DropdownOption[] = compSoirees.map((entry) => {
      const compMeta = entry.competitions?.[activeUefaComp];
      const count = compMeta?.matchs ?? entry.matchs;
      const tour = compMeta?.tour?.trim();
      return {
        key: entry.date,
        title: tour || `Soirée du ${formatShortDate(entry.date)}`,
        subtitle: tour ? formatShortDate(entry.date) : undefined,
        countLabel: `${count} ${count > 1 ? 'matchs' : 'match'}`,
      };
    });

    const selectedDropdownOption =
      dropdownOptions.find((opt) => opt.key === effectiveEuropeDate) ??
      dropdownOptions[0] ??
      null;

    return (
      <View style={{ gap: 20 }}>
        {/* 1. .tour-btn collapsible dropdown selector */}
        {selectedDropdownOption && (
          <RoundDropdownSelector
            selected={selectedDropdownOption}
            options={dropdownOptions}
            accentColor={europeCompAccent}
            isOpen={europeDateDropdownOpen}
            onToggle={() => setEuropeDateDropdownOpen((prev) => !prev)}
            onSelect={(date) => {
              setSelectedEuropeDate(date);
              setEuropeDateDropdownOpen(false);
            }}
          />
        )}

        {isIndexLoading || isSoireeLoading ? (
          renderLoadingCard(`Chargement de ${EUROPE_COMP_LABELS[activeUefaComp].full}...`)
        ) : !soireeQuery.data ? (
          <EmptyState
            title="Soirée indisponible"
            description="Impossible de charger les matchs européens pour cette date."
          />
        ) : (
          <>
            {/* 2. 🇫🇷 FOCUS CLUBS FRANÇAIS */}
            {europeFocusItems.length > 0 && (
              <View>
                <SectionHeader
                  title="🇫🇷 Focus clubs français"
                  accentColor={COLORS.french}
                  rightSlot={
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
                      ]}
                    >
                      {europeFocusItems.length}
                    </Text>
                  }
                />
                <View style={{ gap: 10 }}>
                  {europeFocusItems.map((focus) => {
                    const focusColors = getTeamPairColors(focus.home_team, focus.away_team);
                    return (
                      <FrenchClubFocusCard
                        key={`${activeUefaComp}-${focus.match_id}-${focus.club_id}`}
                        focus={focus}
                        comp={activeUefaComp}
                        homeColor={focusColors.homeColor}
                        awayColor={focusColors.awayColor}
                        spoilerHidden={spoilerHidden}
                        onPress={() =>
                          router.push(
                            buildMatchDeepLink({
                              matchId: focus.match_id,
                              source: 'europe',
                              date: effectiveEuropeDate ?? undefined,
                              comp: activeUefaComp,
                            }) as Href,
                          )
                        }
                      />
                    );
                  })}
                </View>
              </View>
            )}

            {/* 3. RÉSULTATS */}
            <View>
              <SectionHeader
                title="Résultats"
                accentColor={europeCompAccent}
                rightSlot={
                  <Text
                    style={[
                      TABULAR_NUMS,
                      { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
                    ]}
                  >
                    {europeMatches.length}{' '}
                    {europeMatches.length > 1 ? 'matchs' : 'match'}
                  </Text>
                }
              />

              {europeMatches.length === 0 ? (
                <EmptyState
                  title="Aucun match sur cette soirée"
                  description={`Aucune rencontre de ${EUROPE_COMP_LABELS[activeUefaComp].full} à cette date.`}
                />
              ) : (
                <View style={{ gap: 8 }}>
                  {europeMatches.map((match) => {
                    const colors = getMatchCardColors(match);
                    return (
                      <MatchCard
                        key={`${activeUefaComp}-${match.match_id}`}
                        match={match}
                        accentColor={europeCompAccent}
                        homeColor={colors.homeColor}
                        awayColor={colors.awayColor}
                        highlightFrench
                        spoilerHidden={spoilerHidden}
                        onPress={() =>
                          router.push(
                            buildMatchDeepLink({
                              matchId: match.match_id,
                              source: 'europe',
                              date: effectiveEuropeDate ?? undefined,
                              comp: activeUefaComp,
                            }) as Href,
                          )
                        }
                      />
                    );
                  })}
                </View>
              )}
            </View>

            {/* 4. CLASSEMENT (directly below results!) */}
            {europeStandings.length > 0 && (
              <View>
                <SectionHeader
                  title="Classement"
                  accentColor={europeCompAccent}
                  rightSlot={
                    effectiveEuropeDate ? (
                      <Text
                        style={[
                          TABULAR_NUMS,
                          { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
                        ]}
                      >
                        {europeStandings.length} clubs
                      </Text>
                    ) : undefined
                  }
                />
                <StandingsTable
                  rows={europeStandings}
                  highlightFrench
                  favoriteTeamIds={favoriteTeamIds}
                  onSelectTeam={(row: StandingRow) => navigateToClub(row.team_id)}
                />
              </View>
            )}

            {/* 5. PROCHAINS MATCHS (compact 3-column .acc-m rows inside grouped Card) */}
            {europeUpcoming.length > 0 && (
              <View>
                <SectionHeader
                  title="Prochains matchs"
                  accentColor={europeCompAccent}
                  rightSlot={
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
                      ]}
                    >
                      {europeUpcoming.length}
                    </Text>
                  }
                />
                <UpcomingMatchesGroupCard
                  items={europeUpcoming}
                  accentColor={europeCompAccent}
                  highlightFrench
                />
              </View>
            )}
          </>
        )}
      </View>
    );
  };

  // ===========================================================================
  // Space 2: Championnats (1:1 single-scroll parity)
  // ===========================================================================

  const renderLeaguesSpace = () => {
    const isSeasonsLoading = leagueSeasonsQuery.isLoading && !leagueSeasonsQuery.data;
    const isIndexLoading = leagueDayIndexQuery.isLoading && !leagueDayIndexQuery.data;
    const isDayLoading = leagueDayQuery.isLoading && !leagueDayQuery.data;

    const dropdownOptions: DropdownOption[] = visibleLeagueDays.map((entry) => {
      const journee =
        entry.journees && entry.journees.length > 0 ? `Journée ${entry.journees[0]}` : null;
      return {
        key: entry.date,
        title: journee || formatShortDate(entry.date),
        subtitle: journee ? formatShortDate(entry.date) : undefined,
        countLabel: `${entry.matchs} ${entry.matchs > 1 ? 'matchs' : 'match'}`,
      };
    });

    const selectedDropdownOption =
      dropdownOptions.find((opt) => opt.key === effectiveLeagueDate) ??
      dropdownOptions[0] ??
      null;

    const leagueMatches = activeLeagueBlock?.matches ?? [];
    const leagueStandings = activeLeagueBlock?.standings ?? [];
    const leagueUpcoming = leagueProgrammeQuery.data?.matchs ?? [];

    return (
      <View style={{ gap: 20 }}>
        {/* 1. .tour-btn collapsible dropdown selector + compact Follow button */}
        {selectedDropdownOption ? (
          <RoundDropdownSelector
            selected={selectedDropdownOption}
            options={dropdownOptions}
            accentColor={activeLeagueAccent}
            isOpen={leagueDateDropdownOpen}
            onToggle={() => setLeagueDateDropdownOpen((prev) => !prev)}
            onSelect={(date) => {
              setSelectedLeagueDate(date);
              setLeagueDateDropdownOpen(false);
            }}
            rightSlot={
              <FollowEntityButton
                entityType="league"
                entityId={selectedLeague}
                entityName={selectedLeagueMeta.name}
                ruleField="competition"
                ruleValue={selectedLeague}
                compact
              />
            }
          />
        ) : (
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
            <FollowEntityButton
              entityType="league"
              entityId={selectedLeague}
              entityName={selectedLeagueMeta.name}
              ruleField="competition"
              ruleValue={selectedLeague}
              compact
            />
          </View>
        )}

        {isSeasonsLoading || isIndexLoading || isDayLoading ? (
          renderLoadingCard(`Chargement de ${selectedLeagueMeta.name}...`)
        ) : (
          <>
            {/* 2. RÉSULTATS */}
            <View>
              <SectionHeader
                title="Résultats"
                accentColor={activeLeagueAccent}
                rightSlot={
                  <Text
                    style={[
                      TABULAR_NUMS,
                      { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
                    ]}
                  >
                    {leagueMatches.length} {leagueMatches.length > 1 ? 'matchs' : 'match'}
                  </Text>
                }
              />

              {leagueMatches.length === 0 ? (
                <EmptyState
                  title="Aucun match trouvé"
                  description={`Aucune rencontre disponible pour ${selectedLeagueMeta.name} sur cette journée.`}
                />
              ) : (
                <View style={{ gap: 8 }}>
                  {leagueMatches.map((match) => {
                    const colors = getMatchCardColors(match);
                    return (
                      <MatchCard
                        key={match.match_id}
                        match={match}
                        accentColor={activeLeagueAccent}
                        homeColor={colors.homeColor}
                        awayColor={colors.awayColor}
                        highlightFrench={false}
                        spoilerHidden={spoilerHidden}
                        onPress={() =>
                          router.push(
                            buildMatchDeepLink({
                              matchId: match.match_id,
                              source: 'league',
                              league: selectedLeague,
                              season: activeLeagueSeason ?? undefined,
                              date: effectiveLeagueDate ?? undefined,
                            }) as Href,
                          )
                        }
                      />
                    );
                  })}
                </View>
              )}
            </View>

            {/* 3. CLASSEMENT (directly below results!) */}
            {leagueStandings.length > 0 && (
              <View>
                <SectionHeader
                  title="Classement"
                  accentColor={activeLeagueAccent}
                  rightSlot={
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
                      ]}
                    >
                      {activeLeagueBlock?.matchday_label ||
                        (activeLeagueSeason ? `Saison ${activeLeagueSeason}` : '')}
                    </Text>
                  }
                />
                <StandingsTable
                  rows={leagueStandings}
                  highlightFrench={false}
                  favoriteTeamIds={favoriteTeamIds}
                  onSelectTeam={(row: StandingRow) => navigateToClub(row.team_id)}
                />
              </View>
            )}

            {/* 4. PROCHAINS MATCHS */}
            {leagueUpcoming.length > 0 && (
              <View>
                <SectionHeader
                  title="Prochains matchs"
                  accentColor={activeLeagueAccent}
                  rightSlot={
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
                      ]}
                    >
                      {leagueUpcoming.length}
                    </Text>
                  }
                />
                <UpcomingMatchesGroupCard
                  items={leagueUpcoming}
                  accentColor={activeLeagueAccent}
                  highlightFrench={false}
                />
              </View>
            )}
          </>
        )}
      </View>
    );
  };

  // ===========================================================================
  // Space 3: Sélections / Internationales (1:1 single-scroll parity)
  // ===========================================================================

  const renderInternationalSpace = () => {
    const isIndexLoading =
      internationalesIndexQuery.isLoading && !internationalesIndexQuery.data;

    if (isIndexLoading) {
      return renderLoadingCard('Chargement des compétitions internationales...');
    }

    if (!activeIntlEntry || !activeIntlEdition) {
      return (
        <EmptyState
          title="Compétitions indisponibles"
          description="Impossible de charger l'index des compétitions internationales."
        />
      );
    }

    const isSelectionsComp = activeIntlEntry.comp.famille === 'selections';
    const intlAccent = getCompetitionAccent(activeIntlEntry.compCode);
    const intlMatches = activeIntlBlock?.matches ?? [];
    const intlGroups = intlClassementsQuery.data?.groupes ?? [];
    const intlUpcoming = intlProgrammeQuery.data?.matchs ?? [];

    const dropdownOptions: DropdownOption[] = visibleIntlDays.map((entry) => {
      const roundTag = entry.tours?.[0] || entry.phases?.[0] || null;
      return {
        key: entry.date,
        title: roundTag || formatShortDate(entry.date),
        subtitle: roundTag ? formatShortDate(entry.date) : undefined,
        countLabel: `${entry.matchs} ${entry.matchs > 1 ? 'matchs' : 'match'}`,
      };
    });

    const selectedDropdownOption =
      dropdownOptions.find((opt) => opt.key === effectiveIntlDate) ??
      dropdownOptions[0] ??
      null;

    const isDayLoading =
      (intlEditionIndexQuery.isLoading && !intlEditionIndexQuery.data) ||
      (intlDayQuery.isLoading && !intlDayQuery.data);

    return (
      <View style={{ gap: 20 }}>
        {/* Edition switcher pills if multiple editions exist */}
        {activeIntlEntry.editions.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6 }}
          >
            {activeIntlEntry.editions.map((ed) => {
              const isActive = ed.edition === activeIntlEdition.edition;
              return (
                <TouchableOpacity
                  key={ed.edition}
                  activeOpacity={0.78}
                  onPress={() => {
                    setSelectedIntlEdition(ed.edition);
                    setSelectedIntlDate(null);
                    setIntlDateDropdownOpen(false);
                  }}
                  style={{
                    paddingHorizontal: 11,
                    paddingVertical: 5,
                    borderRadius: RADIUS.pill,
                    borderWidth: 1,
                    backgroundColor: isActive ? `${intlAccent}24` : '#151C28',
                    borderColor: isActive ? intlAccent : '#263248',
                  }}
                >
                  <Text
                    style={[
                      TABULAR_NUMS,
                      {
                        fontSize: 12,
                        fontWeight: '700',
                        color: isActive ? intlAccent : '#94A3B8',
                      },
                    ]}
                  >
                    {ed.libelle || String(ed.edition)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* 1. .tour-btn collapsible dropdown selector + Follow button */}
        {selectedDropdownOption ? (
          <RoundDropdownSelector
            selected={selectedDropdownOption}
            options={dropdownOptions}
            accentColor={intlAccent}
            isOpen={intlDateDropdownOpen}
            onToggle={() => setIntlDateDropdownOpen((prev) => !prev)}
            onSelect={(date) => {
              setSelectedIntlDate(date);
              setIntlDateDropdownOpen(false);
            }}
            rightSlot={
              <FollowEntityButton
                entityType="competition"
                entityId={activeIntlEntry.compCode}
                entityName={activeIntlEntry.comp.nom}
                ruleField="competition"
                ruleValue={activeIntlEntry.compCode}
                compact
              />
            }
          />
        ) : (
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
            <FollowEntityButton
              entityType="competition"
              entityId={activeIntlEntry.compCode}
              entityName={activeIntlEntry.comp.nom}
              ruleField="competition"
              ruleValue={activeIntlEntry.compCode}
              compact
            />
          </View>
        )}

        {isDayLoading ? (
          renderLoadingCard(`Chargement de ${activeIntlEntry.comp.nom}...`)
        ) : (
          <>
            {/* 2. RÉSULTATS */}
            <View>
              <SectionHeader
                title="Résultats"
                accentColor={intlAccent}
                rightSlot={
                  <Text
                    style={[
                      TABULAR_NUMS,
                      { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
                    ]}
                  >
                    {intlMatches.length} {intlMatches.length > 1 ? 'matchs' : 'match'}
                  </Text>
                }
              />

              {intlMatches.length === 0 ? (
                <EmptyState
                  title="Aucun match joué"
                  description={`Aucune rencontre enregistrée pour ${activeIntlEntry.comp.nom} ${activeIntlEdition.edition}.`}
                />
              ) : (
                <View style={{ gap: 8 }}>
                  {intlMatches.map((match) => {
                    const colors = getMatchCardColors(match);
                    return (
                      <MatchCard
                        key={match.match_id}
                        match={match}
                        accentColor={intlAccent}
                        homeColor={colors.homeColor}
                        awayColor={colors.awayColor}
                        highlightFrench
                        spoilerHidden={spoilerHidden}
                        onPress={() =>
                          router.push(
                            buildMatchDeepLink({
                              matchId: match.match_id,
                              source: 'international',
                              comp: activeIntlEntry.compCode,
                              edition: activeIntlEdition.edition,
                              date: effectiveIntlDate ?? undefined,
                            }) as Href,
                          )
                        }
                      />
                    );
                  })}
                </View>
              )}
            </View>

            {/* 3. CLASSEMENT (groupes) */}
            {intlGroups.length > 0 && (
              <View>
                <SectionHeader
                  title="Classement"
                  accentColor={intlAccent}
                  rightSlot={
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
                      ]}
                    >
                      {intlGroups.length} {intlGroups.length > 1 ? 'groupes' : 'groupe'}
                    </Text>
                  }
                />
                <View style={{ gap: 14 }}>
                  {intlGroups.map((group) => (
                    <StandingsTable
                      key={group.id}
                      rows={group.lignes}
                      title={group.nom}
                      subtitle={group.phase || undefined}
                      highlightFrench
                      favoriteTeamIds={favoriteTeamIds}
                      onSelectTeam={(row: StandingRow) => {
                        if (isSelectionsComp) {
                          navigateToSelection(row.country || row.team_id);
                        } else {
                          navigateToClub(row.team_id);
                        }
                      }}
                    />
                  ))}
                </View>
              </View>
            )}

            {/* 4. PROCHAINS MATCHS */}
            {intlUpcoming.length > 0 && (
              <View>
                <SectionHeader
                  title="Prochains matchs"
                  accentColor={intlAccent}
                  rightSlot={
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
                      ]}
                    >
                      {intlUpcoming.length}
                    </Text>
                  }
                />
                <UpcomingMatchesGroupCard
                  items={intlUpcoming}
                  accentColor={intlAccent}
                  highlightFrench
                />
              </View>
            )}
          </>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      edges={['top', 'left', 'right']}
    >
      <ScreenHeader
        title="Football"
        onBack={() => router.back()}
        accentColor={COLORS.football}
        bordered={false}
        rightSlot={
          spoilerHidden ? <Badge variant="spoiler" label="Anti-spoiler" /> : undefined
        }
      />

      {/* Compact top space switcher pill bar */}
      <View
        style={{
          flexDirection: 'row',
          gap: 6,
          paddingHorizontal: 14,
          paddingBottom: 6,
          backgroundColor: COLORS.bg,
        }}
      >
        {(
          [
            { key: 'europe', label: 'Coupes', accent: '#38BDF8' },
            { key: 'leagues', label: 'Championnats', accent: activeLeagueAccent },
            { key: 'international', label: 'Sélections', accent: '#818CF8' },
          ] as Array<{ key: MainSpace; label: string; accent: string }>
        ).map((space) => {
          const isActive = activeSpace === space.key;
          return (
            <TouchableOpacity
              key={space.key}
              activeOpacity={0.78}
              onPress={() => {
                setActiveSpace(space.key);
                setEuropeDateDropdownOpen(false);
                setLeagueDateDropdownOpen(false);
                setIntlDateDropdownOpen(false);
                if (space.key === 'international' || space.key === 'europe') {
                  setSelectedIntlEdition(null);
                  setSelectedIntlDate(null);
                }
              }}
              style={{
                flex: 1,
                paddingVertical: 6,
                paddingHorizontal: 8,
                borderRadius: RADIUS.pill,
                borderWidth: 1,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: isActive ? `${space.accent}20` : '#151C28',
                borderColor: isActive ? `${space.accent}88` : '#263248',
              }}
            >
              <Text
                numberOfLines={1}
                style={{
                  fontSize: 12,
                  fontWeight: isActive ? '700' : '600',
                  color: isActive ? space.accent : '#94A3B8',
                }}
              >
                {space.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Competition TabsBar immediately below space switcher (3px colored underline) */}
      {activeSpace === 'europe' && (
        <TabsBar<string>
          tabs={europeTabs}
          activeKey={selectedEuropeComp}
          onChange={(comp) => {
            setSelectedEuropeComp(comp);
            if (isEuropeCompKey(comp)) {
              setSelectedEuropeDate(null);
              setEuropeDateDropdownOpen(false);
            } else {
              setSelectedIntlEdition(null);
              setSelectedIntlDate(null);
              setIntlDateDropdownOpen(false);
            }
          }}
          scrollable
        />
      )}

      {activeSpace === 'leagues' && (
        <TabsBar<string>
          tabs={leagueTabs}
          activeKey={selectedLeague}
          onChange={(code) => {
            setSelectedLeague(code);
            setSelectedLeagueDate(null);
            setLeagueDateDropdownOpen(false);
          }}
          scrollable
        />
      )}

      {activeSpace === 'international' && (
        <TabsBar<string>
          tabs={intlTabs}
          activeKey={activeIntlEntry?.compCode ?? selectedIntlComp}
          onChange={(code) => {
            setSelectedIntlComp(code);
            setSelectedIntlEdition(null);
            setSelectedIntlDate(null);
            setIntlDateDropdownOpen(false);
          }}
          scrollable
        />
      )}

      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        {activeSpace === 'europe' &&
          (isSelectedUefaComp ? renderEuropeSpace() : renderInternationalSpace())}
        {activeSpace === 'leagues' && renderLeaguesSpace()}
        {activeSpace === 'international' && renderInternationalSpace()}
      </ScrollView>
    </SafeAreaView>
  );
}
