import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Bell, BellRing, Star } from 'lucide-react-native';

import type { NotificationRuleCondition } from '@/portals';
import { useFavorites } from '@/store/favorites';
import { useNotifications } from '@/store/notifications';
import { COLORS, RADIUS } from '@/ui';

export interface FollowEntityButtonProps {
  entityType: 'club' | 'selection' | 'league' | 'competition';
  entityId: string;
  entityName: string;
  ruleField?: 'equipe' | 'competition';
  ruleValue?: string;
  metadata?: Record<string, unknown>;
  compact?: boolean;
}

const DEFAULT_FOOTBALL_ALERT_EVENTS = ['kickoff', 'goal', 'goal_cancelled', 'fulltime'];

function normalizeValue(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function isConditionNode(node: unknown): node is NotificationRuleCondition {
  return (
    typeof node === 'object' &&
    node !== null &&
    'field' in node &&
    'op' in node &&
    'value' in node
  );
}

export function FollowEntityButton({
  entityType,
  entityId,
  entityName,
  ruleField,
  ruleValue,
  metadata,
  compact = false,
}: FollowEntityButtonProps) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const { rules, createRule, deleteRule } = useNotifications();

  const [isTogglingFav, setIsTogglingFav] = useState(false);
  const [isTogglingAlert, setIsTogglingAlert] = useState(false);

  const favorited = isFavorite('football', entityType, entityId);

  const effectiveRuleField: 'equipe' | 'competition' =
    ruleField ?? (entityType === 'club' || entityType === 'selection' ? 'equipe' : 'competition');

  const effectiveRuleValue = (
    ruleValue ?? (effectiveRuleField === 'equipe' ? entityName : entityId)
  ).trim();

  const matchingAlertRule = useMemo(() => {
    const normalizedTarget = normalizeValue(effectiveRuleValue);
    if (!normalizedTarget) {
      return undefined;
    }

    return rules.find((rule) => {
      if (rule.sport !== 'football') {
        return false;
      }
      const allConditions = rule.matchCriteria?.all;
      if (!Array.isArray(allConditions) || allConditions.length !== 1) {
        return false;
      }
      const single = allConditions[0];
      if (!isConditionNode(single)) {
        return false;
      }
      return (
        single.field === effectiveRuleField &&
        single.op === 'eq' &&
        normalizeValue(single.value) === normalizedTarget
      );
    });
  }, [effectiveRuleField, effectiveRuleValue, rules]);

  const alertActive = Boolean(matchingAlertRule);

  const handleToggleFavorite = async () => {
    if (isTogglingFav) return;
    setIsTogglingFav(true);
    try {
      await toggleFavorite({
        sport: 'football',
        entityType,
        entityId,
        entityName,
        metadata,
      });
    } finally {
      setIsTogglingFav(false);
    }
  };

  const handleToggleAlert = async () => {
    if (isTogglingAlert || !effectiveRuleValue) return;
    setIsTogglingAlert(true);
    try {
      if (matchingAlertRule) {
        await deleteRule(matchingAlertRule.id);
      } else {
        await createRule({
          name: `Alertes ${entityName}`,
          sport: 'football',
          enabled: true,
          events: DEFAULT_FOOTBALL_ALERT_EVENTS,
          spoilerFree: false,
          matchCriteria: {
            all: [
              {
                field: effectiveRuleField,
                op: 'eq',
                value: effectiveRuleValue,
              },
            ],
          },
        });
      }
    } finally {
      setIsTogglingAlert(false);
    }
  };

  const padX = compact ? 10 : 14;
  const padY = compact ? 6 : 8;
  const fontSize = compact ? 12 : 13;
  const iconSize = compact ? 13 : 15;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {/* Favorite Toggle Button */}
      <Pressable
        onPress={() => void handleToggleFavorite()}
        disabled={isTogglingFav}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: padX,
          paddingVertical: padY,
          borderRadius: RADIUS.pill,
          borderWidth: 1,
          backgroundColor: favorited
            ? COLORS.primarySoft
            : pressed
              ? COLORS.surfaceElevated
              : COLORS.surface,
          borderColor: favorited ? 'rgba(56, 189, 248, 0.45)' : COLORS.border,
          opacity: isTogglingFav ? 0.6 : 1,
        })}
        accessibilityRole="button"
        accessibilityLabel={favorited ? `Ne plus suivre ${entityName}` : `Suivre ${entityName}`}
      >
        <Star
          size={iconSize}
          color={favorited ? COLORS.primary : COLORS.textMuted}
          fill={favorited ? COLORS.primary : 'transparent'}
        />
        <Text
          style={{
            marginLeft: 6,
            fontSize,
            fontWeight: '700',
            color: favorited ? COLORS.primary : COLORS.textSecondary,
          }}
        >
          {favorited ? 'Suivi' : 'Suivre'}
        </Text>
      </Pressable>

      {/* Quick Alert Rule Button */}
      <Pressable
        onPress={() => void handleToggleAlert()}
        disabled={isTogglingAlert || !effectiveRuleValue}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: padX,
          paddingVertical: padY,
          borderRadius: RADIUS.pill,
          borderWidth: 1,
          backgroundColor: alertActive
            ? COLORS.primarySoft
            : pressed
              ? COLORS.surfaceElevated
              : COLORS.surface,
          borderColor: alertActive ? 'rgba(56, 189, 248, 0.45)' : COLORS.border,
          opacity: isTogglingAlert || !effectiveRuleValue ? 0.6 : 1,
        })}
        accessibilityRole="button"
        accessibilityLabel={
          alertActive
            ? `Désactiver les alertes pour ${entityName}`
            : `Activer les alertes pour ${entityName}`
        }
      >
        {alertActive ? (
          <BellRing size={iconSize} color={COLORS.primary} />
        ) : (
          <Bell size={iconSize} color={COLORS.textMuted} />
        )}
        <Text
          style={{
            marginLeft: 6,
            fontSize,
            fontWeight: '700',
            color: alertActive ? COLORS.primary : COLORS.textSecondary,
          }}
        >
          {alertActive ? 'Alerte active' : 'Alerte'}
        </Text>
      </Pressable>
    </View>
  );
}
