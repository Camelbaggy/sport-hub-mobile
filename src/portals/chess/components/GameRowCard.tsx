import React from 'react';
import { Text, TouchableOpacity, View, type ViewStyle } from 'react-native';

import { COLORS, ScorePill, SpoilerText, TABULAR_NUMS } from '@/ui';
import { flagCodeToEmoji, formatDisplayName } from '../api';
import type { ChessGame, ChessGameResult, ChessPlayerInGame } from '../types';
import { TitleBadge } from './TitleBadge';

export interface GameRowCardProps {
  game: ChessGame;
  spoilerHidden?: boolean;
  onPress?: () => void;
  showBoardNumber?: boolean;
}

function formatResultLabel(result: ChessGameResult): string {
  if (result === '1/2-1/2') return '½-½';
  if (result === '*') return 'LIVE';
  return result;
}

function PlayerLine({
  player,
  side,
  isWinner,
}: {
  player: ChessPlayerInGame;
  side: 'white' | 'black';
  isWinner: boolean;
}) {
  const flag = flagCodeToEmoji(player.drapeau || player.fed);
  const displayName = formatDisplayName(player.nom);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 }}>
      <View
        style={{
          width: 9,
          height: 9,
          borderRadius: 2,
          borderWidth: 1,
          backgroundColor: side === 'white' ? '#F8FAFC' : '#1E293B',
          borderColor: '#475569',
        }}
      />
      {flag ? <Text style={{ fontSize: 12 }}>{flag}</Text> : null}
      <TitleBadge title={player.titre} compact />
      <Text
        style={{
          flex: 1,
          fontSize: 14,
          fontWeight: isWinner ? '700' : '600',
          color: isWinner ? '#FFFFFF' : COLORS.text,
        }}
        numberOfLines={1}
      >
        {displayName}
      </Text>
      {player.elo != null ? (
        <Text
          style={[
            TABULAR_NUMS,
            {
              fontSize: 12,
              color: COLORS.textMuted,
              fontWeight: '500',
            },
          ]}
        >
          {player.elo}
        </Text>
      ) : null}
    </View>
  );
}

export function GameRowCard({
  game,
  spoilerHidden = false,
  onPress,
}: GameRowCardProps) {
  const isLive = game.statut === 'en_cours' || Boolean(game.direct);
  const resultLabel = formatResultLabel(game.resultat);
  const shouldMaskResult = spoilerHidden && game.resultat !== '*';

  const whiteWon = !shouldMaskResult && game.resultat === '1-0';
  const blackWon = !shouldMaskResult && game.resultat === '0-1';

  const pb = game.analyse?.blancs?.precision;
  const pn = game.analyse?.noirs?.precision;
  const metaParts: string[] = [];
  if (game.nb_coups > 0) {
    metaParts.push(`${game.nb_coups} c.`);
  }
  if (!shouldMaskResult && pb != null && pn != null) {
    metaParts.push(`${Math.round(pb)}/${Math.round(pn)}%`);
  }
  const metaLabel = metaParts.join(' · ');

  const containerStyle: ViewStyle = {
    backgroundColor: '#151C28',
    borderWidth: 1,
    borderColor: '#263248',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    ...(game.est_francais
      ? {
          borderLeftWidth: 3,
          borderLeftColor: '#60A5FA',
        }
      : {}),
  };

  const content = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
      }}
    >
      <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
        <PlayerLine player={game.blancs} side="white" isWinner={whiteWon} />
        <PlayerLine player={game.noirs} side="black" isWinner={blackWon} />
      </View>

      <View
        style={{
          flexShrink: 0,
          alignItems: 'flex-end',
          justifyContent: 'center',
          gap: 3,
        }}
      >
        {shouldMaskResult ? (
          <SpoilerText
            value={resultLabel}
            hidden={true}
            placeholder="Masqué"
            className="px-2 py-1 text-xs"
          />
        ) : (
          <ScorePill value={resultLabel} live={isLive} minWidth={48} />
        )}
        {metaLabel ? (
          <Text
            style={[
              TABULAR_NUMS,
              { fontSize: 11, color: COLORS.textMuted },
            ]}
          >
            {metaLabel}
          </Text>
        ) : null}
      </View>
    </View>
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
