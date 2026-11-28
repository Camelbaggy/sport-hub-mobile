import { chessPortal } from './chess';
import { cyclingPortal } from './cycling';
import { footballPortal } from './football';
import type {
  PortalId,
  PortalSummary,
  SearchableEntity,
  SportPortal,
  UserFavorites,
} from './types';

const portalRegistry = new Map<PortalId, SportPortal>([
  [footballPortal.id, footballPortal],
  [cyclingPortal.id, cyclingPortal],
  [chessPortal.id, chessPortal],
]);

export function registerPortal(portal: SportPortal): void {
  portalRegistry.set(portal.id, portal);
}

export function getPortal(id: PortalId): SportPortal | undefined {
  return portalRegistry.get(id);
}

export function getAllPortals(): SportPortal[] {
  return Array.from(portalRegistry.values());
}

export function getEnabledPortals(enabledIds: string[]): SportPortal[] {
  if (enabledIds.length === 0) {
    return getAllPortals();
  }
  const enabledSet = new Set(enabledIds);
  return getAllPortals().filter((portal) => enabledSet.has(portal.id));
}

function buildFallbackSummary(portalId: PortalId): PortalSummary {
  return {
    portalId,
    updatedAt: null,
    liveCount: 0,
    todayCount: 0,
    headline: 'Données temporairement indisponibles',
    spoilerSafeHeadline: 'Données temporairement indisponibles',
    events: [],
  };
}

export async function fetchAllPortalSummaries(
  enabledIds: string[],
  favorites: UserFavorites,
): Promise<PortalSummary[]> {
  const portals = getEnabledPortals(enabledIds);
  const results = await Promise.all(
    portals.map(async (portal) => {
      try {
        return await portal.fetchTodaySummary(favorites);
      } catch {
        return buildFallbackSummary(portal.id);
      }
    }),
  );
  return results;
}

export async function searchAllPortals(
  query: string,
  enabledIds?: string[],
): Promise<SearchableEntity[]> {
  const portals = enabledIds ? getEnabledPortals(enabledIds) : getAllPortals();
  const batches = await Promise.all(
    portals.map(async (portal) => {
      try {
        return await portal.searchEntities(query);
      } catch {
        return [] as SearchableEntity[];
      }
    }),
  );
  return batches.flat();
}
