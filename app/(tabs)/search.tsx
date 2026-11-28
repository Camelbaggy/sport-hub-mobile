import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { type Href, useRouter } from 'expo-router';
import { Search, Star, X } from 'lucide-react-native';

import {
  getPortal,
  searchAllPortals,
  type SearchableEntity,
} from '@/portals';
import { useFavorites, usePreferences } from '@/store';
import { Badge, Card, EmptyState, PortalIcon } from '@/ui';

type SportFilter = 'all' | 'football' | 'cycling' | 'chess';

const SPORT_FILTERS: Array<{ key: SportFilter; label: string; color?: string }> = [
  { key: 'all', label: 'Tous' },
  { key: 'football', label: 'Football', color: '#10B981' },
  { key: 'cycling', label: 'Cyclisme', color: '#F59E0B' },
  { key: 'chess', label: 'Échecs', color: '#8B5CF6' },
];

export default function SearchScreen() {
  const router = useRouter();
  const { enabledPortals } = usePreferences();
  const { toggleFavorite, isFavorite } = useFavorites();

  const [rawQuery, setRawQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedSport, setSelectedSport] = useState<SportFilter>('all');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(rawQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [rawQuery]);

  const targetPortals =
    selectedSport === 'all' ? enabledPortals : [selectedSport];

  const { data: results = [], isLoading, isFetching } = useQuery({
    queryKey: ['universal-search', debouncedQuery, targetPortals],
    queryFn: () => searchAllPortals(debouncedQuery, targetPortals),
  });

  const renderItem = ({ item }: { item: SearchableEntity }) => {
    const portal = getPortal(item.sport);
    const accentColor = portal?.accentColor ?? '#3B82F6';
    const favorited = isFavorite(item.sport, item.entityType, item.id);

    return (
      <Card
        className="mb-3"
        onPress={() => {
          const target = item.deepLink || portal?.route;
          if (target) {
            router.push(target as Href);
          }
        }}
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center flex-1 mr-3">
            <View
              style={{ backgroundColor: `${accentColor}20` }}
              className="w-10 h-10 rounded-xl items-center justify-center mr-3"
            >
              <PortalIcon
                icon={portal?.icon ?? item.sport}
                color={accentColor}
                size={20}
              />
            </View>

            <View className="flex-1">
              <View className="flex-row items-center gap-2 flex-wrap">
                {item.flag && <Text className="text-sm">{item.flag}</Text>}
                <Text
                  className="text-sm font-semibold text-slate-50"
                  numberOfLines={1}
                >
                  {item.name}
                </Text>
                {item.badge && (
                  <Badge
                    variant="neutral"
                    color={accentColor}
                    label={item.badge}
                  />
                )}
              </View>
              {item.subtitle && (
                <Text
                  className="text-xs text-slate-400 mt-0.5"
                  numberOfLines={1}
                >
                  {item.subtitle}
                </Text>
              )}
            </View>
          </View>

          <Pressable
            onPress={() => {
              void toggleFavorite({
                sport: item.sport,
                entityType: item.entityType,
                entityId: item.id,
                entityName: item.name,
                metadata: item.metadata,
              });
            }}
            hitSlop={8}
            accessibilityLabel={
              favorited ? 'Retirer des favoris' : 'Ajouter aux favoris'
            }
            className={`w-10 h-10 rounded-xl items-center justify-center border ${
              favorited
                ? 'bg-amber-500/15 border-amber-500/40'
                : 'bg-slate-800/80 border-slate-700'
            }`}
          >
            <Star
              size={18}
              color={favorited ? '#FBBF24' : '#94A3B8'}
              fill={favorited ? '#FBBF24' : 'transparent'}
            />
          </Pressable>
        </View>
      </Card>
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-950" edges={['top', 'left', 'right']}>
      <View className="px-4 pt-4 pb-2">
        <Text className="text-2xl font-bold text-slate-50 tracking-tight mb-3">
          Recherche universelle
        </Text>

        {/* Search Input */}
        <View className="flex-row items-center bg-slate-900 border border-slate-800 rounded-2xl px-3.5 py-2.5 mb-3">
          <Search size={18} color="#64748B" style={{ marginRight: 10 }} />
          <TextInput
            value={rawQuery}
            onChangeText={setRawQuery}
            placeholder="Équipe, coureur, joueur, compétition..."
            placeholderTextColor="#475569"
            autoCapitalize="none"
            autoCorrect={false}
            className="flex-1 text-slate-100 text-sm"
          />
          {rawQuery.length > 0 && (
            <Pressable
              onPress={() => setRawQuery('')}
              hitSlop={8}
              className="p-1 rounded-full bg-slate-800"
            >
              <X size={14} color="#94A3B8" />
            </Pressable>
          )}
        </View>

        {/* Sport Filter Chips */}
        <View className="flex-row flex-wrap gap-2 mb-2">
          {SPORT_FILTERS.map((filter) => {
            const active = selectedSport === filter.key;
            return (
              <Pressable
                key={filter.key}
                onPress={() => setSelectedSport(filter.key)}
                style={
                  active && filter.color
                    ? {
                        backgroundColor: `${filter.color}20`,
                        borderColor: filter.color,
                      }
                    : undefined
                }
                className={`px-3.5 py-1.5 rounded-full border ${
                  active
                    ? 'bg-blue-600/20 border-blue-500'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <Text
                  style={active && filter.color ? { color: filter.color } : undefined}
                  className={`text-xs font-semibold ${
                    active ? 'text-blue-400' : 'text-slate-400'
                  }`}
                >
                  {filter.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {isLoading || (isFetching && results.length === 0) ? (
        <View className="flex-1 items-center justify-center px-4">
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text className="text-xs text-slate-400 mt-3">
            Recherche dans les portails...
          </Text>
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item) => `${item.sport}:${item.entityType}:${item.id}`}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          ListEmptyComponent={
            <EmptyState
              title="Aucun résultat"
              description={
                debouncedQuery
                  ? `Aucune correspondance pour « ${debouncedQuery} ».`
                  : 'Aucune entité disponible pour les portails sélectionnés.'
              }
            />
          }
        />
      )}
    </SafeAreaView>
  );
}
