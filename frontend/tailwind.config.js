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
        ink: { DEFAULT: '#0f172a', soft: '#334155', muted: '#64748b' },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'Arial', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(15,23,42,.04), 0 8px 24px -8px rgba(15,23,42,.12)',
        glow: '0 10px 40px -10px rgba(29,94,241,.45)',
      },
      borderRadius: { '4xl': '2rem' },
      keyframes: {
        'fade-up': { '0%': { opacity: 0, transform: 'translateY(12px)' }, '100%': { opacity: 1, transform: 'none' } },
        'pulse-ring': { '0%': { boxShadow: '0 0 0 0 rgba(239,68,68,.5)' }, '100%': { boxShadow: '0 0 0 14px rgba(239,68,68,0)' } },
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-8px)' } },
      },
      animation: {
        'fade-up': 'fade-up .5s cubic-bezier(.2,.7,.2,1) both',
        'pulse-ring': 'pulse-ring 1.4s ease-out infinite',
        float: 'float 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
