import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { useAuth } from './auth';
import { getStorageJSON, setStorageJSON } from './mmkv';
import { supabase, type FavoriteRow } from './supabase';

const FAVORITES_STORAGE_KEY = 'sporthub:favorites';

export interface FavoriteItem {
  id: string;
  sport: string;
  entityType: string;
  entityId: string;
  entityName: string;
  metadata?: Record<string, unknown>;
  createdAt?: string;
}

export interface FavoritesContextValue {
  favorites: FavoriteItem[];
  isLoading: boolean;
  toggleFavorite: (item: Omit<FavoriteItem, 'id' | 'createdAt'>) => Promise<void>;
  isFavorite: (sport: string, entityType: string, entityId: string) => boolean;
  getFavoritesBySport: (sport: string) => FavoriteItem[];
  refreshFavorites: () => Promise<void>;
}

function rowToFavoriteItem(row: FavoriteRow): FavoriteItem {
  return {
    id: row.id,
    sport: row.sport,
    entityType: row.entity_type,
    entityId: row.entity_id,
    entityName: row.entity_name,
    metadata: row.metadata ?? {},
    createdAt: row.created_at,
  };
}

function matchesEntity(
  item: Pick<FavoriteItem, 'sport' | 'entityType' | 'entityId'>,
  sport: string,
  entityType: string,
  entityId: string
): boolean {
  return item.sport === sport && item.entityType === entityType && item.entityId === entityId;
}

function createLocalFavoriteId(sport: string, entityType: string, entityId: string): string {
  return `local:${sport}:${entityType}:${entityId}:${Date.now()}`;
}

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [favorites, setFavorites] = useState<FavoriteItem[]>(() => {
    return getStorageJSON<FavoriteItem[]>(FAVORITES_STORAGE_KEY, []);
  });
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const favoritesRef = useRef<FavoriteItem[]>(favorites);
  favoritesRef.current = favorites;

  const setAndPersist = useCallback((next: FavoriteItem[]) => {
    favoritesRef.current = next;
    setFavorites(next);
    setStorageJSON(FAVORITES_STORAGE_KEY, next);
  }, []);

  const refreshFavorites = useCallback(async (): Promise<void> => {
    if (!supabase || !user?.id) {
      return;
    }

    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('favorites')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data)) {
        const mapped = (data as FavoriteRow[]).map(rowToFavoriteItem);
        setAndPersist(mapped);
      }
    } catch {
      // Retain cached MMKV favorites on network error
    } finally {
      setIsLoading(false);
    }
  }, [setAndPersist, user?.id]);

  useEffect(() => {
    if (!supabase || !user?.id) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    const client = supabase;

    const loadInitial = async () => {
      setIsLoading(true);
      try {
        const { data, error } = await client
          .from('favorites')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });

        if (isMounted && !error && Array.isArray(data)) {
          setAndPersist((data as FavoriteRow[]).map(rowToFavoriteItem));
        }
      } catch {
        // Keep MMKV offline cache
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void loadInitial();

    const channel = client
      .channel(`favorites:${user.id}`)
      .on<FavoriteRow>(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'favorites',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          if (!isMounted) return;

          const current = favoritesRef.current;

          if (payload.eventType === 'INSERT' && payload.new) {
            const incoming = rowToFavoriteItem(payload.new);
            const existingIndex = current.findIndex((fav) =>
              matchesEntity(fav, incoming.sport, incoming.entityType, incoming.entityId)
            );

            if (existingIndex >= 0) {
              const next = [...current];
              next[existingIndex] = incoming;
              setAndPersist(next);
            } else {
              setAndPersist([incoming, ...current]);
            }
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            const incoming = rowToFavoriteItem(payload.new);
            const existingIndex = current.findIndex(
              (fav) =>
                fav.id === incoming.id ||
                matchesEntity(fav, incoming.sport, incoming.entityType, incoming.entityId)
            );

            if (existingIndex >= 0) {
              const next = [...current];
              next[existingIndex] = incoming;
              setAndPersist(next);
            } else {
              setAndPersist([incoming, ...current]);
            }
          } else if (payload.eventType === 'DELETE' && payload.old) {
            const deletedId = payload.old.id;
            const deletedSport = payload.old.sport;
            const deletedEntityType = payload.old.entity_type;
            const deletedEntityId = payload.old.entity_id;

            const next = current.filter((fav) => {
              if (deletedId && fav.id === deletedId) {
                return false;
              }
              if (
                deletedSport &&
                deletedEntityType &&
                deletedEntityId &&
                matchesEntity(fav, deletedSport, deletedEntityType, deletedEntityId)
              ) {
                return false;
              }
              return true;
            });

            if (next.length !== current.length) {
              setAndPersist(next);
            }
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      void client.removeChannel(channel);
    };
  }, [setAndPersist, user?.id]);

  const isFavorite = useCallback(
    (sport: string, entityType: string, entityId: string): boolean => {
      return favorites.some((fav) => matchesEntity(fav, sport, entityType, entityId));
    },
    [favorites]
  );

  const getFavoritesBySport = useCallback(
    (sport: string): FavoriteItem[] => {
      return favorites.filter((fav) => fav.sport === sport);
    },
    [favorites]
  );

  const toggleFavorite = useCallback(
    async (item: Omit<FavoriteItem, 'id' | 'createdAt'>): Promise<void> => {
      const previous = favoritesRef.current;
      const existing = previous.find((fav) =>
        matchesEntity(fav, item.sport, item.entityType, item.entityId)
      );

      if (existing) {
        const nextOptimistic = previous.filter(
          (fav) => !matchesEntity(fav, item.sport, item.entityType, item.entityId)
        );
        setAndPersist(nextOptimistic);

        if (supabase && user?.id) {
          try {
            const { error } = await supabase
              .from('favorites')
              .delete()
              .eq('user_id', user.id)
              .eq('sport', item.sport)
              .eq('entity_type', item.entityType)
              .eq('entity_id', item.entityId);

            if (error) {
              setAndPersist(previous);
            }
          } catch {
            setAndPersist(previous);
          }
        }
        return;
      }

      const optimisticItem: FavoriteItem = {
        id: createLocalFavoriteId(item.sport, item.entityType, item.entityId),
        sport: item.sport,
        entityType: item.entityType,
        entityId: item.entityId,
        entityName: item.entityName,
        metadata: item.metadata ?? {},
        createdAt: new Date().toISOString(),
      };

      setAndPersist([optimisticItem, ...previous]);

      if (supabase && user?.id) {
        try {
          const { data, error } = await supabase
            .from('favorites')
            .insert({
              user_id: user.id,
              sport: item.sport,
              entity_type: item.entityType,
              entity_id: item.entityId,
              entity_name: item.entityName,
              metadata: item.metadata ?? {},
            })
            .select('*')
            .single();

          if (error || !data) {
            setAndPersist(previous);
            return;
          }

          const persisted = rowToFavoriteItem(data as FavoriteRow);
          const latest = favoritesRef.current;
          const replaced = latest.map((fav) =>
            matchesEntity(fav, persisted.sport, persisted.entityType, persisted.entityId)
              ? persisted
              : fav
          );
          setAndPersist(replaced);
        } catch {
          setAndPersist(previous);
        }
      }
    },
    [setAndPersist, user?.id]
  );

  const value: FavoritesContextValue = {
    favorites,
    isLoading,
    toggleFavorite,
    isFavorite,
    getFavoritesBySport,
    refreshFavorites,
  };

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites(): FavoritesContextValue {
  const ctx = useContext(FavoritesContext);
  if (!ctx) {
    throw new Error('useFavorites must be used within a FavoritesProvider');
  }
  return ctx;
}
