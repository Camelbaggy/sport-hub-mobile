import { normalizeText } from '../http';
import type {
  PortalSummary,
  SearchableEntity,
  SportNotificationSchema,
  SportPortal,
  TodayEventItem,
  UserFavorites,
} from '../types';
import {
  CYCLING_BASES,
  buildRaceDeepLink,
  buildRiderDeepLink,
  fetchRidersSeason,
  fetchSeasonIndex,
  formatRank,
} from './api';
import type { CyclingRaceSummary } from './types';

const DATA_SOURCES = {
  index: `${CYCLING_BASES.live}/index.json`,
  riders2026: `${CYCLING_BASES.live}/riders-2026.json`,
  ranking: `${CYCLING_BASES.live}/ranking.json`,
  seasons: `${CYCLING_BASES.live}/seasons.json`,
  archives: `${CYCLING_BASES.archives}/index.json`,
} as const;

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function isRaceOngoing(race: CyclingRaceSummary, todayIso: string): boolean {
  const s = (race.status ?? '').toLowerCase();
  if (s === 'ongoing' || s === 'live' || s === 'in_progress') {
    return true;
  }
  if (race.start_date && race.end_date) {
    return race.start_date <= todayIso && todayIso <= race.end_date;
  }
  return race.start_date === todayIso;
}

function isFavoriteEntity(favorites: UserFavorites, id: string, name?: string): boolean {
  const normId = normalizeText(id);
  const normName = name ? normalizeText(name) : '';
  return favorites.some(
    (fav) =>
      fav.sport === 'cycling' &&
      (normalizeText(fav.entityId) === normId ||
        (normName.length > 0 && normalizeText(fav.entityName) === normName)),
  );
}

const notificationSchema: SportNotificationSchema = {
  availableEvents: [
    { key: 'stage_result', label: 'Résultat d’étape / course' },
    { key: 'french_top10', label: 'Français dans le top 10' },
    { key: 'french_win', label: 'Victoire française' },
  ],
  fields: [
    {
      key: 'categorie',
      label: 'Catégorie UCI',
      type: 'enum',
      operators: ['eq', 'neq', 'in'],
      options: [
        { value: 'WT', label: 'WorldTour' },
        { value: 'Pro', label: 'ProSeries' },
        { value: '.1', label: 'Classe 1 (.1)' },
        { value: '.2', label: 'Classe 2 (.2)' },
        { value: 'Champ.', label: 'Championnats' },
      ],
    },
    {
      key: 'francais_top',
      label: 'Classement meilleur Français',
      type: 'number',
      operators: ['lte', 'eq'],
      placeholder: '10',
    },
    {
      key: 'coureur',
      label: 'Coureur',
      type: 'string',
      operators: ['eq', 'in'],
      placeholder: 'Tadej Pogačar',
    },
    {
      key: 'vainqueur_pays',
      label: 'Nationalité du vainqueur',
      type: 'string',
      operators: ['eq', 'neq'],
      placeholder: 'FRA',
    },
  ],
  presets: [
    {
      id: 'cycling-fr-top10-wt',
      name: 'Un Français dans le top 10 en WorldTour ou ProSeries',
      description: 'Alerte dès qu’un coureur français intègre le top 10 WT/ProSeries.',
      events: ['stage_result', 'french_top10'],
      match: {
        all: [
          { field: 'categorie', op: 'in', value: ['WT', 'Pro'] },
          { field: 'francais_top', op: 'lte', value: 10 },
        ],
      },
    },
    {
      id: 'cycling-pogacar-seixas',
      name: 'Résultats de Tadej Pogačar ou Paul Seixas',
      description: 'Suivi direct des performances des coureurs suivis.',
      events: ['stage_result'],
      match: {
        all: [{ field: 'coureur', op: 'in', value: ['Tadej Pogačar', 'Paul Seixas'] }],
      },
    },
    {
      id: 'cycling-fr-win',
      name: 'Victoire française sur n’importe quelle course',
      description: 'Toutes les victoires françaises du calendrier UCI.',
      events: ['french_win'],
      match: {
        all: [{ field: 'vainqueur_pays', op: 'eq', value: 'FRA' }],
      },
    },
  ],
};

async function fetchTodaySummary(favorites: UserFavorites): Promise<PortalSummary> {
  const indexData = await fetchSeasonIndex();
  if (!indexData) {
    return {
      portalId: 'cycling',
      updatedAt: null,
      liveCount: 0,
      todayCount: 0,
      headline: 'Calendrier cyclisme indisponible',
      spoilerSafeHeadline: 'Calendrier cyclisme indisponible',
      events: [],
    };
  }

  const todayIso = getTodayIsoDate();
  const events: TodayEventItem[] = [];
  const seenIds = new Set<string>();

  const races = Array.isArray(indexData.races) ? indexData.races : [];
  for (const race of races) {
    if (!isRaceOngoing(race, todayIso)) {
      continue;
    }
    const eventId = `cycling-live-${race.id}`;
    seenIds.add(race.id);
    const leaderName = race.leader?.name ?? race.winner?.name;
    const categoryLabel = [race.category, race.uci_class].filter(Boolean).join(' • ');

    events.push({
      id: eventId,
      sport: 'cycling',
      status: 'live',
      title: race.name,
      subtitle: categoryLabel || race.country || 'En cours',
      scoreOrResult: leaderName ? `Leader : ${leaderName}` : undefined,
      spoilerSafeLabel: `${race.name} — Course en cours`,
      timeLabel: race.start_date,
      deepLink: buildRaceDeepLink(race.id),
      highlight:
        isFavoriteEntity(favorites, race.id, race.name) ||
        (race.leader?.id ? isFavoriteEntity(favorites, race.leader.id, race.leader.name) : false),
    });
  }

  const upcoming = Array.isArray(indexData.upcoming) ? indexData.upcoming : [];
  for (const race of upcoming.slice(0, 4)) {
    const slug = race.id ?? normalizeText(race.name).replace(/\s+/g, '-');
    const eventId = `cycling-upcoming-${slug}`;
    const categoryLabel = [race.category, race.uci_class].filter(Boolean).join(' • ');

    events.push({
      id: eventId,
      sport: 'cycling',
      status: 'upcoming',
      title: race.name,
      subtitle: categoryLabel || race.country || 'À venir',
      spoilerSafeLabel: `${race.name} — À venir (${race.start_date ?? ''})`.trim(),
      timeLabel: race.start_date,
      deepLink: race.id ? buildRaceDeepLink(race.id) : '/cycling',
      highlight: isFavoriteEntity(favorites, slug, race.name),
    });
  }

  const latest = Array.isArray(indexData.latest) ? indexData.latest : [];
  for (const item of latest.slice(0, 6)) {
    if (seenIds.has(item.race_id)) {
      continue;
    }
    const stageSuffix = item.label ? ` • ${item.label}` : '';
    const winnerName = item.winner?.name;
    const bestFrText =
      item.best_french?.rider?.name && item.best_french.rank
        ? ` • Meilleur FR : ${item.best_french.rider.name} (${formatRank(item.best_french.rank)})`
        : '';
    const resultText = winnerName ? `Vainqueur : ${winnerName}${bestFrText}` : undefined;

    events.push({
      id: `cycling-latest-${item.race_id}-${item.stage_number ?? 'final'}`,
      sport: 'cycling',
      status: 'finished',
      title: `${item.race_name}${stageSuffix}`,
      subtitle: item.date ? `Terminé (${item.date})` : 'Résultat récent',
      scoreOrResult: resultText,
      spoilerSafeLabel: `${item.race_name}${stageSuffix} — Résultat disponible`,
      timeLabel: item.date,
      deepLink: buildRaceDeepLink(item.race_id, { stage: item.stage_number ?? 'final' }),
      highlight:
        isFavoriteEntity(favorites, item.race_id, item.race_name) ||
        (item.winner?.id ? isFavoriteEntity(favorites, item.winner.id, item.winner.name) : false),
    });
  }

  const liveCount = events.filter((e) => e.status === 'live').length;
  const todayCount = events.length;

  let headline = 'Aucune course récente';
  let spoilerSafeHeadline = 'Aucune course récente';

  if (liveCount > 0) {
    headline = `${liveCount} course${liveCount > 1 ? 's' : ''} en cours`;
    spoilerSafeHeadline = `${liveCount} course${liveCount > 1 ? 's' : ''} en cours`;
  } else if (todayCount > 0) {
    headline = `${todayCount} course${todayCount > 1 ? 's' : ''} récente${todayCount > 1 ? 's' : ''} et à venir`;
    spoilerSafeHeadline = `${todayCount} course${todayCount > 1 ? 's' : ''} au programme`;
  }

  return {
    portalId: 'cycling',
    updatedAt: indexData.generated_at ?? null,
    liveCount,
    todayCount,
    headline,
    spoilerSafeHeadline,
    events,
  };
}

function readOptionalString(value?: string | null): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function readOptionalNumber(value?: number | null): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

async function searchEntities(query: string): Promise<SearchableEntity[]> {
  const normQuery = normalizeText(query);
  const [indexData, ridersData] = await Promise.all([
    fetchSeasonIndex(),
    fetchRidersSeason(2026, 'live'),
  ]);

  const results: SearchableEntity[] = [];

  const races = Array.isArray(indexData?.races) ? indexData.races : [];
  for (const race of races) {
    const haystack = normalizeText(
      `${race.name} ${race.country ?? ''} ${race.uci_class ?? ''} ${race.category ?? ''}`,
    );
    if (!normQuery || haystack.includes(normQuery)) {
      results.push({
        id: race.id,
        sport: 'cycling',
        entityType: 'race',
        name: race.name,
        subtitle: [race.country, race.start_date].filter(Boolean).join(' • '),
        flag: race.flag,
        badge: race.category ?? race.uci_class,
        deepLink: buildRaceDeepLink(race.id),
        metadata: {
          uci_class: race.uci_class,
          category: race.category,
          status: race.status,
        },
      });
    }
    if (results.length >= 15 && normQuery) {
      break;
    }
  }

  const ridersMap = ridersData?.riders;
  if (ridersMap && typeof ridersMap === 'object') {
    for (const [riderId, rawRider] of Object.entries(ridersMap)) {
      if (!rawRider || typeof rawRider !== 'object') {
        continue;
      }
      const name = readOptionalString(rawRider.name) ?? riderId;
      const nationality = readOptionalString(rawRider.nationality);
      const team = readOptionalString(rawRider.team);
      const flag = readOptionalString(rawRider.flag);
      const uciRank = readOptionalNumber(rawRider.uci_rank);

      const haystack = normalizeText(`${name} ${nationality ?? ''} ${team ?? ''}`);
      if (!normQuery || haystack.includes(normQuery)) {
        results.push({
          id: riderId,
          sport: 'cycling',
          entityType: 'rider',
          name,
          subtitle: [team, nationality].filter(Boolean).join(' • '),
          flag,
          badge: uciRank ? `UCI #${uciRank}` : undefined,
          deepLink: buildRiderDeepLink(riderId),
          metadata: {
            nationality,
            team,
            uci_rank: uciRank,
          },
        });
      }
      if (results.length >= 30) {
        break;
      }
    }
  }

  return results.slice(0, 30);
}

export const cyclingPortal: SportPortal = {
  id: 'cycling',
  name: 'Cyclisme',
  shortName: 'Vélo',
  description: 'Courses WorldTour & ProSeries, classements UCI et coureurs français.',
  icon: 'cycling',
  accentColor: '#F59E0B',
  route: '/cycling',
  dataSources: { ...DATA_SOURCES },
  fetchTodaySummary,
  searchEntities,
  notificationSchema,
};

export * from './types';
export * from './api';
