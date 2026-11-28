import React from 'react';
import { Text, View } from 'react-native';

import { Card, SpoilerText } from '@/ui';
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
  if (result === '*') return 'En cours';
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
    <View className="flex-row items-center gap-1.5">
      <View
        className={`h-2.5 w-2.5 rounded-sm border ${
          side === 'white'
            ? 'border-slate-400 bg-slate-100'
            : 'border-slate-500 bg-slate-800'
        }`}
      />
      {flag ? <Text className="text-xs">{flag}</Text> : null}
      <TitleBadge title={player.titre} compact />
      <Text
        className={`flex-1 text-sm ${
          isWinner
            ? 'font-bold text-slate-50'
            : 'font-medium text-slate-200'
        }`}
        numberOfLines={1}
      >
        {displayName}
      </Text>
      {player.elo != null ? (
        <Text className="text-xs font-mono text-slate-400">{player.elo}</Text>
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

  return (
    <Card
      onPress={onPress}
      accentColor={game.est_francais ? '#60A5FA' : undefined}
      className={game.est_francais ? 'border-blue-400/40' : ''}
    >
      {/* Top Row: Board number, French badge, Live/Finished status */}
      <View className="mb-2 flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2">
          {showBoardNumber && game.echiquier > 0 ? (
            <Text className="text-xs font-semibold text-slate-400">
              Éch. {game.echiquier}
            </Text>
          ) : null}
          {game.est_francais ? (
            <View className="rounded-full border border-blue-400/40 bg-blue-500/15 px-1.5 py-0.5">
              <Text className="text-[10px] font-bold text-blue-300">🇫🇷 FR</Text>
            </View>
          ) : null}
        </View>

        {isLive ? (
          <View className="flex-row items-center rounded-full border border-red-500/40 bg-red-500/15 px-2 py-0.5">
            <View className="mr-1.5 h-1.5 w-1.5 rounded-full bg-red-500" />
            <Text className="text-[10px] font-bold uppercase tracking-wider text-red-400">
              En direct
            </Text>
          </View>
        ) : (
          <View className="rounded-full border border-slate-700/80 bg-slate-800/80 px-2 py-0.5">
            <Text className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Terminée
            </Text>
          </View>
        )}
      </View>

      {/* Middle Row: Players & Result */}
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1 gap-1.5">
          <PlayerLine
            player={game.blancs}
            side="white"
            isWinner={whiteWon}
          />
          <PlayerLine
            player={game.noirs}
            side="black"
            isWinner={blackWon}
          />
        </View>

        <View className="shrink-0 items-end justify-center">
          {shouldMaskResult ? (
            <SpoilerText
              text={resultLabel}
              hidden={true}
              placeholder="Masqué"
              className="px-2 py-1 text-xs"
            />
          ) : (
            <View className="rounded-lg border border-slate-700/80 bg-slate-800/90 px-2.5 py-1.5">
              <Text
                className={`text-xs font-bold ${
                  isLive ? 'text-red-400' : 'text-slate-100'
                }`}
              >
                {resultLabel}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Footer Row: Opening / ECO & Move count */}
      {(openingLabel || game.nb_coups > 0) && (
        <View className="mt-2.5 flex-row items-center justify-between gap-2 border-t border-slate-800/80 pt-2">
          <Text
            className="flex-1 text-xs text-slate-400"
            numberOfLines={1}
          >
            {openingLabel || 'Ouverture inconnue'}
          </Text>
          {game.nb_coups > 0 ? (
            <Text className="shrink-0 text-xs text-slate-500">
              {game.nb_coups} coup{game.nb_coups > 1 ? 's' : ''}
            </Text>
          ) : null}
        </View>
      )}
    </Card>
  );
}
