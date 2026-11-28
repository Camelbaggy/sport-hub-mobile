import React from 'react';
import { Pressable, Text, View, type ViewStyle } from 'react-native';

import { COLORS, RADIUS, ScorePill, SpoilerText, TABULAR_NUMS } from '@/ui';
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
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View
        style={{
          width: 9,
          height: 9,
          borderRadius: 2,
          borderWidth: 1,
          backgroundColor: side === 'white' ? COLORS.text : COLORS.bg,
          borderColor: side === 'white' ? COLORS.textMuted : '#475569',
        }}
      />
      {flag ? <Text style={{ fontSize: 12 }}>{flag}</Text> : null}
      <TitleBadge title={player.titre} compact />
      <Text
        style={{
          flex: 1,
          fontSize: 14,
          fontWeight: isWinner ? '700' : '500',
          color: isWinner
            ? COLORS.text
            : player.francais
              ? '#BFDBFE'
              : COLORS.textSecondary,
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
              fontSize: 11.5,
              color: COLORS.textMuted,
              fontWeight: '600',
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
  showBoardNumber = true,
}: GameRowCardProps) {
  const isLive = game.statut === 'en_cours' || Boolean(game.direct);
  const resultLabel = formatResultLabel(game.resultat);
  const shouldMaskResult = spoilerHidden && game.resultat !== '*';

  const whiteWon = !shouldMaskResult && game.resultat === '1-0';
  const blackWon = !shouldMaskResult && game.resultat === '0-1';

  const openingLabel = [game.eco, game.ouverture].filter(Boolean).join(' · ');

  const containerStyle: ViewStyle = {
    backgroundColor: game.est_francais ? '#162033' : COLORS.surface,
    borderWidth: 1,
    borderColor: game.est_francais ? COLORS.borderFrench : COLORS.border,
    borderRadius: RADIUS.tile,
    paddingVertical: 10,
    paddingHorizontal: 12,
    ...(game.est_francais
      ? {
          borderLeftWidth: 3,
          borderLeftColor: COLORS.french,
        }
      : {}),
  };

  const content = (
    <>
      {/* Main Row: 2 stacked player lines (left) + ScorePill & meta (right) */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <View style={{ flex: 1, gap: 5, minWidth: 0 }}>
          <PlayerLine player={game.blancs} side="white" isWinner={whiteWon} />
          <PlayerLine player={game.noirs} side="black" isWinner={blackWon} />
        </View>

        <View
          style={{
            flexShrink: 0,
            alignItems: 'flex-end',
            justifyContent: 'center',
            gap: 4,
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
            <ScorePill value={resultLabel} live={isLive} minWidth={50} />
          )}
          {game.nb_coups > 0 ? (
            <Text
              style={[
                TABULAR_NUMS,
                { fontSize: 10.5, color: COLORS.textMuted, fontWeight: '600' },
              ]}
            >
              {game.nb_coups} coup{game.nb_coups > 1 ? 's' : ''}
            </Text>
          ) : null}
        </View>
      </View>

      {/* Compact Footer: Board number, French tag & Opening / ECO */}
      {(openingLabel || (showBoardNumber && game.echiquier > 0) || game.est_francais) && (
        <View
          style={{
            marginTop: 8,
            paddingTop: 6,
            borderTopWidth: 1,
            borderTopColor: COLORS.borderSubtle,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              flexShrink: 0,
            }}
          >
            {showBoardNumber && game.echiquier > 0 ? (
              <Text
                style={[
                  TABULAR_NUMS,
                  { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
                ]}
              >
                Éch. {game.echiquier}
              </Text>
            ) : null}
            {game.est_francais ? (
              <View
                style={{
                  borderRadius: RADIUS.pill,
                  borderWidth: 1,
                  borderColor: 'rgba(96, 165, 250, 0.38)',
                  backgroundColor: COLORS.frenchSoft,
                  paddingHorizontal: 6,
                  paddingVertical: 1,
                }}
              >
                <Text
                  style={{
                    fontSize: 9.5,
                    fontWeight: '700',
                    color: COLORS.french,
                  }}
                >
                  🇫🇷 FR
                </Text>
              </View>
            ) : null}
          </View>

          {openingLabel ? (
            <Text
              style={{
                flex: 1,
                fontSize: 11,
                color: COLORS.textMuted,
                textAlign: 'right',
              }}
              numberOfLines={1}
            >
              {openingLabel}
            </Text>
          ) : null}
        </View>
      )}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          containerStyle,
          pressed ? { backgroundColor: COLORS.surfaceHover } : undefined,
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return <View style={containerStyle}>{content}</View>;
}
