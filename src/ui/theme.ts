import type { TextStyle } from 'react-native';

/**
 * Unified Design System — transposed directly from Camelbaggy's Web Dashboards:
 * - coupes-europe/index.html (--bg-main #0b0f17, --bg-card #151c28, --bg-elevated #202b3d, --border #263248)
 * - Echecs/index.html (identical dark navy-slate surface hierarchy)
 * - courses-cyclistes/index.html (AA+ text hierarchy #f1f4f9 / #b3bfd3 / #93a1b8, tabular-nums, left accent stripes)
 */
export const COLORS = {
  // Core surfaces (flat bordered elevation, zero muddy dark-on-dark)
  bg: '#0B0F17',
  surface: '#151C28',
  surfaceHover: '#1C2536',
  surfaceElevated: '#202B3D',
  surfaceInset: '#0E1420',

  // Structural borders & hairline dividers
  border: '#263248',
  borderSubtle: 'rgba(255, 255, 255, 0.06)',
  borderFrench: '#2B3B57',

  // Typography (WCAG AA+ on #0B0F17 and #151C28)
  text: '#F1F5F9',
  textSecondary: '#B3BFD3',
  textMuted: '#94A3B8',
  placeholder: '#64748B',

  // Brand & Primary accents
  primary: '#38BDF8',
  primarySoft: 'rgba(56, 189, 248, 0.14)',
  french: '#60A5FA',
  frenchSoft: 'rgba(96, 165, 250, 0.12)',

  // Semantic statuses
  live: '#EF4444',
  liveSoft: 'rgba(239, 68, 68, 0.16)',
  liveBorder: 'rgba(239, 68, 68, 0.40)',
  liveText: '#FCA5A5',

  win: '#10B981',
  winSoft: 'rgba(16, 185, 129, 0.16)',
  winText: '#34D399',

  warn: '#F59E0B',
  warnSoft: 'rgba(245, 158, 11, 0.16)',
  warnText: '#FBBF24',

  loss: '#EF4444',
  lossSoft: 'rgba(239, 68, 68, 0.16)',
  lossText: '#F87171',

  // Podium / Medals (dark ink #0B0F17 on medal pills)
  gold: '#FACC15',
  silver: '#CBD5E1',
  bronze: '#D6945A',
  onBright: '#0B0F17',

  // Portal signature accents
  football: '#38BDF8',
  cycling: '#F59E0B',
  chess: '#A78BFA',
  fide: '#F472B6',
  elo: '#FBBF24',

  // Zebra row tint for compact tables
  zebra: 'rgba(255, 255, 255, 0.025)',
} as const;

export const RADIUS = {
  sm: 8,
  md: 10,
  tile: 12,
  card: 14,
  sheet: 20,
  pill: 999,
} as const;

export const TABULAR_NUMS: TextStyle = {
  fontVariant: ['tabular-nums'],
};
