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
  RADIUS,
  ScreenHeader,
  SectionHeader,
  SpoilerText,
  TabsBar,
  type TabBarItem,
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

  const tabItems: TabBarItem<ActiveTab>[] = [
    { key: 'rules', label: 'Mes règles', badge: rules.length },
    { key: 'presets', label: 'Modèles' },
    { key: 'history', label: 'Historique', badge: sentEvents.length },
  ];

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      edges={['top', 'left', 'right']}
    >
      {/* Compact ScreenHeader + Underline TabsBar */}
      <ScreenHeader
        title="Alertes & Règles"
        subtitle="Règles composées par critères"
        bordered={false}
        rightSlot={
          <Pressable
            onPress={openCreateModal}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: COLORS.primary,
              paddingHorizontal: 11,
              paddingVertical: 7,
              borderRadius: RADIUS.md,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Plus size={14} color={COLORS.onBright} style={{ marginRight: 4 }} />
            <Text
              style={{
                fontSize: 12,
                fontWeight: '700',
                color: COLORS.onBright,
              }}
            >
              Nouvelle
            </Text>
          </Pressable>
        }
      />

      <TabsBar
        tabs={tabItems}
        activeKey={activeTab}
        onChange={setActiveTab}
      />

      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 32 }}>
        {/* Compact Grouped DND & Push Status Card */}
        <Card noPadding style={{ marginBottom: 16, overflow: 'hidden' }}>
          {/* DND Row */}
          <Pressable
            onPress={() => router.push('/(tabs)/settings')}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              minHeight: 48,
              paddingHorizontal: 12,
              paddingVertical: 10,
              borderBottomWidth: 1,
              borderBottomColor: COLORS.borderSubtle,
              backgroundColor: pressed ? COLORS.surfaceHover : 'transparent',
            })}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 }}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: RADIUS.sm,
                  backgroundColor: COLORS.frenchSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 10,
                }}
              >
                <Moon size={15} color={COLORS.french} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13.5, fontWeight: '600', color: COLORS.text }}>
                  Ne pas déranger
                </Text>
                <Text numberOfLines={1} style={{ fontSize: 11.5, color: COLORS.textMuted, marginTop: 1 }}>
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
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Badge
                variant={dndEnabled ? 'upcoming' : 'neutral'}
                label={dndEnabled ? 'Actif' : 'Inactif'}
              />
              <ChevronRight size={15} color={COLORS.textMuted} />
            </View>
          </Pressable>

          {/* Push Status Row */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              minHeight: 48,
              paddingHorizontal: 12,
              paddingVertical: 10,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 }}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: RADIUS.sm,
                  backgroundColor: pushToken ? COLORS.winSoft : COLORS.surfaceElevated,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 10,
                }}
              >
                {pushToken ? (
                  <Bell size={15} color={COLORS.winText} />
                ) : (
                  <BellOff size={15} color={COLORS.textMuted} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13.5, fontWeight: '600', color: COLORS.text }}>
                  {pushToken ? 'Push actif' : 'Push non activé'}
                </Text>
                <Text numberOfLines={1} style={{ fontSize: 11.5, color: COLORS.textMuted, marginTop: 1 }}>
                  {pushToken
                    ? 'Notifications temps réel configurées'
                    : 'Activez les notifications push sur cet appareil'}
                </Text>
              </View>
            </View>

            {pushToken ? (
              <Badge variant="success" label="Prêt" />
            ) : (
              <Pressable
                onPress={() => {
                  void handleActivatePush();
                }}
                disabled={isSyncingPush}
                style={({ pressed }) => ({
                  backgroundColor: COLORS.primarySoft,
                  borderWidth: 1,
                  borderColor: 'rgba(56, 189, 248, 0.38)',
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: RADIUS.sm,
                  flexDirection: 'row',
                  alignItems: 'center',
                  opacity: pressed || isSyncingPush ? 0.75 : 1,
                })}
              >
                {isSyncingPush ? (
                  <ActivityIndicator size="small" color={COLORS.primary} />
                ) : (
                  <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.primary }}>
                    Activer
                  </Text>
                )}
              </Pressable>
            )}
          </View>
        </Card>

        {/* TAB 1: MES RÈGLES */}
        {activeTab === 'rules' && (
          <View>
            {isLoading && rules.length === 0 ? (
              <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text style={{ fontSize: 12.5, color: COLORS.textMuted, marginTop: 10 }}>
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
              <View style={{ gap: 10 }}>
                {rules.map((rule) => {
                  const portal = getPortal(rule.sport);
                  const accentColor = portal?.accentColor ?? COLORS.primary;
                  const criteriaSummary = describeRuleCriteria(
                    rule.matchCriteria,
                    portal?.notificationSchema
                  );

                  return (
                    <Card key={rule.id} compact accentColor={accentColor}>
                      {/* Card Header */}
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: 6,
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 }}>
                          <View
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: RADIUS.sm,
                              backgroundColor: `${accentColor}1F`,
                              alignItems: 'center',
                              justifyContent: 'center',
                              marginRight: 9,
                            }}
                          >
                            <PortalIcon
                              icon={portal?.icon ?? rule.sport}
                              color={accentColor}
                              size={15}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text
                              numberOfLines={1}
                              style={{
                                fontSize: 14,
                                fontWeight: '700',
                                color: rule.enabled ? COLORS.text : COLORS.textMuted,
                              }}
                            >
                              {rule.name}
                            </Text>
                            <Text style={{ fontSize: 11.5, color: COLORS.textMuted }}>
                              {portal?.name ?? rule.sport}
                            </Text>
                          </View>
                        </View>

                        <Switch
                          value={rule.enabled}
                          onValueChange={(value) => {
                            void toggleRule(rule.id, value);
                          }}
                          trackColor={{ false: COLORS.surfaceElevated, true: accentColor }}
                          thumbColor={COLORS.text}
                        />
                      </View>

                      {/* Compact Criteria Summary Line (no nested dark-in-dark box) */}
                      <Text
                        style={{
                          fontSize: 12,
                          color: COLORS.textSecondary,
                          lineHeight: 17,
                          marginBottom: 8,
                        }}
                      >
                        {criteriaSummary}
                      </Text>

                      {/* Event Badges */}
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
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

                      {/* Clean Action Footer */}
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingTop: 9,
                          borderTopWidth: 1,
                          borderTopColor: COLORS.borderSubtle,
                          gap: 8,
                        }}
                      >
                        <Pressable
                          onPress={() => {
                            void toggleRuleSpoilerFree(rule.id, !rule.spoilerFree);
                          }}
                          style={({ pressed }) => ({
                            flexDirection: 'row',
                            alignItems: 'center',
                            paddingHorizontal: 9,
                            paddingVertical: 5,
                            borderRadius: RADIUS.sm,
                            borderWidth: 1,
                            backgroundColor: rule.spoilerFree
                              ? COLORS.warnSoft
                              : pressed
                                ? COLORS.surfaceHover
                                : COLORS.surfaceElevated,
                            borderColor: rule.spoilerFree
                              ? 'rgba(245, 158, 11, 0.42)'
                              : COLORS.border,
                          })}
                        >
                          {rule.spoilerFree ? (
                            <EyeOff
                              size={12}
                              color={COLORS.warnText}
                              style={{ marginRight: 5 }}
                            />
                          ) : (
                            <Eye
                              size={12}
                              color={COLORS.textMuted}
                              style={{ marginRight: 5 }}
                            />
                          )}
                          <Text
                            style={{
                              fontSize: 11.5,
                              fontWeight: '600',
                              color: rule.spoilerFree
                                ? COLORS.warnText
                                : COLORS.textSecondary,
                            }}
                          >
                            Sans Spoiler
                          </Text>
                        </Pressable>

                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Pressable
                            onPress={() => openEditModal(rule)}
                            style={({ pressed }) => ({
                              flexDirection: 'row',
                              alignItems: 'center',
                              paddingHorizontal: 9,
                              paddingVertical: 5,
                              borderRadius: RADIUS.sm,
                              backgroundColor: pressed
                                ? COLORS.surfaceHover
                                : COLORS.surfaceElevated,
                              borderWidth: 1,
                              borderColor: COLORS.border,
                            })}
                          >
                            <Edit3
                              size={12}
                              color={COLORS.primary}
                              style={{ marginRight: 4 }}
                            />
                            <Text style={{ fontSize: 11.5, fontWeight: '600', color: COLORS.primary }}>
                              Modifier
                            </Text>
                          </Pressable>

                          <Pressable
                            onPress={() => handleConfirmDeleteRule(rule)}
                            style={({ pressed }) => ({
                              flexDirection: 'row',
                              alignItems: 'center',
                              paddingHorizontal: 9,
                              paddingVertical: 5,
                              borderRadius: RADIUS.sm,
                              backgroundColor: COLORS.lossSoft,
                              borderWidth: 1,
                              borderColor: COLORS.liveBorder,
                              opacity: pressed ? 0.8 : 1,
                            })}
                          >
                            <Trash2
                              size={12}
                              color={COLORS.lossText}
                              style={{ marginRight: 4 }}
                            />
                            <Text style={{ fontSize: 11.5, fontWeight: '600', color: COLORS.liveText }}>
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
                style={{ marginTop: 12, alignItems: 'center', paddingVertical: 8 }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: COLORS.primary }}>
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
              <View style={{ gap: 18 }}>
                {activePortals.map((portal) => (
                  <View key={portal.id}>
                    <SectionHeader
                      title={portal.name}
                      accentColor={portal.accentColor}
                    />

                    <View style={{ gap: 10 }}>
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
                            compact
                            accentColor={portal.accentColor}
                          >
                            <View
                              style={{
                                flexDirection: 'row',
                                alignItems: 'flex-start',
                                justifyContent: 'space-between',
                                marginBottom: 4,
                                gap: 8,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 14,
                                  fontWeight: '700',
                                  color: COLORS.text,
                                  flex: 1,
                                }}
                              >
                                {preset.name}
                              </Text>

                              {alreadyAdded ? (
                                <Badge variant="success" label="Ajoutée" />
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
                                  style={({ pressed }) => ({
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    backgroundColor: COLORS.primary,
                                    paddingHorizontal: 10,
                                    paddingVertical: 5,
                                    borderRadius: RADIUS.sm,
                                    opacity: pressed || isAdding ? 0.8 : 1,
                                  })}
                                >
                                  {isAdding ? (
                                    <ActivityIndicator
                                      size="small"
                                      color={COLORS.onBright}
                                    />
                                  ) : (
                                    <>
                                      <Plus
                                        size={12}
                                        color={COLORS.onBright}
                                        style={{ marginRight: 4 }}
                                      />
                                      <Text
                                        style={{
                                          fontSize: 11.5,
                                          fontWeight: '700',
                                          color: COLORS.onBright,
                                        }}
                                      >
                                        Ajouter
                                      </Text>
                                    </>
                                  )}
                                </Pressable>
                              )}
                            </View>

                            <Text
                              style={{
                                fontSize: 12,
                                color: COLORS.textMuted,
                                lineHeight: 17,
                                marginBottom: 6,
                              }}
                            >
                              {preset.description}
                            </Text>

                            <Text
                              style={{
                                fontSize: 11.5,
                                color: COLORS.textSecondary,
                                marginBottom: 8,
                              }}
                            >
                              {criteriaSummary}
                            </Text>

                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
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
            <SectionHeader
              title="Alertes récentes"
              accentColor={COLORS.primary}
              rightSlot={
                <Pressable
                  onPress={() => {
                    void handleRefreshHistory();
                  }}
                  disabled={isRefreshingHistory}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: pressed ? COLORS.surfaceHover : COLORS.surface,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: RADIUS.sm,
                    opacity: isRefreshingHistory ? 0.75 : 1,
                  })}
                >
                  {isRefreshingHistory ? (
                    <ActivityIndicator
                      size="small"
                      color={COLORS.primary}
                      style={{ marginRight: 5 }}
                    />
                  ) : (
                    <RefreshCw
                      size={12}
                      color={COLORS.primary}
                      style={{ marginRight: 5 }}
                    />
                  )}
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: COLORS.primary }}>
                    Actualiser
                  </Text>
                </Pressable>
              }
            />

            {sentEvents.length === 0 ? (
              <EmptyState
                title="Aucune alerte reçue"
                description="Les notifications déclenchées par vos règles apparaîtront ici (connectez-vous pour synchroniser l’historique, ou testez en mode aperçu hors-ligne)."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {sentEvents.map((item) => {
                  const portal = getPortal(item.sport);
                  const accentColor = portal?.accentColor ?? COLORS.primary;
                  const spoilerHidden = isSpoilerHidden(item.sport);

                  return (
                    <Card key={item.id} compact accentColor={accentColor}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: 6,
                        }}
                      >
                        <Badge
                          variant="neutral"
                          color={accentColor}
                          label={portal?.shortName ?? item.sport}
                        />
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Clock
                            size={11}
                            color={COLORS.textMuted}
                            style={{ marginRight: 4 }}
                          />
                          <Text style={{ fontSize: 11.5, color: COLORS.textMuted }}>
                            {formatEventTimestamp(item.sentAt)}
                          </Text>
                        </View>
                      </View>

                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: '700',
                          color: COLORS.text,
                          marginBottom: 4,
                        }}
                      >
                        {item.title}
                      </Text>

                      <SpoilerText
                        value={item.body}
                        hidden={spoilerHidden}
                        placeholder="Détails masqués (Sans Spoiler) — toucher pour révéler"
                        style={{ fontSize: 12.5, color: COLORS.textSecondary, lineHeight: 18 }}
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
        <SafeAreaView
          style={{ flex: 1, backgroundColor: COLORS.bg }}
          edges={['top', 'bottom', 'left', 'right']}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={{ flex: 1 }}
          >
            {/* Modal Header */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 14,
                paddingVertical: 11,
                borderBottomWidth: 1,
                borderBottomColor: COLORS.border,
                backgroundColor: COLORS.surface,
              }}
            >
              <Pressable
                onPress={closeModal}
                hitSlop={8}
                style={({ pressed }) => ({
                  width: 34,
                  height: 34,
                  borderRadius: RADIUS.sm,
                  backgroundColor: pressed ? COLORS.surfaceHover : COLORS.surfaceElevated,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                })}
              >
                <X size={17} color={COLORS.text} />
              </Pressable>

              <Text style={{ fontSize: 15.5, fontWeight: '700', color: COLORS.text }}>
                {editingRuleId ? 'Modifier la règle' : 'Nouvelle règle'}
              </Text>

              <Pressable
                onPress={() => {
                  void handleSaveRule();
                }}
                disabled={isSaving}
                style={({ pressed }) => ({
                  backgroundColor: COLORS.primary,
                  paddingHorizontal: 13,
                  paddingVertical: 7,
                  borderRadius: RADIUS.sm,
                  flexDirection: 'row',
                  alignItems: 'center',
                  opacity: pressed || isSaving ? 0.8 : 1,
                })}
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color={COLORS.onBright} />
                ) : (
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: COLORS.onBright }}>
                    Enregistrer
                  </Text>
                )}
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={{ padding: 14, paddingBottom: 44 }}
              keyboardShouldPersistTaps="handled"
            >
              {/* Validation Errors */}
              {formErrors.length > 0 && (
                <View
                  style={{
                    backgroundColor: COLORS.lossSoft,
                    borderWidth: 1,
                    borderColor: COLORS.liveBorder,
                    borderRadius: RADIUS.tile,
                    padding: 12,
                    marginBottom: 16,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: COLORS.liveText,
                      marginBottom: 4,
                    }}
                  >
                    Veuillez corriger les éléments suivants :
                  </Text>
                  {formErrors.map((err, idx) => (
                    <Text
                      key={idx}
                      style={{ fontSize: 12, color: COLORS.text, marginTop: 2 }}
                    >
                      • {err}
                    </Text>
                  ))}
                </View>
              )}

              {/* 1. Sport Selector */}
              <SectionHeader title="Sport" accentColor={COLORS.primary} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
                {modalPortals.map((portal) => {
                  const selected = portal.id === draftSport;
                  return (
                    <Pressable
                      key={portal.id}
                      onPress={() => handleSelectSport(portal.id)}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: RADIUS.md,
                        borderWidth: 1,
                        backgroundColor: selected
                          ? `${portal.accentColor}22`
                          : pressed
                            ? COLORS.surfaceHover
                            : COLORS.surface,
                        borderColor: selected ? portal.accentColor : COLORS.border,
                      })}
                    >
                      <PortalIcon
                        icon={portal.icon}
                        color={selected ? portal.accentColor : COLORS.textMuted}
                        size={15}
                      />
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontWeight: '700',
                          marginLeft: 7,
                          color: selected ? portal.accentColor : COLORS.textSecondary,
                        }}
                      >
                        {portal.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* 2. Rule Name */}
              <SectionHeader title="Nom de la règle" accentColor={COLORS.primary} />
              <TextInput
                value={draftName}
                onChangeText={setDraftName}
                placeholder="Ex : Français en Ligue des champions"
                placeholderTextColor={COLORS.placeholder}
                style={{
                  backgroundColor: COLORS.surface,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  borderRadius: RADIUS.md,
                  paddingHorizontal: 12,
                  paddingVertical: 11,
                  fontSize: 14,
                  color: COLORS.text,
                  marginBottom: 18,
                }}
              />

              {/* 3. Events Multi-Select */}
              <SectionHeader title="Événements déclencheurs" accentColor={COLORS.primary} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 18 }}>
                {(currentPortal?.notificationSchema.availableEvents ?? []).map(
                  (ev) => {
                    const selected = draftEvents.includes(ev.key);
                    const accent = currentPortal?.accentColor ?? COLORS.primary;
                    return (
                      <Pressable
                        key={ev.key}
                        onPress={() => handleToggleEvent(ev.key)}
                        style={({ pressed }) => ({
                          flexDirection: 'row',
                          alignItems: 'center',
                          paddingHorizontal: 11,
                          paddingVertical: 7,
                          borderRadius: RADIUS.pill,
                          borderWidth: 1,
                          backgroundColor: selected
                            ? `${accent}22`
                            : pressed
                              ? COLORS.surfaceHover
                              : COLORS.surface,
                          borderColor: selected ? accent : COLORS.border,
                        })}
                      >
                        {selected && (
                          <Check
                            size={12}
                            color={accent}
                            style={{ marginRight: 5 }}
                          />
                        )}
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '600',
                            color: selected ? accent : COLORS.textSecondary,
                          }}
                        >
                          {ev.label}
                        </Text>
                      </Pressable>
                    );
                  }
                )}
              </View>

              {/* 4. Combinator Selector */}
              <SectionHeader title="Logique des conditions" accentColor={COLORS.primary} />
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 18 }}>
                <Pressable
                  onPress={() => setDraftCombinator('all')}
                  style={({ pressed }) => ({
                    flex: 1,
                    paddingVertical: 10,
                    paddingHorizontal: 10,
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    alignItems: 'center',
                    backgroundColor:
                      draftCombinator === 'all'
                        ? COLORS.primarySoft
                        : pressed
                          ? COLORS.surfaceHover
                          : COLORS.surface,
                    borderColor:
                      draftCombinator === 'all' ? COLORS.primary : COLORS.border,
                  })}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color:
                        draftCombinator === 'all'
                          ? COLORS.primary
                          : COLORS.textMuted,
                    }}
                  >
                    Toutes les conditions (ET)
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setDraftCombinator('any')}
                  style={({ pressed }) => ({
                    flex: 1,
                    paddingVertical: 10,
                    paddingHorizontal: 10,
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    alignItems: 'center',
                    backgroundColor:
                      draftCombinator === 'any'
                        ? COLORS.primarySoft
                        : pressed
                          ? COLORS.surfaceHover
                          : COLORS.surface,
                    borderColor:
                      draftCombinator === 'any' ? COLORS.primary : COLORS.border,
                  })}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color:
                        draftCombinator === 'any'
                          ? COLORS.primary
                          : COLORS.textMuted,
                    }}
                  >
                    Au moins une (OU)
                  </Text>
                </Pressable>
              </View>

              {/* 5. Dynamic Condition Builder */}
              <SectionHeader
                title="Critères de filtrage"
                accentColor={COLORS.primary}
                rightSlot={
                  <Pressable
                    onPress={handleAddCondition}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      backgroundColor: pressed ? COLORS.surfaceHover : COLORS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: RADIUS.sm,
                    })}
                  >
                    <Plus size={12} color={COLORS.primary} style={{ marginRight: 4 }} />
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: COLORS.primary }}>
                      Ajouter
                    </Text>
                  </Pressable>
                }
              />

              <View style={{ gap: 10, marginBottom: 18 }}>
                {draftConditions.map((cond, index) => {
                  const fields = currentPortal?.notificationSchema.fields ?? [];
                  const fieldSchema =
                    fields.find((f) => f.key === cond.field) ?? fields[0];
                  const operators = fieldSchema?.operators ?? ['eq'];

                  return (
                    <Card key={cond.key} compact>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: 10,
                        }}
                      >
                        <Text style={{ fontSize: 12.5, fontWeight: '700', color: COLORS.textSecondary }}>
                          Condition {index + 1}
                        </Text>
                        {draftConditions.length > 1 && (
                          <Pressable
                            onPress={() => handleRemoveCondition(cond.key)}
                            style={{
                              padding: 5,
                              borderRadius: RADIUS.sm,
                              backgroundColor: COLORS.lossSoft,
                              borderWidth: 1,
                              borderColor: COLORS.liveBorder,
                            }}
                          >
                            <Trash2 size={13} color={COLORS.lossText} />
                          </Pressable>
                        )}
                      </View>

                      {/* Field Selector */}
                      <Text style={{ fontSize: 11, fontWeight: '600', color: COLORS.textMuted, marginBottom: 6 }}>
                        Champ
                      </Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                        {fields.map((f) => {
                          const selected = f.key === fieldSchema?.key;
                          return (
                            <Pressable
                              key={f.key}
                              onPress={() =>
                                handleChangeConditionField(cond.key, f.key)
                              }
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 6,
                                borderRadius: RADIUS.sm,
                                borderWidth: 1,
                                backgroundColor: selected
                                  ? COLORS.primarySoft
                                  : COLORS.surfaceElevated,
                                borderColor: selected ? COLORS.primary : COLORS.border,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: '600',
                                  color: selected ? COLORS.primary : COLORS.textSecondary,
                                }}
                              >
                                {f.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      {/* Operator Selector */}
                      <Text style={{ fontSize: 11, fontWeight: '600', color: COLORS.textMuted, marginBottom: 6 }}>
                        Opérateur
                      </Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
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
                              style={{
                                paddingHorizontal: 11,
                                paddingVertical: 6,
                                borderRadius: RADIUS.sm,
                                borderWidth: 1,
                                backgroundColor: selected
                                  ? 'rgba(167, 139, 250, 0.18)'
                                  : COLORS.surfaceElevated,
                                borderColor: selected ? COLORS.chess : COLORS.border,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: '700',
                                  color: selected ? COLORS.chess : COLORS.textSecondary,
                                }}
                              >
                                {OPERATOR_LABELS[op] ?? op}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      {/* Value Input */}
                      <Text style={{ fontSize: 11, fontWeight: '600', color: COLORS.textMuted, marginBottom: 6 }}>
                        Valeur
                        {fieldSchema?.unit ? ` (${fieldSchema.unit})` : ''}
                      </Text>

                      {fieldSchema?.type === 'enum' &&
                      fieldSchema.options &&
                      fieldSchema.options.length > 0 ? (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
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
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  paddingHorizontal: 11,
                                  paddingVertical: 6,
                                  borderRadius: RADIUS.pill,
                                  borderWidth: 1,
                                  backgroundColor: isSelected
                                    ? COLORS.winSoft
                                    : COLORS.surfaceElevated,
                                  borderColor: isSelected ? COLORS.win : COLORS.border,
                                }}
                              >
                                {isSelected && (
                                  <Check
                                    size={11}
                                    color={COLORS.winText}
                                    style={{ marginRight: 4 }}
                                  />
                                )}
                                <Text
                                  style={{
                                    fontSize: 12,
                                    fontWeight: '600',
                                    color: isSelected
                                      ? COLORS.winText
                                      : COLORS.textSecondary,
                                  }}
                                >
                                  {opt.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      ) : fieldSchema?.type === 'number' ? (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            backgroundColor: COLORS.surfaceInset,
                            borderWidth: 1,
                            borderColor: COLORS.border,
                            borderRadius: RADIUS.md,
                            paddingHorizontal: 12,
                          }}
                        >
                          <TextInput
                            value={cond.singleValue}
                            onChangeText={(txt) =>
                              handleChangeConditionText(cond.key, txt)
                            }
                            keyboardType="numeric"
                            placeholder={fieldSchema.placeholder ?? '0'}
                            placeholderTextColor={COLORS.placeholder}
                            style={{
                              flex: 1,
                              paddingVertical: 10,
                              fontSize: 14,
                              color: COLORS.text,
                            }}
                          />
                          {fieldSchema.unit && (
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: '600',
                                color: COLORS.textMuted,
                                marginLeft: 8,
                              }}
                            >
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
                            placeholderTextColor={COLORS.placeholder}
                            style={{
                              backgroundColor: COLORS.surfaceInset,
                              borderWidth: 1,
                              borderColor: COLORS.border,
                              borderRadius: RADIUS.md,
                              paddingHorizontal: 12,
                              paddingVertical: 10,
                              fontSize: 14,
                              color: COLORS.text,
                            }}
                          />
                          {cond.op === 'in' && (
                            <Text style={{ fontSize: 11, color: COLORS.textMuted, marginTop: 4 }}>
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
              <Card compact style={{ marginBottom: 14 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 }}>
                    <EyeOff
                      size={17}
                      color={COLORS.warnText}
                      style={{ marginRight: 10 }}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13.5, fontWeight: '600', color: COLORS.text }}>
                        Mode Sans Spoiler pour cette règle
                      </Text>
                      <Text style={{ fontSize: 11.5, color: COLORS.textMuted, marginTop: 1.5 }}>
                        Masque le score ou le vainqueur dans la notification reçue
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={draftSpoilerFree}
                    onValueChange={setDraftSpoilerFree}
                    trackColor={{ false: COLORS.surfaceElevated, true: COLORS.warn }}
                    thumbColor={COLORS.text}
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
