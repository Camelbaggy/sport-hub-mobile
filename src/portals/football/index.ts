import { normalizeText } from '../http';
import type {
  PortalSummary,
  SearchableEntity,
  SportNotificationSchema,
  SportPortal,
  TodayEventItem,
  TodayEventStatus,
  UserFavorites,
} from '../types';
import {
  FOOTBALL_BASES,
  LEAGUE_CATALOG,
  buildMatchDeepLink,
  fetchEtatChampionnats,
  fetchEuropeClubsIndex,
  fetchInternationalesIndex,
  fetchSoireesIndex,
  flagCodeToEmoji,
  getLeagueMeta,
} from './api';
import type { DayStateEntry, EtatChampionnatsPayload, LeagueDayState } from './types';

export * from './types';
export * from './colors';
export * from './api';

const DATA_SOURCES = {
  etatChampionnats: `${FOOTBALL_BASES.donneesFootball}/etat_championnats.json`,
  internationalesIndex: `${FOOTBALL_BASES.donneesFootball}/internationales/index.json`,
  coupesEuropeSoirees: `${FOOTBALL_BASES.coupesEurope}/soirees/index.json`,
  coupesEuropeClubs: `${FOOTBALL_BASES.coupesEurope}/clubs/index.json`,
} as const;

function getLeagueLabel(code: string): string {
  return getLeagueMeta(code)?.name ?? code.toUpperCase();
}

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function mapLeagueStatus(state: LeagueDayState): TodayEventStatus {
  const s = state.statut.toLowerCase();
  if (s === 'complet' || (state.matchs > 0 && state.termines >= state.matchs)) {
    return 'finished';
  }
  if (s === 'en_cours' || s === 'live' || (state.termines > 0 && state.termines < state.matchs)) {
    return 'live';
  }
  return 'upcoming';
}

function isFavoriteMatch(
  favorites: UserFavorites,
  entityId: string,
  label: string,
): boolean {
  const normLabel = normalizeText(label);
  const normId = normalizeText(entityId);
  return favorites.some(
    (fav) =>
      fav.sport === 'football' &&
      (normalizeText(fav.entityId) === normId || normalizeText(fav.entityName) === normLabel),
  );
}

function selectBestDateEntry(
  etat: EtatChampionnatsPayload,
  todayIso: string,
): { date: string; entry: DayStateEntry } | null {
  const dates = Object.keys(etat).sort((a, b) => b.localeCompare(a));
  if (dates.length === 0) {
    return null;
  }

  const todayEntry = etat[todayIso];
  if (todayEntry && Object.values(todayEntry.ligues ?? {}).some((l) => l.matchs > 0)) {
    return { date: todayIso, entry: todayEntry };
  }

  for (const date of dates) {
    const entry = etat[date];
    if (entry && Object.values(entry.ligues ?? {}).some((l) => l.matchs > 0)) {
      return { date, entry };
    }
  }

  const latestDate = dates[0];
  const latestEntry = etat[latestDate];
  return latestEntry ? { date: latestDate, entry: latestEntry } : null;
}

const notificationSchema: SportNotificationSchema = {
  availableEvents: [
    { key: 'kickoff', label: 'Coup d’envoi' },
    { key: 'goal', label: 'But' },
    { key: 'goal_cancelled', label: 'But annulé' },
    { key: 'fulltime', label: 'Fin du match' },
  ],
  fields: [
    {
      key: 'competition',
      label: 'Compétition',
      type: 'enum',
      operators: ['eq', 'neq', 'in'],
      options: [
        { value: 'ucl', label: 'Ligue des champions' },
        { value: 'uel', label: 'Ligue Europa' },
        { value: 'uecl', label: 'Ligue Conférence' },
        { value: 'fl1', label: 'Ligue 1' },
        { value: 'pl', label: 'Premier League' },
        { value: 'cdm', label: 'Coupe du monde' },
        { value: 'euro', label: 'Euro' },
      ],
    },
    {
      key: 'teams.country',
      label: 'Pays d’une équipe',
      type: 'string',
      operators: ['includes', 'eq'],
      placeholder: 'FRA',
    },
    {
      key: 'equipe',
      label: 'Équipe',
      type: 'string',
      operators: ['eq', 'in'],
      placeholder: 'PSG',
    },
    {
      key: 'phase',
      label: 'Phase',
      type: 'enum',
      operators: ['eq', 'neq', 'in'],
      options: [
        { value: 'poules', label: 'Phase de poules' },
        { value: 'finale', label: 'Phases finales' },
      ],
    },
  ],
  presets: [
    {
      id: 'foot-fr-ucl',
      name: 'Les équipes françaises en Ligue des champions',
      description: 'Alertes en direct pour les clubs français engagés en C1.',
      events: ['kickoff', 'goal', 'goal_cancelled', 'fulltime'],
      match: {
        all: [
          { field: 'competition', op: 'eq', value: 'ucl' },
          { field: 'teams.country', op: 'includes', value: 'FRA' },
        ],
      },
    },
    {
      id: 'foot-psg-all',
      name: 'Tous les matchs du PSG (championnat + coupes)',
      description: 'Suivi complet du Paris Saint-Germain toutes compétitions.',
      events: ['kickoff', 'goal', 'goal_cancelled', 'fulltime'],
      match: {
        all: [{ field: 'equipe', op: 'eq', value: 'PSG' }],
      },
    },
    {
      id: 'foot-int-knockout',
      name: 'Phases finales de Coupe du monde et d’Euro',
      description: 'Matchs à élimination directe des tournois majeurs.',
      events: ['kickoff', 'goal', 'fulltime'],
      match: {
        all: [
          { field: 'competition', op: 'in', value: ['cdm', 'euro'] },
          { field: 'phase', op: 'neq', value: 'poules' },
        ],
      },
    },
  ],
};

async function fetchTodaySummary(favorites: UserFavorites): Promise<PortalSummary> {
  const [etat, soirees] = await Promise.all([
    fetchEtatChampionnats(),
    fetchSoireesIndex(),
  ]);

  const events: TodayEventItem[] = [];
  const todayIso = getTodayIsoDate();
  let updatedAt: string | null = null;
  let referenceDate = todayIso;

  if (etat) {
    const selected = selectBestDateEntry(etat, todayIso);
    if (selected) {
      referenceDate = selected.date;
      updatedAt = selected.entry.maj ?? null;
      const ligues = selected.entry.ligues ?? {};

      for (const [code, state] of Object.entries(ligues)) {
        if (!state || state.matchs <= 0) {
          continue;
        }
        const leagueName = getLeagueLabel(code);
        const status = mapLeagueStatus(state);
        const matchWord = state.matchs > 1 ? 'matchs' : 'match';
        const scoreOrResult =
          state.termines > 0 ? `${state.termines}/${state.matchs} terminés` : undefined;

        events.push({
          id: `football-${code}-${selected.date}`,
          sport: 'football',
          status,
          title: leagueName,
          subtitle: `${state.matchs} ${matchWord} (${selected.date})`,
          scoreOrResult,
          spoilerSafeLabel: `${leagueName} — ${state.matchs} ${matchWord} au programme`,
          timeLabel: selected.date,
          deepLink: `/football?league=${encodeURIComponent(code)}&date=${encodeURIComponent(selected.date)}`,
          highlight: isFavoriteMatch(favorites, code, leagueName),
        });
      }
    }
  }

  if (soirees.length > 0) {
    const latestSoiree = soirees[0];
    if (latestSoiree && Array.isArray(latestSoiree.francais)) {
      const soireeFinished = latestSoiree.statut === 'complet';
      for (const m of latestSoiree.francais.slice(0, 4)) {
        if (!m.home || !m.away) {
          continue;
        }
        const compLabel = m.comp ? getLeagueLabel(m.comp) : 'Coupe d’Europe';
        const matchStatus: TodayEventStatus =
          m.statut === 'Terminé' || soireeFinished ? 'finished' : 'live';
        const matchId = m.match_id ?? `${m.home}-${m.away}`;

        events.push({
          id: `football-ce-${matchId}`,
          sport: 'football',
          status: matchStatus,
          title: `${m.home} – ${m.away}`,
          subtitle: `${compLabel} (${latestSoiree.date})`,
          scoreOrResult: m.score,
          spoilerSafeLabel: `${m.home} – ${m.away} (${compLabel})`,
          timeLabel: latestSoiree.date,
          deepLink: m.match_id
            ? buildMatchDeepLink({
                matchId: m.match_id,
                source: 'europe',
                date: latestSoiree.date,
                comp: m.comp,
              })
            : '/football',
          highlight:
            isFavoriteMatch(favorites, matchId, m.home) ||
            isFavoriteMatch(favorites, matchId, m.away),
        });
      }
    }
  }

  const liveCount = events.filter((e) => e.status === 'live').length;
  const todayCount = events.length;

  let headline = 'Aucune journée de championnat active';
  let spoilerSafeHeadline = 'Aucune journée de championnat active';

  if (todayCount > 0) {
    if (liveCount > 0) {
      headline = `${liveCount} compétition${liveCount > 1 ? 's' : ''} en cours (${referenceDate})`;
      spoilerSafeHeadline = `${todayCount} événement${todayCount > 1 ? 's' : ''} à suivre (${referenceDate})`;
    } else {
      headline = `${todayCount} compétition${todayCount > 1 ? 's' : ''} (${referenceDate})`;
      spoilerSafeHeadline = `${todayCount} compétition${todayCount > 1 ? 's' : ''} (${referenceDate})`;
    }
  }

  return {
    portalId: 'football',
    updatedAt,
    liveCount,
    todayCount,
    headline,
    spoilerSafeHeadline,
    events,
  };
}

async function searchEntities(query: string): Promise<SearchableEntity[]> {
  const normQuery = normalizeText(query);
  const results: SearchableEntity[] = [];

  for (const league of LEAGUE_CATALOG) {
    const haystack = normalizeText(
      `${league.name} ${league.shortName} ${league.code} ${league.country}`,
    );
    if (!normQuery || haystack.includes(normQuery)) {
      results.push({
        id: league.code,
        sport: 'football',
        entityType: 'league',
        name: league.name,
        subtitle: league.country,
        flag: league.flag,
        badge: league.shortName,
        deepLink: `/football?league=${encodeURIComponent(league.code)}`,
        metadata: { code: league.code, tier: league.tier },
      });
    }
  }

  const [intl, europeClubs] = await Promise.all([
    fetchInternationalesIndex(),
    fetchEuropeClubsIndex(),
  ]);

  if (intl?.competitions) {
    for (const [key, comp] of Object.entries(intl.competitions)) {
      const haystack = normalizeText(`${comp.nom} ${comp.court} ${key} ${comp.famille}`);
      if (!normQuery || haystack.includes(normQuery)) {
        const latestEdition = comp.editions?.[0];
        results.push({
          id: key,
          sport: 'football',
          entityType: 'competition',
          name: comp.nom,
          subtitle: latestEdition
            ? `${comp.famille === 'selections' ? 'Sélections' : 'Clubs'} • Édition ${latestEdition.libelle}`
            : comp.famille,
          flag: '🌍',
          badge: comp.court,
          deepLink: `/football?competition=${encodeURIComponent(key)}`,
          metadata: {
            famille: comp.famille,
            majeure: comp.majeure,
            editionsCount: comp.editions?.length ?? 0,
          },
        });
      }
    }
  }

  if (europeClubs && Array.isArray(europeClubs.clubs)) {
    for (const club of europeClubs.clubs) {
      const haystack = normalizeText(
        `${club.nom} ${club.nom_officiel} ${club.nom_court} ${club.pays} ${club.code_pays}`,
      );
      if (!normQuery || haystack.includes(normQuery)) {
        const compsBadge = club.competitions?.map((c) => c.toUpperCase()).join(' / ');
        results.push({
          id: club.id,
          sport: 'football',
          entityType: 'club',
          name: club.nom,
          subtitle: compsBadge ? `${club.pays} • ${compsBadge}` : club.pays,
          flag: flagCodeToEmoji(club.drapeau || club.code_pays),
          badge: club.nom_court,
          deepLink: `/football/club/${encodeURIComponent(club.id)}`,
          metadata: {
            code_pays: club.code_pays,
            francais: club.francais,
            competitions: club.competitions,
            logo: club.logos?.['70'],
          },
        });
      }
    }
  }

  return results.slice(0, 30);
}

export const footballPortal: SportPortal = {
  id: 'football',
  name: 'Football',
  shortName: 'Foot',
  description: 'Coupes d’Europe, grands championnats et compétitions internationales.',
  icon: 'football',
  accentColor: '#10B981',
  route: '/football',
  dataSources: { ...DATA_SOURCES },
  fetchTodaySummary,
  searchEntities,
  notificationSchema,
};
