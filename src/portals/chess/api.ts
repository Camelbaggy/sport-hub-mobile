import { fetchJson, normalizeText } from '../http';
import { buildWinCurveFromMoves, parsePgnMulti } from './pgn';
import type {
  ChessCategory,
  ChessCategoryMeta,
  ChessGame,
  ChessHistoriqueIndexPayload,
  ChessHistoriqueTournamentDetail,
  ChessJoueursIndexPayload,
  ChessMergedTournamentItem,
  ChessPlayerDetail,
  ChessPlayerInGame,
  ChessRound,
  ChessRoundStatus,
  ChessStandingEntry,
  ChessTournamentDetail,
  ChessTournamentFormat,
  ChessTournamentStatus,
  ChessTournoisIndexPayload,
  FideClassementPayload,
  LichessBroadcastDetailPayload,
  LichessBroadcastItem,
  LichessBroadcastTopPayload,
  ParsedPgnGame,
} from './types';

export const CHESS_BASE_URL = 'https://camelbaggy.github.io/Echecs';
export const LICHESS_API_BASE = 'https://lichess.org/api';

export const CHESS_ENDPOINTS = {
  tournoisIndex: `${CHESS_BASE_URL}/tournois/index.json`,
  historiqueIndex: `${CHESS_BASE_URL}/historique/index.json`,
  fideClassement: `${CHESS_BASE_URL}/fide/classement.json`,
  joueursIndex: `${CHESS_BASE_URL}/joueurs/index.json`,
  tournoiDetail: (id: string): string =>
    `${CHESS_BASE_URL}/tournois/${encodeURIComponent(id)}.json`,
  historiqueDetail: (id: string): string =>
    `${CHESS_BASE_URL}/historique/t/${encodeURIComponent(id)}.json`,
  joueurDetail: (fideId: string): string =>
    `${CHESS_BASE_URL}/joueurs/${encodeURIComponent(fideId)}.json`,
  lichessBroadcastTop: `${LICHESS_API_BASE}/broadcast/top?page=1`,
  lichessBroadcastDetail: (tourId: string): string =>
    `${LICHESS_API_BASE}/broadcast/${encodeURIComponent(tourId)}`,
  lichessRoundPgn: (roundId: string): string =>
    `${LICHESS_API_BASE}/broadcast/round/${encodeURIComponent(roundId)}.pgn`,
} as const;

export const CHESS_CATEGORIES: readonly ChessCategoryMeta[] = [
  {
    id: 'fide',
    label: 'Cycles FIDE',
    shortLabel: 'FIDE',
    color: '#F472B6',
    bgColor: 'rgba(244, 114, 182, 0.16)',
    borderColor: 'rgba(244, 114, 182, 0.35)',
  },
  {
    id: 'super',
    label: 'Super-tournois',
    shortLabel: 'Super',
    color: '#38BDF8',
    bgColor: 'rgba(56, 189, 248, 0.16)',
    borderColor: 'rgba(56, 189, 248, 0.35)',
  },
  {
    id: 'europe',
    label: 'Europe',
    shortLabel: 'Europe',
    color: '#34D399',
    bgColor: 'rgba(52, 211, 153, 0.16)',
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  {
    id: 'france',
    label: 'France',
    shortLabel: 'France',
    color: '#60A5FA',
    bgColor: 'rgba(96, 165, 250, 0.16)',
    borderColor: 'rgba(96, 165, 250, 0.35)',
  },
] as const;

const DEFAULT_CATEGORY_META: ChessCategoryMeta = CHESS_CATEGORIES[1];

const UK_SUBDIVISION_FLAGS: Record<string, string> = {
  'gb-eng': '\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}',
  eng: '\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}',
  'gb-sct': '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}',
  sco: '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}',
  'gb-wls': '\u{1F3F4}\u{E0067}\u{E0062}\u{E0077}\u{E006C}\u{E0073}\u{E007F}',
  wls: '\u{1F3F4}\u{E0067}\u{E0062}\u{E0077}\u{E006C}\u{E0073}\u{E007F}',
};

const FIDE_TO_ISO2: Record<string, string> = {
  FRA: 'FR',
  NOR: 'NO',
  GER: 'DE',
  NED: 'NL',
  SUI: 'CH',
  IND: 'IN',
  USA: 'US',
  CHN: 'CN',
  UZB: 'UZ',
  ARM: 'AM',
  AZE: 'AZ',
  POL: 'PL',
  ESP: 'ES',
  ITA: 'IT',
  HUN: 'HU',
  CZE: 'CZ',
  BUL: 'BG',
  ROU: 'RO',
  SWE: 'SE',
  DEN: 'DK',
  GRE: 'GR',
  CRO: 'HR',
  SRB: 'RS',
  UKR: 'UA',
  ISR: 'IL',
  IRI: 'IR',
  TUR: 'TR',
  CAN: 'CA',
  BRA: 'BR',
  ARG: 'AR',
  PER: 'PE',
  CUB: 'CU',
  VIE: 'VN',
  AUS: 'AU',
  GEO: 'GE',
  KAZ: 'KZ',
  LTU: 'LT',
  LAT: 'LV',
  EST: 'EE',
  SLO: 'SI',
  SVK: 'SK',
  AUT: 'AT',
  BEL: 'BE',
  POR: 'PT',
  IRL: 'IE',
  ISL: 'IS',
  FIN: 'FI',
  EGY: 'EG',
  MAR: 'MA',
  ALG: 'DZ',
  TUN: 'TN',
  RSA: 'ZA',
  MEX: 'MX',
  COL: 'CO',
  CHI: 'CL',
  PHI: 'PH',
  INA: 'ID',
  JPN: 'JP',
  KOR: 'KR',
};

const LIVE_EXCLUDE_REGEX =
  /ladder legends|titled |lichess|online|cadet|junior|youth|u12|o12|bundesliga|ekipno|division de honor|chinese chess league/i;

export function getCategoryMeta(category?: string): ChessCategoryMeta {
  if (!category) {
    return DEFAULT_CATEGORY_META;
  }
  const normalized = category.trim().toLowerCase();
  const found = CHESS_CATEGORIES.find((c) => c.id === normalized);
  return found ?? DEFAULT_CATEGORY_META;
}

export function formatDisplayName(rawName?: string | null): string {
  if (!rawName) {
    return '';
  }
  const trimmed = rawName.trim();
  if (!trimmed) {
    return '';
  }
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx === -1) {
    return trimmed;
  }
  const last = trimmed.slice(0, commaIdx).trim();
  const first = trimmed.slice(commaIdx + 1).trim();
  if (first && last) {
    return `${first} ${last}`;
  }
  return trimmed;
}

export function flagCodeToEmoji(code?: string | null): string {
  if (!code) {
    return '';
  }
  const trimmed = code.trim();
  if (!trimmed) {
    return '';
  }

  const lower = trimmed.toLowerCase();
  if (lower === 'fid') {
    return '';
  }

  const subdivision = UK_SUBDIVISION_FLAGS[lower];
  if (subdivision) {
    return subdivision;
  }

  const upper = trimmed.toUpperCase();
  const iso2 = upper.length === 2 ? upper : FIDE_TO_ISO2[upper];
  if (!iso2 || !/^[A-Z]{2}$/.test(iso2)) {
    return '';
  }

  const first = 0x1f1e6 + (iso2.charCodeAt(0) - 65);
  const second = 0x1f1e6 + (iso2.charCodeAt(1) - 65);
  return String.fromCodePoint(first, second);
}

export function normalizeWikimediaPhotoUrl(url?: string | null, width = 240): string | null {
  if (!url) {
    return null;
  }
  let normalized = url.trim();
  if (!normalized) {
    return null;
  }

  if (normalized.startsWith('//')) {
    normalized = `https:${normalized}`;
  } else if (normalized.startsWith('http://')) {
    normalized = `https://${normalized.slice('http://'.length)}`;
  }

  if (normalized.includes('Special:FilePath') && !/[?&]width=/i.test(normalized)) {
    const separator = normalized.includes('?') ? '&' : '?';
    normalized = `${normalized}${separator}width=${width}`;
  }

  return normalized;
}

export function buildTournamentDeepLink(
  tournamentId: string,
  params?: { roundId?: string; tab?: string; live?: boolean },
): string {
  const base = `/chess/tournament/${encodeURIComponent(tournamentId)}`;
  if (!params) {
    return base;
  }

  const queryParts: string[] = [];
  if (params.roundId) {
    queryParts.push(`roundId=${encodeURIComponent(params.roundId)}`);
  }
  if (params.tab) {
    queryParts.push(`tab=${encodeURIComponent(params.tab)}`);
  }
  if (params.live) {
    queryParts.push('live=1');
  }

  return queryParts.length > 0 ? `${base}?${queryParts.join('&')}` : base;
}

export function buildGameDeepLink(
  gameId: string,
  params?: { tournamentId?: string; roundId?: string },
): string {
  const base = `/chess/game/${encodeURIComponent(gameId)}`;
  if (!params) {
    return base;
  }

  const queryParts: string[] = [];
  if (params.tournamentId) {
    queryParts.push(`tournamentId=${encodeURIComponent(params.tournamentId)}`);
  }
  if (params.roundId) {
    queryParts.push(`roundId=${encodeURIComponent(params.roundId)}`);
  }

  return queryParts.length > 0 ? `${base}?${queryParts.join('&')}` : base;
}

export function buildPlayerDeepLink(fideId: string): string {
  return `/chess/player/${encodeURIComponent(fideId)}`;
}

export function parseGameCompositeId(
  gameId: string,
): { tournamentId: string; roundId: string; board: number } | null {
  if (!gameId) {
    return null;
  }
  const parts = gameId.split('-');
  if (parts.length < 3) {
    return null;
  }

  const boardStr = parts[parts.length - 1];
  if (!/^\d+$/.test(boardStr)) {
    return null;
  }
  const board = Number.parseInt(boardStr, 10);
  if (!Number.isInteger(board) || board <= 0) {
    return null;
  }

  const roundId = parts[parts.length - 2];
  const tournamentId = parts.slice(0, -2).join('-');
  if (!tournamentId || !roundId) {
    return null;
  }

  return { tournamentId, roundId, board };
}

export function estLiveMajeur(item: LichessBroadcastItem): boolean {
  const nom = (item?.tour?.name ?? '').toLowerCase();
  const loc = (item?.tour?.info?.location ?? '').toLowerCase();
  if (loc === 'online' || loc === 'internet') {
    return false;
  }
  if (LIVE_EXCLUDE_REGEX.test(nom)) {
    return false;
  }
  return (item?.tour?.tier ?? 0) >= 4;
}

export function findGameInTournament(
  tournament: ChessTournamentDetail,
  gameId: string,
  roundId?: string,
): { game: ChessGame; round: ChessRound } | null {
  const rounds = Array.isArray(tournament.rondes) ? tournament.rondes : [];

  if (roundId) {
    const targetRound = rounds.find((r) => r.id === roundId);
    if (targetRound) {
      const found = targetRound.parties.find((g) => g.id === gameId);
      if (found) {
        return { game: found, round: targetRound };
      }
    }
  }

  for (const round of rounds) {
    const found = round.parties.find((g) => g.id === gameId);
    if (found) {
      return { game: found, round };
    }
  }

  const composite = parseGameCompositeId(gameId);
  if (composite) {
    const round = rounds.find((r) => r.id === composite.roundId);
    if (round) {
      const byBoard = round.parties.find((g) => g.echiquier === composite.board);
      if (byBoard) {
        return { game: byBoard, round };
      }
    }
  }

  return null;
}

async function fetchText(url: string, timeoutMs = 10000): Promise<string | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/x-chess-pgn, text/plain, */*',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    return await response.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

function extractYear(dateStr?: string, fallbackYear?: number): number {
  if (dateStr) {
    const match = /^(\d{4})/.exec(dateStr.trim());
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > 1900) {
        return parsed;
      }
    }
  }
  if (fallbackYear && Number.isFinite(fallbackYear) && fallbackYear > 1900) {
    return fallbackYear;
  }
  return new Date().getFullYear();
}

export async function fetchTournoisIndex(): Promise<ChessTournoisIndexPayload | null> {
  return fetchJson<ChessTournoisIndexPayload>(CHESS_ENDPOINTS.tournoisIndex);
}

export async function fetchHistoriqueIndex(): Promise<ChessHistoriqueIndexPayload | null> {
  return fetchJson<ChessHistoriqueIndexPayload>(CHESS_ENDPOINTS.historiqueIndex);
}

export async function fetchMergedTournaments(): Promise<{
  tournaments: ChessMergedTournamentItem[];
  years: number[];
  updatedAt: string | null;
}> {
  const [tournoisData, historiqueData] = await Promise.all([
    fetchTournoisIndex(),
    fetchHistoriqueIndex(),
  ]);

  const byId = new Map<string, ChessMergedTournamentItem>();
  const yearSet = new Set<number>();

  const recentList = Array.isArray(tournoisData?.tournois) ? tournoisData.tournois : [];
  for (const t of recentList) {
    const annee = extractYear(t.debut || t.fin);
    yearSet.add(annee);
    byId.set(t.id, {
      id: t.id,
      nom: t.nom,
      categorie: t.categorie,
      format: t.format,
      tier: t.tier,
      annee,
      statut: t.statut,
      debut: t.debut,
      fin: t.fin,
      lieu: t.lieu,
      cadence: t.cadence,
      nb_joueurs: t.nb_joueurs,
      nb_francais: t.nb_francais,
      nb_rondes: t.nb_rondes,
      rondes_finies: t.rondes_finies,
      ronde_courante: t.ronde_courante,
      leader: t.leader,
      francais_recents: t.francais_recents,
      a_parties: true,
      source: 'recent',
    });
  }

  const archiveList = Array.isArray(historiqueData?.tournois) ? historiqueData.tournois : [];
  for (const h of archiveList) {
    const annee = extractYear(h.debut || h.fin, h.annee);
    yearSet.add(annee);

    const existing = byId.get(h.id);
    if (existing) {
      if (!existing.vainqueur && h.vainqueur) {
        existing.vainqueur = h.vainqueur;
      }
      if (!existing.podium && h.podium) {
        existing.podium = h.podium;
      }
      continue;
    }

    byId.set(h.id, {
      id: h.id,
      nom: h.nom,
      categorie: h.categorie,
      format: h.format,
      tier: h.tier,
      annee,
      statut: h.statut,
      debut: h.debut,
      fin: h.fin,
      lieu: h.lieu,
      cadence: h.cadence,
      nb_joueurs: h.nb_joueurs,
      nb_francais: h.nb_francais,
      vainqueur: h.vainqueur,
      podium: h.podium,
      a_parties: Boolean(h.a_parties),
      source: 'archive',
    });
  }

  if (Array.isArray(historiqueData?.annees)) {
    for (const y of historiqueData.annees) {
      if (Number.isFinite(y) && y > 1900) {
        yearSet.add(y);
      }
    }
  }

  const years = Array.from(yearSet).sort((a, b) => b - a);
  const updatedAt = tournoisData?.maj ?? historiqueData?.maj ?? null;

  return {
    tournaments: Array.from(byId.values()),
    years,
    updatedAt,
  };
}

export async function fetchTournamentDetail(
  tournamentId: string,
): Promise<ChessTournamentDetail | null> {
  const detail = await fetchJson<ChessTournamentDetail>(
    CHESS_ENDPOINTS.tournoiDetail(tournamentId),
  );
  if (detail) {
    return detail;
  }

  const archive = await fetchJson<ChessHistoriqueTournamentDetail>(
    CHESS_ENDPOINTS.historiqueDetail(tournamentId),
  );
  if (!archive) {
    return null;
  }

  return {
    id: archive.id,
    nom: archive.nom,
    slug: archive.slug,
    categorie: archive.categorie,
    format: archive.format,
    tier: archive.tier,
    statut: archive.statut,
    debut: archive.debut,
    fin: archive.fin,
    lieu: archive.lieu,
    cadence: archive.cadence,
    cadence_fide: archive.cadence_fide,
    url_lichess: archive.url_lichess,
    nb_francais: archive.nb_francais,
    nb_joueurs: archive.nb_joueurs,
    classement: Array.isArray(archive.classement) ? archive.classement : [],
    rondes: [],
    maj: archive.maj,
    isArchiveOnly: true,
  };
}

export async function fetchLiveBroadcastsTop(): Promise<LichessBroadcastItem[]> {
  const payload = await fetchJson<LichessBroadcastTopPayload>(CHESS_ENDPOINTS.lichessBroadcastTop);
  if (!payload || !Array.isArray(payload.active)) {
    return [];
  }
  return payload.active.filter(estLiveMajeur);
}

export async function fetchLichessBroadcastDetail(
  tourId: string,
): Promise<LichessBroadcastDetailPayload | null> {
  return fetchJson<LichessBroadcastDetailPayload>(CHESS_ENDPOINTS.lichessBroadcastDetail(tourId));
}

export async function fetchLichessRoundPgn(roundId: string): Promise<string | null> {
  return fetchText(CHESS_ENDPOINTS.lichessRoundPgn(roundId));
}

function parseOptionalInt(value?: string): number | null {
  if (!value) {
    return null;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function buildPlayerFromPgn(
  side: 'White' | 'Black',
  headers: Record<string, string>,
  standingsById: Map<string, ChessStandingEntry>,
  standingsByName: Map<string, ChessStandingEntry>,
): ChessPlayerInGame {
  const rawName = headers[side] ?? '?';
  const fideId = headers[`${side}FideId`] ?? '';
  const title = headers[`${side}Title`] ?? '';
  const elo = parseOptionalInt(headers[`${side}Elo`]);
  const fedHeader = (headers[`${side}Team`] ?? '').trim().toUpperCase();

  const standing =
    (fideId ? standingsById.get(fideId) : undefined) ??
    standingsByName.get(normalizeText(rawName)) ??
    standingsByName.get(normalizeText(formatDisplayName(rawName)));

  const fed = standing?.fed ?? (/^[A-Z]{3}$/.test(fedHeader) ? fedHeader : '');
  const drapeau = standing?.drapeau ?? (fed ? (FIDE_TO_ISO2[fed]?.toLowerCase() ?? '') : '');
  const francais = standing?.francais ?? fed === 'FRA';

  return {
    nom: rawName,
    fide_id: fideId || standing?.fide_id || '',
    fed,
    drapeau,
    francais,
    titre: title || standing?.titre || '',
    elo: elo ?? standing?.elo ?? null,
  };
}

function buildLiveGameFromParsed(
  parsed: ParsedPgnGame,
  index: number,
  tourId: string,
  round: ChessRound,
  cadence: string,
  fallbackUrl: string,
  standingsById: Map<string, ChessStandingEntry>,
  standingsByName: Map<string, ChessStandingEntry>,
): ChessGame {
  const blancs = buildPlayerFromPgn('White', parsed.headers, standingsById, standingsByName);
  const noirs = buildPlayerFromPgn('Black', parsed.headers, standingsById, standingsByName);
  const curve = buildWinCurveFromMoves(parsed.coups);

  return {
    id: `${tourId}-${round.id}-${index + 1}`,
    ronde_id: round.id,
    ronde: round.nom,
    echiquier: index + 1,
    date: parsed.headers.UTCDate ?? parsed.headers.Date ?? round.debut ?? '',
    cadence,
    blancs,
    noirs,
    resultat: parsed.resultat,
    statut: parsed.resultat === '*' ? 'en_cours' : 'terminee',
    terminaison: parsed.headers.Termination ?? '',
    est_francais: blancs.francais || noirs.francais,
    eco: parsed.headers.ECO ?? '',
    ouverture: parsed.headers.Opening ?? '',
    nb_coups: parsed.nb_coups,
    coups: parsed.coups,
    url_lichess: parsed.headers.GameURL ?? parsed.headers.Site ?? fallbackUrl,
    analyse: {
      courbe: curve,
    },
    direct: true,
  };
}

function inferLiveCategory(tourName: string, tier: number): ChessCategory {
  const lower = tourName.toLowerCase();
  if (/fide|world championship|candidates|candidats|olympiad|grand swiss|world cup/.test(lower)) {
    return 'fide';
  }
  if (/france|français|chartres|top 16|cap d'agde|biel/.test(lower)) {
    return 'france';
  }
  if (/europe|european/.test(lower)) {
    return 'europe';
  }
  return tier >= 5 ? 'fide' : 'super';
}

function inferLiveFormat(rawFormat?: string): ChessTournamentFormat {
  const lower = (rawFormat ?? '').toLowerCase();
  if (lower.includes('match')) {
    return 'match';
  }
  if (lower.includes('knockout') || lower.includes('ko')) {
    return 'knockout';
  }
  if (lower.includes('swiss')) {
    return 'swiss';
  }
  return 'round_robin';
}

function formatDateFromMs(ms?: number): string {
  if (!ms || !Number.isFinite(ms)) {
    return '';
  }
  return new Date(ms).toISOString().slice(0, 10);
}

export async function fetchLiveTournamentMerged(
  tourId: string,
  preferredRoundId?: string,
): Promise<ChessTournamentDetail | null> {
  const [staticDetail, liveDetail] = await Promise.all([
    fetchTournamentDetail(tourId),
    fetchLichessBroadcastDetail(tourId),
  ]);

  if (!liveDetail) {
    return staticDetail;
  }

  const staticRoundsById = new Map<string, ChessRound>();
  for (const r of staticDetail?.rondes ?? []) {
    staticRoundsById.set(r.id, r);
  }

  const mergedRounds: ChessRound[] = (liveDetail.rounds ?? []).map((r) => {
    const prev = staticRoundsById.get(r.id);
    const statut: ChessRoundStatus = r.ongoing
      ? 'en_cours'
      : r.finished
        ? 'terminee'
        : 'a_venir';
    return {
      id: r.id,
      nom: r.name || prev?.nom || 'Ronde',
      debut: r.startsAt ? new Date(r.startsAt).toISOString() : (prev?.debut ?? ''),
      statut,
      parties: prev?.parties ?? [],
    };
  });

  const targetRound =
    (preferredRoundId ? mergedRounds.find((r) => r.id === preferredRoundId) : undefined) ??
    mergedRounds.find((r) => r.statut === 'en_cours') ??
    [...mergedRounds].reverse().find((r) => r.statut === 'terminee') ??
    mergedRounds[mergedRounds.length - 1];

  const tourMeta = liveDetail.tour;
  const info = tourMeta?.info;
  const cadence = info?.tc || staticDetail?.cadence || '';
  const fallbackUrl = tourMeta?.url || staticDetail?.url_lichess || '';

  if (targetRound) {
    const pgnText = await fetchLichessRoundPgn(targetRound.id);
    if (pgnText && pgnText.trim().length > 0) {
      const parsedGames = parsePgnMulti(pgnText);
      if (parsedGames.length > 0) {
        const standingsById = new Map<string, ChessStandingEntry>();
        const standingsByName = new Map<string, ChessStandingEntry>();
        for (const entry of staticDetail?.classement ?? []) {
          if (entry.fide_id) {
            standingsById.set(entry.fide_id, entry);
          }
          if (entry.nom) {
            standingsByName.set(normalizeText(entry.nom), entry);
            standingsByName.set(normalizeText(formatDisplayName(entry.nom)), entry);
          }
        }

        targetRound.parties = parsedGames.map((parsed, idx) =>
          buildLiveGameFromParsed(
            parsed,
            idx,
            tourId,
            targetRound,
            cadence,
            fallbackUrl,
            standingsById,
            standingsByName,
          ),
        );
      }
    }
  }

  const hasOngoing = mergedRounds.some((r) => r.statut === 'en_cours');
  const allFinished =
    mergedRounds.length > 0 && mergedRounds.every((r) => r.statut === 'terminee');
  const liveStatus: ChessTournamentStatus = hasOngoing
    ? 'en_cours'
    : allFinished
      ? 'termine'
      : (staticDetail?.statut ?? 'a_venir');

  const dates = tourMeta?.dates ?? [];
  const tier = tourMeta?.tier ?? staticDetail?.tier ?? 4;
  const nom = tourMeta?.name || staticDetail?.nom || tourId;

  return {
    id: tourId,
    nom,
    slug: tourMeta?.slug || staticDetail?.slug || tourId,
    categorie: staticDetail?.categorie ?? inferLiveCategory(nom, tier),
    format: staticDetail?.format ?? inferLiveFormat(info?.format),
    tier,
    statut: liveStatus,
    debut: staticDetail?.debut || formatDateFromMs(dates[0]),
    fin: staticDetail?.fin || formatDateFromMs(dates[1] ?? dates[0]),
    lieu: info?.location || staticDetail?.lieu || '',
    cadence,
    cadence_fide: info?.fideTc || staticDetail?.cadence_fide || '',
    site: info?.website || staticDetail?.site,
    source: staticDetail?.source ?? 'lichess',
    url_lichess: fallbackUrl,
    nb_francais: staticDetail?.nb_francais ?? 0,
    nb_joueurs: staticDetail?.nb_joueurs,
    classement: staticDetail?.classement ?? [],
    rondes: mergedRounds,
    maj: new Date().toISOString(),
    isArchiveOnly: false,
    isLiveMerged: true,
  };
}

export async function fetchFideClassement(): Promise<FideClassementPayload | null> {
  return fetchJson<FideClassementPayload>(CHESS_ENDPOINTS.fideClassement);
}

export async function fetchJoueursIndex(): Promise<ChessJoueursIndexPayload | null> {
  return fetchJson<ChessJoueursIndexPayload>(CHESS_ENDPOINTS.joueursIndex);
}

export async function fetchJoueurDetail(fideId: string): Promise<ChessPlayerDetail | null> {
  return fetchJson<ChessPlayerDetail>(CHESS_ENDPOINTS.joueurDetail(fideId));
}
