import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Bell, BellRing, Star } from 'lucide-react-native';

import type { NotificationRuleCondition } from '@/portals';
import { useFavorites } from '@/store/favorites';
import { useNotifications } from '@/store/notifications';
import { COLORS, RADIUS } from '@/ui';

export interface FollowCyclingButtonProps {
  entityType: 'rider' | 'race';
  entityId: string;
  entityName: string;
  ruleValue?: string;
  metadata?: Record<string, unknown>;
  compact?: boolean;
}

const DEFAULT_CYCLING_ALERT_EVENTS = ['stage_result'];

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

export function FollowCyclingButton({
  entityType,
  entityId,
  entityName,
  ruleValue,
  metadata,
  compact = false,
}: FollowCyclingButtonProps) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const { rules, createRule, deleteRule } = useNotifications();

  const [isTogglingFav, setIsTogglingFav] = useState(false);
  const [isTogglingAlert, setIsTogglingAlert] = useState(false);

  const favorited = isFavorite('cycling', entityType, entityId);

  const canCreateAlert =
    entityType === 'rider' ||
    (entityType === 'race' && Boolean(ruleValue && ruleValue.trim().length > 0));

  const effectiveRuleField: 'coureur' | 'categorie' =
    entityType === 'rider' ? 'coureur' : 'categorie';

  const effectiveRuleValue = (
    entityType === 'rider' ? (ruleValue ?? entityName) : (ruleValue ?? '')
  ).trim();

  const matchingAlertRule = useMemo(() => {
    if (!canCreateAlert) {
      return undefined;
    }
    const normalizedTarget = normalizeValue(effectiveRuleValue);
    if (!normalizedTarget) {
      return undefined;
    }

    return rules.find((rule) => {
      if (rule.sport !== 'cycling') {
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
  }, [canCreateAlert, effectiveRuleField, effectiveRuleValue, rules]);

  const alertActive = Boolean(matchingAlertRule);

  const handleToggleFavorite = async () => {
    if (isTogglingFav) return;
    setIsTogglingFav(true);
    try {
      await toggleFavorite({
        sport: 'cycling',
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
    if (isTogglingAlert || !canCreateAlert || !effectiveRuleValue) return;
    setIsTogglingAlert(true);
    try {
      if (matchingAlertRule) {
        await deleteRule(matchingAlertRule.id);
      } else {
        await createRule({
          name: `Alertes ${entityName}`,
          sport: 'cycling',
          enabled: true,
          events: DEFAULT_CYCLING_ALERT_EVENTS,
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

  const padH = compact ? 10 : 14;
  const padV = compact ? 6 : 8;
  const fontSize = compact ? 12 : 13;
  const iconSize = compact ? 14 : 15;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {/* Favorite Toggle Button */}
      <Pressable
        onPress={() => void handleToggleFavorite()}
        disabled={isTogglingFav}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          borderRadius: RADIUS.pill,
          borderWidth: 1,
          paddingHorizontal: padH,
          paddingVertical: padV,
          backgroundColor: favorited
            ? COLORS.warnSoft
            : pressed
              ? COLORS.surfaceElevated
              : COLORS.surface,
          borderColor: favorited ? 'rgba(245, 158, 11, 0.45)' : COLORS.border,
          opacity: isTogglingFav ? 0.6 : 1,
        })}
        accessibilityRole="button"
        accessibilityLabel={
          favorited ? `Ne plus suivre ${entityName}` : `Suivre ${entityName}`
        }
      >
        <Star
          size={iconSize}
          color={favorited ? COLORS.cycling : COLORS.textMuted}
          fill={favorited ? COLORS.cycling : 'transparent'}
        />
        <Text
          style={{
            marginLeft: 5,
            fontSize,
            fontWeight: '700',
            color: favorited ? COLORS.warnText : COLORS.text,
          }}
        >
          {favorited ? 'Suivi' : 'Suivre'}
        </Text>
      </Pressable>

      {/* Quick Alert Rule Button */}
      {canCreateAlert && (
        <Pressable
          onPress={() => void handleToggleAlert()}
          disabled={isTogglingAlert || !effectiveRuleValue}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            borderRadius: RADIUS.pill,
            borderWidth: 1,
            paddingHorizontal: padH,
            paddingVertical: padV,
            backgroundColor: alertActive
              ? COLORS.winSoft
              : pressed
                ? COLORS.surfaceElevated
                : COLORS.surface,
            borderColor: alertActive ? 'rgba(16, 185, 129, 0.45)' : COLORS.border,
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
            <BellRing size={iconSize} color={COLORS.win} />
          ) : (
            <Bell size={iconSize} color={COLORS.textMuted} />
          )}
          <Text
            style={{
              marginLeft: 5,
              fontSize,
              fontWeight: '700',
              color: alertActive ? COLORS.winText : COLORS.text,
            }}
          >
            {alertActive ? 'Alerte active' : 'Alerte'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
