import { fetchJson, normalizeText } from '../http';
import type {
  CyclingArchiveIndexPayload,
  CyclingCareerEntry,
  CyclingCategory,
  CyclingIndexPayload,
  CyclingRaceDetail,
  CyclingRankingPayload,
  CyclingRidersPayload,
  CyclingSeasonOption,
  CyclingSeasonSource,
  CyclingSeasonsPayload,
  UnifiedRiderProfile,
  UnifiedRiderSeasonRow,
} from './types';

export const CYCLING_BASES = {
  live: 'https://camelbaggy.github.io/courses-cyclistes/data',
  archives: 'https://camelbaggy.github.io/courses-cyclistes-archives/data/archives',
} as const;

export const CYCLING_CATEGORIES: readonly CyclingCategory[] = [
  'WT',
  'Pro',
  'FDJ',
  '.1',
  '.2',
  'Champ.',
];

export interface CategoryMeta {
  key: CyclingCategory;
  label: string;
  shortLabel: string;
  bgHex: string;
  textHex: string;
  borderHex: string;
}

const CATEGORY_META_MAP: Record<CyclingCategory, CategoryMeta> = {
  WT: {
    key: 'WT',
    label: 'WorldTour',
    shortLabel: 'WT',
    bgHex: '#1D4ED8',
    textHex: '#FFFFFF',
    borderHex: '#3B82F6',
  },
  Pro: {
    key: 'Pro',
    label: 'ProSeries',
    shortLabel: 'Pro',
    bgHex: '#7C3AED',
    textHex: '#FFFFFF',
    borderHex: '#8B5CF6',
  },
  FDJ: {
    key: 'FDJ',
    label: 'FDJ United Series',
    shortLabel: 'FDJ',
    bgHex: '#2563EB',
    textHex: '#FFFFFF',
    borderHex: '#60A5FA',
  },
  '.1': {
    key: '.1',
    label: 'Classe 1 (.1)',
    shortLabel: '.1',
    bgHex: '#0F766E',
    textHex: '#FFFFFF',
    borderHex: '#14B8A6',
  },
  '.2': {
    key: '.2',
    label: 'Classe 2 (.2)',
    shortLabel: '.2',
    bgHex: '#B45309',
    textHex: '#FFFFFF',
    borderHex: '#F59E0B',
  },
  'Champ.': {
    key: 'Champ.',
    label: 'Championnats',
    shortLabel: 'Champ.',
    bgHex: '#BE185D',
    textHex: '#FFFFFF',
    borderHex: '#EC4899',
  },
};

export function getCategoryMeta(category?: string | null): CategoryMeta {
  const trimmed = (category ?? '').trim();
  if (trimmed && trimmed in CATEGORY_META_MAP) {
    return CATEGORY_META_MAP[trimmed as CyclingCategory];
  }

  const lower = trimmed.toLowerCase();
  if (lower === 'wt' || lower === 'worldtour') {
    return CATEGORY_META_MAP.WT;
  }
  if (lower === 'pro' || lower === 'proseries') {
    return CATEGORY_META_MAP.Pro;
  }
  if (lower === 'fdj' || lower === 'fdj united series') {
    return CATEGORY_META_MAP.FDJ;
  }
  if (lower === '.1' || lower === '1.1' || lower === '2.1') {
    return CATEGORY_META_MAP['.1'];
  }
  if (lower === '.2' || lower === '1.2' || lower === '2.2') {
    return CATEGORY_META_MAP['.2'];
  }
  if (lower === 'champ.' || lower === 'champ' || lower.startsWith('championnat')) {
    return CATEGORY_META_MAP['Champ.'];
  }

  return {
    key: '.2',
    label: trimmed || 'Course UCI',
    shortLabel: trimmed || 'UCI',
    bgHex: '#475569',
    textHex: '#FFFFFF',
    borderHex: '#64748B',
  };
}

export interface JerseyMeta {
  key: 'gc' | 'points' | 'mountain' | 'youth';
  label: string;
  shortLabel: string;
  colorHex: string;
  borderHex: string;
  isPolkaDot?: boolean;
}

export const JERSEY_META: Record<'gc' | 'points' | 'mountain' | 'youth', JerseyMeta> = {
  gc: {
    key: 'gc',
    label: 'Général',
    shortLabel: 'Général',
    colorHex: '#FACC15',
    borderHex: '#CA8A04',
  },
  points: {
    key: 'points',
    label: 'Points',
    shortLabel: 'Points',
    colorHex: '#22C55E',
    borderHex: '#15803D',
  },
  mountain: {
    key: 'mountain',
    label: 'Montagne',
    shortLabel: 'Montagne',
    colorHex: '#FFFFFF',
    borderHex: '#EF4444',
    isPolkaDot: true,
  },
  youth: {
    key: 'youth',
    label: 'Jeune',
    shortLabel: 'Jeune',
    colorHex: '#F8FAFC',
    borderHex: '#94A3B8',
  },
};

export function formatTimeSeconds(seconds?: number | null): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) {
    return '—';
  }
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatGapSeconds(seconds?: number | null): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) {
    return '—';
  }
  const total = Math.round(seconds);
  if (total === 0) {
    return 'm.t.';
  }
  if (total >= 3600) {
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    return `+${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `+${minutes}:${String(secs).padStart(2, '0')}`;
}

export function formatRank(rank?: number | null): string {
  if (rank == null || !Number.isFinite(rank) || rank < 1) {
    return '—';
  }
  const n = Math.trunc(rank);
  return n === 1 ? '1er' : `${n}e`;
}

export function formatStageChip(stageNumber?: number | null): string {
  if (stageNumber == null || !Number.isFinite(stageNumber)) {
    return 'Course';
  }
  const n = Math.trunc(stageNumber);
  if (n === 0) {
    return 'Prol.';
  }
  if (n > 0) {
    return `É${n}`;
  }
  return 'Course';
}

export function formatStageType(type?: string | null): string {
  const trimmed = (type ?? '').trim();
  switch (trimmed.toLowerCase()) {
    case 'itt':
      return 'Contre-la-montre';
    case 'ttt':
      return 'CLM par équipes';
    case 'road':
      return 'En ligne';
    default:
      return trimmed || 'En ligne';
  }
}

const SUBDIVISION_FLAGS: Record<string, string> = {
  'gb-eng': '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  'gb-sct': '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
  'gb-wls': '🏴󠁧󠁢󠁷󠁬󠁳󠁿',
  'gb-nir': '🇬🇧',
};

const UCI_TO_ISO2: Record<string, string> = {
  ALB: 'AL',
  ALG: 'DZ',
  AND: 'AD',
  ANG: 'AO',
  ARG: 'AR',
  ARM: 'AM',
  AUS: 'AU',
  AUT: 'AT',
  AZE: 'AZ',
  BEL: 'BE',
  BER: 'BM',
  BIH: 'BA',
  BLR: 'BY',
  BOL: 'BO',
  BRA: 'BR',
  BRN: 'BH',
  BUL: 'BG',
  BUR: 'BF',
  CAN: 'CA',
  CHI: 'CL',
  CHN: 'CN',
  CIV: 'CI',
  CMR: 'CM',
  COL: 'CO',
  CRC: 'CR',
  CRO: 'HR',
  CUB: 'CU',
  CYP: 'CY',
  CZE: 'CZ',
  DEN: 'DK',
  DOM: 'DO',
  ECU: 'EC',
  EGY: 'EG',
  ERI: 'ER',
  ESP: 'ES',
  EST: 'EE',
  ETH: 'ET',
  FIN: 'FI',
  FRA: 'FR',
  GBR: 'GB',
  GEO: 'GE',
  GER: 'DE',
  GRE: 'GR',
  GUA: 'GT',
  GUM: 'GU',
  HKG: 'HK',
  HUN: 'HU',
  INA: 'ID',
  IND: 'IN',
  IRI: 'IR',
  IRL: 'IE',
  ISL: 'IS',
  ISR: 'IL',
  ITA: 'IT',
  JPN: 'JP',
  KAZ: 'KZ',
  KEN: 'KE',
  KOR: 'KR',
  LAT: 'LV',
  LIE: 'LI',
  LTU: 'LT',
  LUX: 'LU',
  MAR: 'MA',
  MAS: 'MY',
  MDA: 'MD',
  MEX: 'MX',
  MGL: 'MN',
  MKD: 'MK',
  MLT: 'MT',
  MNE: 'ME',
  MON: 'MC',
  MRI: 'MU',
  NAM: 'NA',
  NED: 'NL',
  NOR: 'NO',
  NZL: 'NZ',
  PAN: 'PA',
  PAR: 'PY',
  PER: 'PE',
  PHI: 'PH',
  POL: 'PL',
  POR: 'PT',
  PUR: 'PR',
  ROU: 'RO',
  RSA: 'ZA',
  RUS: 'RU',
  RWA: 'RW',
  SEN: 'SN',
  SIN: 'SG',
  SLO: 'SI',
  SMR: 'SM',
  SRB: 'RS',
  SUI: 'CH',
  SVK: 'SK',
  SWE: 'SE',
  THA: 'TH',
  TPE: 'TW',
  TTO: 'TT',
  TUN: 'TN',
  TUR: 'TR',
  UAE: 'AE',
  UGA: 'UG',
  UKR: 'UA',
  URU: 'UY',
  USA: 'US',
  UZB: 'UZ',
  VEN: 'VE',
  ZIM: 'ZW',
};

function iso2ToFlagEmoji(iso2: string): string {
  const upper = iso2.toUpperCase();
  const normalized = upper === 'UK' ? 'GB' : upper;
  const first = 0x1f1e6 + (normalized.charCodeAt(0) - 65);
  const second = 0x1f1e6 + (normalized.charCodeAt(1) - 65);
  return String.fromCodePoint(first, second);
}

export function flagCodeToEmoji(code?: string | null): string {
  if (!code) {
    return '🏁';
  }
  const trimmed = code.trim();
  if (!trimmed) {
    return '🏁';
  }

  // Pass through existing emoji or non-ASCII flag strings as-is.
  if (/[^\x00-\x7F]/.test(trimmed)) {
    return trimmed;
  }

  const lower = trimmed.toLowerCase();
  if (lower.startsWith('h-')) {
    return '🏁';
  }

  if (lower in SUBDIVISION_FLAGS) {
    return SUBDIVISION_FLAGS[lower];
  }

  if (/^[a-z]{2}$/.test(lower)) {
    return iso2ToFlagEmoji(lower);
  }

  const upper = trimmed.toUpperCase();
  if (/^[A-Z]{3}$/.test(upper)) {
    const iso2 = UCI_TO_ISO2[upper];
    if (iso2) {
      return iso2ToFlagEmoji(iso2);
    }
  }

  return '🏁';
}

export function buildRaceDeepLink(
  raceId: string,
  options?: { season?: number; source?: CyclingSeasonSource; stage?: number | 'final' },
): string {
  const base = `/cycling/race/${encodeURIComponent(raceId)}`;
  const params: string[] = [];

  if (options?.season != null && Number.isFinite(options.season)) {
    params.push(`season=${encodeURIComponent(String(options.season))}`);
  }
  if (options?.source) {
    params.push(`source=${encodeURIComponent(options.source)}`);
  }
  if (options?.stage !== undefined) {
    params.push(`stage=${encodeURIComponent(String(options.stage))}`);
  }

  return params.length > 0 ? `${base}?${params.join('&')}` : base;
}

export function buildRiderDeepLink(riderId: string, options?: { season?: number }): string {
  const base = `/cycling/rider/${encodeURIComponent(riderId)}`;
  if (options?.season != null && Number.isFinite(options.season)) {
    return `${base}?season=${encodeURIComponent(String(options.season))}`;
  }
  return base;
}

export async function fetchLiveSeasons(): Promise<CyclingSeasonsPayload | null> {
  return fetchJson<CyclingSeasonsPayload>(`${CYCLING_BASES.live}/seasons.json`);
}

export async function fetchArchiveIndex(): Promise<CyclingArchiveIndexPayload | null> {
  return fetchJson<CyclingArchiveIndexPayload>(`${CYCLING_BASES.archives}/index.json`);
}

export async function fetchAllAvailableSeasons(): Promise<CyclingSeasonOption[]> {
  const [liveSeasons, archiveIndex] = await Promise.all([
    fetchLiveSeasons(),
    fetchArchiveIndex(),
  ]);

  const currentSeason = liveSeasons?.current ?? 2026;
  const bySeason = new Map<number, CyclingSeasonOption>();

  if (Array.isArray(archiveIndex?.seasons)) {
    for (const entry of archiveIndex.seasons) {
      if (!Number.isFinite(entry.season)) {
        continue;
      }
      bySeason.set(entry.season, {
        season: entry.season,
        source: 'archive',
        isCurrent: entry.season === currentSeason,
        racesCount: entry.races,
      });
    }
  }

  if (liveSeasons) {
    const liveList = new Set<number>(
      Array.isArray(liveSeasons.available) ? liveSeasons.available : [],
    );
    if (Number.isFinite(liveSeasons.current)) {
      liveList.add(liveSeasons.current);
    }

    for (const season of liveList) {
      if (!Number.isFinite(season)) {
        continue;
      }
      const existing = bySeason.get(season);
      bySeason.set(season, {
        season,
        source: 'live',
        isCurrent: season === currentSeason,
        racesCount: existing?.racesCount,
      });
    }
  }

  if (bySeason.size === 0) {
    return [{ season: 2026, source: 'live', isCurrent: true }];
  }

  return Array.from(bySeason.values()).sort((a, b) => b.season - a.season);
}

export async function fetchSeasonIndex(
  season?: number,
  source?: CyclingSeasonSource,
): Promise<CyclingIndexPayload | null> {
  if (!season) {
    return fetchJson<CyclingIndexPayload>(`${CYCLING_BASES.live}/index.json`);
  }

  if (source === 'archive') {
    return fetchJson<CyclingIndexPayload>(`${CYCLING_BASES.archives}/${season}/index.json`);
  }

  if (source === 'live') {
    const liveSeason = await fetchJson<CyclingIndexPayload>(
      `${CYCLING_BASES.live}/index-${season}.json`,
    );
    if (liveSeason) {
      return liveSeason;
    }
    return fetchJson<CyclingIndexPayload>(`${CYCLING_BASES.live}/index.json`);
  }

  const liveSeason = await fetchJson<CyclingIndexPayload>(
    `${CYCLING_BASES.live}/index-${season}.json`,
  );
  if (liveSeason) {
    return liveSeason;
  }
  return fetchJson<CyclingIndexPayload>(`${CYCLING_BASES.archives}/${season}/index.json`);
}

export async function fetchRaceDetail(
  raceId: string,
  options?: { season?: number; source?: CyclingSeasonSource },
): Promise<CyclingRaceDetail | null> {
  const encodedId = encodeURIComponent(raceId);

  if (options?.source === 'archive' && options?.season) {
    return fetchJson<CyclingRaceDetail>(
      `${CYCLING_BASES.archives}/${options.season}/races/${encodedId}.json`,
    );
  }

  const liveDetail = await fetchJson<CyclingRaceDetail>(
    `${CYCLING_BASES.live}/races/${encodedId}.json`,
  );
  if (liveDetail) {
    return liveDetail;
  }

  if (options?.season) {
    return fetchJson<CyclingRaceDetail>(
      `${CYCLING_BASES.archives}/${options.season}/races/${encodedId}.json`,
    );
  }

  return null;
}

export async function fetchRanking(options?: {
  season?: number;
  source?: CyclingSeasonSource;
}): Promise<CyclingRankingPayload | null> {
  if (!options?.season) {
    return fetchJson<CyclingRankingPayload>(`${CYCLING_BASES.live}/ranking.json`);
  }

  if (options.source === 'archive') {
    return fetchJson<CyclingRankingPayload>(
      `${CYCLING_BASES.archives}/${options.season}/ranking.json`,
    );
  }

  if (options.source === 'live') {
    const liveSeason = await fetchJson<CyclingRankingPayload>(
      `${CYCLING_BASES.live}/ranking-${options.season}.json`,
    );
    if (liveSeason) {
      return liveSeason;
    }
    return fetchJson<CyclingRankingPayload>(`${CYCLING_BASES.live}/ranking.json`);
  }

  const liveSeason = await fetchJson<CyclingRankingPayload>(
    `${CYCLING_BASES.live}/ranking-${options.season}.json`,
  );
  if (liveSeason) {
    return liveSeason;
  }

  const archiveSeason = await fetchJson<CyclingRankingPayload>(
    `${CYCLING_BASES.archives}/${options.season}/ranking.json`,
  );
  if (archiveSeason) {
    return archiveSeason;
  }

  return fetchJson<CyclingRankingPayload>(`${CYCLING_BASES.live}/ranking.json`);
}

export async function fetchRidersSeason(
  season?: number,
  source?: CyclingSeasonSource,
): Promise<CyclingRidersPayload | null> {
  const targetSeason = season ?? 2026;

  if (source === 'archive') {
    return fetchJson<CyclingRidersPayload>(
      `${CYCLING_BASES.archives}/${targetSeason}/riders.json`,
    );
  }

  if (source === 'live') {
    return fetchJson<CyclingRidersPayload>(
      `${CYCLING_BASES.live}/riders-${targetSeason}.json`,
    );
  }

  const livePayload = await fetchJson<CyclingRidersPayload>(
    `${CYCLING_BASES.live}/riders-${targetSeason}.json`,
  );
  if (livePayload) {
    return livePayload;
  }

  return fetchJson<CyclingRidersPayload>(
    `${CYCLING_BASES.archives}/${targetSeason}/riders.json`,
  );
}

export async function fetchRiderCareer(riderId: string): Promise<CyclingCareerEntry | null> {
  const normalized = normalizeText(riderId);
  const firstChar = normalized.charAt(0);
  const bucket = /^[a-z]$/.test(firstChar) ? firstChar : '_';

  const data = await fetchJson<Record<string, CyclingCareerEntry>>(
    `${CYCLING_BASES.archives}/carrieres/${bucket}.json`,
  );
  return data?.[riderId] ?? null;
}

export async function fetchRiderUnified(
  riderId: string,
  options?: { season?: number; source?: CyclingSeasonSource },
): Promise<UnifiedRiderProfile | null> {
  const requestedSeason = options?.season ?? 2026;

  const [ridersPayload, careerEntry] = await Promise.all([
    fetchRidersSeason(requestedSeason, options?.source),
    fetchRiderCareer(riderId),
  ]);

  const seasonRider = ridersPayload?.riders?.[riderId] ?? null;

  if (!seasonRider && !careerEntry) {
    const rankingPayload = await fetchRanking({
      season: options?.season,
      source: options?.source,
    });
    const rankingRow = rankingPayload?.rows?.find((row) => row.rider_id === riderId);
    if (!rankingRow) {
      return null;
    }

    const rankingSeason = rankingPayload?.season ?? requestedSeason;
    const nationality = rankingRow.nationality ?? null;
    const isFrench = nationality?.toUpperCase() === 'FRA';

    return {
      id: riderId,
      name: rankingRow.name || rankingRow.rider || riderId,
      nationality,
      flag: nationality,
      isFrench,
      team: rankingRow.team ?? null,
      birthDate: rankingRow.birth_date ?? null,
      age: null,
      uciRank: rankingRow.rank,
      uciPoints: rankingRow.points,
      currentSeason: rankingSeason,
      currentStats: {},
      currentResults: [],
      bestResults: [],
      raceCatalog: ridersPayload?.races ?? {},
      careerSeasons: [
        {
          season: rankingSeason,
          source: options?.source ?? 'live',
          team: rankingRow.team ?? null,
          uci_rank: rankingRow.rank,
          uci_points: rankingRow.points,
          stats: {},
          results: [],
        },
      ],
    };
  }

  const seasonMap = new Map<number, UnifiedRiderSeasonRow>();

  if (careerEntry?.seasons) {
    for (const [seasonKey, summary] of Object.entries(careerEntry.seasons)) {
      const seasonNum = Number(seasonKey);
      if (!Number.isFinite(seasonNum) || !summary) {
        continue;
      }
      seasonMap.set(seasonNum, {
        season: seasonNum,
        source: 'archive',
        team: summary.team ?? null,
        uci_rank: summary.uci_rank ?? null,
        uci_points: summary.uci_points ?? null,
        stats: summary.stats ?? {},
        results: Array.isArray(summary.results) ? summary.results : [],
      });
    }
  }

  const resolvedSeason = ridersPayload?.season ?? requestedSeason;
  if (seasonRider) {
    const existing = seasonMap.get(resolvedSeason);
    seasonMap.set(resolvedSeason, {
      season: resolvedSeason,
      source: options?.source ?? 'live',
      team: seasonRider.team ?? existing?.team ?? null,
      uci_rank: seasonRider.uci_rank ?? existing?.uci_rank ?? null,
      uci_points: seasonRider.uci_points ?? existing?.uci_points ?? null,
      stats: seasonRider.stats ?? existing?.stats ?? {},
      results: Array.isArray(seasonRider.results)
        ? seasonRider.results
        : (existing?.results ?? []),
    });
  }

  const careerSeasons = Array.from(seasonMap.values()).sort((a, b) => b.season - a.season);
  const currentSeason = seasonRider
    ? resolvedSeason
    : (careerSeasons[0]?.season ?? requestedSeason);
  const activeSeasonRow = seasonMap.get(currentSeason) ?? careerSeasons[0];

  const nationality = seasonRider?.nationality ?? careerEntry?.nationality ?? null;
  const flag = seasonRider?.flag ?? careerEntry?.flag ?? null;
  const isFrench =
    seasonRider?.is_french ??
    (nationality?.toUpperCase() === 'FRA' ||
      flag?.toLowerCase() === 'fr' ||
      flag === '🇫🇷');

  return {
    id: riderId,
    name: seasonRider?.name ?? careerEntry?.name ?? riderId,
    nationality,
    flag,
    isFrench: Boolean(isFrench),
    team: seasonRider?.team ?? activeSeasonRow?.team ?? null,
    birthDate: seasonRider?.birth_date ?? careerEntry?.birth_date ?? null,
    age: seasonRider?.age ?? null,
    uciRank: seasonRider?.uci_rank ?? activeSeasonRow?.uci_rank ?? null,
    uciPoints: seasonRider?.uci_points ?? activeSeasonRow?.uci_points ?? null,
    currentSeason,
    currentStats: seasonRider?.stats ?? activeSeasonRow?.stats ?? {},
    currentResults: Array.isArray(seasonRider?.results)
      ? seasonRider.results
      : (activeSeasonRow?.results ?? []),
    bestResults: Array.isArray(seasonRider?.best) ? seasonRider.best : [],
    raceCatalog: ridersPayload?.races ?? {},
    careerSeasons,
  };
}
