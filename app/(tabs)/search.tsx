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
import {
  Badge,
  COLORS,
  EmptyState,
  FilterChips,
  type FilterChipOption,
  PortalIcon,
  RADIUS,
  ScreenHeader,
} from '@/ui';

type SportFilter = 'all' | 'football' | 'cycling' | 'chess';

const SPORT_FILTERS: FilterChipOption<SportFilter>[] = [
  { key: 'all', label: 'Tous' },
  { key: 'football', label: 'Football', accentColor: COLORS.football },
  { key: 'cycling', label: 'Cyclisme', accentColor: COLORS.cycling },
  { key: 'chess', label: 'Échecs', accentColor: COLORS.chess },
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

  const renderItem = ({
    item,
    index,
  }: {
    item: SearchableEntity;
    index: number;
  }) => {
    const portal = getPortal(item.sport);
    const accentColor = portal?.accentColor ?? COLORS.primary;
    const favorited = isFavorite(item.sport, item.entityType, item.id);
    const isFirst = index === 0;
    const isLast = index === results.length - 1;

    return (
      <Pressable
        onPress={() => {
          const target = item.deepLink || portal?.route;
          if (target) {
            router.push(target as Href);
          }
        }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: 54,
          paddingHorizontal: 12,
          paddingVertical: 9,
          backgroundColor: pressed ? COLORS.surfaceHover : COLORS.surface,
          borderLeftWidth: 1,
          borderRightWidth: 1,
          borderTopWidth: isFirst ? 1 : 0,
          borderBottomWidth: isLast ? 1 : 1,
          borderLeftColor: COLORS.border,
          borderRightColor: COLORS.border,
          borderTopColor: COLORS.border,
          borderBottomColor: isLast ? COLORS.border : COLORS.borderSubtle,
          borderTopLeftRadius: isFirst ? RADIUS.card : 0,
          borderTopRightRadius: isFirst ? RADIUS.card : 0,
          borderBottomLeftRadius: isLast ? RADIUS.card : 0,
          borderBottomRightRadius: isLast ? RADIUS.card : 0,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: RADIUS.sm,
              backgroundColor: `${accentColor}1F`,
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: 10,
            }}
          >
            <PortalIcon
              icon={portal?.icon ?? item.sport}
              color={accentColor}
              size={17}
            />
          </View>

          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              {item.flag && <Text style={{ fontSize: 13 }}>{item.flag}</Text>}
              <Text
                numberOfLines={1}
                style={{
                  fontSize: 14,
                  fontWeight: '700',
                  color: COLORS.text,
                  flexShrink: 1,
                }}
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
                numberOfLines={1}
                style={{
                  fontSize: 12,
                  color: COLORS.textMuted,
                  marginTop: 1.5,
                }}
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
          style={({ pressed }) => ({
            width: 36,
            height: 36,
            borderRadius: RADIUS.md,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1,
            backgroundColor: favorited
              ? COLORS.warnSoft
              : pressed
                ? COLORS.surfaceHover
                : COLORS.surfaceElevated,
            borderColor: favorited
              ? 'rgba(245, 158, 11, 0.45)'
              : COLORS.border,
          })}
        >
          <Star
            size={16}
            color={favorited ? COLORS.warnText : COLORS.textMuted}
            fill={favorited ? COLORS.warnText : 'transparent'}
          />
        </Pressable>
      </Pressable>
    );
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      edges={['top', 'left', 'right']}
    >
      <ScreenHeader title="Recherche" bordered={false} />

      {/* Sticky Compact Search Bar + Sport FilterChips */}
      <View
        style={{
          backgroundColor: COLORS.bg,
          borderBottomWidth: 1,
          borderBottomColor: COLORS.border,
          paddingBottom: 10,
        }}
      >
        <View style={{ paddingHorizontal: 14, marginBottom: 10 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: COLORS.surface,
              borderWidth: 1,
              borderColor: COLORS.border,
              borderRadius: RADIUS.tile,
              paddingHorizontal: 12,
              minHeight: 42,
            }}
          >
            <Search size={16} color={COLORS.placeholder} style={{ marginRight: 9 }} />
            <TextInput
              value={rawQuery}
              onChangeText={setRawQuery}
              placeholder="Équipe, coureur, joueur, compétition..."
              placeholderTextColor={COLORS.placeholder}
              autoCapitalize="none"
              autoCorrect={false}
              style={{
                flex: 1,
                color: COLORS.text,
                fontSize: 14,
                paddingVertical: 8,
              }}
            />
            {rawQuery.length > 0 && (
              <Pressable
                onPress={() => setRawQuery('')}
                hitSlop={8}
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  backgroundColor: COLORS.surfaceElevated,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={13} color={COLORS.textSecondary} />
              </Pressable>
            )}
          </View>
        </View>

        <FilterChips
          options={SPORT_FILTERS}
          activeKey={selectedSport}
          onChange={setSelectedSport}
          contentPaddingHorizontal={14}
        />
      </View>

      {isLoading || (isFetching && results.length === 0) ? (
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 16,
          }}
        >
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text
            style={{
              fontSize: 12.5,
              color: COLORS.textMuted,
              marginTop: 10,
            }}
          >
            Recherche dans les portails...
          </Text>
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item) => `${item.sport}:${item.entityType}:${item.id}`}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 14, paddingBottom: 28 }}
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
