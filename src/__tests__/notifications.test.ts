import {
  evaluateCriteria,
  matchesRule,
  describeRuleCriteria,
  validateRuleInput,
} from '../notifications/dsl';
import { getPortal } from '../portals/registry';
import { footballPortal } from '../portals/football';
import { cyclingPortal } from '../portals/cycling';
import { chessPortal } from '../portals/chess';
import type { MatchCriteria, NotificationRuleInput } from '../notifications/types';
import type { NotificationRuleCondition } from '../portals';

describe('Notifications DSL & Rules Unit Tests', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  describe('1. evaluateCriteria', () => {
    test('supports operators: eq, neq, in, includes, lte, gte, lt, gt', () => {
      const attributes = {
        sport: 'football',
        score: 3,
        status: 'live',
        tags: ['ucl', 'group'],
      };

      // eq
      expect(evaluateCriteria({ field: 'sport', op: 'eq', value: 'football' } as unknown as MatchCriteria, attributes)).toBe(true);
      expect(evaluateCriteria({ field: 'sport', op: 'eq', value: 'tennis' } as unknown as MatchCriteria, attributes)).toBe(false);

      // neq
      expect(evaluateCriteria({ field: 'sport', op: 'neq', value: 'tennis' } as unknown as MatchCriteria, attributes)).toBe(true);
      expect(evaluateCriteria({ field: 'sport', op: 'neq', value: 'football' } as unknown as MatchCriteria, attributes)).toBe(false);

      // in
      expect(evaluateCriteria({ field: 'status', op: 'in', value: ['live', 'finished'] } as unknown as MatchCriteria, attributes)).toBe(true);
      expect(evaluateCriteria({ field: 'status', op: 'in', value: ['upcoming'] } as unknown as MatchCriteria, attributes)).toBe(false);

      // includes
      expect(evaluateCriteria({ field: 'tags', op: 'includes', value: 'ucl' } as unknown as MatchCriteria, attributes)).toBe(true);
      expect(evaluateCriteria({ field: 'tags', op: 'includes', value: 'uefa' } as unknown as MatchCriteria, attributes)).toBe(false);

      // lte, gte, lt, gt
      expect(evaluateCriteria({ field: 'score', op: 'lte', value: 3 } as unknown as MatchCriteria, attributes)).toBe(true);
      expect(evaluateCriteria({ field: 'score', op: 'lt', value: 4 } as unknown as MatchCriteria, attributes)).toBe(true);
      expect(evaluateCriteria({ field: 'score', op: 'gte', value: 3 } as unknown as MatchCriteria, attributes)).toBe(true);
      expect(evaluateCriteria({ field: 'score', op: 'gt', value: 2 } as unknown as MatchCriteria, attributes)).toBe(true);
      expect(evaluateCriteria({ field: 'score', op: 'gt', value: 3 } as unknown as MatchCriteria, attributes)).toBe(false);
    });

    test('resolves dotted path teams.country on array of objects', () => {
      const attributes = {
        teams: [
          { name: 'PSG', country: 'FRA' },
          { name: 'Arsenal', country: 'ENG' },
        ],
      };

      expect(evaluateCriteria({ field: 'teams.country', op: 'eq', value: 'ENG' } as unknown as MatchCriteria, attributes)).toBe(true);
      expect(evaluateCriteria({ field: 'teams.country', op: 'eq', value: 'GER' } as unknown as MatchCriteria, attributes)).toBe(false);
    });

    test('normalizes accent and casing for strings ("Tadej Pogačar" vs "tadej pogacar")', () => {
      const attributes = {
        rider: 'Tadej Pogačar',
      };

      expect(evaluateCriteria({ field: 'rider', op: 'eq', value: 'tadej pogacar' } as unknown as MatchCriteria, attributes)).toBe(true);
      expect(evaluateCriteria({ field: 'rider', op: 'includes', value: 'pogacar' } as unknown as MatchCriteria, attributes)).toBe(true);
    });

    test('handles all vs any and nested criteria (all containing a sub-block any)', () => {
      const criteria: MatchCriteria = {
        all: [
          { field: 'category', op: 'eq', value: 'WT' } as unknown as MatchCriteria,
          {
            any: [
              { field: 'francais_top', op: 'lte', value: 5 } as unknown as MatchCriteria,
              { field: 'podium', op: 'eq', value: true } as unknown as MatchCriteria,
            ],
          },
        ],
      };

      const matchAttr = { category: 'WT', francais_top: 3, podium: false };
      const nonMatchAttr = { category: 'WT', francais_top: 10, podium: false };

      expect(evaluateCriteria(criteria, matchAttr)).toBe(true);
      expect(evaluateCriteria(criteria, nonMatchAttr)).toBe(false);
    });

    test('empty criteria {} evaluates to true', () => {
      expect(evaluateCriteria({}, { sport: 'football' })).toBe(true);
    });

    test('missing numeric values (null / undefined) with lte/gte evaluate to false', () => {
      const attributes = { score: null, rank: undefined };

      expect(evaluateCriteria({ field: 'score', op: 'lte', value: 5 } as unknown as MatchCriteria, attributes)).toBe(false);
      expect(evaluateCriteria({ field: 'rank', op: 'gte', value: 1 } as unknown as MatchCriteria, attributes)).toBe(false);
    });
  });

  describe('2. matchesRule with real portal presets', () => {
    test('Football preset foot-fr-ucl', () => {
      const portal = getPortal('football');
      const preset = portal?.notificationSchema.presets.find((p: { id: string }) => p.id === 'foot-fr-ucl');
      expect(preset).toBeDefined();

      const rule = {
        id: 'r1',
        userId: 'u1',
        name: 'Foot Rule',
        sport: 'football' as const,
        enabled: true,
        events: preset!.events,
        spoilerFree: false,
        matchCriteria: preset!.match,
        createdAt: '',
        updatedAt: '',
      };

      // Matches PSG–Arsenal in ucl goal event
      const eventMatch = {
        sport: 'football' as const,
        event_type: 'goal',
        attributes: {
          competition: 'ucl',
          teams: [{ name: 'PSG', country: 'FRA' }, { name: 'Arsenal', country: 'ENG' }],
        },
      };
      expect(matchesRule(rule, eventMatch)).toBe(true);

      // Does not match Real–Bayern in ucl (neither team is French)
      const eventRealBayern = {
        sport: 'football' as const,
        event_type: 'goal',
        attributes: {
          competition: 'ucl',
          teams: [{ name: 'Real Madrid', country: 'ESP' }, { name: 'Bayern', country: 'GER' }],
        },
      };
      expect(matchesRule(rule, eventRealBayern)).toBe(false);

      // Does not match PSG–OM in fl1
      const eventFl1 = {
        sport: 'football' as const,
        event_type: 'goal',
        attributes: {
          competition: 'fl1',
          teams: [{ name: 'PSG', country: 'FRA' }, { name: 'OM', country: 'FRA' }],
        },
      };
      expect(matchesRule(rule, eventFl1)).toBe(false);

      // Does not match if enabled: false
      const disabledRule = { ...rule, enabled: false };
      expect(matchesRule(disabledRule, eventMatch)).toBe(false);

      // Does not match if event_type is absent from rule.events (e.g. 'match_start')
      const wrongEvent = { ...eventMatch, event_type: 'match_start' };
      expect(matchesRule(rule, wrongEvent)).toBe(false);
    });

    test('Cycling preset cycling-fr-top10-wt', () => {
      const portal = getPortal('cycling');
      const preset = portal?.notificationSchema.presets.find((p: { id: string }) => p.id === 'cycling-fr-top10-wt');
      expect(preset).toBeDefined();

      const rule = {
        id: 'r2',
        userId: 'u1',
        name: 'Cycling Rule',
        sport: 'cycling' as const,
        enabled: true,
        events: preset!.events,
        spoilerFree: false,
        matchCriteria: preset!.match,
        createdAt: '',
        updatedAt: '',
      };

      // Matches WT with francais_top: 8
      const matchEv = {
        sport: 'cycling' as const,
        event_type: 'french_top10',
        attributes: {
          categorie: 'WT',
          francais_top: 8,
        },
      };
      expect(matchesRule(rule, matchEv)).toBe(true);

      // Does not match .1 with francais_top: 3
      const nonMatchCat = {
        sport: 'cycling' as const,
        event_type: 'french_top10',
        attributes: {
          categorie: '.1',
          francais_top: 3,
        },
      };
      expect(matchesRule(rule, nonMatchCat)).toBe(false);

      // Does not match WT with francais_top: 15 (exceeds lte 10)
      const nonMatchRank = {
        sport: 'cycling' as const,
        event_type: 'french_top10',
        attributes: {
          categorie: 'WT',
          francais_top: 15,
        },
      };
      expect(matchesRule(rule, nonMatchRank)).toBe(false);
    });

    test('Chess presets chess-fr-fide-super and chess-eval-swing', () => {
      const portal = getPortal('chess');
      
      // chess-fr-fide-super
      const presetSuper = portal?.notificationSchema.presets.find((p: { id: string }) => p.id === 'chess-fr-fide-super');
      expect(presetSuper).toBeDefined();

      const ruleSuper = {
        id: 'r3',
        userId: 'u1',
        name: 'Chess Super',
        sport: 'chess' as const,
        enabled: true,
        events: presetSuper!.events,
        spoilerFree: false,
        matchCriteria: presetSuper!.match,
        createdAt: '',
        updatedAt: '',
      };

      expect(
        matchesRule(ruleSuper, {
          sport: 'chess',
          event_type: 'game_result',
          attributes: { fed: 'FRA', categorie: 'super' },
        })
      ).toBe(true);

      expect(
        matchesRule(ruleSuper, {
          sport: 'chess',
          event_type: 'game_result',
          attributes: { fed: 'USA', categorie: 'super' },
        })
      ).toBe(false);

      // chess-eval-swing
      const presetSwing = portal?.notificationSchema.presets.find((p: { id: string }) => p.id === 'chess-eval-swing');
      expect(presetSwing).toBeDefined();

      const ruleSwing = {
        id: 'r4',
        userId: 'u1',
        name: 'Chess Swing',
        sport: 'chess' as const,
        enabled: true,
        events: presetSwing!.events,
        spoilerFree: false,
        matchCriteria: presetSwing!.match,
        createdAt: '',
        updatedAt: '',
      };

      expect(
        matchesRule(ruleSwing, {
          sport: 'chess',
          event_type: 'eval_swing',
          attributes: { tournant_cp: 333 },
        })
      ).toBe(true);

      expect(
        matchesRule(ruleSwing, {
          sport: 'chess',
          event_type: 'eval_swing',
          attributes: { tournant_cp: 150 },
        })
      ).toBe(false);
    });
  });

  describe('3. describeRuleCriteria', () => {
    test('renders readable French description with SportNotificationSchema', () => {
      const portal = getPortal('football');
      const schema = portal?.notificationSchema;

      const criteria: MatchCriteria = {
        all: [
          { field: 'competition', op: 'eq', value: 'ucl' } as unknown as MatchCriteria,
          { field: 'status', op: 'eq', value: 'live' } as unknown as MatchCriteria,
        ],
      };

      const description = describeRuleCriteria(criteria, schema);
      expect(description).toContain('Ligue des champions');
      expect(description).toContain('ET');
    });

    test('renders default description for empty criteria', () => {
      expect(describeRuleCriteria({})).toBe('Tous les événements');
    });
  });

  describe('4. validateRuleInput', () => {
    test('valid rule input returns valid: true', () => {
      const input: NotificationRuleInput = {
        name: 'Alerte Buts',
        sport: 'football',
        events: ['goal'],
        matchCriteria: {
          all: [{ field: 'competition', op: 'eq', value: 'ucl' } as unknown as MatchCriteria],
        },
      };

      const result = validateRuleInput(input);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    test('invalid rule input catches empty name, empty events, and empty condition value', () => {
      const inputMissingName: NotificationRuleInput = {
        name: '   ',
        sport: 'football',
        events: ['goal'],
        matchCriteria: {
          all: [{ field: 'competition', op: 'eq', value: 'ucl' } as unknown as MatchCriteria],
        },
      };
      const res1 = validateRuleInput(inputMissingName);
      expect(res1.valid).toBe(false);
      expect(res1.errors.some((e) => e.includes('nom'))).toBe(true);

      const inputEmptyEvents: NotificationRuleInput = {
        name: 'Test',
        sport: 'football',
        events: [],
        matchCriteria: {
          all: [{ field: 'competition', op: 'eq', value: 'ucl' } as unknown as MatchCriteria],
        },
      };
      const res2 = validateRuleInput(inputEmptyEvents);
      expect(res2.valid).toBe(false);
      expect(res2.errors.some((e) => e.includes('événement'))).toBe(true);

      const inputEmptyValue: NotificationRuleInput = {
        name: 'Test',
        sport: 'football',
        events: ['goal'],
        matchCriteria: {
          all: [{ field: 'competition', op: 'eq', value: '' } as unknown as MatchCriteria],
        },
      };
      const res3 = validateRuleInput(inputEmptyValue);
      expect(res3.valid).toBe(false);
      expect(res3.errors.some((e) => e.includes('valeur'))).toBe(true);
    });
  });
});
