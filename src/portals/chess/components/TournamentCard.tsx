import React from 'react';
import { Text, TouchableOpacity, View, type ViewStyle } from 'react-native';

import { COLORS, RADIUS, SpoilerText, TABULAR_NUMS } from '@/ui';
import { flagCodeToEmoji, formatDisplayName, getCategoryMeta } from '../api';
import type { ChessMergedTournamentItem, ChessTournamentStatus } from '../types';

export interface TournamentCardProps {
  tournament: ChessMergedTournamentItem;
  spoilerHidden?: boolean;
  onPress?: () => void;
}

function TournamentStatusBadge({ status }: { status: ChessTournamentStatus }) {
  if (status === 'en_cours') {
    return (
      <View
        style={{
          borderRadius: RADIUS.pill,
          borderWidth: 1,
          borderColor: 'rgba(16, 185, 129, 0.35)',
          backgroundColor: 'rgba(16, 185, 129, 0.16)',
          paddingHorizontal: 7,
          paddingVertical: 2,
        }}
      >
        <Text
          style={{
            fontSize: 10.5,
            fontWeight: '700',
            color: '#34D399',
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
          backgroundColor: 'rgba(56, 189, 248, 0.14)',
          paddingHorizontal: 7,
          paddingVertical: 2,
        }}
      >
        <Text
          style={{
            fontSize: 10.5,
            fontWeight: '700',
            color: '#38BDF8',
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
        backgroundColor: 'rgba(148, 163, 184, 0.14)',
        paddingHorizontal: 7,
        paddingVertical: 2,
      }}
    >
      <Text
        style={{
          fontSize: 10.5,
          fontWeight: '700',
          color: COLORS.textMuted,
        }}
      >
        Terminé
      </Text>
    </View>
  );
}

const MINI_PILL_STYLE: ViewStyle = {
  flexDirection: 'row',
  alignItems: 'center',
  borderRadius: 6,
  backgroundColor: '#202B3D',
  paddingHorizontal: 7,
  paddingVertical: 2.5,
};

export function TournamentCard({
  tournament,
  spoilerHidden = false,
  onPress,
}: TournamentCardProps) {
  const categoryMeta = getCategoryMeta(tournament.categorie);

  const primaryPerson = tournament.leader ?? tournament.vainqueur ?? null;
  const primaryName = primaryPerson?.nom
    ? formatDisplayName(primaryPerson.nom)
    : '';
  const primaryFlag = primaryPerson?.drapeau
    ? flagCodeToEmoji(primaryPerson.drapeau)
    : '';

  const subtitleParts: string[] = [];
  if (categoryMeta.label) subtitleParts.push(categoryMeta.label);
  if (tournament.lieu) subtitleParts.push(tournament.lieu);
  if (tournament.debut) subtitleParts.push(tournament.debut.slice(0, 7));
  const subtitle = subtitleParts.join(' · ');

  const hasRoundOrPlayers = Boolean(
    tournament.ronde_courante || tournament.nb_joueurs > 0,
  );
  const hasLeader = Boolean(primaryPerson && primaryName);
  const hasFrench = tournament.nb_francais > 0;
  const hasAnyPills = hasRoundOrPlayers || hasLeader || hasFrench;

  const containerStyle: ViewStyle = {
    backgroundColor: '#151C28',
    borderWidth: 1,
    borderColor: '#263248',
    borderLeftWidth: 3,
    borderLeftColor: categoryMeta.color,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
  };

  const content = (
    <>
      {/* Top Row: Bold name + subtitle (left), ONLY status badge (right) */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{
              fontSize: 15,
              fontWeight: '700',
              color: COLORS.text,
            }}
            numberOfLines={2}
          >
            {tournament.nom}
          </Text>
          {subtitle ? (
            <Text
              style={[
                TABULAR_NUMS,
                {
                  marginTop: 2,
                  fontSize: 11.5,
                  color: COLORS.textMuted,
                },
              ]}
              numberOfLines={1}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        <View style={{ flexShrink: 0 }}>
          <TournamentStatusBadge status={tournament.statut} />
        </View>
      </View>

      {/* Bottom .focus-pills flex-wrap row */}
      {hasAnyPills ? (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 6,
            marginTop: 8,
          }}
        >
          {tournament.ronde_courante ? (
            <View style={MINI_PILL_STYLE}>
              <Text
                style={[
                  TABULAR_NUMS,
                  { fontSize: 11, color: COLORS.textMuted },
                ]}
              >
                <Text style={{ fontWeight: '700', color: COLORS.text }}>
                  {tournament.ronde_courante}
                </Text>
                {tournament.nb_rondes
                  ? ` (${tournament.rondes_finies ?? 0}/${tournament.nb_rondes})`
                  : ''}
              </Text>
            </View>
          ) : tournament.nb_joueurs > 0 ? (
            <View style={MINI_PILL_STYLE}>
              <Text
                style={[
                  TABULAR_NUMS,
                  { fontSize: 11, color: COLORS.textMuted },
                ]}
              >
                {tournament.nb_joueurs} joueurs
              </Text>
            </View>
          ) : null}

          {hasLeader && primaryPerson ? (
            spoilerHidden ? (
              <View style={MINI_PILL_STYLE}>
                <SpoilerText
                  value={`${tournament.statut === 'termine' ? '🏆' : 'Leader'} ${primaryName}`}
                  hidden={true}
                  placeholder={
                    tournament.statut === 'termine' ? '🏆 Masqué' : 'Leader masqué'
                  }
                  className="text-[11px]"
                />
              </View>
            ) : (
              <View style={MINI_PILL_STYLE}>
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 11, color: COLORS.textMuted },
                  ]}
                  numberOfLines={1}
                >
                  {tournament.statut === 'termine' ? '🏆' : 'Leader'}{' '}
                  {primaryFlag ? `${primaryFlag} ` : ''}
                  <Text style={{ fontWeight: '700', color: COLORS.text }}>
                    {primaryName}
                  </Text>
                  {primaryPerson.score != null ? ` (${primaryPerson.score})` : ''}
                </Text>
              </View>
            )
          ) : null}

          {hasFrench ? (
            <View style={MINI_PILL_STYLE}>
              <Text
                style={[
                  TABULAR_NUMS,
                  { fontSize: 11, color: COLORS.textMuted },
                ]}
              >
                🇫🇷{' '}
                <Text style={{ fontWeight: '700', color: COLORS.text }}>
                  {tournament.nb_francais}
                </Text>{' '}
                FRA
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.78}
        style={containerStyle}
      >
        {content}
      </TouchableOpacity>
    );
  }

  return <View style={containerStyle}>{content}</View>;
}
