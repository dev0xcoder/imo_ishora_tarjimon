/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef6ff', 100: '#d9eaff', 200: '#bcdaff', 300: '#8ec3ff', 400: '#59a1ff',
          500: '#337dfc', 600: '#1d5ef1', 700: '#1648de', 800: '#183db4', 900: '#1a378d', 950: '#152356',
        },
        accent: {
          50: '#effef7', 100: '#d9fbec', 200: '#b5f5da', 300: '#7cebbf', 400: '#3cd89d', 500: '#14be82',
          600: '#099a69', 700: '#0a7a56', 800: '#0d6047', 900: '#0c4f3c',
        },
        ink: {
          DEFAULT: 'rgb(var(--ink) / <alpha-value>)',
          soft: 'rgb(var(--ink-soft) / <alpha-value>)',
          muted: 'rgb(var(--ink-muted) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'Arial', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: 'inset 0 1.5px 1px rgba(255,255,255,.94), inset 0 -1px 2px rgba(29,94,241,.08), 0 14px 36px -16px rgba(15,35,80,.18), 0 2px 8px -2px rgba(15,35,80,.06)',
        glass: 'inset 0 1.5px 1px rgba(255,255,255,.96), inset 1px 0 1px rgba(255,255,255,.68), inset 0 -1.5px 3px rgba(29,94,241,.09), 0 20px 50px -22px rgba(14,34,78,.24), 0 4px 12px -4px rgba(14,34,78,.08)',
        'glass-sm': 'inset 0 1px 1px rgba(255,255,255,.95), inset 0 -1px 1px rgba(29,94,241,.07), 0 6px 18px -8px rgba(14,34,78,.18)',
        glow: 'inset 0 1.5px 1px rgba(255,255,255,.62), inset 0 -2px 4px rgba(10,32,110,.28), 0 12px 28px -10px rgba(29,94,241,.55), 0 2px 6px rgba(29,94,241,.22)',
        'glow-accent': 'inset 0 1.5px 1px rgba(255,255,255,.58), inset 0 -2px 4px rgba(6,65,45,.28), 0 12px 28px -10px rgba(9,154,105,.50), 0 2px 6px rgba(9,154,105,.20)',
      },
      borderRadius: { '4xl': '2rem' },
      keyframes: {
        'fade-up': { '0%': { opacity: 0, transform: 'translateY(14px)' }, '100%': { opacity: 1, transform: 'none' } },
        'pulse-ring': { '0%': { boxShadow: '0 0 0 0 rgba(239,68,68,.55)' }, '100%': { boxShadow: '0 0 0 14px rgba(239,68,68,0)' } },
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-8px)' } },
        'orb-drift-a': {
          '0%, 100%': { transform: 'translate3d(0, 0, 0) scale(1)' },
          '50%': { transform: 'translate3d(4vw, 3vh, 0) scale(1.08)' },
        },
        'orb-drift-b': {
          '0%, 100%': { transform: 'translate3d(0, 0, 0) scale(1)' },
          '50%': { transform: 'translate3d(-3.5vw, 4vh, 0) scale(0.95)' },
        },
        'orb-drift-c': {
          '0%, 100%': { transform: 'translate3d(0, 0, 0) scale(1)' },
          '50%': { transform: 'translate3d(3vw, -3.5vh, 0) scale(1.06)' },
        },
      },
      animation: {
        'fade-up': 'fade-up .55s cubic-bezier(.2,.75,.2,1) both',
        'pulse-ring': 'pulse-ring 1.4s ease-out infinite',
        float: 'float 6s ease-in-out infinite',
        'orb-a': 'orb-drift-a 22s ease-in-out infinite',
        'orb-b': 'orb-drift-b 26s ease-in-out infinite',
        'orb-c': 'orb-drift-c 30s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
