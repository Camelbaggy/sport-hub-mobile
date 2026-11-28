import {
  FOOTBALL_BASES,
  buildMatchDeepLink,
  fetchClubUnified,
  fetchInternationalPlayer,
  fetchInternationalesIndex,
  fetchLeagueDay,
  fetchLeagueSeasons,
  fetchSoiree,
  fetchSoireesIndex,
  findMatchByContext,
  flagCodeToEmoji,
  getLeagueMeta,
} from '../portals/football/api';
import { footballPortal } from '../portals/football';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Football API & Portal Unit Tests', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('flagCodeToEmoji', () => {
    test('converts ISO2, special British codes, and FIFA codes to flag emojis', () => {
      expect(flagCodeToEmoji('fr')).toBe('🇫🇷');
      expect(flagCodeToEmoji('FR')).toBe('🇫🇷');
      expect(flagCodeToEmoji('gb-eng')).toBe('🏴󠁧󠁢󠁥󠁮󠁧󠁿');
      expect(flagCodeToEmoji('FRA')).toBe('🇫🇷');
      expect(flagCodeToEmoji('GER')).toBe('🇩🇪');
      expect(flagCodeToEmoji('ESP')).toBe('🇪🇸');
    });

    test('returns already-emoji strings as-is and empty string for unknown/invalid codes', () => {
      expect(flagCodeToEmoji('🇫🇷')).toBe('🇫🇷');
      expect(flagCodeToEmoji('UNKNOWN')).toBe('');
      expect(flagCodeToEmoji('ZZZ')).toBe('');
      expect(flagCodeToEmoji('')).toBe('');
      expect(flagCodeToEmoji(null)).toBe('');
      expect(flagCodeToEmoji(undefined)).toBe('');
    });
  });

  describe('getLeagueMeta', () => {
    test('returns metadata for major, secondary, and Europe competitions as well as aliases', () => {
      expect(getLeagueMeta('fl1')).toMatchObject({
        code: 'fl1',
        name: 'Ligue 1',
        tier: 'major',
      });
      expect(getLeagueMeta('l1')).toMatchObject({
        code: 'fl1',
        name: 'Ligue 1',
        tier: 'major',
      });
      expect(getLeagueMeta('  POR ')).toMatchObject({
        code: 'por',
        name: 'Liga Portugal',
        tier: 'secondary',
      });
      expect(getLeagueMeta('ucl')).toMatchObject({
        code: 'ucl',
        name: 'Ligue des champions',
        tier: 'europe',
      });
      expect(getLeagueMeta('bundesliga')).toMatchObject({
        code: 'bl',
        name: 'Bundesliga',
      });
      expect(getLeagueMeta('unknown-league')).toBeUndefined();
    });
  });

  describe('buildMatchDeepLink', () => {
    test('builds clean URL with encoded query params and omits undefined fields', () => {
      expect(buildMatchDeepLink({ matchId: '2041001' })).toBe('/football/match/2041001');

      expect(
        buildMatchDeepLink({
          matchId: 'match/1 2',
          source: 'league',
          date: '2026-04-12',
          comp: 'fl1',
          league: 'fl1',
          season: '2025-2026',
        }),
      ).toBe(
        '/football/match/match%2F1%202?source=league&date=2026-04-12&comp=fl1&league=fl1&season=2025-2026',
      );

      expect(
        buildMatchDeepLink({
          matchId: 'fifa-99',
          source: 'international',
          date: '2026-06-15',
          comp: 'cdm',
          edition: 2026,
        }),
      ).toBe(
        '/football/match/fifa-99?source=international&date=2026-06-15&comp=cdm&edition=2026',
      );
    });
  });

  describe('Core JSON fetchers', () => {
    test('fetchSoireesIndex, fetchSoiree, fetchLeagueSeasons, fetchLeagueDay, fetchInternationalesIndex hit expected URLs', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
        const u = String(url);
        if (u === `${FOOTBALL_BASES.coupesEurope}/soirees/index.json`) {
          return jsonResponse([{ date: '2026-04-08', statut: 'complet', francais: [] }]);
        }
        if (u === `${FOOTBALL_BASES.coupesEurope}/soirees/2026-04-08.json`) {
          return jsonResponse({ date: '2026-04-08', competitions: {} });
        }
        if (u === `${FOOTBALL_BASES.donneesFootball}/championnats/saisons.json`) {
          return jsonResponse({ fl1: '2025-2026', pl: '2025-2026' });
        }
        if (u === `${FOOTBALL_BASES.donneesFootball}/championnats/fl1/2025-2026/2026-04-12.json`) {
          return jsonResponse({ date: '2026-04-12', competitions: {} });
        }
        if (u === `${FOOTBALL_BASES.donneesFootball}/internationales/index.json`) {
          return jsonResponse({
            competitions: {
              cdm: { nom: 'Coupe du monde', court: 'CDM', famille: 'selections', majeure: true, editions: [] },
            },
          });
        }
        return jsonResponse({}, 404);
      });

      const soirees = await fetchSoireesIndex();
      expect(soirees).toHaveLength(1);
      expect(soirees[0].date).toBe('2026-04-08');

      const soiree = await fetchSoiree('2026-04-08');
      expect(soiree).toMatchObject({ date: '2026-04-08' });

      const seasons = await fetchLeagueSeasons();
      expect(seasons).toEqual({ fl1: '2025-2026', pl: '2025-2026' });

      const leagueDay = await fetchLeagueDay('fl1', '2025-2026', '2026-04-12');
      expect(leagueDay).toMatchObject({ date: '2026-04-12' });

      const intl = await fetchInternationalesIndex();
      expect(intl?.competitions?.cdm?.nom).toBe('Coupe du monde');

      expect(fetchSpy).toHaveBeenCalledTimes(5);
    });
  });

  describe('fetchClubUnified', () => {
    test('fetches numeric UEFA club from coupes-europe/clubs/<id>.json', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
        if (String(url) === `${FOOTBALL_BASES.coupesEurope}/clubs/52747.json`) {
          return jsonResponse({ id: '52747', nom: 'Paris Saint-Germain' });
        }
        return jsonResponse({}, 404);
      });

      const club = await fetchClubUnified('52747');
      expect(club).toMatchObject({ id: '52747', nom: 'Paris Saint-Germain' });
      expect(fetchSpy).toHaveBeenCalledWith(
        `${FOOTBALL_BASES.coupesEurope}/clubs/52747.json`,
        expect.any(Object),
      );
    });

    test('fetches espn-160 from championnats/clubs/espn-160.json', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
        if (String(url) === `${FOOTBALL_BASES.donneesFootball}/championnats/clubs/espn-160.json`) {
          return jsonResponse({ id: 'espn-160', nom: 'Paris Saint-Germain' });
        }
        return jsonResponse({}, 404);
      });

      const club = await fetchClubUnified('espn-160');
      expect(club).toMatchObject({ id: 'espn-160', nom: 'Paris Saint-Germain' });
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    test('falls back to internationales/fiches/clubs/espn-220.json when championnats club is 404', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
        const u = String(url);
        if (u === `${FOOTBALL_BASES.donneesFootball}/championnats/clubs/espn-220.json`) {
          return jsonResponse({}, 404);
        }
        if (u === `${FOOTBALL_BASES.donneesFootball}/internationales/fiches/clubs/espn-220.json`) {
          return jsonResponse({ id: 'espn-220', nom: 'Al Hilal' });
        }
        return jsonResponse({}, 404);
      });

      const club = await fetchClubUnified('espn-220');
      expect(club).toMatchObject({ id: 'espn-220', nom: 'Al Hilal' });
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('fetchInternationalPlayer', () => {
    test('resolves player via alias and shard fichier in joueurs/index.json', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
        const u = String(url);
        if (u === `${FOOTBALL_BASES.donneesFootball}/internationales/fiches/joueurs/index.json`) {
          return jsonResponse({
            alias: { 'old-mbappe-id': 'mbappe-kylian' },
            joueurs: [
              { id: 'mbappe-kylian', nom: 'Kylian Mbappé', fichier: 'joueurs/m.json' },
            ],
          });
        }
        if (u === `${FOOTBALL_BASES.donneesFootball}/internationales/fiches/joueurs/m.json`) {
          return jsonResponse({
            joueurs: {
              'mbappe-kylian': {
                id: 'mbappe-kylian',
                nom: 'Kylian Mbappé',
                selection: 'FRA',
              },
            },
          });
        }
        return jsonResponse({}, 404);
      });

      const player = await fetchInternationalPlayer('old-mbappe-id');
      expect(player).toMatchObject({
        id: 'mbappe-kylian',
        nom: 'Kylian Mbappé',
        selection: 'FRA',
      });
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('findMatchByContext', () => {
    test('finds match from Europe soirée and attaches frenchFocus', async () => {
      const mockSoiree = {
        date: '2026-04-08',
        competitions: {
          ucl: {
            id: 'ucl',
            name: 'Ligue des champions',
            short_name: 'LDC',
            stage_type: 'knockout',
            matches: [
              {
                match_id: '2041001',
                date: '2026-04-08',
                home_team: { name: 'PSG' },
                away_team: { name: 'Arsenal' },
              },
            ],
            french_clubs_focus: [
              {
                match_id: '2041001',
                club_id: '52747',
                club_name: 'Paris Saint-Germain',
                ai_summary: 'Victoire maîtrisée du PSG.',
              },
            ],
          },
        },
      };

      jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
        if (String(url) === `${FOOTBALL_BASES.coupesEurope}/soirees/2026-04-08.json`) {
          return jsonResponse(mockSoiree);
        }
        return jsonResponse({}, 404);
      });

      const resolved = await findMatchByContext({
        matchId: '2041001',
        source: 'europe',
        date: '2026-04-08',
        comp: 'ucl',
      });

      expect(resolved).not.toBeNull();
      expect(resolved?.source).toBe('europe');
      expect(resolved?.competitionCode).toBe('ucl');
      expect(resolved?.match.match_id).toBe('2041001');
      expect(resolved?.frenchFocus?.club_name).toBe('Paris Saint-Germain');
    });

    test('finds match from League day file using saisons.json when season is omitted', async () => {
      jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
        const u = String(url);
        if (u === `${FOOTBALL_BASES.donneesFootball}/championnats/saisons.json`) {
          return jsonResponse({ fl1: '2025-2026' });
        }
        if (u === `${FOOTBALL_BASES.donneesFootball}/championnats/fl1/2025-2026/2026-04-12.json`) {
          return jsonResponse({
            date: '2026-04-12',
            competitions: {
              fl1: {
                id: 'fl1',
                name: 'Ligue 1',
                short_name: 'L1',
                stage_type: 'league',
                matches: [
                  {
                    match_id: 'espn-7001',
                    date: '2026-04-12',
                    home_team: { name: 'OM' },
                    away_team: { name: 'OL' },
                  },
                ],
              },
            },
          });
        }
        return jsonResponse({}, 404);
      });

      const resolved = await findMatchByContext({
        matchId: 'espn-7001',
        league: 'fl1',
        date: '2026-04-12',
      });

      expect(resolved).not.toBeNull();
      expect(resolved?.source).toBe('league');
      expect(resolved?.competitionName).toBe('Ligue 1');
      expect(resolved?.match.match_id).toBe('espn-7001');
      expect(resolved?.frenchFocus).toBeNull();
    });

    test('falls back by matchId alone via soirees/index.json francais summaries', async () => {
      jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
        const u = String(url);
        if (u === `${FOOTBALL_BASES.coupesEurope}/soirees/index.json`) {
          return jsonResponse([
            {
              date: '2026-03-18',
              statut: 'complet',
              francais: [
                {
                  comp: 'ucl',
                  match_id: '2040888',
                  home: 'LOSC',
                  away: 'Dortmund',
                  home_fr: true,
                  away_fr: false,
                  score: '2-1',
                  statut: 'Terminé',
                },
              ],
            },
          ]);
        }
        if (u === `${FOOTBALL_BASES.coupesEurope}/soirees/2026-03-18.json`) {
          return jsonResponse({
            date: '2026-03-18',
            competitions: {
              ucl: {
                id: 'ucl',
                name: 'Ligue des champions',
                short_name: 'LDC',
                stage_type: 'knockout',
                matches: [
                  {
                    match_id: '2040888',
                    date: '2026-03-18',
                    home_team: { name: 'LOSC' },
                    away_team: { name: 'Dortmund' },
                  },
                ],
              },
            },
          });
        }
        return jsonResponse({}, 404);
      });

      const resolved = await findMatchByContext({ matchId: '2040888' });
      expect(resolved).not.toBeNull();
      expect(resolved?.source).toBe('europe');
      expect(resolved?.date).toBe('2026-03-18');
      expect(resolved?.match.match_id).toBe('2040888');
    });
  });

  describe('footballPortal.searchEntities', () => {
    test('returns matching leagues, international competitions, and European clubs with /football/club/<id> deepLink', async () => {
      jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
        const u = String(url);
        if (u === `${FOOTBALL_BASES.donneesFootball}/internationales/index.json`) {
          return jsonResponse({
            competitions: {
              euro: {
                nom: 'Euro',
                court: 'EURO',
                famille: 'selections',
                majeure: true,
                editions: [{ edition: 2024, libelle: '2024' }],
              },
            },
          });
        }
        if (u === `${FOOTBALL_BASES.coupesEurope}/clubs/index.json`) {
          return jsonResponse({
            clubs: [
              {
                id: '52747',
                nom: 'Paris Saint-Germain',
                nom_officiel: 'Paris Saint-Germain FC',
                nom_court: 'PSG',
                pays: 'France',
                code_pays: 'FRA',
                drapeau: 'fr',
                francais: true,
                competitions: ['ucl'],
                logos: { '70': 'https://example.com/psg.png' },
              },
            ],
          });
        }
        return jsonResponse({}, 404);
      });

      // Empty query returns all three entity types
      const allResults = await footballPortal.searchEntities('');
      expect(allResults.some((e) => e.entityType === 'league' && e.id === 'fl1')).toBe(true);
      expect(allResults.some((e) => e.entityType === 'competition' && e.id === 'euro')).toBe(true);

      const psgClub = allResults.find((e) => e.entityType === 'club' && e.id === '52747');
      expect(psgClub).toBeDefined();
      expect(psgClub?.deepLink).toBe('/football/club/52747');
      expect(psgClub?.flag).toBe('🇫🇷');

      // Filtered query matching club by short name
      const psgSearch = await footballPortal.searchEntities('PSG');
      expect(psgSearch).toHaveLength(1);
      expect(psgSearch[0].id).toBe('52747');
      expect(psgSearch[0].deepLink).toBe('/football/club/52747');
    });
  });
});
