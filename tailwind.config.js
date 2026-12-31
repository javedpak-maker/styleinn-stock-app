/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        alabaster: '#FAF8F5',
        ink: '#141619',
        emeraldStudio: {
          DEFAULT: '#0F766E',
          hover: '#115E59',
          soft: '#F0FDFA',
          border: '#CCFBF1',
        },
        amberWarn: {
          DEFAULT: '#D97706',
          soft: '#FFFBEB',
          border: '#FDE68A',
        },
        crimsonAlert: {
          DEFAULT: '#DC2626',
          soft: '#FEF2F2',
          border: '#FECACA',
        },
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(20, 22, 25, 0.04), 0 4px 12px rgba(20, 22, 25, 0.03)',
        elevated: '0 4px 20px rgba(20, 22, 25, 0.08)',
      },
    },
  },
  plugins: [],
};
