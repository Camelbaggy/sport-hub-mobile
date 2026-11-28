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
  buildPlayerDeepLink,
  buildTournamentDeepLink,
  CHESS_ENDPOINTS,
  fetchJoueursIndex,
  fetchTournoisIndex,
  formatDisplayName,
} from './api';

const DATA_SOURCES = {
  tournoisIndex: CHESS_ENDPOINTS.tournoisIndex,
  joueursIndex: CHESS_ENDPOINTS.joueursIndex,
  fideClassement: CHESS_ENDPOINTS.fideClassement,
} as const;

function mapTournamentStatus(statut?: string): TodayEventStatus {
  const s = (statut ?? '').toLowerCase();
  if (s === 'en_cours' || s === 'live') {
    return 'live';
  }
  if (s === 'a_venir' || s === 'upcoming') {
    return 'upcoming';
  }
  return 'finished';
}

function isFavoriteChess(favorites: UserFavorites, id: string, name?: string): boolean {
  const normId = normalizeText(id);
  const normName = name ? normalizeText(name) : '';
  const normFormattedName = name ? normalizeText(formatDisplayName(name)) : '';
  return favorites.some((fav) => {
    if (fav.sport !== 'chess') {
      return false;
    }
    const favId = normalizeText(fav.entityId);
    const favName = normalizeText(fav.entityName);
    const favFormattedName = normalizeText(formatDisplayName(fav.entityName));
    return (
      favId === normId ||
      (normName.length > 0 &&
        (favName === normName ||
          favName === normFormattedName ||
          favFormattedName === normName ||
          favFormattedName === normFormattedName))
    );
  });
}

const notificationSchema: SportNotificationSchema = {
  availableEvents: [
    { key: 'round_start', label: 'Début de ronde' },
    { key: 'game_result', label: 'Fin de partie' },
    { key: 'eval_swing', label: 'Retournement Stockfish' },
  ],
  fields: [
    {
      key: 'joueur',
      label: 'Joueur',
      type: 'string',
      operators: ['eq', 'in'],
      placeholder: 'Firouzja, Alireza',
    },
    {
      key: 'fed',
      label: 'Fédération',
      type: 'string',
      operators: ['eq', 'neq', 'in'],
      placeholder: 'FRA',
    },
    {
      key: 'categorie',
      label: 'Catégorie du tournoi',
      type: 'enum',
      operators: ['eq', 'neq', 'in'],
      options: [
        { value: 'fide', label: 'FIDE (Mondial / Candidats / Olympiade)' },
        { value: 'super', label: 'Super-tournois' },
        { value: 'europe', label: 'Europe' },
        { value: 'france', label: 'France' },
      ],
    },
    {
      key: 'tournant_cp',
      label: 'Amplitude du tournant',
      type: 'number',
      operators: ['gte', 'gt'],
      placeholder: '300',
      unit: 'cp',
    },
  ],
  presets: [
    {
      id: 'chess-firouzja-mvl',
      name: 'Alireza Firouzja ou Maxime Vachier-Lagrave en tournoi',
      description: 'Parties et résultats des deux numéros 1 français.',
      events: ['round_start', 'game_result'],
      match: {
        all: [
          {
            field: 'joueur',
            op: 'in',
            value: ['Firouzja, Alireza', 'Vachier-Lagrave, Maxime'],
          },
        ],
      },
    },
    {
      id: 'chess-fr-fide-super',
      name: 'Joueurs français dans les tournois Tier 1 / FIDE',
      description: 'Suivi des joueurs tricolores en super-tournois et épreuves FIDE.',
      events: ['game_result'],
      match: {
        all: [
          { field: 'fed', op: 'eq', value: 'FRA' },
          { field: 'categorie', op: 'in', value: ['fide', 'super'] },
        ],
      },
    },
    {
      id: 'chess-eval-swing',
      name: 'Retournement majeur (> 300 cp) dans un super-tournoi',
      description: 'Alerte lors d’un basculement tactique décisif évalué par Stockfish.',
      events: ['eval_swing'],
      match: {
        all: [{ field: 'tournant_cp', op: 'gte', value: 300 }],
      },
    },
  ],
};

async function fetchTodaySummary(favorites: UserFavorites): Promise<PortalSummary> {
  const data = await fetchTournoisIndex();
  if (!data) {
    return {
      portalId: 'chess',
      updatedAt: null,
      liveCount: 0,
      todayCount: 0,
      headline: 'Tournois d’échecs indisponibles',
      spoilerSafeHeadline: 'Tournois d’échecs indisponibles',
      events: [],
    };
  }

  const tournois = Array.isArray(data.tournois) ? data.tournois : [];
  const ongoing = tournois.filter((t) => mapTournamentStatus(t.statut) === 'live');
  const upcoming = tournois.filter((t) => mapTournamentStatus(t.statut) === 'upcoming');
  const finished = tournois.filter((t) => mapTournamentStatus(t.statut) === 'finished');

  const selected = [...ongoing, ...upcoming.slice(0, 4), ...finished.slice(0, 4)].slice(0, 10);

  const events: TodayEventItem[] = selected.map((t) => {
    const status = mapTournamentStatus(t.statut);
    const roundInfo = t.ronde_courante ? ` • ${t.ronde_courante}` : '';
    const subtitleParts = [t.lieu, t.categorie?.toUpperCase()].filter(Boolean);
    const leaderDisplayName = t.leader?.nom ? formatDisplayName(t.leader.nom) : '';
    const leaderText = leaderDisplayName
      ? t.leader?.score !== null && t.leader?.score !== undefined
        ? `Leader : ${leaderDisplayName} (${t.leader.score})`
        : `Leader : ${leaderDisplayName}`
      : undefined;

    return {
      id: `chess-${t.id}`,
      sport: 'chess',
      status,
      title: t.nom,
      subtitle: `${subtitleParts.join(' • ') || 'Tournoi OTB'}${roundInfo}`,
      scoreOrResult: leaderText,
      spoilerSafeLabel:
        status === 'live'
          ? `${t.nom}${roundInfo} — En cours`
          : status === 'upcoming'
            ? `${t.nom} — À venir`
            : `${t.nom} — Tournoi terminé`,
      timeLabel: t.debut,
      deepLink: buildTournamentDeepLink(t.id),
      highlight:
        isFavoriteChess(favorites, t.id, t.nom) ||
        (t.leader?.nom ? isFavoriteChess(favorites, t.leader.nom, t.leader.nom) : false),
    };
  });

  const liveCount = ongoing.length;
  const todayCount = events.length;

  let headline = 'Aucun tournoi actif';
  let spoilerSafeHeadline = 'Aucun tournoi actif';

  if (liveCount > 0) {
    headline = `${liveCount} tournoi${liveCount > 1 ? 's' : ''} en cours`;
    spoilerSafeHeadline = `${liveCount} tournoi${liveCount > 1 ? 's' : ''} en cours`;
  } else if (todayCount > 0) {
    headline = `${todayCount} tournoi${todayCount > 1 ? 's' : ''} récents`;
    spoilerSafeHeadline = `${todayCount} tournoi${todayCount > 1 ? 's' : ''} au programme`;
  }

  return {
    portalId: 'chess',
    updatedAt: data.maj ?? null,
    liveCount,
    todayCount,
    headline,
    spoilerSafeHeadline,
    events,
  };
}

async function searchEntities(query: string): Promise<SearchableEntity[]> {
  const normQuery = normalizeText(query);
  const [joueursData, tournoisData] = await Promise.all([
    fetchJoueursIndex(),
    fetchTournoisIndex(),
  ]);

  const results: SearchableEntity[] = [];

  const joueurs = Array.isArray(joueursData?.joueurs) ? joueursData.joueurs : [];
  for (const player of joueurs) {
    const displayName = formatDisplayName(player.nom) || player.nom;
    const haystack = normalizeText(
      `${player.nom} ${displayName} ${player.fed ?? ''} ${player.titre ?? ''}`,
    );
    if (!normQuery || haystack.includes(normQuery)) {
      const rankLabel = player.rang_france
        ? `#${player.rang_france} FR`
        : player.rang_monde
          ? `#${player.rang_monde} monde`
          : undefined;
      const subtitleParts = [
        player.titre,
        player.elo ? `${player.elo} Elo` : undefined,
        player.fed,
        rankLabel,
      ].filter(Boolean);

      results.push({
        id: player.id,
        sport: 'chess',
        entityType: 'player',
        name: displayName,
        subtitle: subtitleParts.join(' • '),
        flag: player.drapeau,
        badge: player.elo ? String(player.elo) : player.titre,
        deepLink: buildPlayerDeepLink(player.id),
        metadata: {
          fed: player.fed,
          francais: player.francais,
          elo: player.elo,
          rang_monde: player.rang_monde,
          rang_france: player.rang_france,
          victoires: player.victoires,
        },
      });
    }
    if (results.length >= 20) {
      break;
    }
  }

  const tournois = Array.isArray(tournoisData?.tournois) ? tournoisData.tournois : [];
  for (const tournament of tournois) {
    const haystack = normalizeText(
      `${tournament.nom} ${tournament.lieu ?? ''} ${tournament.categorie ?? ''}`,
    );
    if (!normQuery || haystack.includes(normQuery)) {
      results.push({
        id: tournament.id,
        sport: 'chess',
        entityType: 'tournament',
        name: tournament.nom,
        subtitle: [tournament.lieu, tournament.debut].filter(Boolean).join(' • '),
        badge: tournament.categorie?.toUpperCase(),
        deepLink: buildTournamentDeepLink(tournament.id),
        metadata: {
          statut: tournament.statut,
          categorie: tournament.categorie,
          format: tournament.format,
        },
      });
    }
    if (results.length >= 30) {
      break;
    }
  }

  return results.slice(0, 30);
}

export const chessPortal: SportPortal = {
  id: 'chess',
  name: 'Échecs',
  shortName: 'Échecs',
  description: 'Super-tournois OTB, classement FIDE, joueurs français et analyses PGN.',
  icon: 'chess',
  accentColor: '#8B5CF6',
  route: '/chess',
  dataSources: { ...DATA_SOURCES },
  fetchTodaySummary,
  searchEntities,
  notificationSchema,
};
