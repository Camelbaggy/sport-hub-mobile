import React from 'react';
import { Text, View } from 'react-native';

import { Badge, Card, COLORS, RADIUS, ScorePill } from '@/ui';
import type { FootballMatch, MatchGoal } from '../types';
import { TeamBadge } from './TeamBadge';

export interface MatchCardProps {
  match: FootballMatch;
  competitionLabel?: string;
  accentColor?: string;
  homeColor?: string;
  awayColor?: string;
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

function getLiveBadgeLabel(status: string): string {
  const trimmed = status.trim();
  if (/^(\d+['+]?|mt|ht|mi-temps|prol)/i.test(trimmed)) {
    return trimmed;
  }
  return 'En direct';
}

function formatGoalSummary(goal: MatchGoal): string {
  const minute = goal.minute?.trim() || `${goal.base_minute}'`;
  const normalizedKind = (goal.kind ?? '').toLowerCase();
  const suffix =
    normalizedKind === 'pen' ? ' (p)' : normalizedKind === 'csc' ? ' (csc)' : '';
  return `${goal.scorer} ${minute}${suffix}`;
}

export function MatchCard({
  match,
  competitionLabel,
  accentColor,
  homeColor,
  awayColor,
  spoilerHidden,
  onPress,
}: MatchCardProps) {
  const displayState = getMatchDisplayState(match);
  const roundLabel =
    match.tour_court?.trim() ||
    match.matchday_short?.trim() ||
    match.matchday?.trim() ||
    '';

  const homeScore = match.home_team.score;
  const awayScore = match.away_team.score;
  const canDetermineWinner =
    !spoilerHidden && displayState === 'finished' && homeScore !== null && awayScore !== null;
  const homeWon =
    canDetermineWinner && homeScore !== null && awayScore !== null && homeScore > awayScore;
  const awayWon =
    canDetermineWinner && homeScore !== null && awayScore !== null && awayScore > homeScore;

  const resolvedHomeColor =
    homeColor?.trim() || match.home_team.shirt_color?.trim() || COLORS.surfaceElevated;
  const resolvedAwayColor =
    awayColor?.trim() || match.away_team.shirt_color?.trim() || COLORS.surfaceElevated;

  const visibleGoals = !spoilerHidden && Array.isArray(match.goals) ? match.goals.slice(0, 3) : [];
  const extraGoalsCount =
    !spoilerHidden && Array.isArray(match.goals) && match.goals.length > 3
      ? match.goals.length - 3
      : 0;
  const penaltiesLabel = !spoilerHidden ? match.penalties?.trim() : '';
  const showFooter = visibleGoals.length > 0 || Boolean(penaltiesLabel);

  const compAccent = accentColor ?? COLORS.primary;
  const leftStripeColor =
    displayState === 'live'
      ? COLORS.live
      : match.is_french_match
        ? COLORS.french
        : compAccent;

  const scoreValue =
    displayState === 'upcoming'
      ? match.kickoff?.trim() || '—'
      : homeScore !== null && awayScore !== null
        ? `${homeScore} - ${awayScore}`
        : '- - -';

  return (
    <Card
      onPress={onPress}
      compact
      accentColor={leftStripeColor}
      highlightFrench={Boolean(match.is_french_match)}
      style={{
        borderRadius: RADIUS.tile,
        paddingVertical: 10,
        paddingHorizontal: 12,
      }}
    >
      {/* Top Meta Bar */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginBottom: 8,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flex: 1,
            flexWrap: 'wrap',
            gap: 5,
          }}
        >
          {Boolean(competitionLabel?.trim()) && (
            <Text
              numberOfLines={1}
              style={{
                fontSize: 11,
                fontWeight: '700',
                color: compAccent,
                letterSpacing: 0.2,
              }}
            >
              {competitionLabel}
            </Text>
          )}
          {Boolean(competitionLabel?.trim()) && Boolean(roundLabel) && (
            <Text style={{ fontSize: 11, color: COLORS.placeholder }}>•</Text>
          )}
          {Boolean(roundLabel) && (
            <Text
              numberOfLines={1}
              style={{
                fontSize: 11,
                fontWeight: '500',
                color: COLORS.textMuted,
                flexShrink: 1,
              }}
            >
              {roundLabel}
            </Text>
          )}
          {match.is_french_match && (
            <View
              style={{
                paddingHorizontal: 5,
                paddingVertical: 1,
                borderRadius: RADIUS.pill,
                backgroundColor: COLORS.frenchSoft,
                borderWidth: 1,
                borderColor: 'rgba(96, 165, 250, 0.35)',
              }}
            >
              <Text
                style={{
                  fontSize: 9.5,
                  fontWeight: '800',
                  color: COLORS.french,
                  letterSpacing: 0.4,
                }}
              >
                FR
              </Text>
            </View>
          )}
        </View>

        {displayState === 'live' ? (
          <Badge variant="live" label={getLiveBadgeLabel(match.status)} />
        ) : displayState === 'finished' ? (
          <Badge variant="finished" label="Terminé" />
        ) : (
          <Badge variant="upcoming" label={match.kickoff?.trim() || 'À venir'} />
        )}
      </View>

      {/* Compact 2-Row Teams + Right ScorePill */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          {/* Home Team */}
          <View style={{ flexDirection: 'row', alignItems: 'center', minWidth: 0 }}>
            <TeamBadge
              name={match.home_team.name}
              shortName={match.home_team.short}
              logo={match.home_team.logo}
              color={resolvedHomeColor}
              size={22}
              isFrench={match.home_team.is_french}
            />
            <Text
              numberOfLines={1}
              style={{
                marginLeft: 8,
                fontSize: 14,
                flex: 1,
                fontWeight: homeWon ? '800' : awayWon ? '500' : '700',
                color: homeWon
                  ? COLORS.text
                  : awayWon
                    ? COLORS.textMuted
                    : COLORS.text,
              }}
            >
              {match.home_team.name}
            </Text>
          </View>

          {/* Away Team */}
          <View style={{ flexDirection: 'row', alignItems: 'center', minWidth: 0 }}>
            <TeamBadge
              name={match.away_team.name}
              shortName={match.away_team.short}
              logo={match.away_team.logo}
              color={resolvedAwayColor}
              size={22}
              isFrench={match.away_team.is_french}
            />
            <Text
              numberOfLines={1}
              style={{
                marginLeft: 8,
                fontSize: 14,
                flex: 1,
                fontWeight: awayWon ? '800' : homeWon ? '500' : '700',
                color: awayWon
                  ? COLORS.text
                  : homeWon
                    ? COLORS.textMuted
                    : COLORS.text,
              }}
            >
              {match.away_team.name}
            </Text>
          </View>
        </View>

        <ScorePill
          value={scoreValue}
          live={displayState === 'live'}
          spoilerHidden={displayState !== 'upcoming' && spoilerHidden}
          minWidth={54}
        />
      </View>

      {/* Optional Footer: Scorers & Penalties */}
      {showFooter && (
        <View
          style={{
            marginTop: 8,
            paddingTop: 7,
            borderTopWidth: 1,
            borderTopColor: COLORS.borderSubtle,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          {visibleGoals.length > 0 ? (
            <Text
              numberOfLines={1}
              style={{
                fontSize: 11,
                color: COLORS.textMuted,
                flex: 1,
              }}
            >
              {visibleGoals.map(formatGoalSummary).join(' · ')}
              {extraGoalsCount > 0 ? ` +${extraGoalsCount}` : ''}
            </Text>
          ) : (
            <View style={{ flex: 1 }} />
          )}

          {Boolean(penaltiesLabel) && (
            <View
              style={{
                paddingHorizontal: 6,
                paddingVertical: 2,
                borderRadius: 6,
                backgroundColor: COLORS.primarySoft,
                borderWidth: 1,
                borderColor: 'rgba(56, 189, 248, 0.35)',
              }}
            >
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: '700',
                  color: COLORS.primary,
                }}
              >
                TAB {penaltiesLabel}
              </Text>
            </View>
          )}
        </View>
      )}
    </Card>
  );
}
