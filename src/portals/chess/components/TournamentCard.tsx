import React from 'react';
import { Text, View } from 'react-native';
import { Calendar, MapPin, Trophy } from 'lucide-react-native';

import { Card, SpoilerText } from '@/ui';
import { flagCodeToEmoji, formatDisplayName, getCategoryMeta } from '../api';
import type { ChessMergedTournamentItem, ChessTournamentStatus } from '../types';
import { ChessCategoryBadge } from './ChessCategoryBadge';
import { TitleBadge } from './TitleBadge';

export interface TournamentCardProps {
  tournament: ChessMergedTournamentItem;
  spoilerHidden?: boolean;
  onPress?: () => void;
}

const FRENCH_MONTHS_SHORT = [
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
] as const;

function parseIsoDate(
  iso?: string,
): { year: number; month: number; day: number } | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatDateRange(debut?: string, fin?: string): string | null {
  const start = parseIsoDate(debut);
  const end = parseIsoDate(fin);

  if (!start && !end) {
    return debut || fin || null;
  }

  if (
    start &&
    (!end ||
      (start.year === end.year &&
        start.month === end.month &&
        start.day === end.day))
  ) {
    return `${start.day} ${FRENCH_MONTHS_SHORT[start.month - 1]} ${start.year}`;
  }

  if (!start && end) {
    return `${end.day} ${FRENCH_MONTHS_SHORT[end.month - 1]} ${end.year}`;
  }

  if (start && end) {
    if (start.year === end.year && start.month === end.month) {
      return `${start.day}–${end.day} ${FRENCH_MONTHS_SHORT[start.month - 1]} ${start.year}`;
    }
    if (start.year === end.year) {
      return `${start.day} ${FRENCH_MONTHS_SHORT[start.month - 1]} – ${end.day} ${FRENCH_MONTHS_SHORT[end.month - 1]} ${start.year}`;
    }
    return `${start.day} ${FRENCH_MONTHS_SHORT[start.month - 1]} ${start.year} – ${end.day} ${FRENCH_MONTHS_SHORT[end.month - 1]} ${end.year}`;
  }

  return null;
}

function TournamentStatusBadge({ status }: { status: ChessTournamentStatus }) {
  if (status === 'en_cours') {
    return (
      <View className="flex-row items-center rounded-full border border-red-500/40 bg-red-500/15 px-2 py-0.5">
        <View className="mr-1.5 h-1.5 w-1.5 rounded-full bg-red-500" />
        <Text className="text-[10px] font-bold uppercase tracking-wider text-red-400">
          En cours
        </Text>
      </View>
    );
  }

  if (status === 'a_venir') {
    return (
      <View className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5">
        <Text className="text-[10px] font-semibold uppercase tracking-wider text-blue-400">
          À venir
        </Text>
      </View>
    );
  }

  return (
    <View className="rounded-full border border-slate-700/80 bg-slate-800/80 px-2 py-0.5">
      <Text className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        Terminé
      </Text>
    </View>
  );
}

export function TournamentCard({
  tournament,
  spoilerHidden = false,
  onPress,
}: TournamentCardProps) {
  const categoryMeta = getCategoryMeta(tournament.categorie);
  const dateLabel = formatDateRange(tournament.debut, tournament.fin);

  const primaryPerson = tournament.vainqueur ?? tournament.leader ?? null;
  const primaryLabel =
    tournament.vainqueur || tournament.statut === 'termine'
      ? 'Vainqueur'
      : 'Leader';

  const primaryName = primaryPerson?.nom
    ? formatDisplayName(primaryPerson.nom)
    : '';
  const primaryFlag = primaryPerson?.drapeau
    ? flagCodeToEmoji(primaryPerson.drapeau)
    : '';
  const primaryScore =
    primaryPerson?.score !== null && primaryPerson?.score !== undefined
      ? `${primaryPerson.score} pts`
      : null;

  const spoilerSummary = primaryName
    ? [
        `${primaryLabel} :`,
        primaryFlag,
        primaryPerson?.titre,
        primaryName,
        primaryScore ? `(${primaryScore})` : null,
      ]
        .filter(Boolean)
        .join(' ')
    : '';

  return (
    <Card onPress={onPress} accentColor={categoryMeta.color}>
      {/* Top Row: Name + Category & Status */}
      <View className="flex-row items-start justify-between gap-2">
        <Text
          className="flex-1 text-base font-bold text-slate-50"
          numberOfLines={2}
        >
          {tournament.nom}
        </Text>

        <View className="shrink-0 flex-row items-center gap-1.5">
          <ChessCategoryBadge category={tournament.categorie} compact />
          <TournamentStatusBadge status={tournament.statut} />
        </View>
      </View>

      {/* Meta Row: Location, Dates & French players pill */}
      <View className="mt-2 flex-row flex-wrap items-center gap-x-3 gap-y-1.5">
        {tournament.lieu ? (
          <View className="flex-row items-center gap-1">
            <MapPin size={12} color="#94A3B8" />
            <Text className="text-xs text-slate-400" numberOfLines={1}>
              {tournament.lieu}
            </Text>
          </View>
        ) : null}

        {dateLabel ? (
          <View className="flex-row items-center gap-1">
            <Calendar size={12} color="#94A3B8" />
            <Text className="text-xs text-slate-400">{dateLabel}</Text>
          </View>
        ) : null}

        {tournament.nb_francais > 0 ? (
          <View className="flex-row items-center rounded-full border border-blue-400/35 bg-blue-500/15 px-2 py-0.5">
            <Text className="text-[10px] font-semibold text-blue-300">
              🇫🇷 {tournament.nb_francais} FR
            </Text>
          </View>
        ) : null}
      </View>

      {/* Leader / Winner Row */}
      {primaryPerson && primaryName ? (
        <View className="mt-3 border-t border-slate-800/80 pt-2.5">
          {spoilerHidden ? (
            <SpoilerText
              text={spoilerSummary}
              hidden={true}
              placeholder="Résultat masqué — toucher pour révéler"
              className="text-xs"
            />
          ) : (
            <View className="flex-row items-center gap-1.5">
              <Trophy size={13} color="#FBBF24" />
              <Text className="text-xs text-slate-400">{primaryLabel} :</Text>
              {primaryFlag ? (
                <Text className="text-xs">{primaryFlag}</Text>
              ) : null}
              <TitleBadge title={primaryPerson.titre} compact />
              <Text
                className="flex-1 text-xs font-semibold text-slate-100"
                numberOfLines={1}
              >
                {primaryName}
              </Text>
              {primaryScore ? (
                <Text className="text-xs font-semibold text-amber-300">
                  {primaryScore}
                </Text>
              ) : null}
            </View>
          )}
        </View>
      ) : null}
    </Card>
  );
}
