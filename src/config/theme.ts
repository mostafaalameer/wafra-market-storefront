/**
 * ============================================================================
 * 🎨 WAFRA MARKET — SINGLE SOURCE OF TRUTH FOR APP COLORS
 * ============================================================================
 * Change ANY color hex value below and the entire app (all pages, cards,
 * buttons, badges, inputs, modals, and gradients) updates automatically!
 * ============================================================================
 */
export interface BrandThemeConfig {
  black: string;
  surface: string;
  border: string;
  primary: string;
  secondary: string;
  highlight: string;
  white: string;
  muted: string;
  onPrimary: string;
}

export const brandTheme: BrandThemeConfig = {
  // 1. Base & Surface Colors (Crisp Light Mode Canvas)
  black: '#F5F6F8',       // Soft Cool Off-White Page Canvas
  surface: '#FFFFFF',     // Pure White Elevated Cards, Sheets & Modals
  border: '#E2E6EC',      // Crisp Subtle Light-Mode Outlines & Dividers

  // 2. Primary Brand Accent Colors (WCAG AA >= 4.5:1 on white & light surfaces)
  primary: '#C2410C',     // High-Contrast Deep Wafra Orange Accent & Primary Buttons
  secondary: '#B45309',   // Warm Amber Hover & Secondary Interactive
  highlight: '#9A3412',   // Extra-High-Contrast Rust-Orange for Links, Badges & Prices on White

  // 3. Text Colors (Reversed for Light Surfaces)
  white: '#111827',       // Rich Dark Charcoal Ink for Primary Headings & Text
  muted: '#525866',       // Accessible Medium Slate Gray for Secondary Text
  onPrimary: '#FFFFFF',   // Crisp White Text/Icons on Primary Orange Buttons
};

