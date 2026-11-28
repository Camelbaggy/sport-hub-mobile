export type CyclingCategory = 'WT' | 'Pro' | 'FDJ' | '.1' | '.2' | 'Champ.';

export type CyclingRaceType = 'one_day' | 'stage_race';

export type CyclingRaceStatus = 'finished' | 'in_progress' | 'ongoing' | 'upcoming';

export type CyclingStageType = 'road' | 'itt' | 'ttt';

export type CyclingClassificationKey = 'stage' | 'gc' | 'points' | 'mountain' | 'youth';

export type CyclingRiderStatus = 'DNF' | 'DNS' | 'OTL' | 'DSQ' | 'DNQ';

export type CyclingSeasonSource = 'live' | 'archive';

export interface CyclingSeasonsPayload {
  current: number;
  available: number[];
}

export interface CyclingArchiveSeasonEntry {
  season: number;
  complete: boolean;
  races: number;
  size_bytes?: number;
}

export interface CyclingArchiveIndexPayload {
  generated_at?: string;
  seasons: CyclingArchiveSeasonEntry[];
}

export interface CyclingSeasonOption {
  season: number;
  source: CyclingSeasonSource;
  isCurrent: boolean;
  racesCount?: number;
}

export interface CyclingRiderRef {
  id: string;
  name: string;
  nationality?: string | null;
  flag?: string | null;
  is_french?: boolean;
  team?: string | null;
  birth_date?: string | null;
}

export interface CyclingBestFrench {
  rider: CyclingRiderRef;
  rank: number;
  classification?: 'stage' | 'gc' | string;
}

export interface CyclingRaceSummary {
  id: string;
  name: string;
  country?: string;
  flag?: string;
  uci_class?: string;
  category?: CyclingCategory | string;
  race_type?: CyclingRaceType | string;
  start_date?: string;
  end_date?: string;
  status?: CyclingRaceStatus | string;
  stages_done?: number;
  stages_total?: number | null;
  selection_reason?: string;
  winner?: CyclingRiderRef | null;
  leader?: CyclingRiderRef | null;
  best_french?: CyclingBestFrench | null;
  sources?: string[];
}

export interface CyclingUpcomingRace {
  id?: string;
  name: string;
  country?: string;
  flag?: string;
  uci_class?: string;
  category?: CyclingCategory | string;
  start_date?: string;
  end_date?: string;
  source?: string;
}

export interface CyclingLatestItem {
  race_id: string;
  race_name: string;
  stage_number?: number | null;
  date?: string;
  label?: string;
  winner?: CyclingRiderRef | null;
  best_french?: CyclingBestFrench | null;
  ai_summary?: string | null;
}

export interface CyclingFrenchWin {
  date?: string;
  race_id: string;
  stage_number?: number | null;
  rider: string;
  rider_id?: string;
  race_name: string;
  label?: string;
}

export interface FdjUnitedStandingRow {
  rank: number;
  rider: string;
  team?: string | null;
  points: number;
}

export interface FdjUnitedRaceRef {
  name: string;
  date?: string;
  race_id?: string | null;
}

export interface FdjUnitedSeriesPayload {
  source?: string;
  updated?: string;
  individual?: FdjUnitedStandingRow[];
  races?: FdjUnitedRaceRef[];
}

export interface CyclingIndexPayload {
  generated_at?: string;
  season?: number;
  archive?: boolean;
  complete?: boolean;
  races?: CyclingRaceSummary[];
  upcoming?: CyclingUpcomingRace[];
  latest?: CyclingLatestItem[];
  fdj_united_series?: FdjUnitedSeriesPayload | null;
  french_wins?: CyclingFrenchWin[];
}

export interface CyclingResultRow {
  rank?: number | null;
  status?: CyclingRiderStatus | string | null;
  bib?: number | null;
  rider_id: string;
  time_s?: number | null;
  gap_s?: number | null;
  points?: number | null;
  bonus_s?: number | null;
  penalty_s?: number | null;
  uci_points?: number | null;
}

export interface CyclingTeamResultRow {
  rank: number;
  team: string;
  nationality?: string | null;
  time_s?: number | null;
  gap_s?: number | null;
}

export interface CyclingStageResults {
  stage?: CyclingResultRow[];
  gc?: CyclingResultRow[];
  points?: CyclingResultRow[];
  mountain?: CyclingResultRow[];
  youth?: CyclingResultRow[];
  teams?: CyclingTeamResultRow[];
}

export interface CyclingStageClimb {
  name: string;
  km?: number | null;
  category?: string | null;
  altitude_m?: number | null;
  length_km?: number | null;
  gradient_pct?: number | null;
}

export interface CyclingStageCobble {
  name: string;
  km?: number | null;
  length_km?: number | null;
  difficulty?: string | number | null;
}

export interface CyclingStageRoute {
  distance_km?: number | null;
  elevation_m?: number | null;
  profile?: string | null;
  climbs?: CyclingStageClimb[];
  cobbles?: CyclingStageCobble[];
  source?: string | null;
}

export interface CyclingFrenchHighlight {
  rider: CyclingRiderRef;
  stage_rank?: number | null;
  gc_rank?: number | null;
  gc_gap_s?: number | null;
}

export interface CyclingStage {
  number?: number | null;
  date?: string;
  name?: string;
  type?: CyclingStageType | string;
  start?: string | null;
  finish?: string | null;
  results?: CyclingStageResults;
  route?: CyclingStageRoute | null;
  french_highlights?: CyclingFrenchHighlight[];
  ai_summary?: string | null;
  summary_source?: string | null;
}

export interface CyclingFinalClassifications {
  gc?: CyclingResultRow[];
  points?: CyclingResultRow[];
  mountain?: CyclingResultRow[];
  youth?: CyclingResultRow[];
  teams?: CyclingTeamResultRow[];
}

export interface CyclingRaceDetail extends CyclingRaceSummary {
  season?: number;
  updated_at?: string;
  _complete?: boolean;
  riders?: Record<string, CyclingRiderRef>;
  stages?: CyclingStage[];
  final?: CyclingFinalClassifications | null;
}

export interface CyclingRankingRow {
  rank: number;
  rider: string;
  name: string;
  birth_date?: string | null;
  nationality?: string | null;
  team?: string | null;
  points: number;
  rider_id: string;
  uci_id?: number | null;
  previous_rank?: number | null;
  team_code?: string | null;
}

export interface CyclingRankingPayload {
  name?: string;
  date?: string;
  source?: string;
  season?: number;
  rows?: CyclingRankingRow[];
}

export interface CyclingRiderStats {
  wins?: number;
  podiums?: number;
  top10?: number;
  race_days?: number;
  races?: number;
  gc_wins?: number;
  dnf?: number;
}

export interface CyclingRiderResult {
  date?: string;
  race_id: string;
  stage_number?: number | null;
  label?: string;
  classification?: CyclingClassificationKey | string;
  rank: number;
  uci_points?: number;
}

export interface CyclingRiderSeasonProfile {
  name: string;
  nationality?: string | null;
  flag?: string | null;
  team?: string | null;
  birth_date?: string | null;
  age?: number | null;
  is_french?: boolean;
  uci_rank?: number | null;
  uci_points?: number | null;
  stats?: CyclingRiderStats;
  results?: CyclingRiderResult[];
  best?: CyclingRiderResult[];
}

export interface CyclingRidersRaceMeta {
  name: string;
  uci_class?: string;
  category?: CyclingCategory | string;
}

export interface CyclingRidersPayload {
  season?: number;
  generated_at?: string;
  ranking?: {
    name?: string;
    date?: string;
    source?: string;
  };
  races?: Record<string, CyclingRidersRaceMeta>;
  riders?: Record<string, CyclingRiderSeasonProfile>;
}

export interface CyclingCareerSeasonSummary {
  team?: string | null;
  stats?: CyclingRiderStats;
  uci_rank?: number | null;
  uci_points?: number | null;
  results?: CyclingRiderResult[];
}

export interface CyclingCareerEntry {
  name: string;
  nationality?: string | null;
  flag?: string | null;
  birth_date?: string | null;
  seasons?: Record<string, CyclingCareerSeasonSummary>;
}

export interface UnifiedRiderSeasonRow {
  season: number;
  source: CyclingSeasonSource;
  team?: string | null;
  uci_rank?: number | null;
  uci_points?: number | null;
  stats: CyclingRiderStats;
  results: CyclingRiderResult[];
}

export interface UnifiedRiderProfile {
  id: string;
  name: string;
  nationality?: string | null;
  flag?: string | null;
  isFrench: boolean;
  team?: string | null;
  birthDate?: string | null;
  age?: number | null;
  uciRank?: number | null;
  uciPoints?: number | null;
  currentSeason: number;
  currentStats: CyclingRiderStats;
  currentResults: CyclingRiderResult[];
  bestResults: CyclingRiderResult[];
  raceCatalog: Record<string, CyclingRidersRaceMeta>;
  careerSeasons: UnifiedRiderSeasonRow[];
}
