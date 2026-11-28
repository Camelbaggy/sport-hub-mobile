export type DslOperator =
  | 'eq'
  | 'neq'
  | 'in'
  | 'includes'
  | 'lte'
  | 'gte'
  | 'lt'
  | 'gt';

export interface DslCondition {
  field: string;
  op: DslOperator;
  value: unknown;
}

export interface DslCriteriaGroup {
  all?: DslCriteriaNode[];
  any?: DslCriteriaNode[];
}

export type DslCriteriaNode = DslCondition | DslCriteriaGroup;

export interface WebhookEventPayload {
  event_key: string;
  sport: string;
  event_type: string;
  title: string;
  body: string;
  spoiler_safe_title: string;
  spoiler_safe_body: string;
  deep_link?: string;
  is_live?: boolean;
  occurred_at?: string;
  attributes: Record<string, unknown>;
}

export interface NotificationContent {
  title: string;
  body: string;
}

/**
 * Normalizes strings by decomposing accents (NFD), stripping combining marks,
 * trimming surrounding whitespace, and lowercasing.
 */
export function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function resolveSegment(current: unknown, segment: string): unknown[] {
  if (current === null || current === undefined) {
    return [];
  }
  if (Array.isArray(current)) {
    const collected: unknown[] = [];
    for (const item of current) {
      collected.push(...resolveSegment(item, segment));
    }
    return collected;
  }
  if (isPlainObject(current) && Object.prototype.hasOwnProperty.call(current, segment)) {
    const val = current[segment];
    return val === undefined ? [] : [val];
  }
  return [];
}

/**
 * Resolves a field path inside `attributes`.
 * Supports direct flat keys (e.g., `attributes['teams.country']`) as well as
 * dotted paths across nested objects and arrays of objects
 * (e.g., `teams: [{ name: 'PSG', country: 'FRA' }]` with `'teams.country'` -> `['FRA']`).
 */
export function resolveField(attributes: Record<string, unknown>, path: string): unknown {
  if (!attributes || typeof path !== 'string' || path.length === 0) {
    return undefined;
  }

  if (Object.prototype.hasOwnProperty.call(attributes, path)) {
    return attributes[path];
  }

  const segments = path.split('.').filter((s) => s.length > 0);
  if (segments.length === 0) {
    return undefined;
  }

  let currentValues: unknown[] = [attributes];
  for (const segment of segments) {
    const nextValues: unknown[] = [];
    for (const item of currentValues) {
      nextValues.push(...resolveSegment(item, segment));
    }
    if (nextValues.length === 0) {
      return undefined;
    }
    currentValues = nextValues;
  }

  // Flatten one level if the path traversed an array or yielded multiple values
  if (currentValues.length === 1) {
    return currentValues[0];
  }

  const flattened: unknown[] = [];
  for (const val of currentValues) {
    if (Array.isArray(val)) {
      flattened.push(...val);
    } else {
      flattened.push(val);
    }
  }
  return flattened;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length === 0) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function scalarsEqual(left: unknown, right: unknown): boolean {
  if (typeof left === 'string' && typeof right === 'string') {
    return normalizeText(left) === normalizeText(right);
  }
  if (typeof left === 'number' && typeof right === 'number') {
    return !Number.isNaN(left) && !Number.isNaN(right) && left === right;
  }
  if (typeof left === 'boolean' && typeof right === 'boolean') {
    return left === right;
  }
  if (left === null || left === undefined || right === null || right === undefined) {
    return left === right;
  }
  if (typeof left === 'string' || typeof right === 'string') {
    return normalizeText(String(left)) === normalizeText(String(right));
  }
  return left === right;
}

function scalarIncludes(candidate: unknown, target: unknown): boolean {
  if (candidate === null || candidate === undefined || target === null || target === undefined) {
    return false;
  }
  if (typeof candidate === 'string') {
    const normCandidate = normalizeText(candidate);
    const normTarget = normalizeText(String(target));
    return normTarget.length > 0 ? normCandidate.includes(normTarget) : normCandidate === '';
  }
  return scalarsEqual(candidate, target);
}

function compareNumeric(
  actual: unknown,
  target: unknown,
  op: 'lte' | 'gte' | 'lt' | 'gt',
): boolean {
  const numTarget = toFiniteNumber(target);
  if (numTarget === null) {
    return false;
  }

  const checkScalar = (val: unknown): boolean => {
    const numVal = toFiniteNumber(val);
    if (numVal === null) return false;
    switch (op) {
      case 'lte':
        return numVal <= numTarget;
      case 'gte':
        return numVal >= numTarget;
      case 'lt':
        return numVal < numTarget;
      case 'gt':
        return numVal > numTarget;
    }
  };

  if (Array.isArray(actual)) {
    return actual.some(checkScalar);
  }
  return checkScalar(actual);
}

export function evaluateCondition(
  condition: DslCondition,
  attributes: Record<string, unknown>,
): boolean {
  const actual = resolveField(attributes, condition.field);
  const target = condition.value;

  switch (condition.op) {
    case 'eq': {
      if (Array.isArray(actual)) {
        return actual.some((item) => scalarsEqual(item, target));
      }
      if (actual === undefined) {
        return false;
      }
      return scalarsEqual(actual, target);
    }

    case 'neq': {
      if (Array.isArray(actual)) {
        return !actual.some((item) => scalarsEqual(item, target));
      }
      if (actual === undefined) {
        return true;
      }
      return !scalarsEqual(actual, target);
    }

    case 'in': {
      const targetList = Array.isArray(target) ? target : [target];
      if (Array.isArray(actual)) {
        return actual.some((item) => targetList.some((t) => scalarsEqual(item, t)));
      }
      if (actual === undefined) {
        return false;
      }
      return targetList.some((t) => scalarsEqual(actual, t));
    }

    case 'includes': {
      if (Array.isArray(actual)) {
        return actual.some((item) => scalarIncludes(item, target));
      }
      if (actual === undefined) {
        return false;
      }
      return scalarIncludes(actual, target);
    }

    case 'lte':
    case 'gte':
    case 'lt':
    case 'gt':
      return compareNumeric(actual, target, condition.op);

    default:
      return false;
  }
}

function isCondition(node: unknown): node is DslCondition {
  return (
    isPlainObject(node) &&
    typeof node.field === 'string' &&
    typeof node.op === 'string'
  );
}

/**
 * Evaluates a `match_criteria` DSL expression (`{ all?: [...], any?: [...] }`, recursive)
 * against an event's `attributes` object.
 * Empty criteria (`{}`) returns `true`.
 */
export function evaluateMatchCriteria(
  criteria: unknown,
  attributes: Record<string, unknown>,
): boolean {
  if (criteria === null || criteria === undefined) {
    return true;
  }
  if (!isPlainObject(criteria)) {
    return false;
  }

  if (isCondition(criteria)) {
    return evaluateCondition(criteria, attributes);
  }

  const hasAll = Array.isArray(criteria.all);
  const hasAny = Array.isArray(criteria.any);

  if (!hasAll && !hasAny) {
    // Empty object `{}` matches everything
    return Object.keys(criteria).length === 0;
  }

  let result = true;
  if (hasAll) {
    const allNodes = criteria.all as unknown[];
    result = result && allNodes.every((node) => evaluateMatchCriteria(node, attributes));
  }
  if (hasAny) {
    const anyNodes = criteria.any as unknown[];
    result =
      result &&
      (anyNodes.length === 0
        ? true
        : anyNodes.some((node) => evaluateMatchCriteria(node, attributes)));
  }

  return result;
}

function parseTimeToMinutes(hhmm: string): number | null {
  if (typeof hhmm !== 'string') return null;
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

/**
 * Checks whether `nowUtc` (adjusted by `tzOffsetMinutes`) falls within the user's
 * Do Not Disturb (DND) window.
 * Supports same-day windows (e.g. 13:00 -> 15:00) and overnight windows (e.g. 23:00 -> 07:00).
 * Returns `false` if DND is disabled or if `dndAllowLiveExceptions && isLive`.
 */
export function isWithinDndWindow(
  nowUtc: Date,
  dndEnabled: boolean,
  dndStart: string,
  dndEnd: string,
  dndAllowLiveExceptions: boolean,
  isLive: boolean,
  tzOffsetMinutes = 0,
): boolean {
  if (!dndEnabled) {
    return false;
  }
  if (dndAllowLiveExceptions && isLive) {
    return false;
  }

  const startMinutes = parseTimeToMinutes(dndStart);
  const endMinutes = parseTimeToMinutes(dndEnd);
  if (startMinutes === null || endMinutes === null) {
    return false;
  }

  if (startMinutes === endMinutes) {
    return false;
  }

  const totalMinutesInDay = 24 * 60;
  const utcMinutes = nowUtc.getUTCHours() * 60 + nowUtc.getUTCMinutes();
  const localMinutes =
    (((utcMinutes + tzOffsetMinutes) % totalMinutesInDay) + totalMinutesInDay) %
    totalMinutesInDay;

  if (startMinutes < endMinutes) {
    // Same-day window: [start, end)
    return localMinutes >= startMinutes && localMinutes < endMinutes;
  }

  // Overnight window: [start, 24:00) U [00:00, end)
  return localMinutes >= startMinutes || localMinutes < endMinutes;
}

/**
 * Selects either the spoiler-safe or full notification title & body.
 */
export function formatNotificationContent(
  event: Pick<
    WebhookEventPayload,
    'title' | 'body' | 'spoiler_safe_title' | 'spoiler_safe_body'
  >,
  isSpoilerFree: boolean,
): NotificationContent {
  if (isSpoilerFree) {
    return {
      title: event.spoiler_safe_title || event.title,
      body: event.spoiler_safe_body || event.body,
    };
  }
  return {
    title: event.title,
    body: event.body,
  };
}
