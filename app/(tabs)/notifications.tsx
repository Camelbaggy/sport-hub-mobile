import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Bell,
  BellOff,
  Check,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  Moon,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react-native';

import {
  describeRuleCriteria,
  validateRuleInput,
  type MatchCriteria,
  type NotificationRule,
  type NotificationRuleInput,
} from '@/notifications';
import {
  getAllPortals,
  getEnabledPortals,
  getPortal,
  type NotificationFieldOperator,
  type NotificationFieldSchema,
  type NotificationRuleCondition,
  type PortalId,
  type SportPortal,
} from '@/portals';
import { useNotifications, usePreferences } from '@/store';
import {
  Badge,
  Card,
  COLORS,
  EmptyState,
  PortalIcon,
  SpoilerText,
} from '@/ui';

type ActiveTab = 'rules' | 'presets' | 'history';
type CombinatorType = 'all' | 'any';

interface DraftCondition {
  key: string;
  field: string;
  op: NotificationFieldOperator;
  singleValue: string;
  multiValues: string[];
}

const OPERATOR_LABELS: Record<NotificationFieldOperator, string> = {
  eq: '=',
  neq: '≠',
  in: 'parmi',
  includes: 'contient',
  lte: '≤',
  gte: '≥',
  lt: '<',
  gt: '>',
};

function createDraftKey(): string {
  return `cond_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function getDefaultFieldForPortal(portal: SportPortal | undefined): NotificationFieldSchema | undefined {
  return portal?.notificationSchema.fields[0];
}

function createDefaultCondition(portal: SportPortal | undefined): DraftCondition {
  const field = getDefaultFieldForPortal(portal);
  const op: NotificationFieldOperator = field?.operators[0] ?? 'eq';
  const defaultOption = field?.type === 'enum' ? field.options?.[0]?.value ?? '' : '';

  return {
    key: createDraftKey(),
    field: field?.key ?? '',
    op,
    singleValue: op === 'in' ? '' : defaultOption,
    multiValues: op === 'in' && defaultOption ? [defaultOption] : [],
  };
}

function conditionToDraft(
  cond: NotificationRuleCondition,
  portal: SportPortal | undefined
): DraftCondition {
  const fieldSchema = portal?.notificationSchema.fields.find((f) => f.key === cond.field);

  if (cond.op === 'in') {
    const arr = Array.isArray(cond.value)
      ? cond.value.map((v) => String(v))
      : cond.value !== undefined && cond.value !== null
        ? [String(cond.value)]
        : [];
    return {
      key: createDraftKey(),
      field: cond.field,
      op: cond.op,
      singleValue: fieldSchema?.type === 'enum' ? '' : arr.join(', '),
      multiValues: arr,
    };
  }

  return {
    key: createDraftKey(),
    field: cond.field,
    op: cond.op,
    singleValue: Array.isArray(cond.value)
      ? cond.value.map((v) => String(v)).join(', ')
      : cond.value !== undefined && cond.value !== null
        ? String(cond.value)
        : '',
    multiValues: [],
  };
}

function isRuleConditionNode(
  node: NotificationRuleCondition | MatchCriteria
): node is NotificationRuleCondition {
  return (
    typeof node === 'object' &&
    node !== null &&
    'field' in node &&
    typeof node.field === 'string' &&
    'op' in node
  );
}

function extractDraftFromCriteria(
  criteria: MatchCriteria,
  portal: SportPortal | undefined
): { combinator: CombinatorType; conditions: DraftCondition[] } {
  const hasAny = Array.isArray(criteria.any) && criteria.any.length > 0;
  const hasAll = Array.isArray(criteria.all) && criteria.all.length > 0;

  const combinator: CombinatorType = hasAny && !hasAll ? 'any' : 'all';
  const rawNodes = combinator === 'any' ? criteria.any ?? [] : criteria.all ?? [];

  const extracted: DraftCondition[] = [];
  for (const node of rawNodes) {
    if (isRuleConditionNode(node)) {
      extracted.push(conditionToDraft(node, portal));
    }
  }

  if (extracted.length === 0) {
    extracted.push(createDefaultCondition(portal));
  }

  return { combinator, conditions: extracted };
}

function draftConditionToRuleCondition(
  draft: DraftCondition,
  fieldSchema: NotificationFieldSchema | undefined
): NotificationRuleCondition {
  if (draft.op === 'in') {
    if (fieldSchema?.type === 'enum' && fieldSchema.options?.length) {
      return {
        field: draft.field,
        op: 'in',
        value: draft.multiValues,
      };
    }

    const parsedList = draft.singleValue
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);

    return {
      field: draft.field,
      op: 'in',
      value: parsedList,
    };
  }

  if (fieldSchema?.type === 'number') {
    const trimmed = draft.singleValue.trim().replace(',', '.');
    const parsed = Number(trimmed);
    return {
      field: draft.field,
      op: draft.op,
      value: trimmed.length > 0 && Number.isFinite(parsed) ? parsed : trimmed,
    };
  }

  return {
    field: draft.field,
    op: draft.op,
    value: draft.singleValue.trim(),
  };
}

function formatEventTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);

  if (diffMin < 1) {
    return 'À l’instant';
  }
  if (diffMin < 60) {
    return `Il y a ${diffMin} min`;
  }

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return `Il y a ${diffHours} h`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) {
    return `Il y a ${diffDays} j`;
  }

  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function NotificationsScreen() {
  const router = useRouter();
  const {
    enabledPortals,
    dndEnabled,
    dndStart,
    dndEnd,
    dndAllowLiveExceptions,
    isSpoilerHidden,
  } = usePreferences();

  const {
    rules,
    sentEvents,
    isLoading,
    pushToken,
    createRule,
    addFromPreset,
    updateRule,
    toggleRule,
    toggleRuleSpoilerFree,
    deleteRule,
    hasPreset,
    refreshHistory,
    syncPushToken,
  } = useNotifications();

  const activePortals = useMemo(
    () => getEnabledPortals(enabledPortals),
    [enabledPortals]
  );

  const [activeTab, setActiveTab] = useState<ActiveTab>('rules');
  const [isSyncingPush, setIsSyncingPush] = useState(false);
  const [isRefreshingHistory, setIsRefreshingHistory] = useState(false);
  const [addingPresetKey, setAddingPresetKey] = useState<string | null>(null);

  // Modal editor state
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [draftSport, setDraftSport] = useState<PortalId>(
    activePortals[0]?.id ?? 'football'
  );
  const [draftName, setDraftName] = useState('');
  const [draftEvents, setDraftEvents] = useState<string[]>([]);
  const [draftCombinator, setDraftCombinator] = useState<CombinatorType>('all');
  const [draftConditions, setDraftConditions] = useState<DraftCondition[]>([]);
  const [draftSpoilerFree, setDraftSpoilerFree] = useState(false);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const modalPortals = useMemo(() => {
    const base = activePortals.length > 0 ? activePortals : getAllPortals();
    if (!base.some((p) => p.id === draftSport)) {
      const extra = getPortal(draftSport);
      if (extra) {
        return [extra, ...base];
      }
    }
    return base;
  }, [activePortals, draftSport]);

  const currentPortal = useMemo(
    () => getPortal(draftSport) ?? modalPortals[0],
    [draftSport, modalPortals]
  );

  const handleActivatePush = async () => {
    setIsSyncingPush(true);
    try {
      await syncPushToken();
    } finally {
      setIsSyncingPush(false);
    }
  };

  const handleRefreshHistory = async () => {
    setIsRefreshingHistory(true);
    try {
      await refreshHistory();
    } finally {
      setIsRefreshingHistory(false);
    }
  };

  const handleAddPreset = async (sport: PortalId, presetId: string, addFn: () => Promise<NotificationRule | null>) => {
    const key = `${sport}:${presetId}`;
    setAddingPresetKey(key);
    try {
      await addFn();
    } finally {
      setAddingPresetKey(null);
    }
  };

  const openCreateModal = () => {
    const initialPortal = activePortals[0] ?? getAllPortals()[0];
    const initialEvents = initialPortal?.notificationSchema.availableEvents[0]
      ? [initialPortal.notificationSchema.availableEvents[0].key]
      : [];

    setEditingRuleId(null);
    setDraftSport(initialPortal?.id ?? 'football');
    setDraftName('');
    setDraftEvents(initialEvents);
    setDraftCombinator('all');
    setDraftConditions([createDefaultCondition(initialPortal)]);
    setDraftSpoilerFree(false);
    setFormErrors([]);
    setIsModalVisible(true);
  };

  const openEditModal = (rule: NotificationRule) => {
    const portal = getPortal(rule.sport);
    const { combinator, conditions } = extractDraftFromCriteria(rule.matchCriteria, portal);

    setEditingRuleId(rule.id);
    setDraftSport(rule.sport);
    setDraftName(rule.name);
    setDraftEvents([...rule.events]);
    setDraftCombinator(combinator);
    setDraftConditions(conditions);
    setDraftSpoilerFree(rule.spoilerFree);
    setFormErrors([]);
    setIsModalVisible(true);
  };

  const closeModal = () => {
    if (isSaving) return;
    setIsModalVisible(false);
  };

  const handleSelectSport = (sportId: PortalId) => {
    if (sportId === draftSport) return;
    const nextPortal = getPortal(sportId);
    const defaultEvents = nextPortal?.notificationSchema.availableEvents[0]
      ? [nextPortal.notificationSchema.availableEvents[0].key]
      : [];

    setDraftSport(sportId);
    setDraftEvents(defaultEvents);
    setDraftConditions([createDefaultCondition(nextPortal)]);
    setFormErrors([]);
  };

  const handleToggleEvent = (eventKey: string) => {
    setDraftEvents((prev) =>
      prev.includes(eventKey)
        ? prev.filter((item) => item !== eventKey)
        : [...prev, eventKey]
    );
  };

  const handleAddCondition = () => {
    setDraftConditions((prev) => [...prev, createDefaultCondition(currentPortal)]);
  };

  const handleRemoveCondition = (condKey: string) => {
    setDraftConditions((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((item) => item.key !== condKey);
    });
  };

  const handleChangeConditionField = (condKey: string, nextFieldKey: string) => {
    const nextFieldSchema = currentPortal?.notificationSchema.fields.find(
      (f) => f.key === nextFieldKey
    );
    const nextOp: NotificationFieldOperator = nextFieldSchema?.operators[0] ?? 'eq';
    const defaultEnumVal =
      nextFieldSchema?.type === 'enum' ? nextFieldSchema.options?.[0]?.value ?? '' : '';

    setDraftConditions((prev) =>
      prev.map((cond) => {
        if (cond.key !== condKey) return cond;
        return {
          ...cond,
          field: nextFieldKey,
          op: nextOp,
          singleValue: nextOp === 'in' ? '' : defaultEnumVal,
          multiValues: nextOp === 'in' && defaultEnumVal ? [defaultEnumVal] : [],
        };
      })
    );
  };

  const handleChangeConditionOperator = (
    condKey: string,
    nextOp: NotificationFieldOperator,
    fieldSchema: NotificationFieldSchema | undefined
  ) => {
    setDraftConditions((prev) =>
      prev.map((cond) => {
        if (cond.key !== condKey) return cond;
        if (cond.op === nextOp) return cond;

        let nextSingle = cond.singleValue;
        let nextMulti = cond.multiValues;

        if (nextOp === 'in') {
          if (fieldSchema?.type === 'enum') {
            nextMulti =
              cond.multiValues.length > 0
                ? cond.multiValues
                : cond.singleValue
                  ? [cond.singleValue]
                  : fieldSchema.options?.[0]?.value
                    ? [fieldSchema.options[0].value]
                    : [];
          } else if (!nextSingle && cond.multiValues.length > 0) {
            nextSingle = cond.multiValues.join(', ');
          }
        } else if (cond.op === 'in') {
          if (fieldSchema?.type === 'enum') {
            nextSingle =
              cond.multiValues[0] ?? fieldSchema.options?.[0]?.value ?? '';
          } else {
            nextSingle = cond.singleValue.split(',')[0]?.trim() ?? '';
          }
        }

        return {
          ...cond,
          op: nextOp,
          singleValue: nextSingle,
          multiValues: nextMulti,
        };
      })
    );
  };

  const handleSelectSingleEnumValue = (condKey: string, val: string) => {
    setDraftConditions((prev) =>
      prev.map((cond) =>
        cond.key === condKey ? { ...cond, singleValue: val } : cond
      )
    );
  };

  const handleToggleMultiEnumValue = (condKey: string, val: string) => {
    setDraftConditions((prev) =>
      prev.map((cond) => {
        if (cond.key !== condKey) return cond;
        const exists = cond.multiValues.includes(val);
        const nextMulti = exists
          ? cond.multiValues.filter((item) => item !== val)
          : [...cond.multiValues, val];
        return { ...cond, multiValues: nextMulti };
      })
    );
  };

  const handleChangeConditionText = (condKey: string, text: string) => {
    setDraftConditions((prev) =>
      prev.map((cond) =>
        cond.key === condKey ? { ...cond, singleValue: text } : cond
      )
    );
  };

  const handleConfirmDeleteRule = (rule: NotificationRule) => {
    Alert.alert(
      'Supprimer la règle',
      `Voulez-vous supprimer « ${rule.name} » ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => {
            void deleteRule(rule.id);
          },
        },
      ]
    );
  };

  const handleSaveRule = async () => {
    const schemaFields = currentPortal?.notificationSchema.fields ?? [];
    const builtConditions: NotificationRuleCondition[] = [];
    const extraErrors: string[] = [];

    for (const draftCond of draftConditions) {
      const fieldSchema = schemaFields.find((f) => f.key === draftCond.field);
      if (fieldSchema?.type === 'number' && draftCond.op !== 'in') {
        const trimmed = draftCond.singleValue.trim().replace(',', '.');
        if (trimmed.length > 0 && !Number.isFinite(Number(trimmed))) {
          extraErrors.push(
            `La valeur pour "${fieldSchema.label}" doit être un nombre valide.`
          );
        }
      }
      builtConditions.push(draftConditionToRuleCondition(draftCond, fieldSchema));
    }

    const matchCriteria: MatchCriteria =
      draftCombinator === 'any'
        ? { any: builtConditions }
        : { all: builtConditions };

    const input: NotificationRuleInput = {
      name: draftName.trim(),
      sport: draftSport,
      events: draftEvents,
      spoilerFree: draftSpoilerFree,
      matchCriteria,
    };

    const validation = validateRuleInput(input);
    const combinedErrors = Array.from(
      new Set([...validation.errors, ...extraErrors])
    );

    if (combinedErrors.length > 0) {
      setFormErrors(combinedErrors);
      return;
    }

    setFormErrors([]);
    setIsSaving(true);

    try {
      if (editingRuleId) {
        await updateRule(editingRuleId, input);
      } else {
        const created = await createRule({ ...input, enabled: true });
        if (!created) {
          setFormErrors([
            'Impossible d’enregistrer la règle. Vérifiez votre connexion et réessayez.',
          ]);
          return;
        }
      }
      setIsModalVisible(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-950" edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 }}>
        {/* Header */}
        <View className="flex-row items-center justify-between mb-5">
          <View className="flex-1 mr-3">
            <Text className="text-2xl font-bold text-slate-50 tracking-tight">
              Alertes & Règles
            </Text>
            <Text className="text-sm text-slate-400 mt-0.5">
              Règles composées par critères
            </Text>
          </View>
          <Pressable
            onPress={openCreateModal}
            style={({ pressed }) => [pressed ? { opacity: 0.85 } : undefined]}
            className="flex-row items-center bg-blue-600 px-3.5 py-2.5 rounded-xl"
          >
            <Plus size={16} color="#FFFFFF" style={{ marginRight: 5 }} />
            <Text className="text-xs font-semibold text-white">
              Nouvelle règle
            </Text>
          </Pressable>
        </View>

        {/* DND & Push Status Card */}
        <Card className="mb-5">
          {/* DND Row */}
          <Pressable
            onPress={() => router.push('/(tabs)/settings')}
            style={({ pressed }) => [pressed ? { opacity: 0.85 } : undefined]}
            className="flex-row items-center justify-between pb-3 border-b border-slate-800"
          >
            <View className="flex-row items-center flex-1 mr-3">
              <View className="w-9 h-9 rounded-xl bg-blue-500/15 items-center justify-center mr-3">
                <Moon size={18} color="#60A5FA" />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-semibold text-slate-100">
                  Ne pas déranger
                </Text>
                <Text className="text-xs text-slate-400 mt-0.5">
                  {dndEnabled
                    ? `${dndStart} → ${dndEnd} • ${
                        dndAllowLiveExceptions
                          ? 'Exceptions live actives'
                          : 'Aucune exception'
                      }`
                    : 'Désactivé — alertes actives 24h/24'}
                </Text>
              </View>
            </View>
            <View className="flex-row items-center gap-2">
              <Badge
                variant={dndEnabled ? 'upcoming' : 'neutral'}
                label={dndEnabled ? 'Actif' : 'Inactif'}
              />
              <ChevronRight size={16} color={COLORS.textMuted} />
            </View>
          </Pressable>

          {/* Push Status Row */}
          <View className="flex-row items-center justify-between pt-3">
            <View className="flex-row items-center flex-1 mr-3">
              <View
                className={`w-9 h-9 rounded-xl items-center justify-center mr-3 ${
                  pushToken ? 'bg-emerald-500/15' : 'bg-slate-800'
                }`}
              >
                {pushToken ? (
                  <Bell size={18} color="#34D399" />
                ) : (
                  <BellOff size={18} color={COLORS.textMuted} />
                )}
              </View>
              <View className="flex-1">
                <Text className="text-sm font-semibold text-slate-100">
                  {pushToken ? 'Push actif' : 'Push non activé'}
                </Text>
                <Text className="text-xs text-slate-400 mt-0.5">
                  {pushToken
                    ? 'Notifications temps réel configurées'
                    : 'Activez les notifications push sur cet appareil'}
                </Text>
              </View>
            </View>

            {pushToken ? (
              <Badge variant="neutral" color="#10B981" label="Prêt" />
            ) : (
              <Pressable
                onPress={() => {
                  void handleActivatePush();
                }}
                disabled={isSyncingPush}
                style={({ pressed }) => [pressed ? { opacity: 0.85 } : undefined]}
                className="bg-blue-600/20 border border-blue-500/40 px-3 py-1.5 rounded-lg flex-row items-center"
              >
                {isSyncingPush ? (
                  <ActivityIndicator size="small" color="#60A5FA" />
                ) : (
                  <Text className="text-xs font-semibold text-blue-300">
                    Activer
                  </Text>
                )}
              </Pressable>
            )}
          </View>
        </Card>

        {/* 3-Segment Tab Selector */}
        <View className="flex-row bg-slate-900 border border-slate-800 rounded-2xl p-1 mb-5">
          <Pressable
            onPress={() => setActiveTab('rules')}
            className={`flex-1 py-2.5 px-2 rounded-xl items-center ${
              activeTab === 'rules' ? 'bg-blue-600' : ''
            }`}
          >
            <Text
              numberOfLines={1}
              className={`text-xs font-semibold ${
                activeTab === 'rules' ? 'text-white' : 'text-slate-400'
              }`}
            >
              Mes règles ({rules.length})
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setActiveTab('presets')}
            className={`flex-1 py-2.5 px-2 rounded-xl items-center ${
              activeTab === 'presets' ? 'bg-blue-600' : ''
            }`}
          >
            <Text
              numberOfLines={1}
              className={`text-xs font-semibold ${
                activeTab === 'presets' ? 'text-white' : 'text-slate-400'
              }`}
            >
              Modèles
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setActiveTab('history')}
            className={`flex-1 py-2.5 px-2 rounded-xl items-center ${
              activeTab === 'history' ? 'bg-blue-600' : ''
            }`}
          >
            <Text
              numberOfLines={1}
              className={`text-xs font-semibold ${
                activeTab === 'history' ? 'text-white' : 'text-slate-400'
              }`}
            >
              Historique ({sentEvents.length})
            </Text>
          </Pressable>
        </View>

        {/* TAB 1: MES RÈGLES */}
        {activeTab === 'rules' && (
          <View>
            {isLoading && rules.length === 0 ? (
              <Card className="items-center py-8">
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text className="text-xs text-slate-400 mt-3">
                  Chargement de vos règles...
                </Text>
              </Card>
            ) : rules.length === 0 ? (
              <EmptyState
                title="Aucune règle configurée"
                description="Créez votre première règle personnalisée ou ajoutez un modèle pré-rempli en un clic."
                actionLabel="+ Nouvelle règle"
                onAction={openCreateModal}
              />
            ) : (
              <View className="gap-3.5">
                {rules.map((rule) => {
                  const portal = getPortal(rule.sport);
                  const accentColor = portal?.accentColor ?? COLORS.primary;
                  const criteriaSummary = describeRuleCriteria(
                    rule.matchCriteria,
                    portal?.notificationSchema
                  );

                  return (
                    <Card key={rule.id} accentColor={accentColor}>
                      {/* Card Header */}
                      <View className="flex-row items-center justify-between mb-2.5">
                        <View className="flex-row items-center flex-1 mr-3">
                          <View
                            style={{ backgroundColor: `${accentColor}20` }}
                            className="w-8 h-8 rounded-lg items-center justify-center mr-2.5"
                          >
                            <PortalIcon
                              icon={portal?.icon ?? rule.sport}
                              color={accentColor}
                              size={17}
                            />
                          </View>
                          <View className="flex-1">
                            <Text
                              className={`text-sm font-bold ${
                                rule.enabled ? 'text-slate-50' : 'text-slate-400'
                              }`}
                            >
                              {rule.name}
                            </Text>
                            <Text className="text-xs text-slate-400">
                              {portal?.name ?? rule.sport}
                            </Text>
                          </View>
                        </View>

                        <Switch
                          value={rule.enabled}
                          onValueChange={(value) => {
                            void toggleRule(rule.id, value);
                          }}
                          trackColor={{ false: '#334155', true: accentColor }}
                          thumbColor="#F8FAFC"
                        />
                      </View>

                      {/* Criteria Summary */}
                      <View className="bg-slate-950/60 border border-slate-800/80 rounded-xl px-3 py-2 mb-3">
                        <Text className="text-xs text-slate-300 leading-relaxed">
                          {criteriaSummary}
                        </Text>
                      </View>

                      {/* Event Badges */}
                      <View className="flex-row flex-wrap gap-1.5 mb-3.5">
                        {rule.events.map((eventKey) => {
                          const label =
                            portal?.notificationSchema.availableEvents.find(
                              (ev) => ev.key === eventKey
                            )?.label ?? eventKey;
                          return (
                            <Badge
                              key={eventKey}
                              variant="neutral"
                              color={accentColor}
                              label={label}
                            />
                          );
                        })}
                      </View>

                      {/* Card Footer Actions */}
                      <View className="flex-row items-center justify-between pt-3 border-t border-slate-800/80 gap-2">
                        <Pressable
                          onPress={() => {
                            void toggleRuleSpoilerFree(rule.id, !rule.spoilerFree);
                          }}
                          style={({ pressed }) => [
                            pressed ? { opacity: 0.8 } : undefined,
                          ]}
                          className={`flex-row items-center px-2.5 py-1.5 rounded-lg border ${
                            rule.spoilerFree
                              ? 'bg-amber-500/15 border-amber-500/40'
                              : 'bg-slate-800/70 border-slate-700'
                          }`}
                        >
                          {rule.spoilerFree ? (
                            <EyeOff
                              size={13}
                              color="#FBBF24"
                              style={{ marginRight: 5 }}
                            />
                          ) : (
                            <Eye
                              size={13}
                              color={COLORS.textMuted}
                              style={{ marginRight: 5 }}
                            />
                          )}
                          <Text
                            className={`text-xs font-medium ${
                              rule.spoilerFree
                                ? 'text-amber-300'
                                : 'text-slate-300'
                            }`}
                          >
                            Sans Spoiler
                          </Text>
                        </Pressable>

                        <View className="flex-row items-center gap-2">
                          <Pressable
                            onPress={() => openEditModal(rule)}
                            style={({ pressed }) => [
                              pressed ? { opacity: 0.8 } : undefined,
                            ]}
                            className="flex-row items-center px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700"
                          >
                            <Edit3
                              size={13}
                              color="#93C5FD"
                              style={{ marginRight: 5 }}
                            />
                            <Text className="text-xs font-medium text-blue-300">
                              Modifier
                            </Text>
                          </Pressable>

                          <Pressable
                            onPress={() => handleConfirmDeleteRule(rule)}
                            style={({ pressed }) => [
                              pressed ? { opacity: 0.8 } : undefined,
                            ]}
                            className="flex-row items-center px-2.5 py-1.5 rounded-lg bg-red-500/10 border border-red-500/30"
                          >
                            <Trash2
                              size={13}
                              color="#F87171"
                              style={{ marginRight: 4 }}
                            />
                            <Text className="text-xs font-medium text-red-300">
                              Supprimer
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    </Card>
                  );
                })}
              </View>
            )}

            {rules.length === 0 && (
              <Pressable
                onPress={() => setActiveTab('presets')}
                className="mt-3 items-center py-2"
              >
                <Text className="text-xs font-semibold text-blue-400">
                  Parcourir les modèles pré-remplis →
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {/* TAB 2: MODÈLES PRÉ-REMPLIS */}
        {activeTab === 'presets' && (
          <View>
            {activePortals.length === 0 ? (
              <EmptyState
                title="Aucun portail actif"
                description="Activez au moins un portail sportif dans les Réglages pour consulter les modèles d’alertes."
              />
            ) : (
              <View className="gap-5">
                {activePortals.map((portal) => (
                  <View key={portal.id}>
                    <View className="flex-row items-center mb-2.5">
                      <PortalIcon
                        icon={portal.icon}
                        color={portal.accentColor}
                        size={18}
                      />
                      <Text
                        className="text-sm font-bold uppercase tracking-wider ml-2"
                        style={{ color: portal.accentColor }}
                      >
                        {portal.name}
                      </Text>
                    </View>

                    <View className="gap-3">
                      {portal.notificationSchema.presets.map((preset) => {
                        const alreadyAdded = hasPreset(portal.id, preset);
                        const presetKey = `${portal.id}:${preset.id}`;
                        const isAdding = addingPresetKey === presetKey;
                        const criteriaSummary = describeRuleCriteria(
                          preset.match,
                          portal.notificationSchema
                        );

                        return (
                          <Card
                            key={preset.id}
                            accentColor={portal.accentColor}
                          >
                            <View className="flex-row items-start justify-between mb-1.5 gap-2">
                              <Text className="text-sm font-semibold text-slate-100 flex-1">
                                {preset.name}
                              </Text>

                              {alreadyAdded ? (
                                <Badge
                                  variant="neutral"
                                  color="#10B981"
                                  label="Déjà ajoutée"
                                />
                              ) : (
                                <Pressable
                                  onPress={() => {
                                    void handleAddPreset(
                                      portal.id,
                                      preset.id,
                                      () => addFromPreset(portal.id, preset)
                                    );
                                  }}
                                  disabled={isAdding}
                                  style={({ pressed }) => [
                                    pressed ? { opacity: 0.85 } : undefined,
                                  ]}
                                  className="flex-row items-center bg-blue-600 px-3 py-1.5 rounded-lg"
                                >
                                  {isAdding ? (
                                    <ActivityIndicator
                                      size="small"
                                      color="#FFFFFF"
                                    />
                                  ) : (
                                    <>
                                      <Plus
                                        size={13}
                                        color="#FFFFFF"
                                        style={{ marginRight: 4 }}
                                      />
                                      <Text className="text-xs font-semibold text-white">
                                        Ajouter
                                      </Text>
                                    </>
                                  )}
                                </Pressable>
                              )}
                            </View>

                            <Text className="text-xs text-slate-400 mb-2.5 leading-relaxed">
                              {preset.description}
                            </Text>

                            <View className="bg-slate-950/60 border border-slate-800/80 rounded-xl px-3 py-2 mb-3">
                              <Text className="text-xs text-slate-300">
                                {criteriaSummary}
                              </Text>
                            </View>

                            <View className="flex-row flex-wrap gap-1.5">
                              {preset.events.map((eventKey) => {
                                const eventLabel =
                                  portal.notificationSchema.availableEvents.find(
                                    (ev) => ev.key === eventKey
                                  )?.label ?? eventKey;
                                return (
                                  <Badge
                                    key={eventKey}
                                    variant="neutral"
                                    color={portal.accentColor}
                                    label={eventLabel}
                                  />
                                );
                              })}
                            </View>
                          </Card>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* TAB 3: HISTORIQUE */}
        {activeTab === 'history' && (
          <View>
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-sm font-semibold text-slate-200">
                Alertes récentes
              </Text>
              <Pressable
                onPress={() => {
                  void handleRefreshHistory();
                }}
                disabled={isRefreshingHistory}
                style={({ pressed }) => [pressed ? { opacity: 0.8 } : undefined]}
                className="flex-row items-center bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl"
              >
                {isRefreshingHistory ? (
                  <ActivityIndicator
                    size="small"
                    color="#60A5FA"
                    style={{ marginRight: 6 }}
                  />
                ) : (
                  <RefreshCw
                    size={13}
                    color="#93C5FD"
                    style={{ marginRight: 6 }}
                  />
                )}
                <Text className="text-xs font-semibold text-blue-300">
                  Actualiser
                </Text>
              </Pressable>
            </View>

            {sentEvents.length === 0 ? (
              <EmptyState
                title="Aucune alerte reçue"
                description="Les notifications déclenchées par vos règles apparaîtront ici (connectez-vous pour synchroniser l’historique, ou testez en mode aperçu hors-ligne)."
              />
            ) : (
              <View className="gap-3">
                {sentEvents.map((item) => {
                  const portal = getPortal(item.sport);
                  const accentColor = portal?.accentColor ?? COLORS.primary;
                  const spoilerHidden = isSpoilerHidden(item.sport);

                  return (
                    <Card key={item.id} accentColor={accentColor}>
                      <View className="flex-row items-center justify-between mb-2">
                        <Badge
                          variant="neutral"
                          color={accentColor}
                          label={portal?.shortName ?? item.sport}
                        />
                        <View className="flex-row items-center">
                          <Clock
                            size={12}
                            color={COLORS.textMuted}
                            style={{ marginRight: 4 }}
                          />
                          <Text className="text-xs text-slate-400">
                            {formatEventTimestamp(item.sentAt)}
                          </Text>
                        </View>
                      </View>

                      <Text className="text-sm font-semibold text-slate-50 mb-1.5">
                        {item.title}
                      </Text>

                      <SpoilerText
                        text={item.body}
                        hidden={spoilerHidden}
                        placeholder="Détails masqués (Sans Spoiler) — toucher pour révéler"
                        className="text-xs text-slate-300 leading-relaxed"
                      />
                    </Card>
                  );
                })}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* VISUAL RULE EDITOR MODAL */}
      <Modal
        visible={isModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeModal}
      >
        <SafeAreaView className="flex-1 bg-slate-950" edges={['top', 'bottom', 'left', 'right']}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            className="flex-1"
          >
            {/* Modal Header */}
            <View className="flex-row items-center justify-between px-4 py-3.5 border-b border-slate-800 bg-slate-900">
              <Pressable
                onPress={closeModal}
                hitSlop={8}
                className="p-1.5 rounded-lg bg-slate-800"
              >
                <X size={18} color={COLORS.text} />
              </Pressable>

              <Text className="text-base font-bold text-slate-50">
                {editingRuleId ? 'Modifier la règle' : 'Nouvelle règle'}
              </Text>

              <Pressable
                onPress={() => {
                  void handleSaveRule();
                }}
                disabled={isSaving}
                style={({ pressed }) => [pressed ? { opacity: 0.85 } : undefined]}
                className="bg-blue-600 px-3.5 py-1.5 rounded-lg flex-row items-center"
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text className="text-xs font-semibold text-white">
                    Enregistrer
                  </Text>
                )}
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
              keyboardShouldPersistTaps="handled"
            >
              {/* Validation Errors */}
              {formErrors.length > 0 && (
                <View className="bg-red-500/15 border border-red-500/40 rounded-2xl p-3.5 mb-5">
                  <Text className="text-xs font-bold text-red-300 mb-1">
                    Veuillez corriger les éléments suivants :
                  </Text>
                  {formErrors.map((err, idx) => (
                    <Text key={idx} className="text-xs text-red-200 mt-0.5">
                      • {err}
                    </Text>
                  ))}
                </View>
              )}

              {/* 1. Sport Selector */}
              <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Sport
              </Text>
              <View className="flex-row flex-wrap gap-2 mb-5">
                {modalPortals.map((portal) => {
                  const selected = portal.id === draftSport;
                  return (
                    <Pressable
                      key={portal.id}
                      onPress={() => handleSelectSport(portal.id)}
                      style={
                        selected
                          ? {
                              backgroundColor: `${portal.accentColor}22`,
                              borderColor: portal.accentColor,
                            }
                          : undefined
                      }
                      className={`flex-row items-center px-3.5 py-2 rounded-xl border ${
                        selected
                          ? ''
                          : 'bg-slate-900 border-slate-800'
                      }`}
                    >
                      <PortalIcon
                        icon={portal.icon}
                        color={selected ? portal.accentColor : COLORS.textMuted}
                        size={16}
                      />
                      <Text
                        style={selected ? { color: portal.accentColor } : undefined}
                        className={`text-xs font-semibold ml-2 ${
                          selected ? '' : 'text-slate-300'
                        }`}
                      >
                        {portal.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* 2. Rule Name */}
              <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Nom de la règle
              </Text>
              <TextInput
                value={draftName}
                onChangeText={setDraftName}
                placeholder="Ex : Français en Ligue des champions"
                placeholderTextColor="#64748B"
                className="bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-3 text-sm text-slate-50 mb-5"
              />

              {/* 3. Events Multi-Select */}
              <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Événements déclencheurs
              </Text>
              <View className="flex-row flex-wrap gap-2 mb-5">
                {(currentPortal?.notificationSchema.availableEvents ?? []).map(
                  (ev) => {
                    const selected = draftEvents.includes(ev.key);
                    const accent = currentPortal?.accentColor ?? COLORS.primary;
                    return (
                      <Pressable
                        key={ev.key}
                        onPress={() => handleToggleEvent(ev.key)}
                        style={
                          selected
                            ? {
                                backgroundColor: `${accent}22`,
                                borderColor: accent,
                              }
                            : undefined
                        }
                        className={`flex-row items-center px-3 py-2 rounded-full border ${
                          selected
                            ? ''
                            : 'bg-slate-900 border-slate-800'
                        }`}
                      >
                        {selected && (
                          <Check
                            size={12}
                            color={accent}
                            style={{ marginRight: 5 }}
                          />
                        )}
                        <Text
                          style={selected ? { color: accent } : undefined}
                          className={`text-xs font-semibold ${
                            selected ? '' : 'text-slate-300'
                          }`}
                        >
                          {ev.label}
                        </Text>
                      </Pressable>
                    );
                  }
                )}
              </View>

              {/* 4. Combinator Selector */}
              <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Logique des conditions
              </Text>
              <View className="flex-row gap-2 mb-5">
                <Pressable
                  onPress={() => setDraftCombinator('all')}
                  className={`flex-1 py-2.5 px-3 rounded-xl border items-center ${
                    draftCombinator === 'all'
                      ? 'bg-blue-600/20 border-blue-500'
                      : 'bg-slate-900 border-slate-800'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      draftCombinator === 'all'
                        ? 'text-blue-300'
                        : 'text-slate-400'
                    }`}
                  >
                    Toutes les conditions (ET)
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setDraftCombinator('any')}
                  className={`flex-1 py-2.5 px-3 rounded-xl border items-center ${
                    draftCombinator === 'any'
                      ? 'bg-blue-600/20 border-blue-500'
                      : 'bg-slate-900 border-slate-800'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      draftCombinator === 'any'
                        ? 'text-blue-300'
                        : 'text-slate-400'
                    }`}
                  >
                    Au moins une (OU)
                  </Text>
                </Pressable>
              </View>

              {/* 5. Dynamic Condition Builder */}
              <View className="flex-row items-center justify-between mb-2.5">
                <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Critères de filtrage
                </Text>
                <Pressable
                  onPress={handleAddCondition}
                  style={({ pressed }) => [pressed ? { opacity: 0.85 } : undefined]}
                  className="flex-row items-center bg-slate-900 border border-slate-700 px-3 py-1.5 rounded-lg"
                >
                  <Plus size={13} color="#60A5FA" style={{ marginRight: 4 }} />
                  <Text className="text-xs font-semibold text-blue-300">
                    Ajouter une condition
                  </Text>
                </Pressable>
              </View>

              <View className="gap-3 mb-5">
                {draftConditions.map((cond, index) => {
                  const fields = currentPortal?.notificationSchema.fields ?? [];
                  const fieldSchema =
                    fields.find((f) => f.key === cond.field) ?? fields[0];
                  const operators = fieldSchema?.operators ?? ['eq'];

                  return (
                    <Card key={cond.key} className="p-3.5">
                      <View className="flex-row items-center justify-between mb-2.5">
                        <Text className="text-xs font-bold text-slate-300">
                          Condition {index + 1}
                        </Text>
                        {draftConditions.length > 1 && (
                          <Pressable
                            onPress={() => handleRemoveCondition(cond.key)}
                            className="p-1 rounded-lg bg-red-500/10 border border-red-500/30"
                          >
                            <Trash2 size={13} color="#F87171" />
                          </Pressable>
                        )}
                      </View>

                      {/* Field Selector */}
                      <Text className="text-[11px] font-medium text-slate-400 mb-1.5">
                        Champ
                      </Text>
                      <View className="flex-row flex-wrap gap-1.5 mb-3">
                        {fields.map((f) => {
                          const selected = f.key === fieldSchema?.key;
                          return (
                            <Pressable
                              key={f.key}
                              onPress={() =>
                                handleChangeConditionField(cond.key, f.key)
                              }
                              className={`px-2.5 py-1.5 rounded-lg border ${
                                selected
                                  ? 'bg-blue-600/20 border-blue-500'
                                  : 'bg-slate-950 border-slate-800'
                              }`}
                            >
                              <Text
                                className={`text-xs font-medium ${
                                  selected ? 'text-blue-300' : 'text-slate-300'
                                }`}
                              >
                                {f.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      {/* Operator Selector */}
                      <Text className="text-[11px] font-medium text-slate-400 mb-1.5">
                        Opérateur
                      </Text>
                      <View className="flex-row flex-wrap gap-1.5 mb-3">
                        {operators.map((op) => {
                          const selected = op === cond.op;
                          return (
                            <Pressable
                              key={op}
                              onPress={() =>
                                handleChangeConditionOperator(
                                  cond.key,
                                  op,
                                  fieldSchema
                                )
                              }
                              className={`px-3 py-1.5 rounded-lg border ${
                                selected
                                  ? 'bg-purple-500/20 border-purple-400'
                                  : 'bg-slate-950 border-slate-800'
                              }`}
                            >
                              <Text
                                className={`text-xs font-semibold ${
                                  selected ? 'text-purple-200' : 'text-slate-300'
                                }`}
                              >
                                {OPERATOR_LABELS[op] ?? op}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      {/* Value Input */}
                      <Text className="text-[11px] font-medium text-slate-400 mb-1.5">
                        Valeur
                        {fieldSchema?.unit ? ` (${fieldSchema.unit})` : ''}
                      </Text>

                      {fieldSchema?.type === 'enum' &&
                      fieldSchema.options &&
                      fieldSchema.options.length > 0 ? (
                        <View className="flex-row flex-wrap gap-1.5">
                          {fieldSchema.options.map((opt) => {
                            const isSelected =
                              cond.op === 'in'
                                ? cond.multiValues.includes(opt.value)
                                : cond.singleValue === opt.value;

                            return (
                              <Pressable
                                key={opt.value}
                                onPress={() => {
                                  if (cond.op === 'in') {
                                    handleToggleMultiEnumValue(
                                      cond.key,
                                      opt.value
                                    );
                                  } else {
                                    handleSelectSingleEnumValue(
                                      cond.key,
                                      opt.value
                                    );
                                  }
                                }}
                                className={`flex-row items-center px-3 py-1.5 rounded-full border ${
                                  isSelected
                                    ? 'bg-emerald-500/20 border-emerald-400'
                                    : 'bg-slate-950 border-slate-800'
                                }`}
                              >
                                {isSelected && (
                                  <Check
                                    size={12}
                                    color="#34D399"
                                    style={{ marginRight: 4 }}
                                  />
                                )}
                                <Text
                                  className={`text-xs font-medium ${
                                    isSelected
                                      ? 'text-emerald-200'
                                      : 'text-slate-300'
                                  }`}
                                >
                                  {opt.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      ) : fieldSchema?.type === 'number' ? (
                        <View className="flex-row items-center bg-slate-950 border border-slate-800 rounded-xl px-3">
                          <TextInput
                            value={cond.singleValue}
                            onChangeText={(txt) =>
                              handleChangeConditionText(cond.key, txt)
                            }
                            keyboardType="numeric"
                            placeholder={fieldSchema.placeholder ?? '0'}
                            placeholderTextColor="#64748B"
                            className="flex-1 py-2.5 text-sm text-slate-50"
                          />
                          {fieldSchema.unit && (
                            <Text className="text-xs font-semibold text-slate-400 ml-2">
                              {fieldSchema.unit}
                            </Text>
                          )}
                        </View>
                      ) : (
                        <View>
                          <TextInput
                            value={cond.singleValue}
                            onChangeText={(txt) =>
                              handleChangeConditionText(cond.key, txt)
                            }
                            placeholder={
                              cond.op === 'in'
                                ? `${fieldSchema?.placeholder ?? 'Valeur 1'}, Autre`
                                : fieldSchema?.placeholder ?? 'Saisir une valeur'
                            }
                            placeholderTextColor="#64748B"
                            className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-slate-50"
                          />
                          {cond.op === 'in' && (
                            <Text className="text-[11px] text-slate-400 mt-1">
                              Valeurs séparées par des virgules
                            </Text>
                          )}
                        </View>
                      )}
                    </Card>
                  );
                })}
              </View>

              {/* 6. Spoiler-Free Rule Switch */}
              <Card className="mb-4">
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center flex-1 mr-3">
                    <EyeOff
                      size={18}
                      color="#FBBF24"
                      style={{ marginRight: 10 }}
                    />
                    <View className="flex-1">
                      <Text className="text-sm font-semibold text-slate-100">
                        Mode Sans Spoiler pour cette règle
                      </Text>
                      <Text className="text-xs text-slate-400 mt-0.5">
                        Masque le score ou le vainqueur dans la notification reçue
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={draftSpoilerFree}
                    onValueChange={setDraftSpoilerFree}
                    trackColor={{ false: '#334155', true: '#F59E0B' }}
                    thumbColor="#F8FAFC"
                  />
                </View>
              </Card>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
