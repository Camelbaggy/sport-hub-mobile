import React from 'react';
import { Text, View } from 'react-native';

import { Badge, Card } from '@/ui';
import type { FootballMatch, MatchGoal } from '../types';
import { TeamBadge } from './TeamBadge';

export interface MatchCardProps {
  match: FootballMatch;
  competitionLabel?: string;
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

  const resolvedHomeColor = homeColor?.trim() || match.home_team.shirt_color?.trim() || '#334155';
  const resolvedAwayColor = awayColor?.trim() || match.away_team.shirt_color?.trim() || '#334155';

  const visibleGoals = !spoilerHidden && Array.isArray(match.goals) ? match.goals.slice(0, 3) : [];
  const extraGoalsCount =
    !spoilerHidden && Array.isArray(match.goals) && match.goals.length > 3
      ? match.goals.length - 3
      : 0;
  const penaltiesLabel = !spoilerHidden ? match.penalties?.trim() : '';
  const showFooter = visibleGoals.length > 0 || Boolean(penaltiesLabel);

  const renderScoreSlot = (
    score: number | null,
    isWinner: boolean,
    isLoser: boolean,
    isHomeRow: boolean,
  ) => {
    if (displayState === 'upcoming') {
      if (isHomeRow) {
        return (
          <Text className="text-xs font-semibold text-slate-400">
            {match.kickoff?.trim() || 'À venir'}
          </Text>
        );
      }
      return <View className="w-6" />;
    }

    if (spoilerHidden) {
      return (
        <View className="w-7 h-6 rounded-md bg-slate-800/90 border border-slate-700/80 items-center justify-center">
          <Text className="text-xs font-bold text-slate-400">•</Text>
        </View>
      );
    }

    const scoreColorClass =
      displayState === 'live'
        ? 'text-emerald-400'
        : isWinner
          ? 'text-slate-50'
          : isLoser
            ? 'text-slate-400'
            : 'text-slate-100';

    return (
      <Text
        style={{ fontVariant: ['tabular-nums'] }}
        className={`w-7 text-right text-base font-bold ${scoreColorClass}`}
      >
        {score !== null ? String(score) : '-'}
      </Text>
    );
  };

  return (
    <Card onPress={onPress} className="p-3.5">
      {/* Top Bar */}
      <View className="flex-row items-center justify-between gap-2 mb-3">
        <View className="flex-row items-center flex-1 flex-wrap gap-1.5">
          {Boolean(competitionLabel?.trim()) && (
            <Text
              numberOfLines={1}
              className="text-xs font-semibold text-emerald-400"
            >
              {competitionLabel}
            </Text>
          )}
          {Boolean(competitionLabel?.trim()) && Boolean(roundLabel) && (
            <Text className="text-xs text-slate-600">•</Text>
          )}
          {Boolean(roundLabel) && (
            <Text numberOfLines={1} className="text-xs font-medium text-slate-400 shrink">
              {roundLabel}
            </Text>
          )}
          {match.is_french_match && (
            <View className="px-1.5 py-0.5 rounded-full bg-blue-500/15 border border-blue-400/30">
              <Text className="text-[10px] font-bold text-blue-300 tracking-wide">FR</Text>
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

      {/* Team Rows */}
      <View className="gap-2">
        {/* Home Team */}
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center flex-1 min-w-0">
            <View
              style={{ backgroundColor: resolvedHomeColor }}
              className="w-1 h-5 rounded-full mr-2.5"
            />
            <TeamBadge
              name={match.home_team.name}
              shortName={match.home_team.short}
              logo={match.home_team.logo}
              color={resolvedHomeColor}
              size={24}
              isFrench={match.home_team.is_french}
            />
            <Text
              numberOfLines={1}
              className={`ml-2.5 text-sm flex-1 ${
                homeWon
                  ? 'font-bold text-slate-50'
                  : awayWon
                    ? 'font-medium text-slate-400'
                    : 'font-semibold text-slate-100'
              }`}
            >
              {match.home_team.name}
            </Text>
          </View>
          {renderScoreSlot(homeScore, homeWon, awayWon, true)}
        </View>

        {/* Away Team */}
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center flex-1 min-w-0">
            <View
              style={{ backgroundColor: resolvedAwayColor }}
              className="w-1 h-5 rounded-full mr-2.5"
            />
            <TeamBadge
              name={match.away_team.name}
              shortName={match.away_team.short}
              logo={match.away_team.logo}
              color={resolvedAwayColor}
              size={24}
              isFrench={match.away_team.is_french}
            />
            <Text
              numberOfLines={1}
              className={`ml-2.5 text-sm flex-1 ${
                awayWon
                  ? 'font-bold text-slate-50'
                  : homeWon
                    ? 'font-medium text-slate-400'
                    : 'font-semibold text-slate-100'
              }`}
            >
              {match.away_team.name}
            </Text>
          </View>
          {renderScoreSlot(awayScore, awayWon, homeWon, false)}
        </View>
      </View>

      {/* Optional Footer: Scorers & Penalties */}
      {showFooter && (
        <View className="mt-2.5 pt-2 border-t border-slate-800/80 flex-row items-center justify-between gap-2">
          {visibleGoals.length > 0 ? (
            <Text numberOfLines={1} className="text-[11px] text-slate-400 flex-1">
              {visibleGoals.map(formatGoalSummary).join(' · ')}
              {extraGoalsCount > 0 ? ` +${extraGoalsCount}` : ''}
            </Text>
          ) : (
            <View className="flex-1" />
          )}

          {Boolean(penaltiesLabel) && (
            <View className="px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30">
              <Text className="text-[10px] font-semibold text-emerald-400">
                TAB {penaltiesLabel}
              </Text>
            </View>
          )}
        </View>
      )}
    </Card>
  );
}
