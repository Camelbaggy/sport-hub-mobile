import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { COLORS, TABULAR_NUMS } from './theme';

export interface TabBarItem<T extends string = string> {
  key: T;
  label: string;
  badge?: string | number;
  live?: boolean;
  accentColor?: string;
}

export interface TabsBarProps<T extends string = string> {
  tabs: TabBarItem<T>[];
  activeKey: T;
  onChange: (key: T) => void;
  accentColor?: string;
  scrollable?: boolean;
}

/**
 * Underline TabsBar matching coupes-europe (.tabs-bar) & Echecs (.sheet-tabs):
 * compact 42px height, crisp 3px colored bottom border on active tab, optional red live dot.
 */
export function TabsBar<T extends string = string>({
  tabs,
  activeKey,
  onChange,
  accentColor = COLORS.primary,
  scrollable = false,
}: TabsBarProps<T>) {
  const renderTab = (tab: TabBarItem<T>) => {
    const isActive = tab.key === activeKey;
    const activeColor = tab.accentColor ?? accentColor;

    return (
      <TouchableOpacity
        key={tab.key}
        activeOpacity={0.75}
        onPress={() => onChange(tab.key)}
        style={{
          flex: scrollable ? undefined : 1,
          minHeight: 42,
          paddingHorizontal: scrollable ? 14 : 8,
          paddingVertical: 10,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          borderBottomWidth: 3,
          borderBottomColor: isActive ? activeColor : 'transparent',
        }}
      >
        {tab.live ? (
          <View
            style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: COLORS.live,
              marginRight: 5,
            }}
          />
        ) : null}
        <Text
          numberOfLines={1}
          style={{
            fontSize: 13,
            fontWeight: isActive ? '700' : '600',
            color: isActive ? activeColor : COLORS.textMuted,
          }}
        >
          {tab.label}
        </Text>
        {tab.badge !== undefined && tab.badge !== null && tab.badge !== '' ? (
          <Text
            style={[
              TABULAR_NUMS,
              {
                marginLeft: 5,
                fontSize: 11,
                fontWeight: '700',
                color: isActive ? activeColor : COLORS.textMuted,
              },
            ]}
          >
            {tab.badge}
          </Text>
        ) : null}
      </TouchableOpacity>
    );
  };

  if (scrollable) {
    return (
      <View
        style={{
          backgroundColor: COLORS.bg,
          borderBottomWidth: 1,
          borderBottomColor: COLORS.border,
        }}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 8 }}
        >
          {tabs.map(renderTab)}
        </ScrollView>
      </View>
    );
  }

  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: COLORS.bg,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
      }}
    >
      {tabs.map(renderTab)}
    </View>
  );
}
