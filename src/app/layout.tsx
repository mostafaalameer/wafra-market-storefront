import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { brandTheme } from '@/config/theme';
import './globals.css';

const cairo = localFont({
  src: [
    { path: './fonts/cairo-arabic.woff2', weight: '400 900', style: 'normal' },
    { path: './fonts/cairo-latin.woff2', weight: '400 900', style: 'normal' },
  ],
  variable: '--font-cairo',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'وفرة ماركت | تطبيق السوبرماركت والتوصيل السريع',
  description:
    'تطبيق وفرة ماركت لتوصيل مقاضي البيت السريع بأسعار السوبرماركت مع العروض اليومية واستبدال نقاط الولاء ومحفظة الفكة.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'وفرة ماركت',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: brandTheme.surface,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Inject theme tokens as CSS variables on <html> so changing `src/config/theme.ts`
  // or `globals.css` updates every page and component in the app from ONE place.
  const themeVars = {
    '--brand-black': brandTheme.black,
    '--brand-surface': brandTheme.surface,
    '--brand-border': brandTheme.border,
    '--brand-primary': brandTheme.primary,
    '--brand-secondary': brandTheme.secondary,
    '--brand-highlight': brandTheme.highlight,
    '--brand-white': brandTheme.white,
    '--brand-muted': brandTheme.muted,
    '--brand-on-primary': brandTheme.onPrimary,
  } as React.CSSProperties;

  return (
    <html lang="ar" dir="rtl" className={cairo.variable} style={themeVars}>
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="theme-color" content={brandTheme.surface} />
        <link rel="manifest" href="/manifest.json" />
      </head>
      <body className="min-h-[100svh] bg-brand-black text-brand-white antialiased selection:bg-brand-primary selection:text-brand-on-primary">
        {children}
      </body>
    </html>
  );
}
