import React from 'react';
import { View, Text } from 'react-native';

export type BadgeVariant = 'live' | 'upcoming' | 'finished' | 'spoiler' | 'neutral' | 'accent';

export interface BadgeProps {
  variant: BadgeVariant;
  color?: string;
  label: string;
  className?: string;
}

export function Badge({ variant, color, label, className = '' }: BadgeProps) {
  let variantStyles = 'bg-slate-800 text-slate-300 border-slate-700';
  let dotColor = '';

  switch (variant) {
    case 'live':
      variantStyles = 'bg-red-500/10 text-red-400 border-red-500/30';
      dotColor = '#EF4444';
      break;
    case 'upcoming':
      variantStyles = 'bg-blue-500/10 text-blue-400 border-blue-500/30';
      break;
    case 'finished':
      variantStyles = 'bg-slate-800/80 text-slate-400 border-slate-700/60';
      break;
    case 'spoiler':
      variantStyles = 'bg-amber-500/10 text-amber-400 border-amber-500/30';
      break;
    case 'accent':
      variantStyles = 'bg-purple-500/10 text-purple-400 border-purple-500/30';
      break;
    case 'neutral':
    default:
      variantStyles = 'bg-slate-800 text-slate-300 border-slate-700';
      break;
  }

  const customStyle = color ? { backgroundColor: `${color}15`, borderColor: `${color}40`, color } : undefined;

  return (
    <View
      style={customStyle}
      className={`flex-row items-center self-start px-2.5 py-1 rounded-full border ${variantStyles} ${className}`}
    >
      {variant === 'live' && (
        <View className="w-2 h-2 rounded-full bg-red-500 mr-1.5 animate-pulse" />
      )}
      <Text
        style={color ? { color } : undefined}
        className={`text-xs font-semibold uppercase tracking-wider ${
          variant === 'live' ? 'text-red-400' : ''
        }`}
      >
        {label}
      </Text>
    </View>
  );
}
