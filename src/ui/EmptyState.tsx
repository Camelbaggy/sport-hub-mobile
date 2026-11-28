import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Inbox } from 'lucide-react-native';

export interface EmptyStateProps {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  className = '',
}: EmptyStateProps) {
  return (
    <View className={`items-center justify-center p-8 bg-slate-900/50 border border-slate-800/80 rounded-2xl ${className}`}>
      <View className="w-12 h-12 rounded-full bg-slate-800/80 items-center justify-center mb-4 border border-slate-700/50">
        <Inbox size={24} color="#94A3B8" />
      </View>
      <Text className="text-base font-semibold text-slate-100 text-center mb-1">
        {title}
      </Text>
      {description && (
        <Text className="text-sm text-slate-400 text-center mb-6 leading-relaxed max-w-xs">
          {description}
        </Text>
      )}
      {actionLabel && onAction && (
        <Pressable
          onPress={onAction}
          style={({ pressed }) => [pressed ? { opacity: 0.85 } : undefined]}
          className="bg-blue-600 px-5 py-2.5 rounded-xl flex-row items-center shadow-lg shadow-blue-500/20"
        >
          <Text className="text-sm font-semibold text-white">{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}
