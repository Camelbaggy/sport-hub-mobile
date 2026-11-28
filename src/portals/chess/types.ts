/**
 * Shared TypeScript contracts for the Chess portal (`src/portals/chess/`).
 * Strictly aligned with real JSON schemas in `Camelbaggy/Echecs` and Lichess Broadcasts API.
 */

export type ChessCategory = 'fide' | 'super' | 'europe' | 'france';
export type ChessTournamentFormat = 'match' | 'round_robin' | 'swiss' | 'knockout';
export type ChessTournamentStatus = 'en_cours' | 'termine' | 'a_venir';
export type ChessRoundStatus = 'a_venir' | 'en_cours' | 'terminee';
export type ChessGameResult = '1-0' | '0-1' | '1/2-1/2' | '*';
export type ChessMoveQuality = 'imprecision' | 'erreur' | 'gaffe';

export interface ChessCategoryMeta {
  id: ChessCategory;
  label: string;
  shortLabel: string;
  color: string;
  bgColor: string;
  borderColor: string;
}

export interface ChessLeader {
  nom: string;
  titre: string;
  drapeau: string;
  score: number | null;
}

export interface ChessPlayerInGame {
  nom: string;
  fide_id: string;
  fed: string;
  drapeau: string;
  francais: boolean;
  titre: string;
  elo: number | null;
}

export interface ChessFrenchRecentGame {
  partie_id: string;
  ronde_id: string;
  ronde: string;
  date: string;
  blancs: ChessPlayerInGame;
  noirs: ChessPlayerInGame;
  resultat: ChessGameResult;
  nb_coups: number;
  eco: string;
  ouverture: string;
  resume?: string;
  resume_source?: 'deterministe' | string;
  precision?: {
    blancs: number;
    noirs: number;
  };
}

export interface ChessTournamentIndexItem {
  id: string;
  nom: string;
  categorie: ChessCategory;
  format: ChessTournamentFormat;
  tier: number;
  statut: ChessTournamentStatus;
  debut: string;
  fin: string;
  lieu: string;
  cadence: string;
  nb_joueurs: number;
  nb_francais: number;
  nb_rondes: number;
  rondes_finies: number;
  ronde_courante: string;
  leader: ChessLeader | null;
  francais_recents: ChessFrenchRecentGame[];
  fichier: string;
  maj: string;
}

export interface ChessTournoisIndexPayload {
  maj: string;
  tournois: ChessTournamentIndexItem[];
}

export interface ChessTiebreak {
  extendedCode: string;
  description: string;
  points: number;
}

export interface ChessStandingEntry {
  rang: number;
  nom: string;
  fide_id: string;
  fed: string;
  drapeau: string;
  pays: string;
  francais: boolean;
  titre: string;
  elo: number | null;
  score: number | null;
  jouees: number;
  perf: number | null;
  diff_elo: number | null;
  departages?: ChessTiebreak[];
}

export interface ChessMove {
  s: string;
  u?: string;
  e?: number;
  m?: number;
  c?: number;
  k?: ChessMoveQuality;
}

export interface ChessSideAnalysis {
  precision: number;
  acpl: number;
  imprecisions: number;
  erreurs: number;
  gaffes: number;
}

export interface ChessTurningPoint {
  demi_coup: number;
  coup: number;
  camp: 'blancs' | 'noirs';
  san: string;
  type: ChessMoveQuality | 'bascule';
  avant_wp: number;
  apres_wp: number;
  delta_wp: number;
  eval: string;
}

export interface ChessLongestThink {
  sec: number;
  coup: number;
  san: string;
}

export interface ChessTimeAnalysis {
  par_coup: (number | null)[];
  plus_long: {
    blancs: ChessLongestThink | null;
    noirs: ChessLongestThink | null;
  };
  zeitnot: {
    blancs: boolean;
    noirs: boolean;
  };
  increment: number;
}

export interface ChessGameAnalysis {
  courbe?: (number | null)[];
  blancs?: ChessSideAnalysis;
  noirs?: ChessSideAnalysis;
  tournants?: ChessTurningPoint[];
  temps?: ChessTimeAnalysis;
}

export interface ChessGame {
  id: string;
  ronde_id: string;
  ronde: string;
  echiquier: number;
  date: string;
  cadence: string;
  blancs: ChessPlayerInGame;
  noirs: ChessPlayerInGame;
  resultat: ChessGameResult;
  statut: 'en_cours' | 'terminee';
  terminaison: string;
  est_francais: boolean;
  eco: string;
  ouverture: string;
  nb_coups: number;
  coups: ChessMove[];
  url_lichess: string;
  eval_source?: 'lichess' | 'stockfish';
  analyse?: ChessGameAnalysis;
  resume?: string;
  resume_source?: 'deterministe' | string;
  direct?: boolean;
}

export interface ChessRound {
  id: string;
  nom: string;
  debut: string;
  statut: ChessRoundStatus;
  parties: ChessGame[];
}

export interface ChessTournamentDetail {
  id: string;
  nom: string;
  slug: string;
  categorie: ChessCategory;
  format: ChessTournamentFormat;
  tier: number;
  statut: ChessTournamentStatus;
  debut: string;
  fin: string;
  lieu: string;
  cadence: string;
  cadence_fide: string;
  site?: string;
  source?: string;
  url_lichess: string;
  nb_francais: number;
  nb_joueurs?: number;
  classement: ChessStandingEntry[];
  rondes: ChessRound[];
  maj: string;
  isArchiveOnly?: boolean;
  isLiveMerged?: boolean;
}

export interface ChessPodiumEntry {
  rang: number;
  nom: string;
  fide_id: string;
  fed: string;
  drapeau: string;
  titre: string;
  score: number | null;
  jouees: number;
}

export interface ChessHistoriqueIndexItem {
  id: string;
  nom: string;
  categorie: ChessCategory;
  format: ChessTournamentFormat;
  tier: number;
  annee: number;
  statut: ChessTournamentStatus;
  debut: string;
  fin: string;
  lieu: string;
  cadence: string;
  nb_joueurs: number;
  nb_francais: number;
  vainqueur?: ChessPodiumEntry;
  podium?: ChessPodiumEntry[];
  a_parties: boolean;
  fichier: string;
}

export interface ChessHistoriqueIndexPayload {
  maj: string;
  nb_tournois: number;
  annees: number[];
  tournois: ChessHistoriqueIndexItem[];
}

export interface ChessHistoriqueTournamentDetail {
  id: string;
  nom: string;
  slug: string;
  categorie: ChessCategory;
  format: ChessTournamentFormat;
  tier: number;
  annee: number;
  statut: ChessTournamentStatus;
  debut: string;
  fin: string;
  lieu: string;
  cadence: string;
  cadence_fide: string;
  url_lichess: string;
  nb_joueurs: number;
  nb_francais: number;
  vainqueur?: ChessPodiumEntry;
  podium?: ChessPodiumEntry[];
  classement: ChessStandingEntry[];
  maj: string;
}

export interface ChessMergedTournamentItem {
  id: string;
  nom: string;
  categorie: ChessCategory;
  format: ChessTournamentFormat;
  tier: number;
  annee: number;
  statut: ChessTournamentStatus;
  debut: string;
  fin: string;
  lieu: string;
  cadence: string;
  nb_joueurs: number;
  nb_francais: number;
  nb_rondes?: number;
  rondes_finies?: number;
  ronde_courante?: string;
  leader?: ChessLeader | null;
  vainqueur?: ChessPodiumEntry;
  podium?: ChessPodiumEntry[];
  francais_recents?: ChessFrenchRecentGame[];
  a_parties: boolean;
  source: 'recent' | 'archive';
}

export type FideRankingGroup = 'monde' | 'france' | 'femmes' | 'juniors';
export type FideTimeControl = 'standard' | 'rapid' | 'blitz';

export interface FidePlayerEntry {
  rang: number;
  id: string;
  nom: string;
  fed: string;
  drapeau: string;
  francais: boolean;
  titre: string;
  elo: number;
  naissance: number;
  sexe: '' | 'F';
  parties: number;
}

export interface FideClassementPayload {
  periode: string;
  source: string;
  maj: string;
  monde: {
    standard: FidePlayerEntry[];
    rapid: FidePlayerEntry[];
    blitz: FidePlayerEntry[];
  };
  france: {
    standard: FidePlayerEntry[];
    rapid: FidePlayerEntry[];
    blitz: FidePlayerEntry[];
  };
  femmes: {
    standard: FidePlayerEntry[];
    rapid: FidePlayerEntry[];
    blitz: FidePlayerEntry[];
  };
  juniors: {
    standard: FidePlayerEntry[];
  };
  stats?: {
    joueurs_interroges: number;
  };
}

export interface ChessPlayerIndexItem {
  id: string;
  nom: string;
  fed: string;
  drapeau: string;
  francais: boolean;
  titre: string;
  elo: number | null;
  rang_monde: number | null;
  rang_france: number | null;
  nb_majeurs: number;
  victoires: number;
  podiums?: number;
}

export interface ChessJoueursIndexPayload {
  maj: string;
  joueurs: ChessPlayerIndexItem[];
}

export interface ChessPlayerTournamentResult {
  id: string;
  nom: string;
  categorie?: ChessCategory;
  annee?: number;
  debut: string;
  rang: number;
  nb_joueurs?: number;
  score: number | null;
  jouees: number;
  perf: number | null;
  a_parties?: boolean;
}

export interface ChessPlayerGameEntry {
  tournoi_id: string;
  tournoi: string;
  ronde_id: string;
  ronde: string;
  partie_id: string;
  date: string;
  couleur: 'blancs' | 'noirs';
  adversaire: string;
  adversaire_elo: number | null;
  adversaire_drapeau: string;
  resultat: ChessGameResult;
  issue: 'v' | 'n' | 'd';
  precision: number | null;
  eco: string;
}

export interface ChessPlayerDetail {
  id: string;
  nom: string;
  fed: string;
  drapeau: string;
  pays: string;
  francais: boolean;
  titre: string;
  annee_naissance?: number;
  elo: {
    standard?: number;
    rapid?: number;
    blitz?: number;
    tournoi?: number;
  };
  rangs: {
    monde_standard?: number;
    monde_rapid?: number;
    monde_blitz?: number;
    france_standard?: number;
    france_rapid?: number;
    france_blitz?: number;
    femmes_standard?: number;
    femmes_rapid?: number;
    femmes_blitz?: number;
  };
  bilan: {
    parties: number;
    v: number;
    n: number;
    d: number;
    blancs: { v: number; n: number; d: number };
    noirs: { v: number; n: number; d: number };
    precision_moy?: number;
  };
  carriere?: {
    tournois: number;
    victoires: number;
    podiums: number;
    top10: number;
    meilleur_rang: number | null;
    perf_moy: number | null;
  };
  tournois: ChessPlayerTournamentResult[];
  resultats_majeurs?: ChessPlayerTournamentResult[];
  parties: ChessPlayerGameEntry[];
  wikidata?: {
    qid: string;
    naissance: string;
    lieu_naissance: string;
    photo_commons: string;
    titre_wikipedia: string;
    maj: string;
  };
  wikipedia?: {
    titre: string;
    extrait: string;
    url: string;
    licence: string;
    maj: string;
  };
  palmares?: Array<{
    titre: string;
    annee: number | null;
  }>;
  palmares_maj?: string;
  maj: string;
}

// Lichess public Broadcasts API types
export interface LichessBroadcastRound {
  id: string;
  name: string;
  slug?: string;
  ongoing?: boolean;
  finished?: boolean;
  startsAt?: number;
  url?: string;
}

export interface LichessBroadcastTour {
  id: string;
  name: string;
  slug?: string;
  tier?: number;
  dates?: number[];
  info?: {
    location?: string;
    tc?: string;
    fideTc?: string;
    format?: string;
    website?: string;
  };
  url?: string;
}

export interface LichessBroadcastItem {
  tour: LichessBroadcastTour;
  round?: LichessBroadcastRound;
}

export interface LichessBroadcastTopPayload {
  active?: LichessBroadcastItem[];
  upcoming?: LichessBroadcastItem[];
  past?: {
    currentPageResults?: LichessBroadcastItem[];
    nextPage?: number | null;
  };
}

export interface LichessBroadcastDetailPayload {
  tour: LichessBroadcastTour;
  rounds: LichessBroadcastRound[];
}

// Board & PGN viewer types
export type PieceCode =
  | 'P'
  | 'N'
  | 'B'
  | 'R'
  | 'Q'
  | 'K'
  | 'p'
  | 'n'
  | 'b'
  | 'r'
  | 'q'
  | 'k';

export type BoardGrid = (PieceCode | null)[][]; // [rank 0..7 (8 down to 1)][file 0..7 (a..h)]

export interface BoardSquare {
  row: number; // 0 = rank 8, 7 = rank 1
  col: number; // 0 = file a, 7 = file h
}

export interface BoardSnapshot {
  grid: BoardGrid;
  lastMove: { from: BoardSquare; to: BoardSquare } | null;
  ply: number; // 0 = initial position, 1..N = after move N
  move?: ChessMove;
}

export interface ParsedPgnGame {
  headers: Record<string, string>;
  coups: ChessMove[];
  resultat: ChessGameResult;
  nb_coups: number;
  fen?: string;
}
