import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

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
 * compact 40px height, crisp 2.5px colored bottom border on active tab, optional red live dot.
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
      <Pressable
        key={tab.key}
        onPress={() => onChange(tab.key)}
        style={({ pressed }) => ({
          flex: scrollable ? undefined : 1,
          minHeight: 40,
          paddingHorizontal: scrollable ? 14 : 6,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          borderBottomWidth: 2.5,
          borderBottomColor: isActive ? activeColor : 'transparent',
          backgroundColor: pressed ? COLORS.surfaceHover : 'transparent',
        })}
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
            color: isActive ? COLORS.text : COLORS.textMuted,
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
      </Pressable>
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
