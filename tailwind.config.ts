import type { Config } from 'tailwindcss';

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#07122A',
          900: '#0B1B3A',
          800: '#12284F',
          700: '#1B3A6B',
        },
        parchment: {
          50: '#FBFAF7',
          100: '#F7F5F0',
          200: '#E7E2D6',
        },
        gold: {
          DEFAULT: '#C9A227',
          300: '#E3C55F',
          600: '#A8871C',
        },
        lantern: {
          DEFAULT: '#E08A1E',
          light: '#F5B942',
        },
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Cormorant', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        lantern: '0 0 60px rgba(224, 138, 30, 0.28)',
        card: '0 1px 2px rgba(7, 18, 42, 0.08), 0 12px 32px -18px rgba(7, 18, 42, 0.35)',
      },
      keyframes: {
        flicker: {
          '0%, 100%': { opacity: '0.78', transform: 'scale(1)' },
          '22%': { opacity: '0.92', transform: 'scale(1.02)' },
          '41%': { opacity: '0.72', transform: 'scale(0.99)' },
          '57%': { opacity: '1', transform: 'scale(1.03)' },
          '73%': { opacity: '0.82', transform: 'scale(1.01)' },
          '88%': { opacity: '0.95', transform: 'scale(1.02)' },
        },
        'flicker-soft': {
          '0%, 100%': { opacity: '0.55' },
          '30%': { opacity: '0.72' },
          '62%': { opacity: '0.48' },
          '84%': { opacity: '0.66' },
        },
        rise: {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        pulseRing: {
          '0%, 100%': { opacity: '0.35', transform: 'scale(0.98)' },
          '50%': { opacity: '0.6', transform: 'scale(1.02)' },
        },
      },
      animation: {
        flicker: 'flicker 6.5s ease-in-out infinite',
        'flicker-soft': 'flicker-soft 4.8s ease-in-out infinite',
        rise: 'rise 0.4s ease-out both',
        'pulse-ring': 'pulseRing 7s ease-in-out infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
