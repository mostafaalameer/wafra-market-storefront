/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Cairo', 'Tajawal', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        brand: {
          black: 'var(--brand-black)',
          surface: 'var(--brand-surface)',
          border: 'var(--brand-border)',
          primary: 'var(--brand-primary)',
          secondary: 'var(--brand-secondary)',
          highlight: 'var(--brand-highlight)',
          onPrimary: 'var(--brand-on-primary)',
          yellow: 'var(--brand-primary)',
          orange: 'var(--brand-primary)',
          amber: 'var(--brand-secondary)',
          canary: 'var(--brand-highlight)',
          tangerine: 'var(--brand-highlight)',
          muted: 'var(--brand-muted)',
          white: 'var(--brand-white)',
        },
      },
    },
  },
  plugins: [],
};
