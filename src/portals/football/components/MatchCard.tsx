import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

import { TABULAR_NUMS } from '@/ui';
import { flagCodeToEmoji } from '../api';
import type { FootballMatch } from '../types';
import { TeamBadge } from './TeamBadge';

export interface MatchCardProps {
  match: FootballMatch;
  competitionLabel?: string;
  accentColor?: string;
  homeColor?: string;
  awayColor?: string;
  highlightFrench?: boolean;
  spoilerHidden: boolean;
  onPress?: () => void;
}

type MatchDisplayState = 'live' | 'finished' | 'upcoming';

function getMatchDisplayState(match: FootballMatch): MatchDisplayState {
  const status = (match.status ?? '').trim();

  if (
    match.finished ||
    /^(termin[ée]|ft|aet|pen|ap|tab|final|full\s*time)/i.test(status)
  ) {
    return 'finished';
  }

  if (/^(à venir|a venir|ns|pre|sched|report[ée]|annul[ée]|postponed)/i.test(status)) {
    return 'upcoming';
  }

  if (
    /^(en direct|en cours|live|mt|ht|mi-temps|prol|\d+['+])/i.test(status) ||
    (match.home_team.score !== null && match.away_team.score !== null)
  ) {
    return 'live';
  }

  return 'upcoming';
}

function getLiveMetaLabel(status: string): string {
  const trimmed = status.trim();
  if (/^(\d+['+]?|mt|ht|mi-temps|prol)/i.test(trimmed)) {
    return trimmed;
  }
  return 'Direct';
}

function parsePenaltyScores(penalties?: string): { home: string; away: string } | null {
  const raw = penalties?.trim();
  if (!raw) return null;
  const m = raw.match(/(\d+)\s*[-–:]\s*(\d+)/);
  if (!m) return null;
  return { home: m[1], away: m[2] };
}

export function MatchCard({
  match,
  homeColor,
  awayColor,
  highlightFrench = true,
  spoilerHidden,
  onPress,
}: MatchCardProps) {
  const displayState = getMatchDisplayState(match);
  const isLive = displayState === 'live';
  const isUpcoming = displayState === 'upcoming';

  const homeScore = match.home_team.score;
  const awayScore = match.away_team.score;
  const hasScores = homeScore !== null && awayScore !== null;
  const hideScore = spoilerHidden && !isUpcoming;

  const penScores = !hideScore ? parsePenaltyScores(match.penalties) : null;
  const hasPenaltiesText = !hideScore && Boolean(match.penalties?.trim());

  const canDetermineWinner = !hideScore && displayState === 'finished' && hasScores;
  let homeWon = false;
  let awayWon = false;
  if (canDetermineWinner && homeScore !== null && awayScore !== null) {
    if (homeScore > awayScore) {
      homeWon = true;
    } else if (awayScore > homeScore) {
      awayWon = true;
    } else if (penScores) {
      const ph = Number(penScores.home);
      const pa = Number(penScores.away);
      if (ph > pa) homeWon = true;
      else if (pa > ph) awayWon = true;
    }
  }

  const homeIsFrench = highlightFrench && Boolean(match.home_team.is_french);
  const awayIsFrench = highlightFrench && Boolean(match.away_team.is_french);
  const homeFlag = highlightFrench
    ? flagCodeToEmoji(match.home_team.country) || flagCodeToEmoji(match.home_team.flag)
    : '';
  const awayFlag = highlightFrench
    ? flagCodeToEmoji(match.away_team.country) || flagCodeToEmoji(match.away_team.flag)
    : '';

  const resolvedHomeColor =
    homeColor?.trim() || match.home_team.shirt_color?.trim() || '#202B3D';
  const resolvedAwayColor =
    awayColor?.trim() || match.away_team.shirt_color?.trim() || '#202B3D';

  const metaTopLabel = isLive
    ? getLiveMetaLabel(match.status)
    : isUpcoming
      ? match.kickoff?.trim() || 'À venir'
      : match.kickoff?.trim() || 'Terminé';

  const renderScoreText = (
    score: number | null,
    isWinner: boolean,
    isLoser: boolean,
    penValue?: string,
    showGenericTab?: boolean,
  ) => {
    if (isUpcoming) {
      return (
        <Text
          style={[
            TABULAR_NUMS,
            {
              fontSize: 15,
              fontWeight: '800',
              color: '#64748B',
              marginLeft: 8,
            },
          ]}
        >
          –
        </Text>
      );
    }

    if (hideScore) {
      return (
        <Text
          style={[
            TABULAR_NUMS,
            {
              fontSize: 14,
              fontWeight: '800',
              color: '#64748B',
              marginLeft: 8,
            },
          ]}
        >
          •
        </Text>
      );
    }

    const scoreColor = isLive ? '#FCA5A5' : isWinner ? '#FFFFFF' : isLoser ? '#94A3B8' : '#F1F5F9';

    return (
      <View style={{ flexDirection: 'row', alignItems: 'baseline', marginLeft: 8, gap: 4 }}>
        {penValue ? (
          <Text
            style={[
              TABULAR_NUMS,
              {
                fontSize: 11,
                fontWeight: '600',
                color: '#94A3B8',
              },
            ]}
          >
            ({penValue} tab)
          </Text>
        ) : showGenericTab ? (
          <Text
            style={{
              fontSize: 10.5,
              fontWeight: '600',
              color: '#94A3B8',
            }}
          >
            (tab)
          </Text>
        ) : null}
        <Text
          style={[
            TABULAR_NUMS,
            {
              fontSize: 15,
              fontWeight: '800',
              color: scoreColor,
            },
          ]}
        >
          {score !== null ? String(score) : '–'}
        </Text>
      </View>
    );
  };

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={onPress}
      disabled={!onPress}
      style={{
        backgroundColor: '#151C28',
        borderWidth: 1,
        borderColor: '#263248',
        borderRadius: 12,
        paddingVertical: 11,
        paddingHorizontal: 13,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      {/* Left: 2 clean team rows */}
      <View style={{ flex: 1, minWidth: 0, paddingRight: 12, gap: 6 }}>
        {/* Home team row */}
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              flex: 1,
              minWidth: 0,
              gap: 6,
            }}
          >
            <TeamBadge
              name={match.home_team.name}
              shortName={match.home_team.short}
              logo={match.home_team.logo}
              color={resolvedHomeColor}
              size={20}
              isFrench={homeIsFrench}
            />
            <Text
              numberOfLines={1}
              style={{
                fontSize: 14,
                flexShrink: 1,
                fontWeight: homeIsFrench || homeWon ? '700' : '500',
                color: homeIsFrench ? '#60A5FA' : awayWon ? '#94A3B8' : '#F1F5F9',
              }}
            >
              {match.home_team.name}
            </Text>
            {homeFlag ? <Text style={{ fontSize: 13 }}>{homeFlag}</Text> : null}
          </View>
          {renderScoreText(
            homeScore,
            homeWon,
            awayWon,
            penScores?.home,
            !penScores && hasPenaltiesText && homeWon,
          )}
        </View>

        {/* Away team row */}
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              flex: 1,
              minWidth: 0,
              gap: 6,
            }}
          >
            <TeamBadge
              name={match.away_team.name}
              shortName={match.away_team.short}
              logo={match.away_team.logo}
              color={resolvedAwayColor}
              size={20}
              isFrench={awayIsFrench}
            />
            <Text
              numberOfLines={1}
              style={{
                fontSize: 14,
                flexShrink: 1,
                fontWeight: awayIsFrench || awayWon ? '700' : '500',
                color: awayIsFrench ? '#60A5FA' : homeWon ? '#94A3B8' : '#F1F5F9',
              }}
            >
              {match.away_team.name}
            </Text>
            {awayFlag ? <Text style={{ fontSize: 13 }}>{awayFlag}</Text> : null}
          </View>
          {renderScoreText(
            awayScore,
            awayWon,
            homeWon,
            penScores?.away,
            !penScores && hasPenaltiesText && !homeWon,
          )}
        </View>
      </View>

      {/* Right: .tile-meta */}
      <View
        style={{
          borderLeftWidth: 1,
          borderLeftColor: '#263248',
          paddingLeft: 12,
          minWidth: 66,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2,
        }}
      >
        <Text
          numberOfLines={1}
          style={[
            TABULAR_NUMS,
            {
              fontSize: 11,
              fontWeight: isLive ? '700' : '500',
              color: isLive ? '#FCA5A5' : '#94A3B8',
            },
          ]}
        >
          {metaTopLabel}
        </Text>
        <Text
          style={{
            fontSize: 11,
            fontWeight: '700',
            color: '#38BDF8',
          }}
        >
          Détails ›
        </Text>
      </View>
    </TouchableOpacity>
  );
}
