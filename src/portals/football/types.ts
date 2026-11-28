export type EuropeCompKey = 'ucl' | 'uel' | 'uecl';

export type FootballSourceKind = 'europe' | 'league' | 'international';

export type MatchPhase =
  | 'FIRST_HALF'
  | 'SECOND_HALF'
  | 'EXTRA_TIME_FIRST_HALF'
  | 'EXTRA_TIME_SECOND_HALF'
  | string;

export interface MatchTeam {
  id: string;
  espn_id?: string;
  fifa_id?: string;
  name: string;
  official_name: string;
  short: string;
  country: string;
  country_name: string;
  flag: string;
  is_french: boolean;
  logo: string;
  score: number | null;
  formation?: string;
  shirt_color?: string;
  kit_image?: string;
}

export interface MatchGoal {
  minute: string;
  base_minute: number;
  phase: MatchPhase;
  team: 'home' | 'away';
  scorer: string;
  scorer_id: string;
  assist: string | null;
  assist_id: string;
  kind: '' | 'pen' | 'csc' | string;
  score_after: string;
}

export interface MatchEvent {
  minute: number;
  minute_label: string;
  type: 'goal' | 'yellow_card' | 'red_card' | 'sub' | 'var' | string;
  team: 'home' | 'away';
  player: string;
  player_id?: string;
  other_id?: string;
  detail: string;
}

export interface MatchMomentumPoint {
  minute: number;
  label: string;
  phase: string;
  home: number;
  away: number;
  value: number;
}

export interface MatchStat {
  key: string;
  label: string;
  home: number;
  away: number;
}

export interface MatchStatsBlock {
  all: MatchStat[];
  '1st': MatchStat[];
  '2nd': MatchStat[];
}

export interface LineupStarter {
  id: string;
  number: string;
  name: string;
  pos: string;
  captain: boolean;
  potm: boolean;
  x: number;
  y: number;
  rating: number | null;
  subbed_out: string | null;
}

export interface LineupSub {
  id: string;
  number: string;
  name: string;
  minute: string;
  potm: boolean;
  rating: number | null;
}

export interface MatchLineups {
  home_formation: string;
  away_formation: string;
  home_coach: string;
  away_coach: string;
  home: LineupStarter[];
  away: LineupStarter[];
  home_subs: LineupSub[];
  away_subs: LineupSub[];
}

export interface MatchPlayerFactor {
  label: string;
  value: number;
}

export interface MatchPlayerDetail {
  id: string;
  name: string;
  short: string;
  number: string;
  team: 'home' | 'away';
  pos: string;
  pos_fr: string;
  poste_opta?: string;
  nationality: string;
  flag: string;
  age: number;
  photo: string;
  captain: boolean;
  potm: boolean;
  starter: boolean;
  subbed_in: string | null;
  subbed_in_minute: number | null;
  subbed_out: string | null;
  subbed_out_minute: number | null;
  minutes: number;
  rating: number | null;
  factors: MatchPlayerFactor[];
  stats: Record<string, number>;
}

export interface FootballMatch {
  match_id: string;
  espn_id?: string;
  fifa_id?: string;
  ligue?: string;
  date: string;
  date_utc?: string;
  kickoff: string;
  status: string;
  finished: boolean;
  is_french_match: boolean;
  venue: string;
  attendance: number | null;
  matchday: string;
  matchday_short?: string;
  journee?: number | null;
  stage?: string;
  leg?: string;
  phase?: string;
  groupe?: string | null;
  tour_court?: string;
  round?: { name: string; type: string };
  penalties: string;
  player_of_match: string;
  source?: string;
  actions_opta?: number;
  xg_espn_id?: string;
  xg_espn_ligue?: string;
  xg_source?: string;
  xg_statut?: string;
  xg_essai?: string;
  home_team: MatchTeam;
  away_team: MatchTeam;
  goals: MatchGoal[];
  events: MatchEvent[];
  momentum: MatchMomentumPoint[];
  stats: MatchStatsBlock;
  lineups: MatchLineups;
  players: Record<string, MatchPlayerDetail>;
}

export interface StandingRow {
  rank: number;
  team_id: string;
  team: string;
  short_name: string;
  country: string;
  country_name?: string;
  flag: string;
  logo?: string;
  is_french: boolean;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: string;
  points: number;
  ex_aequo?: boolean;
  trend?: string;
  zone?: string;
  zone_libelle?: string;
  qualifie?: boolean;
}

export interface FrenchClubFocus {
  match_id: string;
  club_id: string;
  club_name: string;
  club_rank: number | null;
  club_zone: string | null;
  home_team: MatchTeam;
  away_team: MatchTeam;
  status: string;
  goals: MatchGoal[];
  ai_summary: string;
  ai_verified: boolean;
  summary_source: string;
}

export interface CompetitionBlock {
  id: string;
  name: string;
  short_name: string;
  stage_type: string;
  type?: string;
  pays?: string;
  famille?: 'selections' | 'clubs' | string;
  edition?: number;
  edition_libelle?: string;
  matchday_label?: string;
  matches: FootballMatch[];
  standings?: StandingRow[];
  standings_at?: string;
  standings_source?: string;
  french_clubs_focus?: FrenchClubFocus[];
  incomplet?: boolean;
}

// --- Coupes d'Europe ---

export interface SoireeFrenchMatchSummary {
  comp: EuropeCompKey;
  match_id: string;
  home: string;
  away: string;
  home_fr: boolean;
  away_fr: boolean;
  score: string;
  statut: string;
}

export interface SoireeIndexEntry {
  date: string;
  statut: string;
  matchs: number;
  termines: number;
  competitions: Partial<
    Record<
      EuropeCompKey,
      {
        matchs: number;
        stage: string;
        tour: string;
      }
    >
  >;
  francais: SoireeFrenchMatchSummary[];
  resumes?: {
    gemini: number;
    deterministe: number;
    a_rattraper: number;
  };
  reconstituee?: boolean;
  maj: string;
  fichier: string;
}

export interface SoireeFile {
  last_updated: string;
  source: string;
  target_dates: string[];
  amorcee?: boolean;
  reconstituee?: boolean;
  reconstituee_le?: string;
  notification?: {
    match_night: boolean;
    incomplet: boolean;
    matchs: number;
    termines: number;
    title: string;
    summary: string;
  };
  competitions: Record<EuropeCompKey, CompetitionBlock>;
}

export interface EuropeClubColors {
  principale: string;
  secondaire: string | null;
  maillot?: string;
  nb_matchs?: number;
  source?: string;
}

export interface EuropeClubIndexItem {
  id: string;
  nom: string;
  nom_officiel: string;
  nom_court: string;
  pays: string;
  code_pays: string;
  drapeau: string;
  francais: boolean;
  logos: { '70': string; '240': string; '700'?: string };
  competitions: EuropeCompKey[];
  qid?: string;
  fichier: string;
  couleurs?: EuropeClubColors;
}

export interface EuropeClubsIndex {
  saison: number;
  maj: string;
  clubs: EuropeClubIndexItem[];
}

export interface UpcomingMatchItem {
  id: string;
  debut: string;
  date: string;
  stage?: string;
  tour?: string;
  tour_court?: string;
  phase?: string;
  journee?: number | null;
  home_team: MatchTeam | null;
  away_team: MatchTeam | null;
  a_determiner?: string[];
  statut: string;
  stade?: string;
  ville?: string;
}

export interface EuropeProgrammeFile {
  source: string;
  maj: string;
  competitions: Partial<Record<EuropeCompKey, UpcomingMatchItem[]>>;
}

// --- Championnats ---

export interface LeagueDayState {
  statut: string;
  matchs: number;
  termines: number;
}

export interface DayStateEntry {
  statut: string;
  ligues: Record<string, LeagueDayState>;
  maj?: string;
}

export type EtatChampionnatsPayload = Record<string, DayStateEntry>;

export type LeagueSeasonsMap = Record<string, string>;

export interface LeagueDayIndexEntry {
  date: string;
  journees: number[];
  matchs: number;
  termines: number;
  incomplet: boolean;
  par_journee?: Record<string, number>;
  sans_journee?: number;
  maj: string;
  fichier: string;
  reconstituee?: boolean;
}

export interface LeagueDayFile {
  last_updated: string;
  target_dates: string[];
  source: string;
  saison: string;
  competitions: Record<string, CompetitionBlock>;
}

export interface LeagueProgrammeFile {
  ligue: string;
  source: string;
  matchs: UpcomingMatchItem[];
}

// --- Internationales ---

export interface InternationalEdition {
  edition: number;
  libelle: string;
  jours: number;
  matchs: number;
  termines: number;
  a_venir: number;
  maj?: string;
}

export interface InternationalCompetition {
  nom: string;
  court: string;
  famille: 'selections' | 'clubs' | string;
  majeure: boolean;
  editions: InternationalEdition[];
}

export interface InternationalesIndexPayload {
  maj?: string;
  competitions: Record<string, InternationalCompetition>;
}

export interface InternationalEditionIndexEntry {
  date: string;
  matchs: number;
  termines: number;
  incomplet: boolean;
  par_tour?: Record<string, number>;
  phases: string[];
  tours: string[];
  groupes: string[];
  francais?: Array<{
    match_id: string;
    home: string;
    away: string;
    score: string;
  }>;
  maj: string;
  fichier: string;
  reconstituee?: boolean;
}

export interface InternationalGroupStanding {
  id: string;
  nom: string;
  phase: string;
  lignes: StandingRow[];
}

export interface InternationalClassementsFile {
  source: string;
  maj: string;
  groupes: InternationalGroupStanding[];
}

export interface InternationalProgrammeFile {
  source: string;
  maj: string;
  matchs: UpcomingMatchItem[];
}

export interface InternationalDayFile {
  format?: string;
  last_updated: string;
  target_dates: string[];
  edition: number;
  edition_libelle: string;
  source: string;
  competitions: Record<string, CompetitionBlock>;
}

// --- Fiches Clubs, Sélections & Joueurs ---

export interface ClubRankingEntry {
  comp: string;
  rang: number;
  points: number;
  joues: number;
  v: number;
  n: number;
  d: number;
  bp: number;
  bc: number;
  diff: number;
  rang_precedent?: number;
  tendance?: string;
  zone_libelle?: string;
  source?: string;
}

export interface ClubSeasonMatch {
  match_id: string;
  date: string;
  heure_utc?: string;
  comp: string;
  stage?: string;
  tour?: string;
  tour_type?: string;
  journee?: string | number | null;
  manche?: string;
  domicile: boolean;
  adversaire: {
    id: string;
    nom: string;
    logo?: string;
    pays?: string;
    drapeau?: string;
  };
  statut: string;
  statut_uefa?: string;
  stade?: string;
  pour?: number | null;
  contre?: number | null;
  resultat?: 'V' | 'N' | 'D' | string;
  soiree?: string;
}

export interface ClubSquadPlayer {
  id: string;
  nom: string;
  nom_court?: string;
  poste: string;
  poste_fr?: string;
  numero?: string;
  age?: number;
  naissance?: string;
  pays?: string;
  nationalite?: string;
  drapeau?: string;
  photo?: string;
  taille?: number;
  joue?: boolean;
  stats?: Record<string, Record<string, number>>;
}

export interface ClubStadium {
  id?: string;
  nom: string;
  ville?: string;
  source?: string;
  capacite?: number;
  ouverture?: string;
}

export interface ClubWikiInfo {
  titre: string;
  url: string;
  extrait: string;
  licence?: string;
}

export interface ClubWikidataInfo {
  qid?: string;
  fondation_annee?: number;
  site?: string;
  ville_siege?: string;
  surnom?: string;
}

export interface ClubDetail {
  id: string;
  espn_id?: string;
  uefa_id?: string;
  nom: string;
  nom_officiel: string;
  nom_court: string;
  pays: string;
  code_pays: string;
  drapeau: string;
  francais: boolean;
  ligue?: string;
  logos?: { '70'?: string; '240'?: string; '700'?: string };
  competitions: string[];
  saison_uefa?: number;
  saison_label?: string;
  maj?: string;
  couleurs?: EuropeClubColors;
  rang?: ClubRankingEntry[];
  saison?: {
    forme: string[];
    prochain?: string | null;
    matchs: ClubSeasonMatch[];
  };
  matchs?: ClubSeasonMatch[];
  forme?: string[];
  effectif?: ClubSquadPlayer[];
  stade?: ClubStadium;
  stats?: Record<
    string,
    {
      matchs: number;
      cumul?: Record<string, number>;
      par_match?: Record<string, number>;
      vnd?: { v: number; n: number; d: number };
    }
  >;
  wikidata?: ClubWikidataInfo;
  wikipedia?: ClubWikiInfo;
}

export interface SelectionDetail {
  id: string;
  code: string;
  type: 'selection';
  nom: string;
  nom_court: string;
  drapeau: string;
  competitions: string[];
  matchs: ClubSeasonMatch[];
  forme: string[];
  bilan?: {
    matchs: number;
    vnd: { v: number; n: number; d: number };
    tab?: { v?: number; d?: number };
    buts?: { pour: number; contre: number };
  };
  stats?: Record<
    string,
    {
      comp: string;
      edition: number;
      libelle: string;
      matchs: number;
      vnd?: { v: number; n: number; d: number };
      cumul?: Record<string, number>;
    }
  >;
  prochain?: string | null;
  couleurs?: EuropeClubColors;
  effectif?: ClubSquadPlayer[];
  wikidata?: ClubWikidataInfo;
  wikipedia?: ClubWikiInfo;
  maj?: string;
}

export interface InternationalPlayerIndexItem {
  id: string;
  nom: string;
  equipes: Array<{ id: string; nom: string; type: string }>;
  poste: string;
  drapeau: string;
  photo?: string;
  matchs: number;
  fichier: string;
}

export interface InternationalPlayersIndex {
  maj: string;
  alias?: Record<string, string>;
  joueurs: InternationalPlayerIndexItem[];
}

export interface InternationalPlayerDetail {
  id: string;
  ids?: Array<{ id: string; source: string }>;
  nom: string;
  nom_court?: string;
  poste: string;
  poste_fr?: string;
  numero?: string;
  nationalite?: string;
  drapeau?: string;
  photo?: string;
  naissance?: string;
  equipes?: Array<{ id: string; nom: string; type: string }>;
  cumuls?: Record<string, Record<string, number>>;
  total?: Record<string, number>;
}

// --- Couleurs (portage 1:1 de couleurs.py) ---

export type TeamColorSource = 'maillot' | 'club' | 'secondaire' | 'neutre';

export interface TeamColorInput {
  maillot?: string | null;
  principale?: string | null;
  secondaire?: string | null;
}

export interface StyledTeamColor {
  fond: string;
  texte: '#ffffff' | '#000000';
  bord: string | null;
  encre: string;
  source: TeamColorSource;
}

export interface ResolvedMatchColors {
  dom: StyledTeamColor;
  ext: StyledTeamColor;
  conflit: boolean;
}

// --- Contexte de résolution de match ---

export interface MatchLookupParams {
  matchId: string;
  source?: FootballSourceKind;
  date?: string;
  comp?: string;
  league?: string;
  season?: string;
  edition?: string | number;
}

export interface ResolvedMatchContext {
  match: FootballMatch;
  source: FootballSourceKind;
  competitionName: string;
  competitionCode: string;
  date: string;
  frenchFocus?: FrenchClubFocus | null;
}
