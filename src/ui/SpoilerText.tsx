import React, { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { EyeOff } from 'lucide-react-native';

export interface SpoilerTextProps {
  text: string;
  hidden: boolean;
  placeholder?: string;
  className?: string;
}

export function SpoilerText({
  text,
  hidden,
  placeholder = 'Résultat masqué — toucher pour révéler',
  className = '',
}: SpoilerTextProps) {
  const [revealed, setRevealed] = useState(false);

  const shouldHide = hidden && !revealed;

  if (!shouldHide) {
    return <Text className={`text-slate-100 ${className}`}>{text}</Text>;
  }

  return (
    <Pressable
      onPress={() => setRevealed(true)}
      style={({ pressed }) => [
        pressed ? { opacity: 0.8 } : undefined,
      ]}
      className={`flex-row items-center self-start bg-slate-800/90 border border-slate-700/80 px-3 py-1.5 rounded-full ${className}`}
    >
      <EyeOff size={14} color="#94A3B8" style={{ marginRight: 6 }} />
      <Text className="text-xs font-medium text-slate-300">{placeholder}</Text>
    </Pressable>
  );
}
