import { fetchJson } from '../http';
import type {
  ClubDetail,
  CompetitionBlock,
  EtatChampionnatsPayload,
  EuropeClubsIndex,
  EuropeCompKey,
  EuropeProgrammeFile,
  FootballMatch,
  FootballSourceKind,
  InternationalClassementsFile,
  InternationalDayFile,
  InternationalEditionIndexEntry,
  InternationalPlayerDetail,
  InternationalPlayersIndex,
  InternationalProgrammeFile,
  InternationalesIndexPayload,
  LeagueDayFile,
  LeagueDayIndexEntry,
  LeagueProgrammeFile,
  LeagueSeasonsMap,
  MatchLookupParams,
  ResolvedMatchContext,
  SelectionDetail,
  SoireeFile,
  SoireeIndexEntry,
} from './types';

export const FOOTBALL_BASES = {
  coupesEurope: 'https://camelbaggy.github.io/coupes-europe',
  donneesFootball: 'https://camelbaggy.github.io/donnees-football',
} as const;

export type LeagueTier = 'major' | 'secondary' | 'europe';

export interface LeagueMeta {
  code: string;
  name: string;
  shortName: string;
  country: string;
  flag: string;
  flagCode: string;
  tier: LeagueTier;
}

export const LEAGUE_CATALOG: readonly LeagueMeta[] = [
  // Major leagues
  { code: 'fl1', name: 'Ligue 1', shortName: 'L1', country: 'France', flag: '🇫🇷', flagCode: 'fr', tier: 'major' },
  { code: 'fl2', name: 'Ligue 2', shortName: 'L2', country: 'France', flag: '🇫🇷', flagCode: 'fr', tier: 'major' },
  { code: 'pl', name: 'Premier League', shortName: 'PL', country: 'Angleterre', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', flagCode: 'gb-eng', tier: 'major' },
  { code: 'liga', name: 'La Liga', shortName: 'Liga', country: 'Espagne', flag: '🇪🇸', flagCode: 'es', tier: 'major' },
  { code: 'bl', name: 'Bundesliga', shortName: 'BL', country: 'Allemagne', flag: '🇩🇪', flagCode: 'de', tier: 'major' },
  { code: 'sa', name: 'Serie A', shortName: 'SA', country: 'Italie', flag: '🇮🇹', flagCode: 'it', tier: 'major' },
  // Secondary leagues
  { code: 'por', name: 'Liga Portugal', shortName: 'POR', country: 'Portugal', flag: '🇵🇹', flagCode: 'pt', tier: 'secondary' },
  { code: 'ned', name: 'Eredivisie', shortName: 'NED', country: 'Pays-Bas', flag: '🇳🇱', flagCode: 'nl', tier: 'secondary' },
  { code: 'bel', name: 'Pro League', shortName: 'BEL', country: 'Belgique', flag: '🇧🇪', flagCode: 'be', tier: 'secondary' },
  { code: 'tur', name: 'Süper Lig', shortName: 'TUR', country: 'Turquie', flag: '🇹🇷', flagCode: 'tr', tier: 'secondary' },
  { code: 'gre', name: 'Super League', shortName: 'GRE', country: 'Grèce', flag: '🇬🇷', flagCode: 'gr', tier: 'secondary' },
  { code: 'aut', name: 'Bundesliga Autriche', shortName: 'AUT', country: 'Autriche', flag: '🇦🇹', flagCode: 'at', tier: 'secondary' },
  { code: 'nor', name: 'Eliteserien', shortName: 'NOR', country: 'Norvège', flag: '🇳🇴', flagCode: 'no', tier: 'secondary' },
  // Europe competitions
  { code: 'ucl', name: 'Ligue des champions', shortName: 'LDC', country: 'Europe', flag: '🇪🇺', flagCode: 'eu', tier: 'europe' },
  { code: 'uel', name: 'Ligue Europa', shortName: 'UEL', country: 'Europe', flag: '🇪🇺', flagCode: 'eu', tier: 'europe' },
  { code: 'uecl', name: 'Ligue Conférence', shortName: 'UECL', country: 'Europe', flag: '🇪🇺', flagCode: 'eu', tier: 'europe' },
] as const;

const LEAGUE_ALIASES: Record<string, string> = {
  l1: 'fl1',
  l2: 'fl2',
  bundesliga: 'bl',
  seriea: 'sa',
};

const LEAGUE_BY_CODE = new Map<string, LeagueMeta>(
  LEAGUE_CATALOG.map((item) => [item.code.toLowerCase(), item]),
);

export function getLeagueMeta(code: string): LeagueMeta | undefined {
  const norm = code.trim().toLowerCase();
  const canonical = LEAGUE_ALIASES[norm] ?? norm;
  return LEAGUE_BY_CODE.get(canonical);
}

const SPECIAL_FLAGS: Record<string, string> = {
  'gb-eng': '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  eng: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  'gb-sct': '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
  sco: '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
  sct: '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
  'gb-wls': '🏴󠁧󠁢󠁷󠁬󠁳󠁿',
  wal: '🏴󠁧󠁢󠁷󠁬󠁳󠁿',
  wls: '🏴󠁧󠁢󠁷󠁬󠁳󠁿',
  'gb-nir': '🇬🇧',
  nir: '🇬🇧',
  eu: '🇪🇺',
  eur: '🇪🇺',
  int: '🌍',
};

const FIFA_TO_ISO2: Record<string, string> = {
  AFG: 'AF', ALB: 'AL', ALG: 'DZ', AND: 'AD', ANG: 'AO', ARG: 'AR', ARM: 'AM',
  ARU: 'AW', AUS: 'AU', AUT: 'AT', AZE: 'AZ', BAH: 'BS', BAN: 'BD', BAR: 'BB',
  BEL: 'BE', BEN: 'BJ', BER: 'BM', BFA: 'BF', BHR: 'BH', BIH: 'BA', BLR: 'BY',
  BOL: 'BO', BOT: 'BW', BRA: 'BR', BUL: 'BG', CAN: 'CA', CGO: 'CG', CHI: 'CL',
  CHN: 'CN', CIV: 'CI', CMR: 'CM', COD: 'CD', COL: 'CO', COM: 'KM', CPV: 'CV',
  CRC: 'CR', CRO: 'HR', CUB: 'CU', CUR: 'CW', CYP: 'CY', CZE: 'CZ', DEN: 'DK',
  DOM: 'DO', ECU: 'EC', EGY: 'EG', EQG: 'GQ', ESP: 'ES', EST: 'EE', ETH: 'ET',
  FIN: 'FI', FRA: 'FR', FRO: 'FO', GAB: 'GA', GAM: 'GM', GEO: 'GE', GER: 'DE',
  GHA: 'GH', GIB: 'GI', GRE: 'GR', GUA: 'GT', GUI: 'GN', HAI: 'HT', HKG: 'HK',
  HON: 'HN', HUN: 'HU', IDN: 'ID', IND: 'IN', IRL: 'IE', IRN: 'IR', IRQ: 'IQ',
  ISL: 'IS', ISR: 'IL', ITA: 'IT', JAM: 'JM', JOR: 'JO', JPN: 'JP', KAZ: 'KZ',
  KEN: 'KE', KGZ: 'KG', KOR: 'KR', KOS: 'XK', KSA: 'SA', KUW: 'KW', LBN: 'LB',
  LBY: 'LY', LIE: 'LI', LTU: 'LT', LUX: 'LU', LVA: 'LV', MAD: 'MG', MAR: 'MA',
  MDA: 'MD', MEX: 'MX', MKD: 'MK', MLI: 'ML', MLT: 'MT', MNE: 'ME', MOZ: 'MZ',
  MTN: 'MR', NAM: 'NA', NCA: 'NI', NCL: 'NC', NED: 'NL', NGA: 'NG', NOR: 'NO',
  NZL: 'NZ', OMA: 'OM', PAK: 'PK', PAN: 'PA', PAR: 'PY', PER: 'PE', PHI: 'PH',
  PLE: 'PS', POL: 'PL', POR: 'PT', PRK: 'KP', PUR: 'PR', QAT: 'QA', ROU: 'RO',
  RSA: 'ZA', RUS: 'RU', RWA: 'RW', SEN: 'SN', SIN: 'SG', SLV: 'SV', SMR: 'SM',
  SRB: 'RS', SUD: 'SD', SUI: 'CH', SUR: 'SR', SVK: 'SK', SVN: 'SI', SWE: 'SE',
  SYR: 'SY', TAN: 'TZ', THA: 'TH', TJK: 'TJ', TOG: 'TG', TRI: 'TT', TUN: 'TN',
  TUR: 'TR', UAE: 'AE', UGA: 'UG', UKR: 'UA', URU: 'UY', USA: 'US', UZB: 'UZ',
  VEN: 'VE', VIE: 'VN', YEM: 'YE', ZAM: 'ZM', ZIM: 'ZW',
};

function iso2ToRegionalIndicator(iso2: string): string {
  const upper = iso2.toUpperCase();
  const c1 = upper.charCodeAt(0);
  const c2 = upper.charCodeAt(1);
  if (c1 < 65 || c1 > 90 || c2 < 65 || c2 > 90) {
    return '';
  }
  return String.fromCodePoint(0x1f1e6 + (c1 - 65), 0x1f1e6 + (c2 - 65));
}

export function flagCodeToEmoji(flagCode: string | null | undefined): string {
  if (!flagCode) {
    return '';
  }
  const trimmed = flagCode.trim();
  if (!trimmed) {
    return '';
  }
  // If already contains non-ASCII characters (e.g., an emoji), return as-is
  if (/[^\x00-\x7f]/.test(trimmed)) {
    return trimmed;
  }

  const lower = trimmed.toLowerCase();
  if (SPECIAL_FLAGS[lower]) {
    return SPECIAL_FLAGS[lower];
  }

  const upper = trimmed.toUpperCase();
  if (upper.length === 3 && FIFA_TO_ISO2[upper]) {
    return iso2ToRegionalIndicator(FIFA_TO_ISO2[upper]);
  }

  if (upper.length === 2 && /^[A-Z]{2}$/.test(upper)) {
    return iso2ToRegionalIndicator(upper);
  }

  return '';
}

function normalizeEspnClubId(espnId: string): string {
  const trimmed = espnId.trim();
  if (/^espn-/i.test(trimmed)) {
    return `espn-${trimmed.slice(5)}`;
  }
  return `espn-${trimmed}`;
}

// =============================================================================
// Coupes d'Europe fetchers
// =============================================================================

export async function fetchSoireesIndex(): Promise<SoireeIndexEntry[]> {
  const data = await fetchJson<SoireeIndexEntry[]>(
    `${FOOTBALL_BASES.coupesEurope}/soirees/index.json`,
  );
  return Array.isArray(data) ? data : [];
}

export async function fetchSoiree(date: string): Promise<SoireeFile | null> {
  return fetchJson<SoireeFile>(
    `${FOOTBALL_BASES.coupesEurope}/soirees/${encodeURIComponent(date)}.json`,
  );
}

export async function fetchLatestSoiree(): Promise<SoireeFile | null> {
  return fetchJson<SoireeFile>(`${FOOTBALL_BASES.coupesEurope}/data.json`);
}

export async function fetchEuropeClubsIndex(): Promise<EuropeClubsIndex | null> {
  return fetchJson<EuropeClubsIndex>(`${FOOTBALL_BASES.coupesEurope}/clubs/index.json`);
}

export async function fetchEuropeClub(uefaId: string): Promise<ClubDetail | null> {
  return fetchJson<ClubDetail>(
    `${FOOTBALL_BASES.coupesEurope}/clubs/${encodeURIComponent(uefaId.trim())}.json`,
  );
}

export async function fetchEuropeProgramme(): Promise<EuropeProgrammeFile | null> {
  return fetchJson<EuropeProgrammeFile>(`${FOOTBALL_BASES.coupesEurope}/clubs/programme.json`);
}

// =============================================================================
// Championnats fetchers
// =============================================================================

export async function fetchEtatChampionnats(): Promise<EtatChampionnatsPayload | null> {
  return fetchJson<EtatChampionnatsPayload>(
    `${FOOTBALL_BASES.donneesFootball}/etat_championnats.json`,
  );
}

export async function fetchLeagueSeasons(): Promise<LeagueSeasonsMap | null> {
  return fetchJson<LeagueSeasonsMap>(
    `${FOOTBALL_BASES.donneesFootball}/championnats/saisons.json`,
  );
}

export async function fetchLeagueDayIndex(
  league: string,
  season: string,
): Promise<LeagueDayIndexEntry[]> {
  const data = await fetchJson<LeagueDayIndexEntry[]>(
    `${FOOTBALL_BASES.donneesFootball}/championnats/${encodeURIComponent(league)}/${encodeURIComponent(season)}/index.json`,
  );
  return Array.isArray(data) ? data : [];
}

export async function fetchLeagueDay(
  league: string,
  season: string,
  date: string,
): Promise<LeagueDayFile | null> {
  return fetchJson<LeagueDayFile>(
    `${FOOTBALL_BASES.donneesFootball}/championnats/${encodeURIComponent(league)}/${encodeURIComponent(season)}/${encodeURIComponent(date)}.json`,
  );
}

export async function fetchLeagueProgramme(
  league: string,
  season: string,
): Promise<LeagueProgrammeFile | null> {
  return fetchJson<LeagueProgrammeFile>(
    `${FOOTBALL_BASES.donneesFootball}/championnats/${encodeURIComponent(league)}/${encodeURIComponent(season)}/programme.json`,
  );
}

export async function fetchLeagueClub(espnId: string): Promise<ClubDetail | null> {
  const normalized = normalizeEspnClubId(espnId);
  return fetchJson<ClubDetail>(
    `${FOOTBALL_BASES.donneesFootball}/championnats/clubs/${encodeURIComponent(normalized)}.json`,
  );
}

// =============================================================================
// Internationales fetchers
// =============================================================================

export async function fetchInternationalesIndex(): Promise<InternationalesIndexPayload | null> {
  return fetchJson<InternationalesIndexPayload>(
    `${FOOTBALL_BASES.donneesFootball}/internationales/index.json`,
  );
}

export async function fetchInternationalEditionIndex(
  comp: string,
  edition: string | number,
): Promise<InternationalEditionIndexEntry[]> {
  const data = await fetchJson<InternationalEditionIndexEntry[]>(
    `${FOOTBALL_BASES.donneesFootball}/internationales/${encodeURIComponent(comp)}/${encodeURIComponent(String(edition))}/index.json`,
  );
  return Array.isArray(data) ? data : [];
}

export async function fetchInternationalDay(
  comp: string,
  edition: string | number,
  date: string,
): Promise<InternationalDayFile | null> {
  return fetchJson<InternationalDayFile>(
    `${FOOTBALL_BASES.donneesFootball}/internationales/${encodeURIComponent(comp)}/${encodeURIComponent(String(edition))}/${encodeURIComponent(date)}.json`,
  );
}

export async function fetchInternationalClassements(
  comp: string,
  edition: string | number,
): Promise<InternationalClassementsFile | null> {
  return fetchJson<InternationalClassementsFile>(
    `${FOOTBALL_BASES.donneesFootball}/internationales/${encodeURIComponent(comp)}/${encodeURIComponent(String(edition))}/classements.json`,
  );
}

export async function fetchInternationalProgramme(
  comp: string,
  edition: string | number,
): Promise<InternationalProgrammeFile | null> {
  return fetchJson<InternationalProgrammeFile>(
    `${FOOTBALL_BASES.donneesFootball}/internationales/${encodeURIComponent(comp)}/${encodeURIComponent(String(edition))}/programme.json`,
  );
}

export async function fetchSelectionDetail(fifaCode: string): Promise<SelectionDetail | null> {
  const code = fifaCode.trim().toUpperCase();
  if (!code) {
    return null;
  }
  return fetchJson<SelectionDetail>(
    `${FOOTBALL_BASES.donneesFootball}/internationales/fiches/selections/${encodeURIComponent(code)}.json`,
  );
}

export async function fetchInternationalClub(espnId: string): Promise<ClubDetail | null> {
  const normalized = normalizeEspnClubId(espnId);
  return fetchJson<ClubDetail>(
    `${FOOTBALL_BASES.donneesFootball}/internationales/fiches/clubs/${encodeURIComponent(normalized)}.json`,
  );
}

export async function fetchInternationalPlayersIndex(): Promise<InternationalPlayersIndex | null> {
  return fetchJson<InternationalPlayersIndex>(
    `${FOOTBALL_BASES.donneesFootball}/internationales/fiches/joueurs/index.json`,
  );
}

interface InternationalPlayersShard {
  maj?: string;
  joueurs?: Record<string, InternationalPlayerDetail>;
}

export async function fetchInternationalPlayer(
  playerId: string,
): Promise<InternationalPlayerDetail | null> {
  const trimmed = playerId.trim();
  if (!trimmed) {
    return null;
  }
  const index = await fetchInternationalPlayersIndex();
  if (!index) {
    return null;
  }

  const canonicalId = index.alias?.[trimmed] ?? trimmed;
  const entry = index.joueurs?.find((j) => j.id === canonicalId || j.id === trimmed);
  if (!entry?.fichier) {
    return null;
  }

  const shardPath = entry.fichier.replace(/^\/+/, '');
  const shard = await fetchJson<InternationalPlayersShard>(
    `${FOOTBALL_BASES.donneesFootball}/internationales/fiches/${shardPath}`,
  );
  if (!shard?.joueurs) {
    return null;
  }

  return shard.joueurs[canonicalId] ?? shard.joueurs[trimmed] ?? null;
}

// =============================================================================
// Unified helpers
// =============================================================================

export async function fetchClubUnified(clubId: string): Promise<ClubDetail | null> {
  const trimmed = clubId.trim();
  if (!trimmed) {
    return null;
  }

  if (/^espn-/i.test(trimmed)) {
    const leagueClub = await fetchLeagueClub(trimmed);
    if (leagueClub) {
      return leagueClub;
    }
    return fetchInternationalClub(trimmed);
  }

  return fetchEuropeClub(trimmed);
}

const EUROPE_COMP_KEYS = new Set<string>(['ucl', 'uel', 'uecl']);

function matchesId(match: FootballMatch, targetId: string): boolean {
  return (
    match.match_id === targetId ||
    match.espn_id === targetId ||
    match.fifa_id === targetId
  );
}

function searchCompetitionsForMatch(
  competitions: Record<string, CompetitionBlock> | Partial<Record<EuropeCompKey, CompetitionBlock>> | undefined,
  matchId: string,
  source: FootballSourceKind,
  fallbackDate: string,
): ResolvedMatchContext | null {
  if (!competitions) {
    return null;
  }
  for (const [compKey, block] of Object.entries(competitions)) {
    if (!block || !Array.isArray(block.matches)) {
      continue;
    }
    const found = block.matches.find((m) => matchesId(m, matchId));
    if (found) {
      const frenchFocus =
        block.french_clubs_focus?.find((f) => f.match_id === found.match_id) ?? null;
      return {
        match: found,
        source,
        competitionName: block.name || getLeagueMeta(compKey)?.name || compKey.toUpperCase(),
        competitionCode: compKey,
        date: found.date || fallbackDate,
        frenchFocus,
      };
    }
  }
  return null;
}

export async function findMatchByContext(
  params: MatchLookupParams,
): Promise<ResolvedMatchContext | null> {
  const { matchId, source, date, comp, league, season, edition } = params;
  if (!matchId) {
    return null;
  }

  const inferredSource: FootballSourceKind | undefined =
    source ??
    (league
      ? 'league'
      : edition !== undefined
        ? 'international'
        : comp && EUROPE_COMP_KEYS.has(comp.toLowerCase())
          ? 'europe'
          : undefined);

  if (inferredSource === 'europe') {
    if (date) {
      const soiree = await fetchSoiree(date);
      const found = searchCompetitionsForMatch(soiree?.competitions, matchId, 'europe', date);
      if (found) {
        return found;
      }
    }
    const latest = await fetchLatestSoiree();
    const latestFound = searchCompetitionsForMatch(
      latest?.competitions,
      matchId,
      'europe',
      date || latest?.target_dates?.[0] || '',
    );
    if (latestFound) {
      return latestFound;
    }
  }

  if (inferredSource === 'league') {
    const leagueCode = league || comp;
    if (leagueCode) {
      let targetSeason = season;
      if (!targetSeason) {
        const seasons = await fetchLeagueSeasons();
        targetSeason = seasons?.[leagueCode];
      }
      if (targetSeason && date) {
        const day = await fetchLeagueDay(leagueCode, targetSeason, date);
        const found = searchCompetitionsForMatch(day?.competitions, matchId, 'league', date);
        if (found) {
          return found;
        }
      }
    }
  }

  if (inferredSource === 'international') {
    if (comp && edition !== undefined && date) {
      const day = await fetchInternationalDay(comp, edition, date);
      const found = searchCompetitionsForMatch(
        day?.competitions,
        matchId,
        'international',
        date,
      );
      if (found) {
        return found;
      }
    }
  }

  // Fallback for deep links with only matchId (or missing context):
  // 1) If date was provided without source, try fetching that Europe soirée
  if (!inferredSource && date) {
    const soiree = await fetchSoiree(date);
    const found = searchCompetitionsForMatch(soiree?.competitions, matchId, 'europe', date);
    if (found) {
      return found;
    }
  }

  // 2) Search latest soirees/index.json francais summaries to locate the soirée date
  const soireesIndex = await fetchSoireesIndex();
  for (const entry of soireesIndex) {
    if (entry.francais?.some((f) => f.match_id === matchId)) {
      const soiree = await fetchSoiree(entry.date);
      const found = searchCompetitionsForMatch(
        soiree?.competitions,
        matchId,
        'europe',
        entry.date,
      );
      if (found) {
        return found;
      }
    }
  }

  // 3) Fallback to latest data.json
  const latest = await fetchLatestSoiree();
  return searchCompetitionsForMatch(
    latest?.competitions,
    matchId,
    'europe',
    date || latest?.target_dates?.[0] || '',
  );
}

export function buildMatchDeepLink(params: MatchLookupParams): string {
  const base = `/football/match/${encodeURIComponent(params.matchId)}`;
  const queryParts: string[] = [];

  if (params.source) {
    queryParts.push(`source=${encodeURIComponent(params.source)}`);
  }
  if (params.date) {
    queryParts.push(`date=${encodeURIComponent(params.date)}`);
  }
  if (params.comp) {
    queryParts.push(`comp=${encodeURIComponent(params.comp)}`);
  }
  if (params.league) {
    queryParts.push(`league=${encodeURIComponent(params.league)}`);
  }
  if (params.season) {
    queryParts.push(`season=${encodeURIComponent(params.season)}`);
  }
  if (params.edition !== undefined && params.edition !== '') {
    queryParts.push(`edition=${encodeURIComponent(String(params.edition))}`);
  }

  return queryParts.length > 0 ? `${base}?${queryParts.join('&')}` : base;
}
