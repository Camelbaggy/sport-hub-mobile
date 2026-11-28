import type {
  NotificationFieldOperator,
  NotificationRuleCondition,
  SportNotificationSchema,
} from '@/portals';

import type { MatchCriteria, NotificationRule, NotificationRuleInput, WebhookEventPayload } from './types';

function isCondition(node: NotificationRuleCondition | MatchCriteria): node is NotificationRuleCondition {
  return (
    typeof node === 'object' &&
    node !== null &&
    'field' in node &&
    typeof node.field === 'string' &&
    'op' in node
  );
}

function normalizeString(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function isPrimitiveScalar(value: unknown): value is string | number | boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

function extractValuesAtPath(current: unknown, segments: string[], index: number): unknown[] {
  if (index >= segments.length) {
    if (Array.isArray(current)) {
      return current.flatMap((item) => extractValuesAtPath(item, segments, index));
    }
    if (current === undefined || current === null) {
      return [];
    }
    return [current];
  }

  if (current === undefined || current === null) {
    return [];
  }

  if (Array.isArray(current)) {
    return current.flatMap((item) => extractValuesAtPath(item, segments, index));
  }

  if (typeof current === 'object') {
    const record = current as Record<string, unknown>;
    const segment = segments[index];
    if (!(segment in record)) {
      return [];
    }
    return extractValuesAtPath(record[segment], segments, index + 1);
  }

  return [];
}

function resolveFieldValues(attributes: Record<string, unknown>, fieldPath: string): unknown[] {
  const trimmed = fieldPath.trim();
  if (!trimmed) {
    return [];
  }

  // Direct key match first (supports flat keys like "teams.country" if provided directly)
  if (Object.prototype.hasOwnProperty.call(attributes, trimmed)) {
    const direct = attributes[trimmed];
    if (Array.isArray(direct)) {
      return direct.filter((v) => v !== undefined && v !== null);
    }
    if (direct !== undefined && direct !== null) {
      return [direct];
    }
  }

  const segments = trimmed.split('.').filter(Boolean);
  const extracted = extractValuesAtPath(attributes, segments, 0);
  return extracted;
}

function valuesEqual(left: unknown, right: unknown): boolean {
  if (typeof left === 'boolean' && typeof right === 'boolean') {
    return left === right;
  }

  if (typeof left === 'number' && typeof right === 'number') {
    return !Number.isNaN(left) && !Number.isNaN(right) && left === right;
  }

  if (left === null || left === undefined || right === null || right === undefined) {
    return left === right;
  }

  if (isPrimitiveScalar(left) && isPrimitiveScalar(right)) {
    return normalizeString(left) === normalizeString(right);
  }

  return false;
}

function compareNumeric(
  actualValues: unknown[],
  expected: unknown,
  comparator: (a: number, b: number) => boolean
): boolean {
  const target = toFiniteNumber(expected);
  if (target === null) {
    return false;
  }

  return actualValues.some((val) => {
    const num = toFiniteNumber(val);
    return num !== null && comparator(num, target);
  });
}

function evaluateCondition(
  condition: NotificationRuleCondition,
  attributes: Record<string, unknown>
): boolean {
  const actualValues = resolveFieldValues(attributes, condition.field);
  const { op, value } = condition;

  switch (op) {
    case 'eq':
      return actualValues.some((actual) => valuesEqual(actual, value));

    case 'neq':
      if (actualValues.length === 0) {
        return true;
      }
      return !actualValues.some((actual) => valuesEqual(actual, value));

    case 'in': {
      const candidates = Array.isArray(value) ? value : [value];
      if (candidates.length === 0) {
        return false;
      }
      return actualValues.some((actual) =>
        candidates.some((candidate) => valuesEqual(actual, candidate))
      );
    }

    case 'includes': {
      if (Array.isArray(value)) {
        if (value.length === 0) {
          return false;
        }
        return actualValues.some((actual) => {
          const normActual = normalizeString(actual);
          return value.some((item) => {
            const normItem = normalizeString(item);
            return normItem.length > 0 && normActual.includes(normItem);
          });
        });
      }

      const normTarget = normalizeString(value);
      if (!normTarget) {
        return actualValues.some((actual) => normalizeString(actual) === '');
      }
      return actualValues.some((actual) => normalizeString(actual).includes(normTarget));
    }

    case 'lte':
      return compareNumeric(actualValues, value, (a, b) => a <= b);

    case 'gte':
      return compareNumeric(actualValues, value, (a, b) => a >= b);

    case 'lt':
      return compareNumeric(actualValues, value, (a, b) => a < b);

    case 'gt':
      return compareNumeric(actualValues, value, (a, b) => a > b);

    default:
      return false;
  }
}

export function evaluateCriteria(
  criteria: MatchCriteria,
  attributes: Record<string, unknown>
): boolean {
  if (!criteria || typeof criteria !== 'object') {
    return true;
  }

  if (isCondition(criteria as NotificationRuleCondition | MatchCriteria)) {
    return evaluateCondition(criteria as unknown as NotificationRuleCondition, attributes);
  }

  const hasAll = Array.isArray(criteria.all);
  const hasAny = Array.isArray(criteria.any);

  if (!hasAll && !hasAny) {
    return true;
  }

  const evaluateNode = (node: NotificationRuleCondition | MatchCriteria): boolean => {
    if (isCondition(node)) {
      return evaluateCondition(node, attributes);
    }
    return evaluateCriteria(node, attributes);
  };

  if (hasAll && criteria.all) {
    const allMatch =
      criteria.all.length === 0 ? true : criteria.all.every((node) => evaluateNode(node));
    if (!allMatch) {
      return false;
    }
  }

  if (hasAny && criteria.any) {
    const anyMatch =
      criteria.any.length === 0 ? true : criteria.any.some((node) => evaluateNode(node));
    if (!anyMatch) {
      return false;
    }
  }

  return true;
}

export function matchesRule(
  rule: Pick<NotificationRule, 'sport' | 'enabled' | 'events' | 'matchCriteria'>,
  event: Pick<WebhookEventPayload, 'sport' | 'event_type' | 'attributes'>
): boolean {
  if (!rule.enabled) {
    return false;
  }

  if (rule.sport !== event.sport) {
    return false;
  }

  if (Array.isArray(rule.events) && rule.events.length > 0) {
    if (!rule.events.includes(event.event_type)) {
      return false;
    }
  }

  return evaluateCriteria(rule.matchCriteria, event.attributes ?? {});
}

const OPERATOR_LABELS: Record<NotificationFieldOperator, string> = {
  eq: '=',
  neq: '≠',
  in: 'dans',
  includes: 'contient',
  lte: '≤',
  gte: '≥',
  lt: '<',
  gt: '>',
};

function formatConditionValue(
  value: NotificationRuleCondition['value'],
  fieldKey: string,
  schema?: SportNotificationSchema
): string {
  const fieldSchema = schema?.fields.find((f) => f.key === fieldKey);
  const optionLabel = (raw: string | number | boolean): string => {
    const rawStr = String(raw);
    const found = fieldSchema?.options?.find(
      (opt) => normalizeString(opt.value) === normalizeString(rawStr)
    );
    return found ? found.label : rawStr;
  };

  if (Array.isArray(value)) {
    return value.map((item) => optionLabel(item)).join(', ');
  }

  if (typeof value === 'boolean') {
    return value ? 'Oui' : 'Non';
  }

  const base = optionLabel(value);
  if (fieldSchema?.unit && typeof value === 'number') {
    return `${base} ${fieldSchema.unit}`;
  }
  return base;
}

function describeCondition(
  condition: NotificationRuleCondition,
  schema?: SportNotificationSchema
): string {
  const fieldSchema = schema?.fields.find((f) => f.key === condition.field);
  const fieldLabel = fieldSchema?.label ?? condition.field;
  const opLabel = OPERATOR_LABELS[condition.op] ?? condition.op;
  const formattedValue = formatConditionValue(condition.value, condition.field, schema);

  if (condition.op === 'in') {
    return `${fieldLabel} dans [${formattedValue}]`;
  }

  return `${fieldLabel} ${opLabel} ${formattedValue}`;
}

export function describeRuleCriteria(
  criteria: MatchCriteria,
  schema?: SportNotificationSchema
): string {
  if (!criteria || typeof criteria !== 'object') {
    return 'Tous les événements';
  }

  const describeNode = (node: NotificationRuleCondition | MatchCriteria): string => {
    if (isCondition(node)) {
      return describeCondition(node, schema);
    }
    const nested = describeRuleCriteria(node, schema);
    return nested ? `(${nested})` : '';
  };

  const parts: string[] = [];

  if (Array.isArray(criteria.all) && criteria.all.length > 0) {
    const joinedAll = criteria.all
      .map(describeNode)
      .filter((s) => s.length > 0)
      .join(' ET ');
    if (joinedAll) {
      parts.push(joinedAll);
    }
  }

  if (Array.isArray(criteria.any) && criteria.any.length > 0) {
    const joinedAny = criteria.any
      .map(describeNode)
      .filter((s) => s.length > 0)
      .join(' OU ');
    if (joinedAny) {
      parts.push(parts.length > 0 ? `(${joinedAny})` : joinedAny);
    }
  }

  return parts.length > 0 ? parts.join(' ET ') : 'Tous les événements';
}

const VALID_OPERATORS = new Set<NotificationFieldOperator>([
  'eq',
  'neq',
  'in',
  'includes',
  'lte',
  'gte',
  'lt',
  'gt',
]);

function validateCriteriaNode(
  node: NotificationRuleCondition | MatchCriteria,
  errors: string[],
  depth = 0
): number {
  if (depth > 8) {
    errors.push('Les critères imbriqués dépassent la profondeur maximale autorisée.');
    return 0;
  }

  if (!node || typeof node !== 'object') {
    errors.push('Critère invalide.');
    return 0;
  }

  if (isCondition(node)) {
    if (!node.field.trim()) {
      errors.push('Chaque condition doit spécifier un champ.');
    }
    if (!VALID_OPERATORS.has(node.op)) {
      errors.push(`Opérateur non supporté : ${String(node.op)}`);
    }
    if (node.value === undefined || node.value === null) {
      errors.push(`La condition sur "${node.field || 'champ'}" doit contenir une valeur.`);
    } else if (typeof node.value === 'string' && node.value.trim().length === 0) {
      errors.push(`La valeur pour "${node.field || 'champ'}" ne peut pas être vide.`);
    } else if (Array.isArray(node.value) && node.value.length === 0) {
      errors.push(`La liste de valeurs pour "${node.field || 'champ'}" ne peut pas être vide.`);
    } else if (
      (node.op === 'lte' || node.op === 'gte' || node.op === 'lt' || node.op === 'gt') &&
      toFiniteNumber(node.value) === null
    ) {
      errors.push(`La valeur pour "${node.field || 'champ'}" doit être un nombre valide.`);
    }
    return 1;
  }

  let count = 0;
  if (Array.isArray(node.all)) {
    for (const child of node.all) {
      count += validateCriteriaNode(child, errors, depth + 1);
    }
  }
  if (Array.isArray(node.any)) {
    for (const child of node.any) {
      count += validateCriteriaNode(child, errors, depth + 1);
    }
  }
  return count;
}

export function validateRuleInput(input: NotificationRuleInput): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!input || typeof input !== 'object') {
    return { valid: false, errors: ['Données de règle invalides.'] };
  }

  if (typeof input.name !== 'string' || input.name.trim().length === 0) {
    errors.push('Le nom de la règle est obligatoire.');
  }

  if (typeof input.sport !== 'string' || input.sport.trim().length === 0) {
    errors.push('Le sport est obligatoire.');
  }

  if (!Array.isArray(input.events) || input.events.length === 0) {
    errors.push('Sélectionnez au moins un type d’événement.');
  }

  if (!input.matchCriteria || typeof input.matchCriteria !== 'object') {
    errors.push('Les critères de correspondance sont invalides.');
  } else {
    const conditionCount = validateCriteriaNode(input.matchCriteria, errors, 0);
    if (conditionCount === 0) {
      errors.push('Ajoutez au moins une condition de filtrage.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
