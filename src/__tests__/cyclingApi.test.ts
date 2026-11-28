import {
  CYCLING_BASES,
  JERSEY_META,
  buildRaceDeepLink,
  buildRiderDeepLink,
  fetchAllAvailableSeasons,
  fetchArchiveIndex,
  fetchLiveSeasons,
  fetchRaceDetail,
  fetchRanking,
  fetchRiderCareer,
  fetchRiderUnified,
  fetchSeasonIndex,
  flagCodeToEmoji,
  formatGapSeconds,
  formatRank,
  formatStageChip,
  formatStageType,
  formatTimeSeconds,
  getCategoryMeta,
} from '../portals/cycling/api';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Cycling API Unit Tests', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Formatting helpers', () => {
    describe('formatTimeSeconds', () => {
      test('formats valid seconds into H:MM:SS', () => {
        expect(formatTimeSeconds(0)).toBe('0:00:00');
        expect(formatTimeSeconds(13201)).toBe('3:40:01');
        expect(formatTimeSeconds(65)).toBe('0:01:05');
      });

      test('returns em-dash for null, undefined, negative, or non-finite values', () => {
        expect(formatTimeSeconds(null)).toBe('—');
        expect(formatTimeSeconds(undefined)).toBe('—');
        expect(formatTimeSeconds(-5)).toBe('—');
        expect(formatTimeSeconds(Number.NaN)).toBe('—');
      });
    });

    describe('formatGapSeconds', () => {
      test('formats zero gap as m.t. and positive gaps with + prefix', () => {
        expect(formatGapSeconds(0)).toBe('m.t.');
        expect(formatGapSeconds(6)).toBe('+0:06');
        expect(formatGapSeconds(386)).toBe('+6:26');
        expect(formatGapSeconds(3665)).toBe('+1:01:05');
      });

      test('returns em-dash for null, undefined, or negative gaps', () => {
        expect(formatGapSeconds(null)).toBe('—');
        expect(formatGapSeconds(undefined)).toBe('—');
        expect(formatGapSeconds(-10)).toBe('—');
      });
    });

    describe('formatRank', () => {
      test('formats French ordinal ranks', () => {
        expect(formatRank(1)).toBe('1er');
        expect(formatRank(2)).toBe('2e');
        expect(formatRank(10)).toBe('10e');
      });

      test('returns em-dash for null, undefined, or invalid ranks', () => {
        expect(formatRank(null)).toBe('—');
        expect(formatRank(undefined)).toBe('—');
        expect(formatRank(0)).toBe('—');
        expect(formatRank(-3)).toBe('—');
      });
    });

    describe('formatStageChip', () => {
      test('formats one-day races, prologues, and numbered stages', () => {
        expect(formatStageChip(null)).toBe('Course');
        expect(formatStageChip(undefined)).toBe('Course');
        expect(formatStageChip(0)).toBe('Prol.');
        expect(formatStageChip(6)).toBe('É6');
        expect(formatStageChip(-1)).toBe('Course');
      });
    });

    describe('formatStageType', () => {
      test('formats known stage types and falls back gracefully', () => {
        expect(formatStageType('itt')).toBe('Contre-la-montre');
        expect(formatStageType('ITT')).toBe('Contre-la-montre');
        expect(formatStageType('ttt')).toBe('CLM par équipes');
        expect(formatStageType('road')).toBe('En ligne');
        expect(formatStageType(null)).toBe('En ligne');
        expect(formatStageType('gravel')).toBe('gravel');
      });
    });

    describe('flagCodeToEmoji', () => {
      test('converts 2-letter ISO codes, British subdivisions, and 3-letter UCI codes', () => {
        expect(flagCodeToEmoji('fr')).toBe('🇫🇷');
        expect(flagCodeToEmoji('si')).toBe('🇸🇮');
        expect(flagCodeToEmoji('gb-eng')).toBe('🏴󠁧󠁢󠁥󠁮󠁧󠁿');
        expect(flagCodeToEmoji('FRA')).toBe('🇫🇷');
        expect(flagCodeToEmoji('SLO')).toBe('🇸🇮');
        expect(flagCodeToEmoji('NED')).toBe('🇳🇱');
        expect(flagCodeToEmoji('GER')).toBe('🇩🇪');
        expect(flagCodeToEmoji('SUI')).toBe('🇨🇭');
        expect(flagCodeToEmoji('DEN')).toBe('🇩🇰');
        expect(flagCodeToEmoji('RSA')).toBe('🇿🇦');
      });

      test('passes through emojis and returns checkered flag for historical or unknown codes', () => {
        expect(flagCodeToEmoji('🇫🇷')).toBe('🇫🇷');
        expect(flagCodeToEmoji('h-urs')).toBe('🏁');
        expect(flagCodeToEmoji('ZZZ')).toBe('🏁');
        expect(flagCodeToEmoji('UNKNOWN')).toBe('🏁');
        expect(flagCodeToEmoji('')).toBe('🏁');
        expect(flagCodeToEmoji(null)).toBe('🏁');
        expect(flagCodeToEmoji(undefined)).toBe('🏁');
      });
    });
  });

  describe('Metadata & Deep Links', () => {
    describe('getCategoryMeta', () => {
      test('returns expected metadata for all standard categories', () => {
        expect(getCategoryMeta('WT')).toMatchObject({
          key: 'WT',
          label: 'WorldTour',
          shortLabel: 'WT',
        });
        expect(getCategoryMeta('Pro')).toMatchObject({
          key: 'Pro',
          label: 'ProSeries',
          shortLabel: 'Pro',
        });
        expect(getCategoryMeta('FDJ')).toMatchObject({
          key: 'FDJ',
          label: 'FDJ United Series',
          shortLabel: 'FDJ',
        });
        expect(getCategoryMeta('.1')).toMatchObject({
          key: '.1',
          label: 'Classe 1 (.1)',
          shortLabel: '.1',
        });
        expect(getCategoryMeta('.2')).toMatchObject({
          key: '.2',
          label: 'Classe 2 (.2)',
          shortLabel: '.2',
        });
        expect(getCategoryMeta('Champ.')).toMatchObject({
          key: 'Champ.',
          label: 'Championnats',
          shortLabel: 'Champ.',
        });
      });

      test('supports aliases and returns neutral fallback for unknown categories', () => {
        expect(getCategoryMeta('worldtour').key).toBe('WT');
        expect(getCategoryMeta('1.1').key).toBe('.1');
        expect(getCategoryMeta('2.2').key).toBe('.2');

        expect(getCategoryMeta('NC')).toMatchObject({
          key: '.2',
          label: 'NC',
          shortLabel: 'NC',
          bgHex: '#475569',
        });
        expect(getCategoryMeta(null)).toMatchObject({
          key: '.2',
          label: 'Course UCI',
          shortLabel: 'UCI',
        });
      });
    });

    describe('JERSEY_META', () => {
      test('defines metadata for gc, points, mountain, and youth jerseys', () => {
        expect(Object.keys(JERSEY_META).sort()).toEqual(['gc', 'mountain', 'points', 'youth']);
        expect(JERSEY_META.gc).toMatchObject({ key: 'gc', label: 'Général', colorHex: '#FACC15' });
        expect(JERSEY_META.points).toMatchObject({ key: 'points', label: 'Points', colorHex: '#22C55E' });
        expect(JERSEY_META.mountain).toMatchObject({
          key: 'mountain',
          label: 'Montagne',
          isPolkaDot: true,
        });
        expect(JERSEY_META.youth).toMatchObject({ key: 'youth', label: 'Jeune' });
      });
    });

    describe('buildRaceDeepLink & buildRiderDeepLink', () => {
      test('builds race deep links with and without query options', () => {
        expect(buildRaceDeepLink('paris-roubaix')).toBe('/cycling/race/paris-roubaix');
        expect(
          buildRaceDeepLink('tour de france', {
            season: 2025,
            source: 'archive',
            stage: 14,
          }),
        ).toBe('/cycling/race/tour%20de%20france?season=2025&source=archive&stage=14');
        expect(
          buildRaceDeepLink('criterium-du-dauphine', {
            season: 2026,
            stage: 'final',
          }),
        ).toBe('/cycling/race/criterium-du-dauphine?season=2026&stage=final');
      });

      test('builds rider deep links with and without season option', () => {
        expect(buildRiderDeepLink('pogacar-tadej')).toBe('/cycling/rider/pogacar-tadej');
        expect(buildRiderDeepLink('pogacar-tadej', { season: 2025 })).toBe(
          '/cycling/rider/pogacar-tadej?season=2025',
        );
        expect(buildRiderDeepLink('van aert/wout')).toBe('/cycling/rider/van%20aert%2Fwout');
      });
    });
  });

  describe('API Fetchers', () => {
    describe('fetchAllAvailableSeasons', () => {
      test('merges live and archive seasons, deduplicates with live winning, marks isCurrent, and sorts descending', async () => {
        const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
          const u = String(url);
          if (u === `${CYCLING_BASES.live}/seasons.json`) {
            return jsonResponse({ current: 2026, available: [2027, 2026] });
          }
          if (u === `${CYCLING_BASES.archives}/index.json`) {
            return jsonResponse({
              generated_at: '2026-01-10T00:00:00Z',
              seasons: [
                { season: 2026, complete: false, races: 12 },
                { season: 2025, complete: true, races: 85 },
                { season: 2024, complete: true, races: 82 },
              ],
            });
          }
          return jsonResponse({}, 404);
        });

        const seasons = await fetchAllAvailableSeasons();
        expect(fetchSpy).toHaveBeenCalledTimes(2);
        expect(seasons).toEqual([
          { season: 2027, source: 'live', isCurrent: false, racesCount: undefined },
          { season: 2026, source: 'live', isCurrent: true, racesCount: 12 },
          { season: 2025, source: 'archive', isCurrent: false, racesCount: 85 },
          { season: 2024, source: 'archive', isCurrent: false, racesCount: 82 },
        ]);
      });

      test('returns fallback live 2026 season on total network error', async () => {
        jest.spyOn(global, 'fetch').mockRejectedValue(new Error('Network down'));

        const seasons = await fetchAllAvailableSeasons();
        expect(seasons).toEqual([{ season: 2026, source: 'live', isCurrent: true }]);
      });
    });

    describe('fetchSeasonIndex', () => {
      test('fetches default live index.json, explicit live index-2027.json, and archive index.json', async () => {
        const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
          const u = String(url);
          if (u === `${CYCLING_BASES.live}/index.json`) {
            return jsonResponse({ season: 2026, races: [{ id: 'paris-nice', name: 'Paris-Nice' }] });
          }
          if (u === `${CYCLING_BASES.live}/index-2027.json`) {
            return jsonResponse({ season: 2027, races: [{ id: 'tour-down-under', name: 'Tour Down Under' }] });
          }
          if (u === `${CYCLING_BASES.archives}/2025/index.json`) {
            return jsonResponse({
              season: 2025,
              archive: true,
              races: [{ id: 'tour-de-france', name: 'Tour de France' }],
            });
          }
          return jsonResponse({}, 404);
        });

        const defaultLive = await fetchSeasonIndex();
        expect(defaultLive?.season).toBe(2026);
        expect(defaultLive?.races?.[0].id).toBe('paris-nice');

        const explicitLive = await fetchSeasonIndex(2027, 'live');
        expect(explicitLive?.season).toBe(2027);
        expect(explicitLive?.races?.[0].id).toBe('tour-down-under');

        const archiveIndex = await fetchSeasonIndex(2025, 'archive');
        expect(archiveIndex?.season).toBe(2025);
        expect(archiveIndex?.archive).toBe(true);
        expect(archiveIndex?.races?.[0].id).toBe('tour-de-france');

        expect(fetchSpy).toHaveBeenCalledTimes(3);
      });
    });

    describe('fetchRaceDetail', () => {
      test('handles live race with explicit null fields', async () => {
        const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
          if (String(url) === `${CYCLING_BASES.live}/races/paris-roubaix.json`) {
            return jsonResponse({
              id: 'paris-roubaix',
              name: 'Paris-Roubaix',
              season: 2026,
              stages_total: null,
              winner: { id: 'van-der-poel-mathieu', name: 'Mathieu van der Poel', team: null },
              leader: null,
              best_french: null,
              final: null,
              stages: [
                {
                  number: null,
                  type: 'road',
                  start: 'Compiègne',
                  finish: 'Roubaix',
                  ai_summary: null,
                  results: {
                    stage: [
                      {
                        rank: 1,
                        status: null,
                        bib: 1,
                        rider_id: 'van-der-poel-mathieu',
                        time_s: 19500,
                        gap_s: 0,
                        bonus_s: null,
                      },
                    ],
                  },
                },
              ],
            });
          }
          return jsonResponse({}, 404);
        });

        const detail = await fetchRaceDetail('paris-roubaix');
        expect(detail).not.toBeNull();
        expect(detail?.id).toBe('paris-roubaix');
        expect(detail?.leader).toBeNull();
        expect(detail?.stages?.[0].number).toBeNull();
        expect(detail?.stages?.[0].results?.stage?.[0].status).toBeNull();
        expect(fetchSpy).toHaveBeenCalledTimes(1);
      });

      test('handles compacted archive race with omitted null keys', async () => {
        const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
          if (String(url) === `${CYCLING_BASES.archives}/2024/races/tour-de-france.json`) {
            return jsonResponse({
              id: 'tour-de-france',
              name: 'Tour de France',
              season: 2024,
              stages: [
                {
                  number: 1,
                  type: 'road',
                  results: {
                    stage: [{ rank: 1, rider_id: 'bardet-romain', time_s: 18420 }],
                  },
                },
              ],
            });
          }
          return jsonResponse({}, 404);
        });

        const detail = await fetchRaceDetail('tour-de-france', { season: 2024, source: 'archive' });
        expect(detail).not.toBeNull();
        expect(detail?.season).toBe(2024);
        expect(detail?.winner).toBeUndefined();
        expect(detail?.stages?.[0].results?.stage?.[0].gap_s).toBeUndefined();
        expect(fetchSpy).toHaveBeenCalledWith(
          `${CYCLING_BASES.archives}/2024/races/tour-de-france.json`,
          expect.any(Object),
        );
      });

      test('falls back automatically from live to archive when season is provided', async () => {
        const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
          const u = String(url);
          if (u === `${CYCLING_BASES.live}/races/giro-d-italia.json`) {
            return jsonResponse({}, 404);
          }
          if (u === `${CYCLING_BASES.archives}/2024/races/giro-d-italia.json`) {
            return jsonResponse({
              id: 'giro-d-italia',
              name: "Giro d'Italia",
              season: 2024,
            });
          }
          return jsonResponse({}, 404);
        });

        const detail = await fetchRaceDetail('giro-d-italia', { season: 2024 });
        expect(detail).toMatchObject({
          id: 'giro-d-italia',
          name: "Giro d'Italia",
          season: 2024,
        });
        expect(fetchSpy).toHaveBeenCalledTimes(2);
      });
    });

    describe('fetchRanking', () => {
      test('fetches default live ranking.json and explicit archive ranking.json', async () => {
        const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
          const u = String(url);
          if (u === `${CYCLING_BASES.live}/ranking.json`) {
            return jsonResponse({
              season: 2026,
              rows: [{ rank: 1, rider: 'Tadej Pogačar', name: 'Tadej Pogačar', points: 11200, rider_id: 'pogacar-tadej' }],
            });
          }
          if (u === `${CYCLING_BASES.archives}/2024/ranking.json`) {
            return jsonResponse({
              season: 2024,
              rows: [{ rank: 1, rider: 'Tadej Pogačar', name: 'Tadej Pogačar', points: 11655, rider_id: 'pogacar-tadej' }],
            });
          }
          return jsonResponse({}, 404);
        });

        const liveRanking = await fetchRanking();
        expect(liveRanking?.season).toBe(2026);
        expect(liveRanking?.rows?.[0].points).toBe(11200);

        const archiveRanking = await fetchRanking({ season: 2024, source: 'archive' });
        expect(archiveRanking?.season).toBe(2024);
        expect(archiveRanking?.rows?.[0].points).toBe(11655);

        expect(fetchSpy).toHaveBeenCalledTimes(2);
      });
    });

    describe('fetchRiderUnified', () => {
      test('merges riders-2026.json profile with archives/carrieres/p.json career history sorted descending', async () => {
        const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
          const u = String(url);
          if (u === `${CYCLING_BASES.live}/riders-2026.json`) {
            return jsonResponse({
              season: 2026,
              races: {
                'strade-bianche': { name: 'Strade Bianche', category: 'WT' },
              },
              riders: {
                'pogacar-tadej': {
                  name: 'Tadej Pogačar',
                  nationality: 'SLO',
                  flag: 'si',
                  team: 'UAE Team Emirates XRG',
                  birth_date: '1998-09-21',
                  age: 27,
                  is_french: false,
                  uci_rank: 1,
                  uci_points: 11200,
                  stats: { wins: 8, podiums: 11, top10: 14, race_days: 22 },
                  results: [
                    { date: '2026-03-07', race_id: 'strade-bianche', rank: 1, uci_points: 400 },
                  ],
                  best: [
                    { date: '2026-03-07', race_id: 'strade-bianche', rank: 1, uci_points: 400 },
                  ],
                },
              },
            });
          }
          if (u === `${CYCLING_BASES.archives}/carrieres/p.json`) {
            return jsonResponse({
              'pogacar-tadej': {
                name: 'Tadej Pogačar',
                nationality: 'SLO',
                flag: 'si',
                birth_date: '1998-09-21',
                seasons: {
                  '2024': {
                    team: 'UAE Team Emirates',
                    uci_rank: 1,
                    uci_points: 11655,
                    stats: { wins: 25 },
                    results: [{ date: '2024-07-21', race_id: 'tour-de-france', classification: 'gc', rank: 1 }],
                  },
                  '2025': {
                    team: 'UAE Team Emirates XRG',
                    uci_rank: 1,
                    uci_points: 11400,
                    stats: { wins: 20 },
                    results: [{ date: '2025-07-27', race_id: 'tour-de-france', classification: 'gc', rank: 1 }],
                  },
                },
              },
            });
          }
          return jsonResponse({}, 404);
        });

        const profile = await fetchRiderUnified('pogacar-tadej');
        expect(profile).not.toBeNull();
        expect(profile?.id).toBe('pogacar-tadej');
        expect(profile?.name).toBe('Tadej Pogačar');
        expect(profile?.isFrench).toBe(false);
        expect(profile?.currentSeason).toBe(2026);
        expect(profile?.uciRank).toBe(1);
        expect(profile?.currentStats.wins).toBe(8);
        expect(profile?.bestResults).toHaveLength(1);
        expect(profile?.raceCatalog['strade-bianche']?.name).toBe('Strade Bianche');
        expect(profile?.careerSeasons.map((s) => s.season)).toEqual([2026, 2025, 2024]);
        expect(profile?.careerSeasons[0].source).toBe('live');
        expect(profile?.careerSeasons[1].source).toBe('archive');
        expect(profile?.careerSeasons[2].stats.wins).toBe(25);
        expect(fetchSpy).toHaveBeenCalledTimes(2);
      });

      test('falls back to ranking.json when rider is absent from both riders and carrieres', async () => {
        jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
          const u = String(url);
          if (u === `${CYCLING_BASES.live}/riders-2026.json`) {
            return jsonResponse({ season: 2026, races: {}, riders: {} });
          }
          if (u === `${CYCLING_BASES.archives}/carrieres/l.json`) {
            return jsonResponse({});
          }
          if (u === `${CYCLING_BASES.live}/ranking.json`) {
            return jsonResponse({
              season: 2026,
              rows: [
                {
                  rank: 42,
                  rider: 'Paul Lapeira',
                  name: 'Paul Lapeira',
                  nationality: 'FRA',
                  team: 'Decathlon AG2R La Mondiale',
                  birth_date: '2000-05-25',
                  points: 1450,
                  rider_id: 'lapeira-paul',
                },
              ],
            });
          }
          return jsonResponse({}, 404);
        });

        const profile = await fetchRiderUnified('lapeira-paul');
        expect(profile).not.toBeNull();
        expect(profile).toMatchObject({
          id: 'lapeira-paul',
          name: 'Paul Lapeira',
          nationality: 'FRA',
          isFrench: true,
          team: 'Decathlon AG2R La Mondiale',
          uciRank: 42,
          uciPoints: 1450,
          currentSeason: 2026,
        });
        expect(profile?.careerSeasons).toHaveLength(1);
        expect(profile?.careerSeasons[0]).toMatchObject({
          season: 2026,
          source: 'live',
          uci_rank: 42,
          uci_points: 1450,
        });
      });

      test('returns null when rider is not found in riders, carrieres, or ranking', async () => {
        jest.spyOn(global, 'fetch').mockImplementation(async () => jsonResponse({}, 404));

        const profile = await fetchRiderUnified('unknown-rider');
        expect(profile).toBeNull();
      });
    });

    describe('Network failure resilience', () => {
      test('returns null safely without throwing when fetch rejects', async () => {
        jest.spyOn(global, 'fetch').mockRejectedValue(new Error('Offline'));

        await expect(fetchLiveSeasons()).resolves.toBeNull();
        await expect(fetchArchiveIndex()).resolves.toBeNull();
        await expect(fetchSeasonIndex()).resolves.toBeNull();
        await expect(fetchRaceDetail('paris-roubaix', { season: 2026 })).resolves.toBeNull();
        await expect(fetchRanking({ season: 2025 })).resolves.toBeNull();
        await expect(fetchRiderCareer('pogacar-tadej')).resolves.toBeNull();
        await expect(fetchRiderUnified('pogacar-tadej')).resolves.toBeNull();
      });
    });
  });
});
