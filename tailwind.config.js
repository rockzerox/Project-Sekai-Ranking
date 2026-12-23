/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: 'class',
  theme: {
    extend: {
      fontSize: {
        // 手機根字級是 14px，rem 會跟著縮小：任何文字不得小於 11px
        xs: ['max(0.75rem, 11px)', { lineHeight: '1rem' }],
        // 極小字三級：手機一律 11px，sm 以上為 8／9／10px（值在 index.css）
        micro: 'var(--text-micro)',
        mini: 'var(--text-mini)',
        tiny: 'var(--text-tiny)',
      },
      animation: {
        'fadeIn': 'fadeIn 0.5s ease-out forwards',
        'float': 'float 3s ease-in-out infinite',
        'float-delayed': 'float 3s ease-in-out 1.5s infinite',
        'bounce-slow': 'float 4s ease-in-out infinite',
        'slideUp': 'slideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards',
      },
      keyframes: {
        fadeIn: { '0%': { opacity: '0', transform: 'translateY(10px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        float: { '0%, 100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-10px)' } },
        slideUp: { '0%': { opacity: '0', transform: 'translateY(16px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
      }
    },
  },
  plugins: [],
}
