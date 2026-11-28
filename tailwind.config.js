/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // Unified Web Dashboard DNA (coupes-europe / Echecs / courses-cyclistes)
        'dash-bg': '#0B0F17',
        'dash-card': '#151C28',
        'dash-card-hover': '#1C2536',
        'dash-elevated': '#202B3D',
        'dash-border': '#263248',
        'dash-text': '#F1F5F9',
        'dash-text-secondary': '#B3BFD3',
        'dash-text-muted': '#94A3B8',
        'dash-sky': '#38BDF8',
        'dash-french': '#60A5FA',
        'dash-live': '#EF4444',
        'dash-ok': '#34D399',
        'dash-warn': '#FBBF24',
        'dash-bad': '#F87171',
        // Portal accents
        football: '#38BDF8',
        cycling: '#F59E0B',
        chess: '#A78BFA',
      },
    },
  },
  plugins: [],
};
