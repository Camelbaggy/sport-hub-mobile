import React from 'react';
import { Text, View } from 'react-native';
import { Calendar, MapPin, Trophy } from 'lucide-react-native';

import { Card, COLORS, RADIUS, SpoilerText, TABULAR_NUMS } from '@/ui';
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
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderRadius: RADIUS.pill,
          borderWidth: 1,
          borderColor: 'rgba(16, 185, 129, 0.42)',
          backgroundColor: COLORS.winSoft,
          paddingHorizontal: 7,
          paddingVertical: 2,
        }}
      >
        <View
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: COLORS.win,
            marginRight: 5,
          }}
        />
        <Text
          style={{
            fontSize: 10,
            fontWeight: '700',
            textTransform: 'uppercase',
            letterSpacing: 0.5,
            color: COLORS.winText,
          }}
        >
          En cours
        </Text>
      </View>
    );
  }

  if (status === 'a_venir') {
    return (
      <View
        style={{
          borderRadius: RADIUS.pill,
          borderWidth: 1,
          borderColor: 'rgba(56, 189, 248, 0.38)',
          backgroundColor: COLORS.primarySoft,
          paddingHorizontal: 7,
          paddingVertical: 2,
        }}
      >
        <Text
          style={{
            fontSize: 10,
            fontWeight: '700',
            textTransform: 'uppercase',
            letterSpacing: 0.5,
            color: COLORS.primary,
          }}
        >
          À venir
        </Text>
      </View>
    );
  }

  return (
    <View
      style={{
        borderRadius: RADIUS.pill,
        borderWidth: 1,
        borderColor: COLORS.border,
        backgroundColor: COLORS.surfaceElevated,
        paddingHorizontal: 7,
        paddingVertical: 2,
      }}
    >
      <Text
        style={{
          fontSize: 10,
          fontWeight: '700',
          textTransform: 'uppercase',
          letterSpacing: 0.5,
          color: COLORS.textMuted,
        }}
      >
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
    <Card onPress={onPress} accentColor={categoryMeta.color} compact>
      {/* Top Row: Name + Category & Status */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <Text
          style={{
            flex: 1,
            fontSize: 15,
            fontWeight: '700',
            color: COLORS.text,
            letterSpacing: -0.2,
          }}
          numberOfLines={2}
        >
          {tournament.nom}
        </Text>

        <View
          style={{
            flexShrink: 0,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <ChessCategoryBadge category={tournament.categorie} compact />
          <TournamentStatusBadge status={tournament.statut} />
        </View>
      </View>

      {/* Meta Row: Location, Dates & French players pill */}
      <View
        style={{
          marginTop: 7,
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          columnGap: 10,
          rowGap: 5,
        }}
      >
        {tournament.lieu ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <MapPin size={12} color={COLORS.textMuted} />
            <Text
              style={{ fontSize: 12, color: COLORS.textMuted }}
              numberOfLines={1}
            >
              {tournament.lieu}
            </Text>
          </View>
        ) : null}

        {dateLabel ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Calendar size={12} color={COLORS.textMuted} />
            <Text
              style={[TABULAR_NUMS, { fontSize: 12, color: COLORS.textMuted }]}
            >
              {dateLabel}
            </Text>
          </View>
        ) : null}

        {tournament.nb_francais > 0 ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              borderRadius: RADIUS.pill,
              borderWidth: 1,
              borderColor: 'rgba(96, 165, 250, 0.38)',
              backgroundColor: COLORS.frenchSoft,
              paddingHorizontal: 7,
              paddingVertical: 1.5,
            }}
          >
            <Text
              style={[
                TABULAR_NUMS,
                { fontSize: 10, fontWeight: '700', color: COLORS.french },
              ]}
            >
              🇫🇷 {tournament.nb_francais} FR
            </Text>
          </View>
        ) : null}
      </View>

      {/* Leader / Winner Row */}
      {primaryPerson && primaryName ? (
        <View
          style={{
            marginTop: 10,
            borderTopWidth: 1,
            borderTopColor: COLORS.borderSubtle,
            paddingTop: 8,
          }}
        >
          {spoilerHidden ? (
            <SpoilerText
              value={spoilerSummary}
              hidden={true}
              placeholder="Résultat masqué — toucher pour révéler"
              className="text-xs"
            />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Trophy size={13} color={COLORS.elo} />
              <Text style={{ fontSize: 12, color: COLORS.textMuted }}>
                {primaryLabel} :
              </Text>
              {primaryFlag ? (
                <Text style={{ fontSize: 12 }}>{primaryFlag}</Text>
              ) : null}
              <TitleBadge title={primaryPerson.titre} compact />
              <Text
                style={{
                  flex: 1,
                  fontSize: 12.5,
                  fontWeight: '700',
                  color: COLORS.text,
                }}
                numberOfLines={1}
              >
                {primaryName}
              </Text>
              {primaryScore ? (
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 12, fontWeight: '700', color: COLORS.elo },
                  ]}
                >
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
