import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'var(--font-cairo)',
          'Cairo',
          'Tajawal',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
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

export default config;
