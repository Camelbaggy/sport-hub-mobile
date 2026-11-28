import { normalizeText } from '../portals/http';
import {
  getAllPortals,
  getEnabledPortals,
  registerPortal,
} from '../portals/registry';
import { footballPortal } from '../portals/football';
import { cyclingPortal } from '../portals/cycling';
import { chessPortal } from '../portals/chess';
import type { SportPortal } from '../portals/types';

describe('Portals & Registry Unit Tests', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  test('normalizeText handles accents & casing', () => {
    expect(normalizeText('Tadej Pogačar')).toBe('tadej pogacar');
    expect(normalizeText('Échecs')).toBe('echecs');
    expect(normalizeText('  Ligue 1 Conforama! ')).toBe('ligue 1 conforama!');
  });

  test('Portal Registry contains football, cycling, chess by default, filters enabled, and registers new portal', () => {
    const all = getAllPortals();
    const ids = all.map((p) => p.id);
    expect(ids).toContain('football');
    expect(ids).toContain('cycling');
    expect(ids).toContain('chess');

    const enabled = getEnabledPortals(['football', 'chess']);
    expect(enabled.map((p) => p.id)).toEqual(['football', 'chess']);

    // Empty array should return all
    expect(getEnabledPortals([])).toHaveLength(all.length);

    const tennisPortal: SportPortal = {
      id: 'tennis' as any,
      name: 'Tennis',
      shortName: 'Tennis',
      description: 'Tennis tournaments',
      icon: 'tennis',
      accentColor: '#333333',
      route: '/tennis',
      dataSources: {},
      fetchTodaySummary: async () => ({
        portalId: 'tennis' as any,
        updatedAt: null,
        liveCount: 0,
        todayCount: 0,
        headline: 'No matches',
        spoilerSafeHeadline: 'No matches',
        events: [],
      }),
      searchEntities: async () => [],
      notificationSchema: {
        availableEvents: [],
        fields: [],
        presets: [],
      },
    };

    registerPortal(tennisPortal);
    const updatedEnabled = getEnabledPortals(['tennis']);
    expect(updatedEnabled).toHaveLength(1);
    expect(updatedEnabled[0].id).toBe('tennis');
  });

  test('footballPortal.fetchTodaySummary parses etat_championnats.json fixture with spoilerSafeLabel', async () => {
    const mockEtat = {
      '2026-05-30': {
        statut: 'en_cours',
        maj: '2026-05-30T12:00:00Z',
        ligues: {
          fl1: { statut: 'en_cours', matchs: 10, termines: 4 },
          pl: { statut: 'complet', matchs: 10, termines: 10 },
        },
      },
    };

    jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('etat_championnats.json')) {
        return new Response(JSON.stringify(mockEtat), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    const summary = await footballPortal.fetchTodaySummary([]);
    expect(summary.portalId).toBe('football');
    expect(summary.todayCount).toBeGreaterThan(0);
    expect(summary.events.length).toBeGreaterThan(0);
    
    for (const ev of summary.events) {
      expect(ev).toHaveProperty('spoilerSafeLabel');
      expect(typeof ev.spoilerSafeLabel).toBe('string');
    }
  });

  test('cyclingPortal.fetchTodaySummary & searchEntities parse fixtures and perform accent-insensitive search', async () => {
    const mockIndex = {
      generated_at: '2026-05-30T10:00:00Z',
      races: [
        {
          id: 'tour-de-france-2026',
          name: 'Tour de France',
          country: 'France',
          flag: '🇫🇷',
          uci_class: 'WT',
          start_date: '2026-05-30',
          end_date: '2026-06-20',
          status: 'ongoing',
          leader: { id: 'pogacar', name: 'Tadej Pogačar', nationality: 'SLO' },
        },
      ],
    };

    const mockRiders = {
      riders: {
        pogacar: {
          name: 'Tadej Pogačar',
          nationality: 'Slovenia',
          team: 'UAE Team Emirates',
          flag: '🇸🇮',
          uci_rank: 1,
        },
      },
    };

    jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('index.json')) {
        return new Response(JSON.stringify(mockIndex), { status: 200 });
      }
      if (urlStr.includes('riders-2026.json')) {
        return new Response(JSON.stringify(mockRiders), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const summary = await cyclingPortal.fetchTodaySummary([]);
    expect(summary.portalId).toBe('cycling');
    expect(summary.events).toHaveLength(1);
    expect(summary.events[0].title).toBe('Tour de France');

    // Accent-insensitive search for "Pogacar"
    const searchResults = await cyclingPortal.searchEntities('Pogacar');
    expect(searchResults.length).toBeGreaterThan(0);
    const foundRider = searchResults.find((e) => e.name.includes('Pogačar'));
    expect(foundRider).toBeDefined();
    expect(foundRider?.name).toBe('Tadej Pogačar');
  });

  test('chessPortal.fetchTodaySummary & searchEntities parse fixtures and find Firouzja with Elo', async () => {
    const mockTournois = {
      maj: '2026-05-30T08:00:00Z',
      tournois: [
        {
          id: 'candidates-2026',
          nom: 'FIDE Candidates',
          categorie: 'fide',
          statut: 'en_cours',
          debut: '2026-05-25',
          lieu: 'Madrid',
          ronde_courante: 'Ronde 7',
          leader: { nom: 'Alireza Firouzja', score: 4.5 },
        },
      ],
    };

    const mockJoueurs = {
      joueurs: [
        {
          id: 'firouzja-alireza',
          nom: 'Alireza Firouzja',
          fed: 'FRA',
          drapeau: '🇫🇷',
          francais: true,
          titre: 'GM',
          elo: 2803,
          rang_monde: 3,
          rang_france: 1,
        },
      ],
    };

    jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('tournois/index.json')) {
        return new Response(JSON.stringify(mockTournois), { status: 200 });
      }
      if (urlStr.includes('joueurs/index.json')) {
        return new Response(JSON.stringify(mockJoueurs), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const summary = await chessPortal.fetchTodaySummary([]);
    expect(summary.portalId).toBe('chess');
    expect(summary.liveCount).toBe(1);
    expect(summary.events[0].title).toBe('FIDE Candidates');

    const searchResults = await chessPortal.searchEntities('Firouzja');
    expect(searchResults.length).toBeGreaterThan(0);
    const player = searchResults.find((e) => e.name.includes('Firouzja'));
    expect(player).toBeDefined();
    expect(player?.subtitle).toContain('2803 Elo');
  });

  test('Network failure resilience: fetch rejection returns safe fallbacks without throwing', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('Network failure'));

    // Football summary fallback
    const footSummary = await footballPortal.fetchTodaySummary([]);
    expect(footSummary).toBeDefined();
    expect(footSummary.portalId).toBe('football');
    expect(footSummary.events).toEqual([]);

    // Cycling search fallback
    const cyclingSearch = await cyclingPortal.searchEntities('Pogacar');
    expect(cyclingSearch).toEqual([]);

    // Chess summary fallback
    const chessSummary = await chessPortal.fetchTodaySummary([]);
    expect(chessSummary).toBeDefined();
    expect(chessSummary.portalId).toBe('chess');
    expect(chessSummary.events).toEqual([]);
  });
});
