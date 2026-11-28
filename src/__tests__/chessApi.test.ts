import {
  CHESS_ENDPOINTS,
  buildGameDeepLink,
  buildPlayerDeepLink,
  buildTournamentDeepLink,
  estLiveMajeur,
  fetchFideClassement,
  fetchHistoriqueIndex,
  fetchJoueurDetail,
  fetchJoueursIndex,
  fetchLichessBroadcastDetail,
  fetchLichessRoundPgn,
  fetchLiveBroadcastsTop,
  fetchLiveTournamentMerged,
  fetchMergedTournaments,
  fetchTournoisIndex,
  fetchTournamentDetail,
  flagCodeToEmoji,
  formatDisplayName,
  getCategoryMeta,
  normalizeWikimediaPhotoUrl,
  parseGameCompositeId,
} from '../portals/chess/api';
import type { LichessBroadcastItem } from '../portals/chess/types';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function textResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { 'Content-Type': 'application/x-chess-pgn' },
  });
}

describe('Chess API Unit Tests', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Metadata & Formatting Helpers', () => {
    describe('getCategoryMeta', () => {
      test('returns metadata for fide, super, europe, and france', () => {
        expect(getCategoryMeta('fide')).toMatchObject({
          id: 'fide',
          label: 'Cycles FIDE',
          shortLabel: 'FIDE',
        });
        expect(getCategoryMeta('super')).toMatchObject({
          id: 'super',
          label: 'Super-tournois',
          shortLabel: 'Super',
        });
        expect(getCategoryMeta('europe')).toMatchObject({
          id: 'europe',
          label: 'Europe',
          shortLabel: 'Europe',
        });
        expect(getCategoryMeta('france')).toMatchObject({
          id: 'france',
          label: 'France',
          shortLabel: 'France',
        });
        expect(getCategoryMeta('  FIDE ')).toMatchObject({ id: 'fide' });
      });

      test('falls back to super metadata for unknown or missing category', () => {
        expect(getCategoryMeta('unknown')).toMatchObject({
          id: 'super',
          shortLabel: 'Super',
        });
        expect(getCategoryMeta(undefined)).toMatchObject({
          id: 'super',
          shortLabel: 'Super',
        });
      });
    });

    describe('formatDisplayName', () => {
      test('converts "Last, First" to "First Last" and preserves plain names', () => {
        expect(formatDisplayName('Carlsen, Magnus')).toBe('Magnus Carlsen');
        expect(formatDisplayName('Alireza Firouzja')).toBe('Alireza Firouzja');
        expect(formatDisplayName('  Vachier-Lagrave, Maxime  ')).toBe('Maxime Vachier-Lagrave');
        expect(formatDisplayName('Carlsen,')).toBe('Carlsen,');
      });

      test('returns empty string for empty, whitespace, null, or undefined', () => {
        expect(formatDisplayName('')).toBe('');
        expect(formatDisplayName('   ')).toBe('');
        expect(formatDisplayName(null)).toBe('');
        expect(formatDisplayName(undefined)).toBe('');
      });
    });

    describe('flagCodeToEmoji', () => {
      test('converts ISO2, FIDE3, and UK subdivision codes to flag emojis', () => {
        expect(flagCodeToEmoji('fr')).toBe('🇫🇷');
        expect(flagCodeToEmoji('FRA')).toBe('🇫🇷');
        expect(flagCodeToEmoji('gb-eng')).toBe('🏴󠁧󠁢󠁥󠁮󠁧󠁿');
        expect(flagCodeToEmoji('ENG')).toBe('🏴󠁧󠁢󠁥󠁮󠁧󠁿');
        expect(flagCodeToEmoji('NOR')).toBe('🇳🇴');
      });

      test('returns empty string for FID, empty, null, undefined, or unknown codes', () => {
        expect(flagCodeToEmoji('FID')).toBe('');
        expect(flagCodeToEmoji('fid')).toBe('');
        expect(flagCodeToEmoji('')).toBe('');
        expect(flagCodeToEmoji(null)).toBe('');
        expect(flagCodeToEmoji(undefined)).toBe('');
        expect(flagCodeToEmoji('ZZZ')).toBe('');
      });
    });

    describe('normalizeWikimediaPhotoUrl', () => {
      test('upgrades http:// and protocol-relative URLs to https://', () => {
        expect(normalizeWikimediaPhotoUrl('http://example.com/photo.jpg')).toBe(
          'https://example.com/photo.jpg',
        );
        expect(normalizeWikimediaPhotoUrl('//upload.wikimedia.org/img.jpg')).toBe(
          'https://upload.wikimedia.org/img.jpg',
        );
      });

      test('appends width parameter for Special:FilePath when missing and preserves existing width', () => {
        expect(
          normalizeWikimediaPhotoUrl(
            'http://commons.wikimedia.org/wiki/Special:FilePath/Magnus_Carlsen.jpg',
          ),
        ).toBe('https://commons.wikimedia.org/wiki/Special:FilePath/Magnus_Carlsen.jpg?width=240');

        expect(
          normalizeWikimediaPhotoUrl(
            'https://commons.wikimedia.org/wiki/Special:FilePath/Magnus.jpg?foo=1',
            320,
          ),
        ).toBe('https://commons.wikimedia.org/wiki/Special:FilePath/Magnus.jpg?foo=1&width=320');

        expect(
          normalizeWikimediaPhotoUrl(
            'https://commons.wikimedia.org/wiki/Special:FilePath/Magnus.jpg?width=120',
          ),
        ).toBe('https://commons.wikimedia.org/wiki/Special:FilePath/Magnus.jpg?width=120');
      });

      test('returns null for null, undefined, or empty strings', () => {
        expect(normalizeWikimediaPhotoUrl(null)).toBeNull();
        expect(normalizeWikimediaPhotoUrl(undefined)).toBeNull();
        expect(normalizeWikimediaPhotoUrl('')).toBeNull();
        expect(normalizeWikimediaPhotoUrl('   ')).toBeNull();
      });
    });
  });

  describe('Deep Links & Composite IDs', () => {
    test('buildTournamentDeepLink builds paths with optional query params', () => {
      expect(buildTournamentDeepLink('tata-steel-2026')).toBe(
        '/chess/tournament/tata-steel-2026',
      );
      expect(
        buildTournamentDeepLink('tata steel/2026', {
          roundId: 'r5',
          tab: 'games',
          live: true,
        }),
      ).toBe('/chess/tournament/tata%20steel%2F2026?roundId=r5&tab=games&live=1');
      expect(buildTournamentDeepLink('t1', {})).toBe('/chess/tournament/t1');
    });

    test('buildGameDeepLink builds paths with optional tournamentId and roundId', () => {
      expect(buildGameDeepLink('t1-r1-1')).toBe('/chess/game/t1-r1-1');
      expect(
        buildGameDeepLink('t1-r1-1', {
          tournamentId: 'tata-steel-2026',
          roundId: 'r1',
        }),
      ).toBe('/chess/game/t1-r1-1?tournamentId=tata-steel-2026&roundId=r1');
    });

    test('buildPlayerDeepLink encodes FIDE ID', () => {
      expect(buildPlayerDeepLink('1503014')).toBe('/chess/player/1503014');
      expect(buildPlayerDeepLink('id with space')).toBe('/chess/player/id%20with%20space');
    });

    test('parseGameCompositeId extracts tournamentId, roundId, and board number', () => {
      expect(parseGameCompositeId('tata-steel-2026-round5-3')).toEqual({
        tournamentId: 'tata-steel-2026',
        roundId: 'round5',
        board: 3,
      });
      expect(parseGameCompositeId('abc-r1-12')).toEqual({
        tournamentId: 'abc',
        roundId: 'r1',
        board: 12,
      });
      expect(parseGameCompositeId('')).toBeNull();
      expect(parseGameCompositeId('only-two')).toBeNull();
      expect(parseGameCompositeId('t1-r1-abc')).toBeNull();
      expect(parseGameCompositeId('t1-r1-0')).toBeNull();
      expect(parseGameCompositeId('-r1-1')).toBeNull();
    });
  });

  describe('estLiveMajeur', () => {
    const makeBroadcast = (
      name: string,
      tier?: number,
      location?: string,
    ): LichessBroadcastItem => ({
      tour: {
        id: 'tour1',
        name,
        tier,
        info: location !== undefined ? { location } : undefined,
      },
    });

    test('accepts OTB tournaments with tier >= 4', () => {
      expect(estLiveMajeur(makeBroadcast('Tata Steel Masters 2026', 5, 'Wijk aan Zee'))).toBe(true);
      expect(estLiveMajeur(makeBroadcast('Norway Chess', 4, 'Stavanger'))).toBe(true);
      expect(estLiveMajeur(makeBroadcast('Grand Chess Tour Bucharest', 4))).toBe(true);
    });

    test('rejects online/internet locations, excluded names, and tier < 4', () => {
      expect(estLiveMajeur(makeBroadcast('Speed Chess Championship', 5, 'Online'))).toBe(false);
      expect(estLiveMajeur(makeBroadcast('Champions Chess Tour', 5, 'internet'))).toBe(false);
      expect(estLiveMajeur(makeBroadcast('Titled Tuesday Blitz', 5, 'Berlin'))).toBe(false);
      expect(estLiveMajeur(makeBroadcast('Schach Bundesliga 2026', 5, 'Germany'))).toBe(false);
      expect(estLiveMajeur(makeBroadcast('World Junior Championship', 5, 'India'))).toBe(false);
      expect(estLiveMajeur(makeBroadcast('Local Open', 3, 'Paris'))).toBe(false);
      expect(estLiveMajeur(makeBroadcast('No Tier Event', undefined, 'Paris'))).toBe(false);
    });
  });

  describe('API Fetchers (mocked global.fetch)', () => {
    describe('fetchMergedTournaments', () => {
      test('deduplicates with tournois/ winning over historique/ and sorts years descending', async () => {
        jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
          const u = String(url);
          if (u === CHESS_ENDPOINTS.tournoisIndex) {
            return jsonResponse({
              maj: '2026-04-01T12:00:00Z',
              tournois: [
                {
                  id: 'tata-steel-2026',
                  nom: 'Tata Steel Masters 2026 (Live)',
                  categorie: 'super',
                  format: 'round_robin',
                  tier: 5,
                  statut: 'termine',
                  debut: '2026-01-16',
                  fin: '2026-02-01',
                  lieu: 'Wijk aan Zee',
                  cadence: '100+40+15',
                  nb_joueurs: 14,
                  nb_francais: 1,
                  nb_rondes: 13,
                  rondes_finies: 13,
                  ronde_courante: 'Ronde 13',
                  leader: { nom: 'Gukesh D', titre: 'GM', drapeau: 'in', score: 9.5 },
                  francais_recents: [],
                  fichier: 'tournois/tata-steel-2026.json',
                  maj: '2026-02-01T20:00:00Z',
                },
              ],
            });
          }
          if (u === CHESS_ENDPOINTS.historiqueIndex) {
            return jsonResponse({
              maj: '2026-03-15T00:00:00Z',
              nb_tournois: 2,
              annees: [2023, 2025, 2026],
              tournois: [
                {
                  id: 'tata-steel-2026',
                  nom: 'Tata Steel Archive Copy',
                  categorie: 'super',
                  format: 'round_robin',
                  tier: 5,
                  annee: 2026,
                  statut: 'termine',
                  debut: '2026-01-16',
                  fin: '2026-02-01',
                  lieu: 'Wijk aan Zee',
                  cadence: '100+40+15',
                  nb_joueurs: 14,
                  nb_francais: 1,
                  vainqueur: {
                    rang: 1,
                    nom: 'Gukesh D',
                    fide_id: '46616543',
                    fed: 'IND',
                    drapeau: 'in',
                    titre: 'GM',
                    score: 9.5,
                    jouees: 13,
                  },
                  a_parties: false,
                  fichier: 'historique/t/tata-steel-2026.json',
                },
                {
                  id: 'candidats-2024',
                  nom: 'FIDE Candidates 2024',
                  categorie: 'fide',
                  format: 'round_robin',
                  tier: 5,
                  annee: 2024,
                  statut: 'termine',
                  debut: '2024-04-04',
                  fin: '2024-04-22',
                  lieu: 'Toronto',
                  cadence: '120+30',
                  nb_joueurs: 8,
                  nb_francais: 1,
                  a_parties: false,
                  fichier: 'historique/t/candidats-2024.json',
                },
              ],
            });
          }
          return jsonResponse({}, 404);
        });

        const result = await fetchMergedTournaments();

        expect(result.tournaments).toHaveLength(2);
        const tata = result.tournaments.find((t) => t.id === 'tata-steel-2026');
        const cand = result.tournaments.find((t) => t.id === 'candidats-2024');

        expect(tata).toMatchObject({
          id: 'tata-steel-2026',
          nom: 'Tata Steel Masters 2026 (Live)',
          source: 'recent',
          a_parties: true,
        });
        // Inherits vainqueur from archive when recent didn't have one
        expect(tata?.vainqueur?.nom).toBe('Gukesh D');

        expect(cand).toMatchObject({
          id: 'candidats-2024',
          source: 'archive',
          a_parties: false,
          annee: 2024,
        });

        expect(result.years).toEqual([2026, 2025, 2024, 2023]);
        expect(result.updatedAt).toBe('2026-04-01T12:00:00Z');
      });
    });

    describe('fetchTournamentDetail', () => {
      test('falls back from tournois/<id>.json (404) to historique/t/<id>.json with isArchiveOnly=true and rondes=[]', async () => {
        const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
          const u = String(url);
          if (u === CHESS_ENDPOINTS.tournoiDetail('candidats-2024')) {
            return jsonResponse({}, 404);
          }
          if (u === CHESS_ENDPOINTS.historiqueDetail('candidats-2024')) {
            return jsonResponse({
              id: 'candidats-2024',
              nom: 'FIDE Candidates 2024',
              slug: 'candidats-2024',
              categorie: 'fide',
              format: 'round_robin',
              tier: 5,
              annee: 2024,
              statut: 'termine',
              debut: '2024-04-04',
              fin: '2024-04-22',
              lieu: 'Toronto',
              cadence: '120+30',
              cadence_fide: 'standard',
              url_lichess: 'https://lichess.org/broadcast/candidates-2024',
              nb_joueurs: 8,
              nb_francais: 1,
              classement: [
                {
                  rang: 1,
                  nom: 'Gukesh D',
                  fide_id: '46616543',
                  fed: 'IND',
                  drapeau: 'in',
                  pays: 'Inde',
                  francais: false,
                  titre: 'GM',
                  elo: 2743,
                  score: 9,
                  jouees: 14,
                  perf: 2847,
                  diff_elo: 18,
                },
              ],
              maj: '2024-04-23T00:00:00Z',
            });
          }
          return jsonResponse({}, 404);
        });

        const detail = await fetchTournamentDetail('candidats-2024');
        expect(fetchSpy).toHaveBeenCalledTimes(2);
        expect(detail).not.toBeNull();
        expect(detail?.id).toBe('candidats-2024');
        expect(detail?.isArchiveOnly).toBe(true);
        expect(detail?.rondes).toEqual([]);
        expect(detail?.classement).toHaveLength(1);
        expect(detail?.classement[0].nom).toBe('Gukesh D');
      });
    });

    describe('fetchLiveTournamentMerged', () => {
      test('merges static standings with live Lichess broadcast rounds and PGN', async () => {
        const livePgn = [
          '[Event "Norway Chess 2026"]',
          '[White "Carlsen, Magnus"]',
          '[Black "Firouzja, Alireza"]',
          '[WhiteFideId "1503014"]',
          '[BlackFideId "12573981"]',
          '[WhiteTitle "GM"]',
          '[BlackTitle "GM"]',
          '[WhiteElo "2830"]',
          '[BlackElo "2760"]',
          '[ECO "C65"]',
          '[Opening "Ruy Lopez: Berlin Defense"]',
          '[Result "*"]',
          '',
          '1. e4 { [%eval +0.25] [%clk 1:59:30] } e5 { [%eval +0.20] [%clk 1:59:40] } 2. Nf3 *',
        ].join('\n');

        jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
          const u = String(url);
          if (u === CHESS_ENDPOINTS.tournoiDetail('norway-2026')) {
            return jsonResponse({
              id: 'norway-2026',
              nom: 'Norway Chess 2026',
              slug: 'norway-2026',
              categorie: 'super',
              format: 'round_robin',
              tier: 5,
              statut: 'en_cours',
              debut: '2026-05-25',
              fin: '2026-06-05',
              lieu: 'Stavanger',
              cadence: '120+10',
              cadence_fide: 'standard',
              url_lichess: 'https://lichess.org/broadcast/norway-2026',
              nb_francais: 1,
              nb_joueurs: 6,
              classement: [
                {
                  rang: 1,
                  nom: 'Carlsen, Magnus',
                  fide_id: '1503014',
                  fed: 'NOR',
                  drapeau: 'no',
                  pays: 'Norvège',
                  francais: false,
                  titre: 'GM',
                  elo: 2830,
                  score: 3,
                  jouees: 1,
                  perf: 2900,
                  diff_elo: 4,
                },
                {
                  rang: 2,
                  nom: 'Firouzja, Alireza',
                  fide_id: '12573981',
                  fed: 'FRA',
                  drapeau: 'fr',
                  pays: 'France',
                  francais: true,
                  titre: 'GM',
                  elo: 2760,
                  score: 1.5,
                  jouees: 1,
                  perf: 2780,
                  diff_elo: 1,
                },
              ],
              rondes: [],
              maj: '2026-05-26T10:00:00Z',
            });
          }
          if (u === CHESS_ENDPOINTS.lichessBroadcastDetail('norway-2026')) {
            return jsonResponse({
              tour: {
                id: 'norway-2026',
                name: 'Norway Chess 2026',
                tier: 5,
                info: { location: 'Stavanger', tc: '120+10', fideTc: 'standard' },
                url: 'https://lichess.org/broadcast/norway-2026',
              },
              rounds: [
                { id: 'rnd1', name: 'Round 1', finished: true, startsAt: 1779717600000 },
                { id: 'rnd2', name: 'Round 2', ongoing: true, startsAt: 1779804000000 },
              ],
            });
          }
          if (u === CHESS_ENDPOINTS.lichessRoundPgn('rnd2')) {
            return textResponse(livePgn, 200);
          }
          return jsonResponse({}, 404);
        });

        const merged = await fetchLiveTournamentMerged('norway-2026');
        expect(merged).not.toBeNull();
        expect(merged?.isLiveMerged).toBe(true);
        expect(merged?.isArchiveOnly).toBe(false);
        expect(merged?.statut).toBe('en_cours');
        expect(merged?.classement).toHaveLength(2);
        expect(merged?.rondes).toHaveLength(2);

        const round2 = merged?.rondes.find((r) => r.id === 'rnd2');
        expect(round2?.statut).toBe('en_cours');
        expect(round2?.parties).toHaveLength(1);

        const game = round2!.parties[0];
        expect(game.id).toBe('norway-2026-rnd2-1');
        expect(game.direct).toBe(true);
        expect(game.statut).toBe('en_cours');
        expect(game.est_francais).toBe(true);
        expect(game.blancs).toMatchObject({
          nom: 'Carlsen, Magnus',
          fide_id: '1503014',
          fed: 'NOR',
          drapeau: 'no',
          francais: false,
          elo: 2830,
        });
        expect(game.noirs).toMatchObject({
          nom: 'Firouzja, Alireza',
          fide_id: '12573981',
          fed: 'FRA',
          drapeau: 'fr',
          francais: true,
          elo: 2760,
        });
        expect(game.coups).toHaveLength(3);
        expect(game.analyse?.courbe).toHaveLength(3);
        expect(game.eco).toBe('C65');
      });
    });

    describe('Network failure resilience', () => {
      test('returns null or empty structures safely when fetch rejects', async () => {
        jest.spyOn(global, 'fetch').mockRejectedValue(new Error('Network down'));

        await expect(fetchTournoisIndex()).resolves.toBeNull();
        await expect(fetchHistoriqueIndex()).resolves.toBeNull();
        await expect(fetchMergedTournaments()).resolves.toEqual({
          tournaments: [],
          years: [],
          updatedAt: null,
        });
        await expect(fetchTournamentDetail('any-id')).resolves.toBeNull();
        await expect(fetchLiveBroadcastsTop()).resolves.toEqual([]);
        await expect(fetchLichessBroadcastDetail('any-tour')).resolves.toBeNull();
        await expect(fetchLichessRoundPgn('any-round')).resolves.toBeNull();
        await expect(fetchLiveTournamentMerged('any-tour')).resolves.toBeNull();
        await expect(fetchFideClassement()).resolves.toBeNull();
        await expect(fetchJoueursIndex()).resolves.toBeNull();
        await expect(fetchJoueurDetail('1503014')).resolves.toBeNull();
      });
    });
  });
});
