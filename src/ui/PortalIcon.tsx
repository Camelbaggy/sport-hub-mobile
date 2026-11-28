import React from 'react';
import { Trophy, Bike, Crown, Activity } from 'lucide-react-native';

export interface PortalIconProps {
  icon: string;
  color?: string;
  size?: number;
}

export function PortalIcon({ icon, color = '#94A3B8', size = 22 }: PortalIconProps) {
  const normalizedIcon = icon.toLowerCase().trim();

  switch (normalizedIcon) {
    case 'football':
    case 'soccer':
      return <Trophy size={size} color={color} />;
    case 'cycling':
    case 'bike':
      return <Bike size={size} color={color} />;
    case 'chess':
    case 'crown':
      return <Crown size={size} color={color} />;
    default:
      return <Activity size={size} color={color} />;
  }
}
