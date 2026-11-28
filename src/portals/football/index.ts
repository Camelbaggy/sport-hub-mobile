import { fetchJson, normalizeText } from '../http';
import type {
  PortalSummary,
  SearchableEntity,
  SportNotificationSchema,
  SportPortal,
  TodayEventItem,
  TodayEventStatus,
  UserFavorites,
} from '../types';

const DATA_SOURCES = {
  etatChampionnats: 'https://camelbaggy.github.io/donnees-football/etat_championnats.json',
  internationalesIndex: 'https://camelbaggy.github.io/donnees-football/internationales/index.json',
  coupesEuropeSoirees: 'https://camelbaggy.github.io/coupes-europe/soirees/index.json',
} as const;

interface LeagueDayState {
  statut: string;
  matchs: number;
  termines: number;
}

interface DayStateEntry {
  statut: string;
  ligues: Record<string, LeagueDayState>;
  maj?: string;
}

type EtatChampionnatsPayload = Record<string, DayStateEntry>;

interface InternationalEdition {
  edition: number;
  libelle: string;
  jours: number;
  matchs: number;
  termines: number;
  a_venir: number;
  maj?: string;
}

interface InternationalCompetition {
  nom: string;
  court: string;
  famille: string;
  majeure: boolean;
  editions: InternationalEdition[];
}

interface InternationalesIndexPayload {
  maj?: string;
  competitions?: Record<string, InternationalCompetition>;
}

interface SoireeFrenchMatch {
  comp?: string;
  match_id?: string;
  home?: string;
  away?: string;
  home_fr?: boolean;
  away_fr?: boolean;
  score?: string;
  statut?: string;
}

interface SoireeEntry {
  date: string;
  statut?: string;
  matchs?: number;
  termines?: number;
  competitions?: Record<string, { matchs?: number; stage?: string; tour?: string }>;
  francais?: SoireeFrenchMatch[];
}

interface LeagueCatalogItem {
  code: string;
  name: string;
  shortName: string;
  country: string;
  flag: string;
}

const LEAGUE_CATALOG: LeagueCatalogItem[] = [
  { code: 'fl1', name: 'Ligue 1', shortName: 'L1', country: 'France', flag: '🇫🇷' },
  { code: 'l1', name: 'Ligue 1', shortName: 'L1', country: 'France', flag: '🇫🇷' },
  { code: 'fl2', name: 'Ligue 2', shortName: 'L2', country: 'France', flag: '🇫🇷' },
  { code: 'l2', name: 'Ligue 2', shortName: 'L2', country: 'France', flag: '🇫🇷' },
  { code: 'pl', name: 'Premier League', shortName: 'PL', country: 'Angleterre', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  { code: 'liga', name: 'La Liga', shortName: 'Liga', country: 'Espagne', flag: '🇪🇸' },
  { code: 'bl', name: 'Bundesliga', shortName: 'BL', country: 'Allemagne', flag: '🇩🇪' },
  { code: 'bundesliga', name: 'Bundesliga', shortName: 'BL', country: 'Allemagne', flag: '🇩🇪' },
  { code: 'sa', name: 'Serie A', shortName: 'SA', country: 'Italie', flag: '🇮🇹' },
  { code: 'seriea', name: 'Serie A', shortName: 'SA', country: 'Italie', flag: '🇮🇹' },
  { code: 'ucl', name: 'Ligue des champions', shortName: 'LDC', country: 'Europe', flag: '🇪🇺' },
  { code: 'uel', name: 'Ligue Europa', shortName: 'UEL', country: 'Europe', flag: '🇪🇺' },
  { code: 'uecl', name: 'Ligue Conférence', shortName: 'UECL', country: 'Europe', flag: '🇪🇺' },
  { code: 'por', name: 'Liga Portugal', shortName: 'POR', country: 'Portugal', flag: '🇵🇹' },
  { code: 'ned', name: 'Eredivisie', shortName: 'NED', country: 'Pays-Bas', flag: '🇳🇱' },
  { code: 'bel', name: 'Pro League', shortName: 'BEL', country: 'Belgique', flag: '🇧🇪' },
  { code: 'tur', name: 'Süper Lig', shortName: 'TUR', country: 'Turquie', flag: '🇹🇷' },
  { code: 'gre', name: 'Super League', shortName: 'GRE', country: 'Grèce', flag: '🇬🇷' },
  { code: 'aut', name: 'Bundesliga Autriche', shortName: 'AUT', country: 'Autriche', flag: '🇦🇹' },
  { code: 'nor', name: 'Eliteserien', shortName: 'NOR', country: 'Norvège', flag: '🇳🇴' },
];

const LEAGUE_BY_CODE = new Map<string, LeagueCatalogItem>(
  LEAGUE_CATALOG.map((item) => [item.code.toLowerCase(), item]),
);

const UNIQUE_SEARCHABLE_LEAGUES: LeagueCatalogItem[] = [
  { code: 'fl1', name: 'Ligue 1', shortName: 'L1', country: 'France', flag: '🇫🇷' },
  { code: 'fl2', name: 'Ligue 2', shortName: 'L2', country: 'France', flag: '🇫🇷' },
  { code: 'pl', name: 'Premier League', shortName: 'PL', country: 'Angleterre', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  { code: 'liga', name: 'La Liga', shortName: 'Liga', country: 'Espagne', flag: '🇪🇸' },
  { code: 'bl', name: 'Bundesliga', shortName: 'BL', country: 'Allemagne', flag: '🇩🇪' },
  { code: 'sa', name: 'Serie A', shortName: 'SA', country: 'Italie', flag: '🇮🇹' },
  { code: 'ucl', name: 'Ligue des champions', shortName: 'LDC', country: 'Europe', flag: '🇪🇺' },
  { code: 'uel', name: 'Ligue Europa', shortName: 'UEL', country: 'Europe', flag: '🇪🇺' },
  { code: 'uecl', name: 'Ligue Conférence', shortName: 'UECL', country: 'Europe', flag: '🇪🇺' },
  { code: 'por', name: 'Liga Portugal', shortName: 'POR', country: 'Portugal', flag: '🇵🇹' },
  { code: 'ned', name: 'Eredivisie', shortName: 'NED', country: 'Pays-Bas', flag: '🇳🇱' },
  { code: 'bel', name: 'Pro League', shortName: 'BEL', country: 'Belgique', flag: '🇧🇪' },
  { code: 'tur', name: 'Süper Lig', shortName: 'TUR', country: 'Turquie', flag: '🇹🇷' },
  { code: 'gre', name: 'Super League', shortName: 'GRE', country: 'Grèce', flag: '🇬🇷' },
  { code: 'aut', name: 'Bundesliga Autriche', shortName: 'AUT', country: 'Autriche', flag: '🇦🇹' },
  { code: 'nor', name: 'Eliteserien', shortName: 'NOR', country: 'Norvège', flag: '🇳🇴' },
];

function getLeagueLabel(code: string): string {
  return LEAGUE_BY_CODE.get(code.toLowerCase())?.name ?? code.toUpperCase();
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
    fetchJson<EtatChampionnatsPayload>(DATA_SOURCES.etatChampionnats),
    fetchJson<SoireeEntry[]>(DATA_SOURCES.coupesEuropeSoirees),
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

  if (Array.isArray(soirees) && soirees.length > 0) {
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
          deepLink: m.match_id ? `/football/match/${encodeURIComponent(m.match_id)}` : '/football',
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

  for (const league of UNIQUE_SEARCHABLE_LEAGUES) {
    const haystack = normalizeText(`${league.name} ${league.shortName} ${league.code} ${league.country}`);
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
        metadata: { code: league.code },
      });
    }
  }

  const intl = await fetchJson<InternationalesIndexPayload>(DATA_SOURCES.internationalesIndex);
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
