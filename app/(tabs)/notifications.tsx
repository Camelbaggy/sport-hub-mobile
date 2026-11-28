import React, { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BellRing, Clock, Moon } from 'lucide-react-native';

import { getEnabledPortals } from '@/portals';
import { usePreferences } from '@/store';
import { Badge, Card, EmptyState, PortalIcon } from '@/ui';

export default function NotificationsScreen() {
  const {
    enabledPortals,
    dndEnabled,
    dndStart,
    dndEnd,
    dndAllowLiveExceptions,
  } = usePreferences();

  const portals = useMemo(
    () => getEnabledPortals(enabledPortals),
    [enabledPortals]
  );

  return (
    <SafeAreaView className="flex-1 bg-slate-950" edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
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
          <Badge variant="accent" label="Phase 2" />
        </View>

        {/* DND Status Summary Card */}
        <Card className="mb-6">
          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-row items-center">
              <View className="w-9 h-9 rounded-xl bg-blue-500/15 items-center justify-center mr-3">
                <Moon size={18} color="#60A5FA" />
              </View>
              <View>
                <Text className="text-sm font-semibold text-slate-100">
                  Ne pas déranger
                </Text>
                <Text className="text-xs text-slate-400">
                  {dndEnabled
                    ? `Actif de ${dndStart} à ${dndEnd}`
                    : 'Désactivé — alertes actives 24h/24'}
                </Text>
              </View>
            </View>
            <Badge
              variant={dndEnabled ? 'upcoming' : 'neutral'}
              label={dndEnabled ? 'Actif' : 'Inactif'}
            />
          </View>

          {dndEnabled && (
            <View className="flex-row items-center mt-2 pt-2 border-t border-slate-800">
              <Clock size={14} color="#94A3B8" style={{ marginRight: 6 }} />
              <Text className="text-xs text-slate-400">
                {dndAllowLiveExceptions
                  ? 'Exceptions autorisées pour les matchs suivis en direct.'
                  : 'Aucune exception pendant la plage silencieuse.'}
              </Text>
            </View>
          )}
        </Card>

        {/* Phase 2 Banner */}
        <Card className="mb-6 bg-purple-500/10 border-purple-500/30">
          <View className="flex-row items-start">
            <BellRing size={18} color="#C084FC" style={{ marginTop: 2, marginRight: 10 }} />
            <View className="flex-1">
              <View className="flex-row items-center justify-between mb-1">
                <Text className="text-sm font-semibold text-purple-200">
                  Livraison Push & Éditeur (Phase 2)
                </Text>
                <Badge variant="accent" label="Bientôt" />
              </View>
              <Text className="text-xs text-purple-200/80 leading-relaxed">
                L’envoi des notifications push temps réel (Expo Push / FCM / APNs) et la création de règles personnalisées arriveront en Phase 2. Voici les modèles pré-remplis disponibles pour vos portails actifs.
              </Text>
            </View>
          </View>
        </Card>

        {/* Pre-filled Rule Templates Grouped by Sport */}
        <Text className="text-base font-semibold text-slate-100 mb-3">
          Modèles de règles pré-remplis
        </Text>

        {portals.length === 0 ? (
          <EmptyState
            title="Aucun portail actif"
            description="Activez au moins un portail sportif dans les Réglages pour consulter les modèles d’alertes."
          />
        ) : (
          <View className="gap-5">
            {portals.map((portal) => (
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
                  {portal.notificationSchema.presets.map((preset) => (
                    <Card key={preset.id} accentColor={portal.accentColor}>
                      <View className="flex-row items-start justify-between mb-1.5">
                        <Text className="text-sm font-semibold text-slate-100 flex-1 mr-2">
                          {preset.name}
                        </Text>
                        <Badge variant="accent" label="Phase 2" />
                      </View>
                      <Text className="text-xs text-slate-400 mb-3 leading-relaxed">
                        {preset.description}
                      </Text>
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
                  ))}
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
