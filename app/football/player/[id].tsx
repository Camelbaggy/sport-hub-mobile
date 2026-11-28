import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  Share,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calendar,
  Info,
  Share2,
  Shield,
  Trophy,
} from 'lucide-react-native';

import {
  fetchInternationalPlayer,
  flagCodeToEmoji,
} from '@/portals/football/api';

function paramStr(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0]?.trim() ?? '';
  return val?.trim() ?? '';
}

function getInitials(name: string): string {
  const words = name
    .trim()
    .split(/[\s\-']+/)
    .filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

function formatPlayerStatLabel(key: string): string {
  const labels: Record<string, string> = {
    matchs: 'Matchs',
    matches: 'Matchs',
    titularisations: 'Titularisations',
    starts: 'Titularisations',
    minutes: 'Minutes',
    buts: 'Buts',
    goals: 'Buts',
    passes_decisives: 'Passes D.',
    assists: 'Passes D.',
    passes: 'Passes',
    tirs: 'Tirs',
    tirs_cadres: 'Tirs cadrés',
    xg: 'xG',
    xa: 'xA',
    cartons_jaunes: 'Cartons J.',
    yellow_cards: 'Cartons J.',
    cartons_rouges: 'Cartons R.',
    red_cards: 'Cartons R.',
    arrets: 'Arrêts',
    saves: 'Arrêts',
    clean_sheets: 'Clean sheets',
    note_moyenne: 'Note moy.',
  };
  return labels[key.toLowerCase()] ?? key.replace(/_/g, ' ');
}

function formatBirthDate(raw?: string): string {
  if (!raw) return '';
  const parts = raw.slice(0, 10).split('-');
  if (parts.length !== 3) return raw;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export default function FootballPlayerScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    id: string;
    name?: string;
    pos?: string;
    flag?: string;
    team?: string;
  }>();

  const playerId = paramStr(params.id);
  const fallbackName = paramStr(params.name);
  const fallbackPos = paramStr(params.pos);
  const fallbackFlag = paramStr(params.flag);
  const fallbackTeam = paramStr(params.team);

  const [photoFailed, setPhotoFailed] = useState(false);

  const playerQuery = useQuery({
    queryKey: ['football', 'player', playerId],
    queryFn: () => fetchInternationalPlayer(playerId),
    enabled: playerId.length > 0,
    staleTime: 15 * 60 * 1000,
  });

  const player = playerQuery.data;

  useEffect(() => {
    setPhotoFailed(false);
  }, [player?.photo]);

  const displayName = player?.nom || fallbackName || `Joueur #${playerId}`;
  const displayPos = player?.poste_fr || player?.poste || fallbackPos;
  const displayFlag = flagCodeToEmoji(player?.drapeau || fallbackFlag);
  const displayNationality = player?.nationalite || '';
  const photoUri = player?.photo?.trim();
  const showPhoto = Boolean(photoUri && !photoFailed);

  const totalEntries = player?.total
    ? Object.entries(player.total).filter(([, v]) => typeof v === 'number')
    : [];

  const cumulsEntries = player?.cumuls ? Object.entries(player.cumuls) : [];

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/football');
    }
  };

  const handleShare = async () => {
    if (!playerId) return;
    const deepLink = `sporthub://football/player/${encodeURIComponent(playerId)}`;
    try {
      await Share.share({
        title: displayName,
        message: `${displayName}\n${deepLink}`,
        url: deepLink,
      });
    } catch {
      // Dismissed
    }
  };

  const handleOpenTeam = (team: { id: string; nom: string; type: string }) => {
    const isSelection =
      team.type === 'selection' ||
      (!team.id.toLowerCase().startsWith('espn-') && /^[A-Z]{3}$/.test(team.id.trim()));
    if (isSelection) {
      router.push(`/football/selection/${encodeURIComponent(team.id.trim().toUpperCase())}`);
    } else {
      router.push(`/football/club/${encodeURIComponent(team.id)}`);
    }
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-950">
      {/* Top Bar */}
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-800/80 bg-slate-950">
        <Pressable
          onPress={handleBack}
          style={({ pressed }) => (pressed ? { opacity: 0.7 } : undefined)}
          className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <ArrowLeft size={18} color="#F8FAFC" />
        </Pressable>

        <Text className="flex-1 mx-3 text-center text-sm font-bold text-slate-100" numberOfLines={1}>
          {displayName}
        </Text>

        <Pressable
          onPress={() => void handleShare()}
          style={({ pressed }) => (pressed ? { opacity: 0.7 } : undefined)}
          className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          accessibilityRole="button"
          accessibilityLabel="Partager la fiche joueur"
        >
          <Share2 size={16} color="#F8FAFC" />
        </Pressable>
      </View>

      {playerQuery.isLoading ? (
        <View className="flex-1 items-center justify-center p-8">
          <ActivityIndicator size="large" color="#10B981" />
          <Text className="text-sm text-slate-400 mt-3">Chargement de la fiche joueur...</Text>
        </View>
      ) : (
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Player Hero Card */}
          <View className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden mb-4">
            <View className="h-1.5 w-full bg-emerald-500" />
            <View className="p-5 items-center">
              {/* Avatar / Photo */}
              <View className="w-24 h-24 rounded-full bg-slate-800 border-2 border-emerald-500/40 overflow-hidden items-center justify-center mb-3.5">
                {showPhoto ? (
                  <Image
                    source={{ uri: photoUri }}
                    style={{ width: '100%', height: '100%' }}
                    resizeMode="cover"
                    onError={() => setPhotoFailed(true)}
                  />
                ) : (
                  <Text className="text-2xl font-extrabold text-emerald-300">
                    {getInitials(displayName)}
                  </Text>
                )}
              </View>

              <Text className="text-xl font-extrabold text-white text-center">
                {displayName}
              </Text>

              {/* Position + Number */}
              <View className="flex-row items-center flex-wrap justify-center gap-2 mt-2">
                {displayPos ? (
                  <View className="bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-1 rounded-full">
                    <Text className="text-xs font-semibold text-emerald-300">{displayPos}</Text>
                  </View>
                ) : null}
                {player?.numero ? (
                  <View className="bg-slate-800 border border-slate-700 px-2.5 py-1 rounded-full">
                    <Text className="text-xs font-bold text-slate-200">#{player.numero}</Text>
                  </View>
                ) : null}
              </View>

              {/* Nationality & Birthdate */}
              <View className="flex-row items-center flex-wrap justify-center gap-3 mt-3">
                {(displayFlag || displayNationality) && (
                  <Text className="text-xs text-slate-300">
                    {displayFlag ? `${displayFlag} ` : ''}
                    {displayNationality}
                  </Text>
                )}
                {player?.naissance && (
                  <View className="flex-row items-center gap-1">
                    <Calendar size={12} color="#94A3B8" />
                    <Text className="text-xs text-slate-400">
                      Né le {formatBirthDate(player.naissance)}
                    </Text>
                  </View>
                )}
              </View>

              {/* Teams chips */}
              {Array.isArray(player?.equipes) && player.equipes.length > 0 ? (
                <View className="flex-row flex-wrap justify-center gap-2 mt-4 pt-3.5 border-t border-slate-800/80 w-full">
                  {player.equipes.map((eq, idx) => (
                    <Pressable
                      key={`${eq.id}-${idx}`}
                      onPress={() => handleOpenTeam(eq)}
                      style={({ pressed }) => (pressed ? { opacity: 0.75 } : undefined)}
                      className="flex-row items-center bg-slate-950 border border-slate-700/80 rounded-full px-3 py-1.5"
                    >
                      <Shield size={12} color="#10B981" />
                      <Text className="text-xs font-semibold text-slate-200 ml-1.5">
                        {eq.nom}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : fallbackTeam ? (
                <View className="flex-row justify-center mt-4 pt-3.5 border-t border-slate-800/80 w-full">
                  <View className="flex-row items-center bg-slate-950 border border-slate-800 rounded-full px-3 py-1.5">
                    <Shield size={12} color="#94A3B8" />
                    <Text className="text-xs font-semibold text-slate-300 ml-1.5">
                      {fallbackTeam}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>
          </View>

          {/* Fallback note when not in international players index */}
          {!player && (
            <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-4 flex-row items-start">
              <View className="w-8 h-8 rounded-full bg-slate-800 items-center justify-center mr-3 mt-0.5">
                <Info size={16} color="#94A3B8" />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-semibold text-slate-200 mb-1">
                  Fiche internationale non disponible
                </Text>
                <Text className="text-xs text-slate-400 leading-5">
                  Ce joueur ne figure pas encore dans l&apos;index détaillé des compétitions
                  internationales. Les informations affichées proviennent du contexte du match ou de
                  l&apos;effectif.
                </Text>
              </View>
            </View>
          )}

          {/* Total Stats Cards */}
          {totalEntries.length > 0 && (
            <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-4">
              <Text className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-3">
                Bilan cumulé
              </Text>
              <View className="flex-row flex-wrap gap-2.5">
                {totalEntries.map(([key, val]) => (
                  <View
                    key={key}
                    className="bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-2.5 min-w-[98px] flex-grow"
                  >
                    <Text className="text-[11px] text-slate-400" numberOfLines={1}>
                      {formatPlayerStatLabel(key)}
                    </Text>
                    <Text className="text-lg font-extrabold text-white mt-0.5">
                      {Number.isInteger(val) ? val : val.toFixed(2)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Per-competition cumuls breakdown */}
          {cumulsEntries.length > 0 && (
            <View className="gap-3">
              <Text className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">
                Détail par compétition
              </Text>
              {cumulsEntries.map(([compKey, stats]) => {
                const statItems = Object.entries(stats).filter(([, v]) => typeof v === 'number');
                if (statItems.length === 0) return null;
                return (
                  <View
                    key={compKey}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-4"
                  >
                    <View className="flex-row items-center gap-2 mb-3">
                      <Trophy size={15} color="#10B981" />
                      <Text className="text-sm font-bold text-slate-100">
                        {compKey.toUpperCase()}
                      </Text>
                    </View>
                    <View className="flex-row flex-wrap gap-2">
                      {statItems.map(([k, v]) => (
                        <View
                          key={k}
                          className="bg-slate-950/80 border border-slate-800 rounded-lg px-2.5 py-1.5 min-w-[88px]"
                        >
                          <Text className="text-[10px] text-slate-400" numberOfLines={1}>
                            {formatPlayerStatLabel(k)}
                          </Text>
                          <Text className="text-sm font-bold text-slate-100">
                            {Number.isInteger(v) ? v : v.toFixed(2)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
