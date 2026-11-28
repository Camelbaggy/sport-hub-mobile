export const COLORS = {
  bg: '#0B1120',
  surface: '#111827',
  surfaceElevated: '#1E293B',
  border: '#1F2937',
  text: '#F8FAFC',
  textMuted: '#94A3B8',
  live: '#EF4444',
  football: '#10B981',
  cycling: '#F59E0B',
  chess: '#8B5CF6',
  primary: '#3B82F6',
} as const;

export type ColorKey = keyof typeof COLORS;
