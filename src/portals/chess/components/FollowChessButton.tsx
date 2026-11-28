import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Bell, BellRing, Star } from 'lucide-react-native';

import type { NotificationRuleCondition } from '@/portals';
import { useFavorites } from '@/store/favorites';
import { useNotifications } from '@/store/notifications';

export interface FollowChessButtonProps {
  entityType: 'player' | 'tournament';
  entityId: string;
  entityName: string;
  ruleValue?: string;
  metadata?: Record<string, unknown>;
  compact?: boolean;
}

const DEFAULT_CHESS_ALERT_EVENTS = ['round_start', 'game_result'];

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

export function FollowChessButton({
  entityType,
  entityId,
  entityName,
  ruleValue,
  metadata,
  compact = false,
}: FollowChessButtonProps) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const { rules, createRule, deleteRule } = useNotifications();

  const [isTogglingFav, setIsTogglingFav] = useState(false);
  const [isTogglingAlert, setIsTogglingAlert] = useState(false);

  const favorited = isFavorite('chess', entityType, entityId);

  const canCreateAlert =
    entityType === 'player' ||
    (entityType === 'tournament' &&
      Boolean(ruleValue && ruleValue.trim().length > 0));

  const effectiveRuleField: 'joueur' | 'categorie' =
    entityType === 'player' ? 'joueur' : 'categorie';

  const effectiveRuleValue = (
    entityType === 'player' ? (ruleValue ?? entityName) : (ruleValue ?? '')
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
      if (rule.sport !== 'chess') {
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
        sport: 'chess',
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
          sport: 'chess',
          enabled: true,
          events: DEFAULT_CHESS_ALERT_EVENTS,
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

  const buttonPaddingClass = compact ? 'px-2.5 py-1.5' : 'px-3.5 py-2';
  const textClass = compact ? 'text-xs' : 'text-sm';
  const iconSize = compact ? 14 : 16;

  return (
    <View className="flex-row items-center gap-2">
      {/* Favorite Toggle Button */}
      <Pressable
        onPress={() => void handleToggleFavorite()}
        disabled={isTogglingFav}
        style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
        className={`flex-row items-center rounded-full border ${buttonPaddingClass} ${
          favorited
            ? 'bg-amber-500/15 border-amber-500/40'
            : 'bg-slate-900 border-slate-700'
        }`}
        accessibilityRole="button"
        accessibilityLabel={
          favorited ? `Ne plus suivre ${entityName}` : `Suivre ${entityName}`
        }
      >
        <Star
          size={iconSize}
          color={favorited ? '#F59E0B' : '#94A3B8'}
          fill={favorited ? '#F59E0B' : 'transparent'}
        />
        <Text
          className={`ml-1.5 font-semibold ${textClass} ${
            favorited ? 'text-amber-300' : 'text-slate-200'
          }`}
        >
          {favorited ? 'Suivi' : 'Suivre'}
        </Text>
      </Pressable>

      {/* Quick Alert Rule Button */}
      {canCreateAlert && (
        <Pressable
          onPress={() => void handleToggleAlert()}
          disabled={isTogglingAlert || !effectiveRuleValue}
          style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
          className={`flex-row items-center rounded-full border ${buttonPaddingClass} ${
            alertActive
              ? 'bg-emerald-500/15 border-emerald-500/40'
              : 'bg-slate-900 border-slate-700'
          }`}
          accessibilityRole="button"
          accessibilityLabel={
            alertActive
              ? `Désactiver les alertes pour ${entityName}`
              : `Activer les alertes pour ${entityName}`
          }
        >
          {alertActive ? (
            <BellRing size={iconSize} color="#10B981" />
          ) : (
            <Bell size={iconSize} color="#94A3B8" />
          )}
          <Text
            className={`ml-1.5 font-semibold ${textClass} ${
              alertActive ? 'text-emerald-400' : 'text-slate-200'
            }`}
          >
            {alertActive ? 'Alerte active' : 'Alerte'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
