/**
 * Pure, testable upstream aggregator for the `live-feed` Supabase Edge Function.
 * Wire contract strictly matches `src/widgets/types.ts` (version 1, < 10 KB UTF-8, 30s cache).
 */

export type LiveFeedSport = 'football' | 'cycling' | 'chess';
export type LiveFeedStatus = 'live' | 'upcoming' | 'finished';

export const LIVE_FEED_MAX_BYTES = 10_000;
export const LIVE_FEED_CACHE_TTL_SECONDS = 30;
export const LIVE_FEED_MAX_ITEMS = 8;
export const UPSTREAM_TIMEOUT_MS = 4_000;

export const ALL_LIVE_FEED_SPORTS: readonly LiveFeedSport[] = [
  'football',
  'cycling',
  'chess',
] as const;

export const SPORT_ACCENT_COLORS: Record<LiveFeedSport, string> = {
  football: '#22C55E',
  cycling: '#F59E0B',
  chess: '#A855F7',
};

export const UPSTREAM_URLS = {
  footballEtat: 'https://camelbaggy.github.io/donnees-football/etat_championnats.json',
  footballSoirees: 'https://camelbaggy.github.io/coupes-europe/soirees/index.json',
  cyclingIndex: 'https://camelbaggy.github.io/courses-cyclistes/data/index.json',
  chessTournois: 'https://camelbaggy.github.io/Echecs/tournois/index.json',
  lichessBroadcastTop: 'https://lichess.org/api/broadcast/top?nb=10',
} as const;

export interface LiveFeedItem {
  id: string;
  sport: LiveFeedSport;
  status: LiveFeedStatus;
  title: string;
  subtitle: string;
  value: string | null;
  spoilerSafeValue: string;
  timeLabel: string | null;
  accentColor: string;
  deepLink: string;
  isFavorite: boolean;
  priority: number;
}

export interface LiveFeedCounts {
  live: number;
  upcoming: number;
  finished: number;
}

export interface LiveFeedPayload {
  version: 1;
  generatedAt: string;
  cacheTtlSeconds: number;
  spoilerFree: boolean;
  spoilerFreeSports: string[];
  counts: LiveFeedCounts;
  items: LiveFeedItem[];
}

export interface UserFavoriteRecord {
  sport: string;
  entity_type?: string;
  entity_id: string;
  entity_name: string;
}

export interface LiveFeedUserPreferences {
  enabledPortals: LiveFeedSport[];
  spoilerFree: boolean;
  spoilerFreeSports: string[];
  favorites: UserFavoriteRecord[];
}

// --- Real upstream JSON schemas (subset needed for live-feed) ---

export interface FootballLeagueDayState {
  statut: string;
  matchs: number;
  termines: number;
}

export interface FootballDayStateEntry {
  statut: string;
  ligues: Record<string, FootballLeagueDayState>;
  maj?: string;
}

export type FootballEtatPayload = Record<string, FootballDayStateEntry>;

export interface FootballSoireeFrenchMatch {
  comp?: string;
  match_id?: string;
  home?: string;
  away?: string;
  home_fr?: boolean;
  away_fr?: boolean;
  score?: string;
  statut?: string;
}

export interface FootballSoireeEntry {
  date: string;
  statut: string;
  matchs?: number;
  termines?: number;
  francais?: FootballSoireeFrenchMatch[];
  maj?: string;
}

export interface CyclingRiderRef {
  id?: string;
  name: string;
}

export interface CyclingBestFrench {
  rider?: CyclingRiderRef;
  rank?: number;
}

export interface CyclingRaceSummary {
  id: string;
  name: string;
  country?: string;
  uci_class?: string;
  category?: string;
  start_date?: string;
  end_date?: string;
  status?: string;
  stages_done?: number;
  stages_total?: number | null;
  winner?: CyclingRiderRef | null;
  leader?: CyclingRiderRef | null;
  best_french?: CyclingBestFrench | null;
}

export interface CyclingUpcomingRace {
  id?: string;
  name: string;
  country?: string;
  uci_class?: string;
  category?: string;
  start_date?: string;
}

export interface CyclingLatestItem {
  race_id: string;
  race_name: string;
  stage_number?: number | null;
  date?: string;
  label?: string;
  winner?: CyclingRiderRef | null;
  best_french?: CyclingBestFrench | null;
}

export interface CyclingIndexPayload {
  generated_at?: string;
  races?: CyclingRaceSummary[];
  upcoming?: CyclingUpcomingRace[];
  latest?: CyclingLatestItem[];
}

export interface ChessTournamentIndexItem {
  id: string;
  nom: string;
  categorie?: string;
  statut?: string;
  debut?: string;
  fin?: string;
  lieu?: string;
  ronde_courante?: string;
  leader?: {
    nom: string;
    score?: number | null;
  } | null;
}

export interface ChessTournoisIndexPayload {
  maj?: string;
  tournois?: ChessTournamentIndexItem[];
}

export interface LichessBroadcastItem {
  tour?: {
    id?: string;
    name?: string;
    slug?: string;
    tier?: number;
    info?: {
      location?: string;
    };
  };
  round?: {
    id?: string;
    name?: string;
    ongoing?: boolean;
    finished?: boolean;
    startsAt?: number;
  };
}

export interface LichessBroadcastTopPayload {
  active?: LichessBroadcastItem[];
  upcoming?: LichessBroadcastItem[];
}

export interface UpstreamSnapshot {
  fetchedAtMs: number;
  footballEtat: FootballEtatPayload | null;
  footballSoirees: FootballSoireeEntry[] | null;
  cyclingIndex: CyclingIndexPayload | null;
  chessTournois: ChessTournoisIndexPayload | null;
  lichessBroadcasts: LichessBroadcastTopPayload | null;
}

export interface UpstreamCache {
  get(): UpstreamSnapshot | null;
  set(snapshot: UpstreamSnapshot): void;
  clear(): void;
}

export function createInMemoryCache(): UpstreamCache {
  let cached: UpstreamSnapshot | null = null;
  return {
    get: () => cached,
    set: (snapshot: UpstreamSnapshot) => {
      cached = snapshot;
    },
    clear: () => {
      cached = null;
    },
  };
}

const defaultUpstreamCache = createInMemoryCache();

export function clearDefaultUpstreamCache(): void {
  defaultUpstreamCache.clear();
}

export interface AggregateOptions {
  preferences: LiveFeedUserPreferences;
  fetchFn?: typeof fetch;
  now?: () => Date;
  cache?: UpstreamCache;
  cacheTtlSeconds?: number;
  timeoutMs?: number;
  maxItems?: number;
  maxBytes?: number;
}

interface CandidateItem {
  id: string;
  sport: LiveFeedSport;
  status: LiveFeedStatus;
  title: string;
  subtitle: string;
  spoilerSafeSubtitle: string;
  value: string | null;
  spoilerSafeValue: string;
  timeLabel: string | null;
  deepLink: string;
  matchTokens: string[];
}

const LEAGUE_LABELS: Record<string, { name: string; shortName: string }> = {
  fl1: { name: 'Ligue 1', shortName: 'L1' },
  fl2: { name: 'Ligue 2', shortName: 'L2' },
  pl: { name: 'Premier League', shortName: 'PL' },
  liga: { name: 'La Liga', shortName: 'Liga' },
  bl: { name: 'Bundesliga', shortName: 'BL' },
  sa: { name: 'Serie A', shortName: 'SA' },
  por: { name: 'Liga Portugal', shortName: 'POR' },
  ned: { name: 'Eredivisie', shortName: 'NED' },
  bel: { name: 'Pro League', shortName: 'BEL' },
  tur: { name: 'Süper Lig', shortName: 'TUR' },
  gre: { name: 'Super League', shortName: 'GRE' },
  aut: { name: 'Bundesliga Autriche', shortName: 'AUT' },
  nor: { name: 'Eliteserien', shortName: 'NOR' },
  ucl: { name: 'Ligue des champions', shortName: 'LDC' },
  uel: { name: 'Ligue Europa', shortName: 'UEL' },
  uecl: { name: 'Ligue Conférence', shortName: 'UECL' },
};

const utf8Encoder = new TextEncoder();

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatChessName(name: string): string {
  const trimmed = name.trim();
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx === -1) {
    return trimmed;
  }
  const last = trimmed.slice(0, commaIdx).trim();
  const first = trimmed.slice(commaIdx + 1).trim();
  return first ? `${first} ${last}` : last;
}

export function computeItemPriority(status: LiveFeedStatus, isFavorite: boolean): number {
  if (status === 'live') {
    return isFavorite ? 100 : 80;
  }
  if (status === 'upcoming') {
    return isFavorite ? 60 : 30;
  }
  return isFavorite ? 45 : 15;
}

function getLeagueLabel(code: string): string {
  const meta = LEAGUE_LABELS[code.trim().toLowerCase()];
  return meta ? meta.name : code.toUpperCase();
}

function getLeagueShortLabel(code: string): string {
  const meta = LEAGUE_LABELS[code.trim().toLowerCase()];
  return meta ? meta.shortName : code.toUpperCase();
}

function formatRank(rank: number): string {
  return rank === 1 ? '1er' : `${rank}e`;
}

async function fetchJsonFailSoft<T>(
  url: string,
  fetchFn: typeof fetch,
  timeoutMs: number,
): Promise<T | null> {
  try {
    const signal =
      typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(timeoutMs)
        : undefined;
    const response = await fetchFn(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function fetchUpstreamSnapshot(options: {
  fetchFn?: typeof fetch;
  now?: () => Date;
  cache?: UpstreamCache;
  cacheTtlSeconds?: number;
  timeoutMs?: number;
}): Promise<UpstreamSnapshot> {
  const fetchFn = options.fetchFn ?? fetch;
  const nowFn = options.now ?? (() => new Date());
  const cache = options.cache ?? defaultUpstreamCache;
  const ttlMs = (options.cacheTtlSeconds ?? LIVE_FEED_CACHE_TTL_SECONDS) * 1000;
  const timeoutMs = options.timeoutMs ?? UPSTREAM_TIMEOUT_MS;

  const nowMs = nowFn().getTime();
  const existing = cache.get();
  if (existing && nowMs - existing.fetchedAtMs < ttlMs) {
    return existing;
  }

  const [
    footballEtat,
    footballSoirees,
    cyclingIndex,
    chessTournois,
    lichessBroadcasts,
  ] = await Promise.all([
    fetchJsonFailSoft<FootballEtatPayload>(UPSTREAM_URLS.footballEtat, fetchFn, timeoutMs),
    fetchJsonFailSoft<FootballSoireeEntry[]>(UPSTREAM_URLS.footballSoirees, fetchFn, timeoutMs),
    fetchJsonFailSoft<CyclingIndexPayload>(UPSTREAM_URLS.cyclingIndex, fetchFn, timeoutMs),
    fetchJsonFailSoft<ChessTournoisIndexPayload>(UPSTREAM_URLS.chessTournois, fetchFn, timeoutMs),
    fetchJsonFailSoft<LichessBroadcastTopPayload>(
      UPSTREAM_URLS.lichessBroadcastTop,
      fetchFn,
      timeoutMs,
    ),
  ]);

  const snapshot: UpstreamSnapshot = {
    fetchedAtMs: nowMs,
    footballEtat,
    footballSoirees: Array.isArray(footballSoirees) ? footballSoirees : null,
    cyclingIndex,
    chessTournois,
    lichessBroadcasts,
  };

  const hasAnyData =
    snapshot.footballEtat !== null ||
    snapshot.footballSoirees !== null ||
    snapshot.cyclingIndex !== null ||
    snapshot.chessTournois !== null ||
    snapshot.lichessBroadcasts !== null;

  if (hasAnyData) {
    cache.set(snapshot);
  }

  return snapshot;
}

function mapFootballLeagueStatus(state: FootballLeagueDayState): LiveFeedStatus {
  const s = (state.statut ?? '').toLowerCase();
  if (s === 'complet' || (state.matchs > 0 && state.termines >= state.matchs)) {
    return 'finished';
  }
  if (s === 'en_cours' || s === 'live' || (state.termines > 0 && state.termines < state.matchs)) {
    return 'live';
  }
  return 'upcoming';
}

function selectBestFootballDate(
  etat: FootballEtatPayload,
  todayIso: string,
): { date: string; entry: FootballDayStateEntry } | null {
  const dates = Object.keys(etat).sort((a, b) => b.localeCompare(a));
  if (dates.length === 0) return null;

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

function buildFootballCandidates(
  snapshot: UpstreamSnapshot,
  todayIso: string,
): CandidateItem[] {
  const candidates: CandidateItem[] = [];

  if (snapshot.footballSoirees && snapshot.footballSoirees.length > 0) {
    const latestSoiree = snapshot.footballSoirees[0];
    if (latestSoiree && Array.isArray(latestSoiree.francais)) {
      const soireeFinished = (latestSoiree.statut ?? '').toLowerCase() === 'complet';
      for (const m of latestSoiree.francais.slice(0, 6)) {
        if (!m.home || !m.away) continue;
        const compCode = m.comp ?? 'ucl';
        const compShort = getLeagueShortLabel(compCode);
        const compFull = getLeagueLabel(compCode);
        const rawStatut = (m.statut ?? '').toLowerCase();
        const status: LiveFeedStatus =
          rawStatut === 'terminé' || rawStatut === 'termine' || soireeFinished
            ? 'finished'
            : rawStatut === 'a_venir' || rawStatut === 'à venir' || rawStatut === 'upcoming'
              ? 'upcoming'
              : 'live';
        const matchId = m.match_id ?? `${m.home}-${m.away}`;
        const score = typeof m.score === 'string' && m.score.trim().length > 0
          ? m.score.trim()
          : null;

        const spoilerSafeValue =
          status === 'live'
            ? 'En direct'
            : status === 'upcoming'
              ? 'À venir'
              : 'Terminé';

        const deepLink = m.match_id
          ? `sporthub://football/match/${encodeURIComponent(m.match_id)}?source=europe&date=${encodeURIComponent(latestSoiree.date)}&comp=${encodeURIComponent(compCode)}`
          : 'sporthub://football';

        candidates.push({
          id: `football-ce-${matchId}`,
          sport: 'football',
          status,
          title: `${m.home} – ${m.away}`,
          subtitle: `${compShort} • ${latestSoiree.date}`,
          spoilerSafeSubtitle: `${compShort} • ${latestSoiree.date}`,
          value: score,
          spoilerSafeValue,
          timeLabel: status === 'live' ? 'LIVE' : latestSoiree.date,
          deepLink,
          matchTokens: [matchId, m.home, m.away, compCode, compFull, compShort],
        });
      }
    }
  }

  if (snapshot.footballEtat) {
    const selected = selectBestFootballDate(snapshot.footballEtat, todayIso);
    if (selected) {
      const ligues = selected.entry.ligues ?? {};
      for (const [code, state] of Object.entries(ligues)) {
        if (!state || state.matchs <= 0) continue;
        const leagueName = getLeagueLabel(code);
        const leagueShort = getLeagueShortLabel(code);
        const status = mapFootballLeagueStatus(state);
        const matchWord = state.matchs > 1 ? 'matchs' : 'match';
        const value = state.termines > 0 ? `${state.termines}/${state.matchs} term.` : null;

        candidates.push({
          id: `football-${code}-${selected.date}`,
          sport: 'football',
          status,
          title: leagueName,
          subtitle: `${state.matchs} ${matchWord} • ${selected.date}`,
          spoilerSafeSubtitle: `${state.matchs} ${matchWord} • ${selected.date}`,
          value,
          spoilerSafeValue: `${state.matchs} ${matchWord}`,
          timeLabel: selected.date,
          deepLink: `sporthub://football?league=${encodeURIComponent(code)}&date=${encodeURIComponent(selected.date)}`,
          matchTokens: [code, leagueName, leagueShort],
        });
      }
    }
  }

  return candidates;
}

function isCyclingRaceOngoing(race: CyclingRaceSummary, todayIso: string): boolean {
  const s = (race.status ?? '').toLowerCase();
  if (s === 'ongoing' || s === 'live' || s === 'in_progress') {
    return true;
  }
  if (race.start_date && race.end_date) {
    return race.start_date <= todayIso && todayIso <= race.end_date;
  }
  return race.start_date === todayIso;
}

function buildCyclingCandidates(
  snapshot: UpstreamSnapshot,
  todayIso: string,
): CandidateItem[] {
  const indexData = snapshot.cyclingIndex;
  if (!indexData) return [];

  const candidates: CandidateItem[] = [];
  const seenRaceIds = new Set<string>();

  const races = Array.isArray(indexData.races) ? indexData.races : [];
  for (const race of races) {
    if (!isCyclingRaceOngoing(race, todayIso)) continue;
    seenRaceIds.add(race.id);

    const cat = race.category ?? race.uci_class ?? '';
    const stageInfo =
      typeof race.stages_done === 'number' && race.stages_done > 0
        ? ` • É${race.stages_done}`
        : '';
    const bestFrPart =
      race.best_french?.rider?.name && race.best_french.rank
        ? `Meilleur FR: ${formatRank(race.best_french.rank)}`
        : null;
    const subtitleParts = [cat, bestFrPart].filter(Boolean);
    const safeSubtitleParts = [cat, race.country].filter(Boolean);
    const leaderName = race.leader?.name ?? race.winner?.name ?? null;

    const tokens = [race.id, race.name];
    if (race.leader?.id) tokens.push(race.leader.id);
    if (race.leader?.name) tokens.push(race.leader.name);
    if (race.winner?.id) tokens.push(race.winner.id);
    if (race.winner?.name) tokens.push(race.winner.name);
    if (race.best_french?.rider?.id) tokens.push(race.best_french.rider.id);
    if (race.best_french?.rider?.name) tokens.push(race.best_french.rider.name);

    candidates.push({
      id: `cycling-live-${race.id}`,
      sport: 'cycling',
      status: 'live',
      title: `${race.name}${stageInfo}`,
      subtitle: subtitleParts.join(' • ') || race.country || 'En cours',
      spoilerSafeSubtitle: safeSubtitleParts.join(' • ') || 'Course en cours',
      value: leaderName ? `Leader: ${leaderName}` : null,
      spoilerSafeValue: 'En cours',
      timeLabel: race.start_date ?? null,
      deepLink: `sporthub://cycling/race/${encodeURIComponent(race.id)}`,
      matchTokens: tokens,
    });
  }

  const upcoming = Array.isArray(indexData.upcoming) ? indexData.upcoming : [];
  for (const race of upcoming.slice(0, 4)) {
    const slug = race.id ?? normalizeText(race.name).replace(/\s+/g, '-');
    const cat = [race.category, race.uci_class].filter(Boolean).join(' • ');
    candidates.push({
      id: `cycling-upcoming-${slug}`,
      sport: 'cycling',
      status: 'upcoming',
      title: race.name,
      subtitle: cat || race.country || 'À venir',
      spoilerSafeSubtitle: cat || race.country || 'À venir',
      value: null,
      spoilerSafeValue: 'À venir',
      timeLabel: race.start_date ?? null,
      deepLink: race.id
        ? `sporthub://cycling/race/${encodeURIComponent(race.id)}`
        : 'sporthub://cycling',
      matchTokens: [slug, race.name],
    });
  }

  const latest = Array.isArray(indexData.latest) ? indexData.latest : [];
  for (const item of latest.slice(0, 6)) {
    if (seenRaceIds.has(item.race_id)) continue;
    const stageSuffix = item.label ? ` • ${item.label}` : '';
    const bestFrPart =
      item.best_french?.rider?.name && item.best_french.rank
        ? `FR: ${item.best_french.rider.name} (${formatRank(item.best_french.rank)})`
        : null;
    const subtitleParts = [item.date ? `Terminé (${item.date})` : 'Terminé', bestFrPart].filter(
      Boolean,
    );

    const tokens = [item.race_id, item.race_name];
    if (item.winner?.id) tokens.push(item.winner.id);
    if (item.winner?.name) tokens.push(item.winner.name);
    if (item.best_french?.rider?.id) tokens.push(item.best_french.rider.id);
    if (item.best_french?.rider?.name) tokens.push(item.best_french.rider.name);

    const stageQuery = item.stage_number !== undefined && item.stage_number !== null
      ? `?stage=${encodeURIComponent(String(item.stage_number))}`
      : '';

    candidates.push({
      id: `cycling-latest-${item.race_id}-${item.stage_number ?? 'final'}`,
      sport: 'cycling',
      status: 'finished',
      title: `${item.race_name}${stageSuffix}`,
      subtitle: subtitleParts.join(' • '),
      spoilerSafeSubtitle: item.date ? `Terminé • ${item.date}` : 'Terminé',
      value: item.winner?.name ?? null,
      spoilerSafeValue: 'Résultat disponible',
      timeLabel: item.date ?? null,
      deepLink: `sporthub://cycling/race/${encodeURIComponent(item.race_id)}${stageQuery}`,
      matchTokens: tokens,
    });
  }

  return candidates;
}

function mapChessStatus(statut?: string): LiveFeedStatus {
  const s = (statut ?? '').toLowerCase();
  if (s === 'en_cours' || s === 'live') return 'live';
  if (s === 'a_venir' || s === 'upcoming') return 'upcoming';
  return 'finished';
}

function buildChessCandidates(snapshot: UpstreamSnapshot): CandidateItem[] {
  const candidates: CandidateItem[] = [];
  const seenNormalizedNames = new Set<string>();

  const tournois = Array.isArray(snapshot.chessTournois?.tournois)
    ? snapshot.chessTournois.tournois
    : [];

  for (const t of tournois.slice(0, 12)) {
    const status = mapChessStatus(t.statut);
    seenNormalizedNames.add(normalizeText(t.nom));

    const roundInfo = t.ronde_courante ? ` • ${t.ronde_courante}` : '';
    const catUpper = t.categorie ? t.categorie.toUpperCase() : 'OTB';
    const metaParts = [catUpper, t.lieu].filter(Boolean);
    const leaderDisplay = t.leader?.nom ? formatChessName(t.leader.nom) : null;
    const value = leaderDisplay
      ? t.leader?.score !== null && t.leader?.score !== undefined
        ? `${leaderDisplay} (${t.leader.score})`
        : leaderDisplay
      : null;

    const spoilerSafeValue =
      status === 'live' ? 'En cours' : status === 'upcoming' ? 'À venir' : 'Terminé';

    const tokens = [t.id, t.nom];
    if (t.leader?.nom) {
      tokens.push(t.leader.nom, formatChessName(t.leader.nom));
    }

    candidates.push({
      id: `chess-${t.id}`,
      sport: 'chess',
      status,
      title: `${t.nom}${roundInfo}`,
      subtitle: metaParts.join(' • '),
      spoilerSafeSubtitle: metaParts.join(' • '),
      value,
      spoilerSafeValue,
      timeLabel: t.ronde_courante || t.debut || null,
      deepLink: `sporthub://chess/tournament/${encodeURIComponent(t.id)}`,
      matchTokens: tokens,
    });
  }

  // Optional live enrichment from Lichess top broadcasts (fail-soft)
  const activeBroadcasts = Array.isArray(snapshot.lichessBroadcasts?.active)
    ? snapshot.lichessBroadcasts.active
    : [];

  for (const item of activeBroadcasts.slice(0, 4)) {
    const tourName = item.tour?.name?.trim();
    const tourId = item.tour?.id?.trim();
    if (!tourName || !tourId) continue;

    // Avoid duplicating a tournament already present from Echecs/tournois/index.json
    const normTourName = normalizeText(tourName);
    if (seenNormalizedNames.has(normTourName)) continue;
    seenNormalizedNames.add(normTourName);

    const roundName = item.round?.name?.trim();
    const location = item.tour?.info?.location?.trim();
    const subtitleParts = ['Lichess Live', location].filter(Boolean);

    candidates.push({
      id: `chess-lichess-${tourId}`,
      sport: 'chess',
      status: 'live',
      title: roundName ? `${tourName} • ${roundName}` : tourName,
      subtitle: subtitleParts.join(' • '),
      spoilerSafeSubtitle: subtitleParts.join(' • '),
      value: 'En direct',
      spoilerSafeValue: 'En direct',
      timeLabel: roundName ?? 'LIVE',
      deepLink: `sporthub://chess?broadcast=${encodeURIComponent(tourId)}`,
      matchTokens: [tourId, tourName],
    });
  }

  return candidates;
}

function matchesFavorite(
  sport: LiveFeedSport,
  matchTokens: string[],
  favorites: UserFavoriteRecord[],
): boolean {
  const sportFavorites = favorites.filter((f) => f.sport === sport);
  if (sportFavorites.length === 0) return false;

  const normalizedTokens = matchTokens
    .filter((t) => typeof t === 'string' && t.trim().length > 0)
    .map((t) => normalizeText(t));

  if (normalizedTokens.length === 0) return false;

  for (const fav of sportFavorites) {
    const favTokens = [fav.entity_id, fav.entity_name];
    if (sport === 'chess') {
      favTokens.push(formatChessName(fav.entity_name));
    }
    for (const rawFavToken of favTokens) {
      const normFav = normalizeText(rawFavToken ?? '');
      if (!normFav) continue;
      for (const token of normalizedTokens) {
        if (token === normFav) {
          return true;
        }
      }
    }
  }

  return false;
}

function truncateStr(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;
  if (maxChars <= 1) return value.slice(0, maxChars);
  return `${value.slice(0, maxChars - 1)}…`;
}

export function getUtf8ByteLength(payload: unknown): number {
  return utf8Encoder.encode(JSON.stringify(payload)).byteLength;
}

/**
 * Guarantees `new TextEncoder().encode(JSON.stringify(payload)).byteLength < maxBytes`.
 */
export function compactPayloadToBudget(
  payload: LiveFeedPayload,
  maxBytes = LIVE_FEED_MAX_BYTES,
): LiveFeedPayload {
  let result: LiveFeedPayload = {
    ...payload,
    items: payload.items.map((item) => ({ ...item })),
  };

  if (getUtf8ByteLength(result) < maxBytes) {
    return result;
  }

  // Pass 1: progressively tighten text lengths on items
  const caps = [
    { title: 80, subtitle: 80, value: 60, safe: 50, time: 24, link: 140 },
    { title: 48, subtitle: 48, value: 36, safe: 32, time: 16, link: 96 },
    { title: 32, subtitle: 32, value: 24, safe: 20, time: 12, link: 64 },
  ];

  for (const cap of caps) {
    result = {
      ...result,
      items: result.items.map((item) => ({
        ...item,
        id: truncateStr(item.id, 48),
        title: truncateStr(item.title, cap.title),
        subtitle: truncateStr(item.subtitle, cap.subtitle),
        value: item.value !== null ? truncateStr(item.value, cap.value) : null,
        spoilerSafeValue: truncateStr(item.spoilerSafeValue, cap.safe),
        timeLabel: item.timeLabel !== null ? truncateStr(item.timeLabel, cap.time) : null,
        deepLink: truncateStr(item.deepLink, cap.link),
      })),
    };
    if (getUtf8ByteLength(result) < maxBytes) {
      return result;
    }
  }

  // Pass 2: drop lowest-priority items from the end until strictly under budget
  while (result.items.length > 0 && getUtf8ByteLength(result) >= maxBytes) {
    result = {
      ...result,
      items: result.items.slice(0, -1),
    };
  }

  return result;
}

export function buildLiveFeedPayload(
  snapshot: UpstreamSnapshot,
  options: {
    preferences: LiveFeedUserPreferences;
    now?: Date;
    cacheTtlSeconds?: number;
    maxItems?: number;
    maxBytes?: number;
  },
): LiveFeedPayload {
  const now = options.now ?? new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const { preferences } = options;
  const enabledSet = new Set<LiveFeedSport>(preferences.enabledPortals);
  const spoilerFreeSportsSet = new Set(
    preferences.spoilerFreeSports.map((s) => s.trim().toLowerCase()),
  );

  const rawCandidates: CandidateItem[] = [];
  if (enabledSet.has('football')) {
    rawCandidates.push(...buildFootballCandidates(snapshot, todayIso));
  }
  if (enabledSet.has('cycling')) {
    rawCandidates.push(...buildCyclingCandidates(snapshot, todayIso));
  }
  if (enabledSet.has('chess')) {
    rawCandidates.push(...buildChessCandidates(snapshot));
  }

  const counts: LiveFeedCounts = { live: 0, upcoming: 0, finished: 0 };
  const resolvedItems: LiveFeedItem[] = rawCandidates.map((candidate) => {
    counts[candidate.status] += 1;

    const isFavorite = matchesFavorite(
      candidate.sport,
      candidate.matchTokens,
      preferences.favorites,
    );
    const priority = computeItemPriority(candidate.status, isFavorite);
    const itemSpoilerFree =
      preferences.spoilerFree || spoilerFreeSportsSet.has(candidate.sport);

    return {
      id: candidate.id,
      sport: candidate.sport,
      status: candidate.status,
      title: candidate.title,
      subtitle: itemSpoilerFree ? candidate.spoilerSafeSubtitle : candidate.subtitle,
      value: itemSpoilerFree ? null : candidate.value,
      spoilerSafeValue: candidate.spoilerSafeValue,
      timeLabel: candidate.timeLabel,
      accentColor: SPORT_ACCENT_COLORS[candidate.sport],
      deepLink: candidate.deepLink,
      isFavorite,
      priority,
    };
  });

  // Sort by priority descending (stable tie-breaker by status order / id)
  resolvedItems.sort((a, b) => {
    if (b.priority !== a.priority) {
      return b.priority - a.priority;
    }
    return a.id.localeCompare(b.id);
  });

  const maxItems = options.maxItems ?? LIVE_FEED_MAX_ITEMS;
  const payload: LiveFeedPayload = {
    version: 1,
    generatedAt: now.toISOString(),
    cacheTtlSeconds: options.cacheTtlSeconds ?? LIVE_FEED_CACHE_TTL_SECONDS,
    spoilerFree: preferences.spoilerFree,
    spoilerFreeSports: Array.from(spoilerFreeSportsSet),
    counts,
    items: resolvedItems.slice(0, maxItems),
  };

  return compactPayloadToBudget(payload, options.maxBytes ?? LIVE_FEED_MAX_BYTES);
}

export async function aggregateLiveFeed(options: AggregateOptions): Promise<LiveFeedPayload> {
  const nowFn = options.now ?? (() => new Date());
  const snapshot = await fetchUpstreamSnapshot({
    fetchFn: options.fetchFn,
    now: nowFn,
    cache: options.cache,
    cacheTtlSeconds: options.cacheTtlSeconds,
    timeoutMs: options.timeoutMs,
  });

  return buildLiveFeedPayload(snapshot, {
    preferences: options.preferences,
    now: nowFn(),
    cacheTtlSeconds: options.cacheTtlSeconds,
    maxItems: options.maxItems,
    maxBytes: options.maxBytes,
  });
}
