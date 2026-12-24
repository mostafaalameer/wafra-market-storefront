/**
 * Automated Facebook Offers Magazine & Promo Templates Canvas Renderer
 * for Wafra Market (وفرة ماركت) — Dynamic Typography & Full Design Freedom.
 */

export type FlyerSizePreset = 'FACEBOOK_FEED' | 'FACEBOOK_SQUARE' | 'STORY_STATUS';
export type FlyerTemplateId =
  | 'MAGAZINE_GRID'
  | 'COVER_HERO'
  | 'SINGLE_SPOTLIGHT'
  | 'CATEGORY_STRIP'
  | 'SIX_POST';
export type FlyerGrid6Layout = 'AUTO' | '2x3' | '3x2';
export type FlyerThemeId = 'DARK_BLACK_ORANGE' | 'LIGHT_ORANGE_BLACK';
export type FlyerHeaderStyle = 'DIAGONAL_BEAM' | 'SOLID_BANNER' | 'CENTERED_CLEAN';
export type FlyerBgPattern = 'DOTS' | 'DIAGONAL' | 'GLOW_ONLY' | 'CLEAN';

export interface FlyerProductItem {
  id: string;
  name: string;
  category: string;
  imageUrl: string | null;
  regularPrice: number;
  offerPrice: number;
  discountPercent: number | null;
  badgeText?: string;
  unitLabel?: string;
  isSoldByWeight?: boolean;
}

export interface FlyerRenderConfig {
  template: FlyerTemplateId;
  size: FlyerSizePreset;
  theme: FlyerThemeId;
  storeName: string;
  subtitle: string;
  headline: string;
  validityText: string;
  categoryBadge: string;
  websiteUrl: string;
  phoneText: string;
  addressText: string;
  logoUrl: string;
  pageNumber: number;
  totalPages: number;
  itemsPerPage: 4 | 6 | 9;
  items: FlyerProductItem[];

  // Visibility controls (optional — safe defaults applied)
  showLogo?: boolean;
  showStoreName?: boolean;
  showSubtitle?: boolean;
  showValidity?: boolean;
  showCategoryBadge?: boolean;
  showPageNumber?: boolean;
  showDiscountBadges?: boolean;
  showOldPrice?: boolean;
  showFooter?: boolean;

  // Design & styling freedom
  accentColor?: string;
  backgroundColor?: string;
  cardBgColor?: string;
  badgeColor?: string;
  headerStyle?: FlyerHeaderStyle;
  bgPattern?: FlyerBgPattern;
  fontScale?: number;
  cardRadius?: number;
  logoScale?: number;
  coverItemCount?: 3 | 6;
  gridLayout6?: FlyerGrid6Layout;
}

export const FLYER_SIZE_DIMENSIONS: Record<
  FlyerSizePreset,
  { width: number; height: number; label: string; ratioLabel: string }
> = {
  FACEBOOK_FEED: {
    width: 1080,
    height: 1350,
    label: 'منشور فيسبوك 4:5 (الأفضل)',
    ratioLabel: '1080×1350',
  },
  FACEBOOK_SQUARE: {
    width: 1080,
    height: 1080,
    label: 'منشور مربع 1:1',
    ratioLabel: '1080×1080',
  },
  STORY_STATUS: {
    width: 1080,
    height: 1920,
    label: 'ستوري / واتساب 9:16',
    ratioLabel: '1080×1920',
  },
};

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

export function resolveProxiedImageUrl(rawUrl?: string | null): string | null {
  const clean = String(rawUrl || '').trim();
  if (!clean) return null;
  if (clean.startsWith('/') || clean.startsWith('data:')) {
    return clean;
  }
  if (/^https?:\/\//i.test(clean)) {
    return `/api/admin/flyer-image?url=${encodeURIComponent(clean)}`;
  }
  return null;
}

export function invalidateCachedImage(rawUrl?: string | null): void {
  const src = resolveProxiedImageUrl(rawUrl);
  if (src) {
    imageCache.delete(src);
  }
}

export function loadCachedImage(rawUrl?: string | null): Promise<HTMLImageElement | null> {
  const src = resolveProxiedImageUrl(rawUrl);
  if (!src) return Promise.resolve(null);

  const cached = imageCache.get(src);
  if (cached) return cached;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

  imageCache.set(src, promise);
  return promise;
}

function resolveCanvasFontFamily(): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return 'Cairo, Tahoma, Arial, sans-serif';
  }
  const cairoVar = getComputedStyle(document.documentElement)
    .getPropertyValue('--font-cairo')
    .trim();
  const bodyFont = getComputedStyle(document.body).fontFamily.trim();
  const raw = cairoVar || bodyFont || 'Cairo, Tahoma, Arial, sans-serif';
  return raw.includes('var(') ? 'Cairo, Tahoma, Arial, sans-serif' : raw;
}

async function ensureFontsReady(fontFamily: string): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.allSettled([
      document.fonts.ready,
      document.fonts.load(`400 24px ${fontFamily}`),
      document.fonts.load(`700 24px ${fontFamily}`),
      document.fonts.load(`900 32px ${fontFamily}`),
    ]);
  } catch {
    // Fallback cleanly to loaded system font if needed
  }
}

function clampNum(val: number | undefined, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const cleaned = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(cleaned)) {
    return [
      parseInt(cleaned[0] + cleaned[0], 16),
      parseInt(cleaned[1] + cleaned[1], 16),
      parseInt(cleaned[2] + cleaned[2], 16),
    ];
  }
  if (/^[0-9a-f]{6}$/i.test(cleaned)) {
    return [
      parseInt(cleaned.slice(0, 2), 16),
      parseInt(cleaned.slice(2, 4), 16),
      parseInt(cleaned.slice(4, 6), 16),
    ];
  }
  return null;
}

function isLightHexColor(hex: string): boolean {
  const rgb = parseHexRgb(hex);
  if (!rgb) return false;
  const [r, g, b] = rgb;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

function hexWithAlpha(hex: string, alpha: number, fallbackHex = '#FD5D01'): string {
  const rgb = parseHexRgb(hex) || parseHexRgb(fallbackHex) || [253, 93, 1];
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, alpha))})`;
}

function shiftHexColor(hex: string, delta: number, fallback = '#18181D'): string {
  const rgb = parseHexRgb(hex) || parseHexRgb(fallback) || [24, 24, 29];
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clampByte(rgb[0] + delta);
  const g = clampByte(rgb[1] + delta);
  const b = clampByte(rgb[2] + delta);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fillStyle: string | CanvasGradient
): void {
  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();
}

function strokeRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  strokeStyle: string | CanvasGradient,
  lineWidth: number
): void {
  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  ctx.restore();
}

function drawContainedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  pad = 0
): void {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;

  const boxW = Math.max(1, w - pad * 2);
  const boxH = Math.max(1, h - pad * 2);
  const scale = Math.min(boxW / iw, boxH / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = x + pad + (boxW - dw) / 2;
  const dy = y + pad + (boxH - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

function drawMissingPhotoPlaceholder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accentColor: string,
  fontFamily: string
): void {
  fillRoundedRect(ctx, x + 10, y + 10, w - 20, h - 20, 18, hexWithAlpha(accentColor, 0.08));
  strokeRoundedRect(ctx, x + 10, y + 10, w - 20, h - 20, 18, hexWithAlpha(accentColor, 0.35), 2);
  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accentColor;
  ctx.font = `900 ${Math.max(18, Math.round(h * 0.14))}px ${fontFamily}`;
  ctx.fillText('وفرة ماركت', x + w / 2, y + h / 2 - 12);
  ctx.fillStyle = hexWithAlpha(accentColor, 0.85);
  ctx.font = `700 ${Math.max(13, Math.round(h * 0.09))}px ${fontFamily}`;
  ctx.fillText('عرض خاص', x + w / 2, y + h / 2 + 22);
  ctx.restore();
}

function wrapArabicText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  maxLines: number
): string[] {
  const clean = String(text || '').trim().replace(/\s+/g, ' ');
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxW) {
      current = next;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        let clipped = word;
        while (clipped.length > 2 && ctx.measureText(`${clipped}…`).width > maxW) {
          clipped = clipped.slice(0, -1);
        }
        lines.push(clipped.length < word.length ? `${clipped}…` : clipped);
        current = '';
      }
      if (lines.length >= maxLines) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  } else if (current && lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (last.length > 2 && ctx.measureText(`${last}…`).width > maxW) {
      last = last.slice(0, -1);
    }
    lines[maxLines - 1] = `${last}…`;
  }

  return lines;
}

function fitSingleLineFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  idealPx: number,
  minPx: number,
  weight: number,
  fontFamily: string
): number {
  const clean = String(text || '').trim();
  if (!clean) return idealPx;
  let px = Math.round(idealPx);
  const floorPx = Math.max(10, Math.round(minPx));
  ctx.save();
  while (px > floorPx) {
    ctx.font = `${weight} ${px}px ${fontFamily}`;
    if (ctx.measureText(clean).width <= maxWidth) {
      break;
    }
    px -= 1;
  }
  ctx.restore();
  return px;
}

function countNaiveWordsFitLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): number {
  const clean = String(text || '').trim().replace(/\s+/g, ' ');
  if (!clean) return 0;
  const words = clean.split(' ');
  let lines = 1;
  let current = '';
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else if (!current) {
      lines += 1;
      current = '';
    } else {
      lines += 1;
      current = word;
    }
  }
  return lines;
}

function fitWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  idealPx: number,
  minPx: number,
  maxLines: number,
  weight: number,
  fontFamily: string
): { fontSize: number; lines: string[]; lineHeight: number } {
  const clean = String(text || '').trim();
  if (!clean) {
    return { fontSize: idealPx, lines: [], lineHeight: Math.round(idealPx * 1.24) };
  }

  let px = Math.round(idealPx);
  const floorPx = Math.max(11, Math.round(minPx));
  ctx.save();
  while (px > floorPx) {
    ctx.font = `${weight} ${px}px ${fontFamily}`;
    const needed = countNaiveWordsFitLines(ctx, clean, maxWidth);
    if (needed <= maxLines) break;
    px -= 1;
  }
  ctx.font = `${weight} ${px}px ${fontFamily}`;
  const lines = wrapArabicText(ctx, clean, maxWidth, maxLines);
  ctx.restore();

  return {
    fontSize: px,
    lines,
    lineHeight: Math.round(px * 1.22),
  };
}

function measureDynamicPillWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  fontSpec: string,
  padX: number,
  minW: number,
  maxW: number
): number {
  ctx.save();
  ctx.font = fontSpec;
  const textW = ctx.measureText(String(text || '').trim()).width;
  ctx.restore();
  return Math.round(Math.max(minW, Math.min(maxW, textW + padX * 2)));
}

export function formatEgp(val: number): string {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return '0';
  return Number.isInteger(num) || Math.abs(num - Math.round(num)) < 0.001
    ? String(Math.round(num))
    : num.toFixed(2);
}

interface ResolvedStudioStyle {
  isDarkBg: boolean;
  bgTop: string;
  bgBottom: string;
  accent: string;
  accentAlt: string;
  accentInk: string;
  amber: string;
  cardBg: string;
  cardIsLight: boolean;
  cardTitle: string;
  cardSub: string;
  cardBorder: string;
  badgeColor: string;
  badgeInk: string;
  headerStyle: FlyerHeaderStyle;
  bgPattern: FlyerBgPattern;
  fontScale: number;
  cardRadius: number;
  logoScale: number;
  showLogo: boolean;
  showStoreName: boolean;
  showSubtitle: boolean;
  showValidity: boolean;
  showCategoryBadge: boolean;
  showPageNumber: boolean;
  showDiscountBadges: boolean;
  showOldPrice: boolean;
  showFooter: boolean;
}

function resolveStyle(config: FlyerRenderConfig): ResolvedStudioStyle {
  const defaultBg = config.theme === 'LIGHT_ORANGE_BLACK' ? '#FFF8F2' : '#0D0D10';
  const bgTop = (config.backgroundColor || defaultBg).trim();
  const isDarkBg = !isLightHexColor(bgTop);
  const bgBottom = shiftHexColor(bgTop, isDarkBg ? 14 : -14, bgTop);

  const accent = (config.accentColor || '#FD5D01').trim();
  const accentAlt = shiftHexColor(accent, 18, accent);
  const accentInk = isLightHexColor(accent) ? '#111827' : '#FFFFFF';

  const cardBg = (config.cardBgColor || '#FFFFFF').trim();
  const cardIsLight = isLightHexColor(cardBg);

  const badgeColor = (config.badgeColor || '#DC2626').trim();
  const badgeInk = isLightHexColor(badgeColor) ? '#111827' : '#FFFFFF';

  return {
    isDarkBg,
    bgTop,
    bgBottom,
    accent,
    accentAlt,
    accentInk,
    amber: '#FBBF24',
    cardBg,
    cardIsLight,
    cardTitle: cardIsLight ? '#111827' : '#F9FAFB',
    cardSub: cardIsLight ? '#4B5563' : '#D1D5DB',
    cardBorder: cardIsLight ? hexWithAlpha(accent, 0.42) : hexWithAlpha(accent, 0.55),
    badgeColor,
    badgeInk,
    headerStyle: config.headerStyle || 'DIAGONAL_BEAM',
    bgPattern: config.bgPattern || 'DOTS',
    fontScale: clampNum(config.fontScale, 0.75, 1.3, 1.0),
    cardRadius: clampNum(config.cardRadius, 0, 40, 24),
    logoScale: clampNum(config.logoScale, 0.7, 1.35, 1.0),
    showLogo: config.showLogo !== false,
    showStoreName: config.showStoreName !== false,
    showSubtitle: config.showSubtitle !== false,
    showValidity: config.showValidity !== false,
    showCategoryBadge: config.showCategoryBadge === true, // Hidden by default unless turned on
    showPageNumber: config.showPageNumber !== false,
    showDiscountBadges: config.showDiscountBadges !== false,
    showOldPrice: config.showOldPrice !== false,
    showFooter: config.showFooter !== false,
  };
}

function drawCanvasBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  st: ResolvedStudioStyle
): void {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, st.bgTop);
  grad.addColorStop(1, st.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (st.bgPattern === 'CLEAN') return;

  ctx.save();
  const topGlow = ctx.createRadialGradient(w * 0.16, h * 0.12, 20, w * 0.16, h * 0.12, 480);
  topGlow.addColorStop(0, hexWithAlpha(st.accent, st.isDarkBg ? 0.24 : 0.14));
  topGlow.addColorStop(1, hexWithAlpha(st.accent, 0));
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, w, h);

  const botGlow = ctx.createRadialGradient(w * 0.86, h * 0.84, 20, w * 0.86, h * 0.84, 430);
  botGlow.addColorStop(0, hexWithAlpha(st.amber, st.isDarkBg ? 0.14 : 0.11));
  botGlow.addColorStop(1, hexWithAlpha(st.amber, 0));
  ctx.fillStyle = botGlow;
  ctx.fillRect(0, 0, w, h);

  if (st.bgPattern === 'DOTS') {
    ctx.fillStyle = hexWithAlpha(st.accent, st.isDarkBg ? 0.16 : 0.12);
    for (let gx = 28; gx < w; gx += 44) {
      for (let gy = 28; gy < h; gy += 44) {
        ctx.beginPath();
        ctx.arc(gx, gy, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (st.bgPattern === 'DIAGONAL') {
    ctx.strokeStyle = hexWithAlpha(st.accent, st.isDarkBg ? 0.11 : 0.08);
    ctx.lineWidth = 10;
    for (let sx = -h; sx < w + h; sx += 56) {
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + h * 0.45, h);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawSharedHeader(
  ctx: CanvasRenderingContext2D,
  w: number,
  config: FlyerRenderConfig,
  st: ResolvedStudioStyle,
  logoImg: HTMLImageElement | null,
  fontFamily: string
): number {
  const cleanStore = st.showStoreName ? (config.storeName || '').trim() : '';
  const cleanHeadline = (config.headline || '').trim();
  const cleanSub = st.showSubtitle ? (config.subtitle || '').trim() : '';
  const cleanValidity = st.showValidity ? (config.validityText || '').trim() : '';
  const cleanCategory = st.showCategoryBadge ? (config.categoryBadge || '').trim() : '';
  const pageText =
    st.showPageNumber && config.totalPages > 1
      ? `صفحة ${config.pageNumber} من ${config.totalPages}`
      : '';

  const topPills: Array<{ text: string; bg: string; fg: string; border: string }> = [];
  if (cleanValidity) {
    topPills.push({
      text: cleanValidity,
      bg: '#111827',
      fg: '#FFFFFF',
      border: 'rgba(255,255,255,0.35)',
    });
  }
  const secondBadge = cleanCategory || pageText;
  if (secondBadge) {
    topPills.push({
      text: secondBadge,
      bg: '#FFFFFF',
      fg: '#111827',
      border: hexWithAlpha(st.accent, 0.5),
    });
  }

  // CENTERED_CLEAN style: full centered typography with optional logo
  if (st.headerStyle === 'CENTERED_CLEAN') {
    const hasTopLine = Boolean(cleanStore || st.showLogo);
    const baseH = config.size === 'STORY_STATUS' ? 215 : 185;
    const headerH = topPills.length > 0 ? baseH + 18 : baseH - 16;

    const headerGrad = ctx.createLinearGradient(0, 0, w, headerH);
    headerGrad.addColorStop(0, '#09090B');
    headerGrad.addColorStop(1, '#1C1917');
    ctx.fillStyle = headerGrad;
    ctx.fillRect(0, 0, w, headerH);
    ctx.fillStyle = st.accent;
    ctx.fillRect(0, headerH - 6, w, 6);

    let yCursor = 24;
    if (hasTopLine) {
      const logoSz = Math.round(52 * st.logoScale);
      if (st.showLogo && logoImg) {
        fillRoundedRect(ctx, w / 2 - logoSz / 2, yCursor, logoSz, logoSz, 14, '#FFFFFF');
        drawContainedImage(ctx, logoImg, w / 2 - logoSz / 2, yCursor, logoSz, logoSz, 6);
        yCursor += logoSz + 10;
      }
      if (cleanStore) {
        const sPx = fitSingleLineFontSize(
          ctx,
          cleanStore,
          w - 80,
          24 * st.fontScale,
          16,
          900,
          fontFamily
        );
        ctx.save();
        ctx.direction = 'rtl';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = st.amber;
        ctx.font = `900 ${sPx}px ${fontFamily}`;
        ctx.fillText(cleanStore, w / 2, yCursor + 10);
        ctx.restore();
        yCursor += 28;
      }
    }

    if (cleanHeadline) {
      const hFit = fitWrappedText(
        ctx,
        cleanHeadline,
        w - 88,
        42 * st.fontScale,
        24,
        2,
        900,
        fontFamily
      );
      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 ${hFit.fontSize}px ${fontFamily}`;
      hFit.lines.forEach((ln, idx) => {
        ctx.fillText(ln, w / 2, yCursor + 18 + idx * hFit.lineHeight);
      });
      ctx.restore();
      yCursor += Math.max(42, hFit.lines.length * hFit.lineHeight + 8);
    }

    if (cleanSub) {
      const subPx = fitSingleLineFontSize(
        ctx,
        cleanSub,
        w - 96,
        20 * st.fontScale,
        14,
        700,
        fontFamily
      );
      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#E5E7EB';
      ctx.font = `700 ${subPx}px ${fontFamily}`;
      ctx.fillText(cleanSub, w / 2, Math.min(headerH - 46, yCursor + 8));
      ctx.restore();
    }

    // Left corner pills if any
    topPills.forEach((pill, i) => {
      const pxFont = fitSingleLineFontSize(ctx, pill.text, 250, 16, 12, 800, fontFamily);
      const pw = measureDynamicPillWidth(
        ctx,
        pill.text,
        `800 ${pxFont}px ${fontFamily}`,
        16,
        110,
        270
      );
      const py = 18 + i * 42;
      fillRoundedRect(ctx, 24, py, pw, 34, 17, pill.bg);
      strokeRoundedRect(ctx, 24, py, pw, 34, 17, pill.border, 1.5);
      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pill.fg;
      ctx.font = `800 ${pxFont}px ${fontFamily}`;
      ctx.fillText(pill.text, 24 + pw / 2, py + 17);
      ctx.restore();
    });

    return headerH;
  }

  // DIAGONAL_BEAM or SOLID_BANNER header styles
  // Calculate exact left pill zone width dynamically
  let leftPillsMaxW = 0;
  const pillSpecs = topPills.map((pill, idx) => {
    const idealPx = idx === 0 ? 17 : 18;
    const fPx = fitSingleLineFontSize(ctx, pill.text, 280, idealPx, 12, 900, fontFamily);
    const pw = measureDynamicPillWidth(
      ctx,
      pill.text,
      `900 ${fPx}px ${fontFamily}`,
      18,
      128,
      305
    );
    if (pw > leftPillsMaxW) leftPillsMaxW = pw;
    return { ...pill, fPx, pw };
  });

  const baseH = config.size === 'STORY_STATUS' ? 210 : 182;
  const logoSz = st.showLogo ? Math.round(Math.min(126, (baseH - 42) * st.logoScale)) : 0;
  const rightPadding = 34;
  const logoX = w - rightPadding - logoSz;
  const textRightX = st.showLogo ? logoX - 24 : w - rightPadding;
  const leftZoneEndX = pillSpecs.length > 0 ? 28 + leftPillsMaxW + 24 : st.headerStyle === 'DIAGONAL_BEAM' ? 180 : 34;
  const maxTextW = Math.max(260, textRightX - leftZoneEndX);

  const headlineFit = cleanHeadline
    ? fitWrappedText(ctx, cleanHeadline, maxTextW, 44 * st.fontScale, 24, 2, 900, fontFamily)
    : { fontSize: 36, lines: [] as string[], lineHeight: 44 };

  const headerH = headlineFit.lines.length > 1 ? baseH + 22 : baseH;

  // Background band
  const headerGrad = ctx.createLinearGradient(0, 0, w, headerH);
  headerGrad.addColorStop(0, st.headerStyle === 'SOLID_BANNER' ? st.accent : '#09090B');
  headerGrad.addColorStop(1, st.headerStyle === 'SOLID_BANNER' ? shiftHexColor(st.accent, -24, '#B45309') : '#1C1917');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, w, headerH);

  if (st.headerStyle === 'DIAGONAL_BEAM') {
    const beamTopW = Math.max(260, Math.min(370, leftZoneEndX + 55));
    const beamBotW = beamTopW - 85;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(beamTopW, 0);
    ctx.lineTo(beamBotW, headerH);
    ctx.lineTo(0, headerH);
    ctx.closePath();
    const beamGrad = ctx.createLinearGradient(0, 0, beamTopW, headerH);
    beamGrad.addColorStop(0, st.accent);
    beamGrad.addColorStop(1, st.accentAlt);
    ctx.fillStyle = beamGrad;
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = st.headerStyle === 'SOLID_BANNER' ? '#111827' : st.accent;
  ctx.fillRect(0, headerH - 7, w, 7);

  // Draw right Logo Shield
  if (st.showLogo && logoSz > 0) {
    const logoY = Math.round((headerH - 7 - logoSz) / 2);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.42)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    fillRoundedRect(ctx, logoX, logoY, logoSz, logoSz, 26, '#FFFFFF');
    ctx.restore();
    strokeRoundedRect(
      ctx,
      logoX,
      logoY,
      logoSz,
      logoSz,
      26,
      st.headerStyle === 'SOLID_BANNER' ? '#111827' : st.accent,
      4
    );

    if (logoImg) {
      drawContainedImage(ctx, logoImg, logoX, logoY, logoSz, logoSz, 10);
    } else {
      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = st.accent;
      ctx.font = `900 30px ${fontFamily}`;
      ctx.fillText('وفرة', logoX + logoSz / 2, logoY + logoSz / 2);
      ctx.restore();
    }
  }

  // Draw dynamic stacked header typography vertically centered
  const blocks: Array<{ height: number; draw: (cy: number) => void }> = [];
  if (cleanStore) {
    const storePx = fitSingleLineFontSize(
      ctx,
      cleanStore,
      maxTextW,
      26 * st.fontScale,
      16,
      900,
      fontFamily
    );
    blocks.push({
      height: storePx + 6,
      draw: (cy) => {
        ctx.fillStyle = st.headerStyle === 'SOLID_BANNER' ? '#111827' : st.amber;
        ctx.font = `900 ${storePx}px ${fontFamily}`;
        ctx.fillText(cleanStore, textRightX, cy);
      },
    });
  }

  if (headlineFit.lines.length > 0) {
    const totalH = headlineFit.lines.length * headlineFit.lineHeight;
    blocks.push({
      height: totalH + 6,
      draw: (cy) => {
        ctx.fillStyle = st.headerStyle === 'SOLID_BANNER' ? st.accentInk : '#FFFFFF';
        ctx.font = `900 ${headlineFit.fontSize}px ${fontFamily}`;
        const startLineY = cy - ((headlineFit.lines.length - 1) * headlineFit.lineHeight) / 2;
        headlineFit.lines.forEach((ln, idx) => {
          ctx.fillText(ln, textRightX, startLineY + idx * headlineFit.lineHeight);
        });
      },
    });
  }

  if (cleanSub) {
    const subFit = fitWrappedText(
      ctx,
      cleanSub,
      maxTextW,
      20 * st.fontScale,
      14,
      2,
      700,
      fontFamily
    );
    const totalSubH = subFit.lines.length * subFit.lineHeight;
    blocks.push({
      height: totalSubH,
      draw: (cy) => {
        ctx.fillStyle =
          st.headerStyle === 'SOLID_BANNER' ? hexWithAlpha(st.accentInk, 0.9) : '#E5E7EB';
        ctx.font = `700 ${subFit.fontSize}px ${fontFamily}`;
        const startSubY = cy - ((subFit.lines.length - 1) * subFit.lineHeight) / 2;
        subFit.lines.forEach((ln, idx) => {
          ctx.fillText(ln, textRightX, startSubY + idx * subFit.lineHeight);
        });
      },
    });
  }

  const stackTotalH =
    blocks.reduce((sum, b) => sum + b.height, 0) + Math.max(0, blocks.length - 1) * 6;
  let blockCursorY = Math.max(16, Math.round((headerH - 7 - stackTotalH) / 2));

  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < blocks.length; i++) {
    blocks[i].draw(blockCursorY + blocks[i].height / 2);
    blockCursorY += blocks[i].height + 6;
  }
  ctx.restore();

  // Draw dynamic left pills
  if (pillSpecs.length > 0) {
    const gapY = 12;
    const totalPillsH = pillSpecs.length * 46 + (pillSpecs.length - 1) * gapY;
    let py = Math.round((headerH - 7 - totalPillsH) / 2);

    for (const pill of pillSpecs) {
      const ph = 46;
      fillRoundedRect(ctx, 26, py, pill.pw, ph, 18, pill.bg);
      strokeRoundedRect(ctx, 26, py, pill.pw, ph, 18, pill.border, 2);
      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pill.fg;
      ctx.font = `900 ${pill.fPx}px ${fontFamily}`;
      ctx.fillText(pill.text, 26 + pill.pw / 2, py + ph / 2 + 1);
      ctx.restore();
      py += ph + gapY;
    }
  }

  return headerH;
}

function drawSharedFooter(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  config: FlyerRenderConfig,
  st: ResolvedStudioStyle,
  fontFamily: string
): number {
  const site = (config.websiteUrl || '').trim();
  const phone = (config.phoneText || '').trim();
  const addr = (config.addressText || '').trim();

  if (!st.showFooter || (!site && !phone && !addr)) {
    return 0;
  }

  const footerH = config.size === 'STORY_STATUS' ? 118 : 96;
  const topY = h - footerH;
  const fGrad = ctx.createLinearGradient(0, topY, w, h);
  if (st.isDarkBg) {
    fGrad.addColorStop(0, shiftHexColor(st.accent, -16, st.accent));
    fGrad.addColorStop(0.5, st.accent);
    fGrad.addColorStop(1, st.accentAlt);
  } else {
    fGrad.addColorStop(0, '#0F0F12');
    fGrad.addColorStop(1, '#1F1F26');
  }
  ctx.fillStyle = fGrad;
  ctx.fillRect(0, topY, w, footerH);

  ctx.fillStyle = st.isDarkBg ? st.amber : st.accent;
  ctx.fillRect(0, topY, w, 5);

  const midY = topY + footerH / 2 + 2;
  let leftCursor = 28;

  ctx.save();
  ctx.textBaseline = 'middle';

  if (site) {
    const sPx = fitSingleLineFontSize(ctx, site, 340, 21, 14, 900, fontFamily);
    const sw = measureDynamicPillWidth(ctx, site, `900 ${sPx}px ${fontFamily}`, 22, 180, 380);
    fillRoundedRect(ctx, leftCursor, midY - 25, sw, 50, 25, '#111827');
    strokeRoundedRect(ctx, leftCursor, midY - 25, sw, 50, 25, st.amber, 2);
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${sPx}px ${fontFamily}`;
    ctx.fillText(site, leftCursor + sw / 2, midY);
    leftCursor += sw + 16;
  }

  if (phone) {
    const pPx = fitSingleLineFontSize(ctx, phone, 245, 22, 15, 900, fontFamily);
    const pw = measureDynamicPillWidth(ctx, phone, `900 ${pPx}px ${fontFamily}`, 20, 150, 285);
    fillRoundedRect(ctx, leftCursor, midY - 25, pw, 50, 25, '#FFFFFF');
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#111827';
    ctx.font = `900 ${pPx}px ${fontFamily}`;
    ctx.fillText(phone, leftCursor + pw / 2, midY);
    leftCursor += pw + 18;
  }

  if (addr) {
    const availAddrW = Math.max(180, w - 30 - leftCursor);
    const addrFit = fitWrappedText(
      ctx,
      addr,
      availAddrW,
      23 * st.fontScale,
      14,
      2,
      900,
      fontFamily
    );
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = st.isDarkBg ? st.accentInk : '#FFFFFF';
    ctx.font = `900 ${addrFit.fontSize}px ${fontFamily}`;
    if (addrFit.lines.length === 1) {
      ctx.fillText(addrFit.lines[0], w - 30, midY);
    } else if (addrFit.lines.length >= 2) {
      const step = addrFit.lineHeight;
      ctx.fillText(addrFit.lines[0], w - 30, midY - step / 2 + 1);
      ctx.fillText(addrFit.lines[1], w - 30, midY + step / 2 - 1);
    }
  }
  ctx.restore();

  return footerH;
}

function drawProductCard(
  ctx: CanvasRenderingContext2D,
  item: FlyerProductItem,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  st: ResolvedStudioStyle,
  fontFamily: string,
  compact: boolean
): void {
  const r = st.cardRadius;

  ctx.save();
  ctx.shadowColor = st.isDarkBg ? 'rgba(0, 0, 0, 0.45)' : hexWithAlpha(st.accent, 0.16);
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  fillRoundedRect(ctx, x, y, w, h, r, st.cardBg);
  ctx.restore();

  strokeRoundedRect(ctx, x, y, w, h, r, st.cardBorder, 2.5);

  const hasDiscount =
    st.showOldPrice && item.offerPrice > 0 && item.regularPrice > item.offerPrice + 0.01;
  const computedPct =
    item.discountPercent && item.discountPercent > 0
      ? Math.round(item.discountPercent)
      : item.offerPrice > 0 && item.regularPrice > item.offerPrice + 0.01
        ? Math.round(((item.regularPrice - item.offerPrice) / item.regularPrice) * 100)
        : 0;

  const badgeLabel =
    item.badgeText?.trim() || (computedPct >= 2 ? `خصم ${computedPct}%` : 'عرض خاص');

  // Dynamic Price Banner height
  const footerBoxH = compact ? 78 : 96;
  const priceTopY = y + h - footerBoxH;

  // Dynamic Title Height measured directly from wrapped lines + optional unit label
  const idealNamePx = (compact ? 22 : 26) * st.fontScale;
  const minNamePx = compact ? 15 : 17;
  const nameFit = fitWrappedText(
    ctx,
    item.name,
    w - 28,
    idealNamePx,
    minNamePx,
    2,
    900,
    fontFamily
  );
  const unitText = (item.unitLabel || '').trim();
  const unitHeight = unitText ? (compact ? 20 : 24) : 0;
  const titlePadding = compact ? 12 : 16;
  const titleAreaH = Math.max(
    compact ? 42 : 52,
    nameFit.lines.length * nameFit.lineHeight + unitHeight + titlePadding
  );
  const titleTopY = priceTopY - titleAreaH;

  // Product photo zone gets ALL remaining vertical space!
  const photoPad = compact ? 10 : 14;
  const photoX = x + photoPad;
  const photoY = y + (compact ? 12 : 16);
  const photoW = w - photoPad * 2;
  const photoH = Math.max(70, titleTopY - photoY - 4);

  if (img) {
    drawContainedImage(ctx, img, photoX, photoY, photoW, photoH, 4);
  } else {
    drawMissingPhotoPlaceholder(ctx, photoX, photoY, photoW, photoH, st.accent, fontFamily);
  }

  // Dynamic Discount Badge on top-right
  if (st.showDiscountBadges && badgeLabel) {
    const bPx = fitSingleLineFontSize(
      ctx,
      badgeLabel,
      w - 38,
      (compact ? 16 : 19) * st.fontScale,
      12,
      900,
      fontFamily
    );
    const badgeW = measureDynamicPillWidth(
      ctx,
      badgeLabel,
      `900 ${bPx}px ${fontFamily}`,
      14,
      compact ? 86 : 104,
      w - 24
    );
    const badgeH = compact ? 34 : 40;
    const badgeX = x + w - badgeW - 12;
    const badgeY = y + 12;
    const bGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX + badgeW, badgeY + badgeH);
    bGrad.addColorStop(0, st.badgeColor);
    bGrad.addColorStop(1, shiftHexColor(st.badgeColor, -18, st.badgeColor));
    fillRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, Math.min(12, Math.max(6, r * 0.5)), bGrad);

    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = st.badgeInk;
    ctx.font = `900 ${bPx}px ${fontFamily}`;
    ctx.fillText(badgeLabel, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);
    ctx.restore();
  }

  // Divider line
  ctx.fillStyle = st.cardIsLight ? '#F3F4F6' : 'rgba(255,255,255,0.12)';
  ctx.fillRect(x + 16, titleTopY - 2, w - 32, 2);

  // Draw Dynamic Product Name + Optional Unit
  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = st.cardTitle;
  ctx.font = `900 ${nameFit.fontSize}px ${fontFamily}`;

  const blockInnerH = titleAreaH - unitHeight;
  const firstLineY =
    titleTopY + blockInnerH / 2 - ((nameFit.lines.length - 1) * nameFit.lineHeight) / 2;
  nameFit.lines.forEach((ln, idx) => {
    ctx.fillText(ln, x + w / 2, firstLineY + idx * nameFit.lineHeight);
  });

  if (unitText) {
    const uPx = fitSingleLineFontSize(
      ctx,
      unitText,
      w - 28,
      (compact ? 14 : 16) * st.fontScale,
      11,
      800,
      fontFamily
    );
    ctx.fillStyle = st.cardIsLight ? '#B45309' : st.amber;
    ctx.font = `800 ${uPx}px ${fontFamily}`;
    ctx.fillText(unitText, x + w / 2, priceTopY - 12);
  }
  ctx.restore();

  // Dynamic Price Banner
  const pillMargin = 12;
  const pillX = x + pillMargin;
  const pillY = priceTopY + 4;
  const pillW = w - pillMargin * 2;
  const pillH = footerBoxH - 16;
  const pillRadius = Math.min(16, Math.max(6, r * 0.65));

  const pGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
  pGrad.addColorStop(0, '#111115');
  pGrad.addColorStop(1, '#1E1E24');
  fillRoundedRect(ctx, pillX, pillY, pillW, pillH, pillRadius, pGrad);

  const offerBoxW = hasDiscount ? Math.round(pillW * 0.58) : pillW;
  const offerBoxX = pillX + pillW - offerBoxW;
  const oGrad = ctx.createLinearGradient(offerBoxX, pillY, offerBoxX + offerBoxW, pillY + pillH);
  oGrad.addColorStop(0, st.accent);
  oGrad.addColorStop(1, shiftHexColor(st.accent, -16, st.accent));
  fillRoundedRect(ctx, offerBoxX, pillY, offerBoxW, pillH, pillRadius, oGrad);

  const displayOffer = item.offerPrice > 0 ? item.offerPrice : item.regularPrice;
  const newPriceLabel = `${formatEgp(displayOffer)} ج.م`;
  const newPricePx = fitSingleLineFontSize(
    ctx,
    newPriceLabel,
    offerBoxW - 18,
    (compact ? 30 : 38) * st.fontScale,
    18,
    900,
    fontFamily
  );

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.fillStyle = st.accentInk;
  ctx.font = `900 ${newPricePx}px ${fontFamily}`;
  ctx.fillText(newPriceLabel, offerBoxX + offerBoxW / 2, pillY + pillH / 2 + 1);

  if (hasDiscount) {
    const oldBoxW = pillW - offerBoxW;
    const oldX = pillX + oldBoxW / 2;
    const oldY = pillY + pillH / 2;
    ctx.fillStyle = '#9CA3AF';
    ctx.font = `700 ${compact ? 12 : 14}px ${fontFamily}`;
    ctx.fillText('بدلاً من', oldX, oldY - (compact ? 13 : 16));

    const oldStr = `${formatEgp(item.regularPrice)} ج.م`;
    const oldPx = fitSingleLineFontSize(
      ctx,
      oldStr,
      oldBoxW - 14,
      (compact ? 18 : 22) * st.fontScale,
      12,
      900,
      fontFamily
    );
    ctx.fillStyle = '#FDE68A';
    ctx.font = `900 ${oldPx}px ${fontFamily}`;
    ctx.fillText(oldStr, oldX, oldY + (compact ? 10 : 12));

    const oldWidth = Math.min(oldBoxW - 14, ctx.measureText(oldStr).width + 10);
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(oldX - oldWidth / 2, oldY + (compact ? 13 : 15));
    ctx.lineTo(oldX + oldWidth / 2, oldY + (compact ? 7 : 9));
    ctx.stroke();
  }
  ctx.restore();
}

function renderMagazineGridLayout(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  config: FlyerRenderConfig,
  st: ResolvedStudioStyle,
  logoImg: HTMLImageElement | null,
  productImgs: Array<HTMLImageElement | null>,
  fontFamily: string
): void {
  const headerH = drawSharedHeader(ctx, w, config, st, logoImg, fontFamily);
  const footerH = drawSharedFooter(ctx, w, h, config, st, fontFamily);

  const count = config.itemsPerPage;
  const cols =
    count === 9
      ? 3
      : count === 6
        ? config.gridLayout6 === '3x2'
          ? 3
          : config.gridLayout6 === '2x3'
            ? 2
            : config.size === 'FACEBOOK_SQUARE'
              ? 3
              : 2
        : 2;
  const rows = Math.ceil(count / cols);

  const padX = cols === 3 ? 26 : 32;
  const padY = 22;
  const gap = cols === 3 ? 18 : 24;

  const availW = w - padX * 2;
  const availH = h - headerH - footerH - padY * 2;
  const cardW = (availW - gap * (cols - 1)) / cols;
  const cardH = (availH - gap * (rows - 1)) / rows;
  const compact = count === 9 || (count === 6 && cols === 3);

  const itemsToDraw = config.items.slice(0, count);

  for (let idx = 0; idx < itemsToDraw.length; idx++) {
    const colFromLeft = cols - 1 - (idx % cols);
    const row = Math.floor(idx / cols);
    const cx = padX + colFromLeft * (cardW + gap);
    const cy = headerH + padY + row * (cardH + gap);
    drawProductCard(
      ctx,
      itemsToDraw[idx],
      productImgs[idx] || null,
      cx,
      cy,
      cardW,
      cardH,
      st,
      fontFamily,
      compact
    );
  }

  if (itemsToDraw.length === 0) {
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = st.isDarkBg ? '#D1D5DB' : '#374151';
    ctx.font = `800 32px ${fontFamily}`;
    ctx.fillText('اختر منتجات من القائمة لإنشاء صفحة العروض تلقائياً', w / 2, h / 2);
    ctx.restore();
  }
}

function renderCoverHeroLayout(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  config: FlyerRenderConfig,
  st: ResolvedStudioStyle,
  logoImg: HTMLImageElement | null,
  productImgs: Array<HTMLImageElement | null>,
  fontFamily: string
): void {
  const footerH = drawSharedFooter(ctx, w, h, config, st, fontFamily);
  const contentH = h - footerH;
  const maxHero = config.coverItemCount === 6 ? 6 : 3;
  const heroItems = config.items.slice(0, maxHero);
  const sixMode = maxHero === 6 && heroItems.length > 3;

  // Dramatic diagonal accent slash across upper half
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, Math.round(contentH * (sixMode ? 0.31 : 0.43)));
  ctx.lineTo(0, Math.round(contentH * (sixMode ? 0.41 : 0.57)));
  ctx.closePath();
  const slashGrad = ctx.createLinearGradient(0, 0, w, contentH * 0.55);
  slashGrad.addColorStop(0, shiftHexColor(st.accent, -18, st.accent));
  slashGrad.addColorStop(0.55, st.accent);
  slashGrad.addColorStop(1, st.accentAlt);
  ctx.fillStyle = slashGrad;
  ctx.fill();
  ctx.restore();

  let cursorY = sixMode
    ? config.size === 'STORY_STATUS'
      ? 42
      : 22
    : config.size === 'STORY_STATUS'
      ? 62
      : 36;

  // Optional Logo Shield
  if (st.showLogo) {
    const baseLogo =
      config.size === 'FACEBOOK_SQUARE'
        ? sixMode
          ? 96
          : 132
        : sixMode
          ? 112
          : 158;
    const logoSize = Math.round(baseLogo * st.logoScale);
    const logoX = (w - logoSize) / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = 24;
    fillRoundedRect(ctx, logoX, cursorY, logoSize, logoSize, sixMode ? 24 : 34, '#FFFFFF');
    ctx.restore();
    strokeRoundedRect(ctx, logoX, cursorY, logoSize, logoSize, sixMode ? 24 : 34, '#111827', 5);
    if (logoImg) {
      drawContainedImage(ctx, logoImg, logoX, cursorY, logoSize, logoSize, sixMode ? 10 : 14);
    }
    cursorY += logoSize + (sixMode ? 14 : 24);
  } else {
    cursorY += 16;
  }

  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Optional Store Name Pill (dynamic width)
  const cleanStore = st.showStoreName ? (config.storeName || 'وفرة ماركت').trim() : '';
  if (cleanStore) {
    const sPx = fitSingleLineFontSize(
      ctx,
      cleanStore,
      w - 140,
      (sixMode ? 22 : 27) * st.fontScale,
      16,
      900,
      fontFamily
    );
    const pillW = measureDynamicPillWidth(
      ctx,
      cleanStore,
      `900 ${sPx}px ${fontFamily}`,
      32,
      200,
      w - 120
    );
    const pillH = sixMode ? 40 : 50;
    fillRoundedRect(ctx, (w - pillW) / 2, cursorY, pillW, pillH, pillH / 2, '#111827');
    ctx.fillStyle = st.amber;
    ctx.font = `900 ${sPx}px ${fontFamily}`;
    ctx.fillText(cleanStore, w / 2, cursorY + pillH / 2 + 1);
    cursorY += pillH + (sixMode ? 10 : 18);
  }

  // Dynamic Wrapped Headline (1 or 2 lines cleanly fitted)
  const cleanHeadline = (config.headline || 'مجلة عروض الأسبوع').trim();
  const hFit = fitWrappedText(
    ctx,
    cleanHeadline,
    w - 96,
    (sixMode ? 52 : 68) * st.fontScale,
    28,
    2,
    900,
    fontFamily
  );
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = st.accentInk;
  ctx.font = `900 ${hFit.fontSize}px ${fontFamily}`;
  hFit.lines.forEach((ln, idx) => {
    ctx.fillText(ln, w / 2, cursorY + hFit.fontSize * 0.55 + idx * hFit.lineHeight);
  });
  ctx.shadowBlur = 0;
  cursorY += hFit.lines.length * hFit.lineHeight + (sixMode ? 10 : 16);

  // Optional Subtitle (dynamic fit)
  const cleanSub = st.showSubtitle ? (config.subtitle || '').trim() : '';
  if (cleanSub && !sixMode) {
    const subFit = fitWrappedText(
      ctx,
      cleanSub,
      w - 120,
      29 * st.fontScale,
      18,
      2,
      800,
      fontFamily
    );
    ctx.fillStyle = st.accentInk;
    ctx.font = `800 ${subFit.fontSize}px ${fontFamily}`;
    subFit.lines.forEach((ln, idx) => {
      ctx.fillText(ln, w / 2, cursorY + subFit.fontSize * 0.5 + idx * subFit.lineHeight);
    });
    cursorY += subFit.lines.length * subFit.lineHeight + 18;
  }

  // Optional Validity Ribbon or Optional Category Badge
  const ribbonText =
    (st.showValidity && config.validityText.trim()) ||
    (st.showCategoryBadge && config.categoryBadge.trim()) ||
    '';
  if (ribbonText) {
    const rPx = fitSingleLineFontSize(
      ctx,
      ribbonText,
      w - 140,
      (sixMode ? 20 : 24) * st.fontScale,
      14,
      900,
      fontFamily
    );
    const rW = measureDynamicPillWidth(
      ctx,
      ribbonText,
      `900 ${rPx}px ${fontFamily}`,
      32,
      280,
      w - 90
    );
    const rH = sixMode ? 44 : 54;
    fillRoundedRect(ctx, (w - rW) / 2, cursorY, rW, rH, rH / 2, '#111114');
    strokeRoundedRect(ctx, (w - rW) / 2, cursorY, rW, rH, rH / 2, st.amber, 3);
    ctx.fillStyle = '#FDE68A';
    ctx.font = `900 ${rPx}px ${fontFamily}`;
    ctx.fillText(ribbonText, w / 2, cursorY + rH / 2 + 1);
    cursorY += rH + (sixMode ? 12 : 18);
  }
  ctx.restore();

  // Lower stage dynamically supports 1x3 (up to 3 items) or 2x3 (up to 6 items)
  const stageTopY = Math.max(cursorY + 4, Math.round(contentH * (sixMode ? 0.34 : 0.44)));
  const stageH = Math.max(220, contentH - stageTopY - 20);

  if (heroItems.length > 0) {
    const cols = sixMode ? 3 : heroItems.length;
    const rows = sixMode ? 2 : 1;
    const padX = sixMode ? 26 : 34;
    const gapX = sixMode ? 18 : 22;
    const gapY = 18;
    const cardW = (w - padX * 2 - gapX * (cols - 1)) / cols;
    const cardH = sixMode
      ? Math.max(190, (stageH - gapY * (rows - 1)) / rows)
      : Math.min(stageH, 560);
    const startY = sixMode ? stageTopY : stageTopY + (stageH - cardH) / 2;

    for (let idx = 0; idx < heroItems.length; idx++) {
      const colFromLeft = cols - 1 - (idx % cols);
      const row = Math.floor(idx / cols);
      const cx = padX + colFromLeft * (cardW + gapX);
      const cy = startY + row * (cardH + gapY);
      drawProductCard(
        ctx,
        heroItems[idx],
        productImgs[idx] || null,
        cx,
        cy,
        cardW,
        cardH,
        st,
        fontFamily,
        sixMode || cols === 3
      );
    }
  }
}

function renderSingleSpotlightLayout(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  config: FlyerRenderConfig,
  st: ResolvedStudioStyle,
  logoImg: HTMLImageElement | null,
  productImgs: Array<HTMLImageElement | null>,
  fontFamily: string
): void {
  const headerH = drawSharedHeader(ctx, w, config, st, logoImg, fontFamily);
  const footerH = drawSharedFooter(ctx, w, h, config, st, fontFamily);

  const item = config.items[0];
  if (!item) {
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = st.isDarkBg ? '#D1D5DB' : '#374151';
    ctx.font = `800 32px ${fontFamily}`;
    ctx.fillText('اختر منتجاً واحداً لعرض القالب الفردي المميز', w / 2, h / 2);
    ctx.restore();
    return;
  }

  const stageX = 48;
  const stageY = headerH + 30;
  const stageW = w - 96;
  const stageH = h - headerH - footerH - 60;
  const r = Math.max(12, Math.min(40, st.cardRadius + 8));

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 28;
  fillRoundedRect(ctx, stageX, stageY, stageW, stageH, r, st.cardBg);
  ctx.restore();
  strokeRoundedRect(ctx, stageX, stageY, stageW, stageH, r, st.accent, 4);

  const hasDiscount =
    st.showOldPrice && item.offerPrice > 0 && item.regularPrice > item.offerPrice + 0.01;
  const pct =
    item.discountPercent && item.discountPercent > 0
      ? Math.round(item.discountPercent)
      : item.offerPrice > 0 && item.regularPrice > item.offerPrice + 0.01
        ? Math.round(((item.regularPrice - item.offerPrice) / item.regularPrice) * 100)
        : 0;

  let topBadgesBottomY = stageY + 26;

  // Dynamic Discount Ribbon (top-right)
  if (st.showDiscountBadges) {
    const badgeText = item.badgeText?.trim() || (pct >= 2 ? `وفر ${pct}% الآن` : 'عرض اليوم');
    const bPx = fitSingleLineFontSize(
      ctx,
      badgeText,
      stageW * 0.48,
      28 * st.fontScale,
      18,
      900,
      fontFamily
    );
    const bW = measureDynamicPillWidth(
      ctx,
      badgeText,
      `900 ${bPx}px ${fontFamily}`,
      28,
      180,
      stageW * 0.52
    );
    fillRoundedRect(ctx, stageX + stageW - bW - 24, stageY + 24, bW, 60, 18, st.badgeColor);
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = st.badgeInk;
    ctx.font = `900 ${bPx}px ${fontFamily}`;
    ctx.fillText(badgeText, stageX + stageW - 24 - bW / 2, stageY + 55);
    ctx.restore();
    topBadgesBottomY = stageY + 96;
  }

  // Optional Editable Category / Tag Pill (ONLY drawn if user explicitly enables showCategoryBadge!)
  const tagText = st.showCategoryBadge
    ? (config.categoryBadge.trim() || item.category || '').trim()
    : '';
  if (tagText) {
    const tPx = fitSingleLineFontSize(
      ctx,
      tagText,
      stageW * 0.38,
      22 * st.fontScale,
      15,
      800,
      fontFamily
    );
    const tW = measureDynamicPillWidth(
      ctx,
      tagText,
      `800 ${tPx}px ${fontFamily}`,
      24,
      140,
      stageW * 0.42
    );
    fillRoundedRect(ctx, stageX + 26, stageY + 28, tW, 48, 24, '#111827');
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = st.amber;
    ctx.font = `800 ${tPx}px ${fontFamily}`;
    ctx.fillText(tagText, stageX + 26 + tW / 2, stageY + 52);
    ctx.restore();
    topBadgesBottomY = Math.max(topBadgesBottomY, stageY + 92);
  }

  const priceBlockH = 154;
  const nameFit = fitWrappedText(
    ctx,
    item.name,
    stageW - 80,
    42 * st.fontScale,
    24,
    2,
    900,
    fontFamily
  );
  const unitText = (item.unitLabel || '').trim();
  const unitH = unitText ? 36 : 0;
  const nameBlockH = nameFit.lines.length * nameFit.lineHeight + unitH + 20;

  const imgAreaY = topBadgesBottomY + 8;
  const imgAreaH = Math.max(180, stageY + stageH - priceBlockH - nameBlockH - imgAreaY - 26);

  const img = productImgs[0] || null;
  if (img) {
    drawContainedImage(ctx, img, stageX + 48, imgAreaY, stageW - 96, imgAreaH, 8);
  } else {
    drawMissingPhotoPlaceholder(
      ctx,
      stageX + 60,
      imgAreaY,
      stageW - 120,
      imgAreaH,
      st.accent,
      fontFamily
    );
  }

  // Dynamic Arabic Product Name & Unit
  const nameY = imgAreaY + imgAreaH + 14;
  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = st.cardTitle;
  ctx.font = `900 ${nameFit.fontSize}px ${fontFamily}`;
  nameFit.lines.forEach((ln, idx) => {
    ctx.fillText(ln, w / 2, nameY + nameFit.lineHeight * 0.5 + idx * nameFit.lineHeight);
  });
  if (unitText) {
    const uPx = fitSingleLineFontSize(
      ctx,
      unitText,
      stageW - 96,
      24 * st.fontScale,
      16,
      800,
      fontFamily
    );
    ctx.fillStyle = st.cardIsLight ? '#C2410C' : st.amber;
    ctx.font = `800 ${uPx}px ${fontFamily}`;
    ctx.fillText(unitText, w / 2, nameY + nameFit.lines.length * nameFit.lineHeight + 20);
  }
  ctx.restore();

  // Giant Price Comparison Strip
  const pX = stageX + 28;
  const pY = stageY + stageH - priceBlockH - 22;
  const pW = stageW - 56;
  const pH = priceBlockH;
  fillRoundedRect(ctx, pX, pY, pW, pH, 26, '#111115');

  const offerW = hasDiscount ? Math.round(pW * 0.6) : pW;
  const offerX = pX + pW - offerW;
  fillRoundedRect(ctx, offerX, pY, offerW, pH, 26, st.accent);

  const displayOffer = item.offerPrice > 0 ? item.offerPrice : item.regularPrice;
  const offerPriceLabel = `${formatEgp(displayOffer)} ج.م`;
  const offerPx = fitSingleLineFontSize(
    ctx,
    offerPriceLabel,
    offerW - 32,
    62 * st.fontScale,
    30,
    900,
    fontFamily
  );

  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = st.accentInk;
  ctx.font = `900 ${offerPx}px ${fontFamily}`;
  ctx.fillText(offerPriceLabel, offerX + offerW / 2, pY + pH / 2 + 2);

  if (hasDiscount) {
    const oldBoxW = pW - offerW;
    const oldCx = pX + oldBoxW / 2;
    ctx.fillStyle = '#9CA3AF';
    ctx.font = `800 22px ${fontFamily}`;
    ctx.fillText('السعر قبل العرض', oldCx, pY + 42);

    const oldStr = `${formatEgp(item.regularPrice)} ج.م`;
    const oldPx = fitSingleLineFontSize(
      ctx,
      oldStr,
      oldBoxW - 24,
      40 * st.fontScale,
      20,
      900,
      fontFamily
    );
    ctx.fillStyle = '#FDE68A';
    ctx.font = `900 ${oldPx}px ${fontFamily}`;
    ctx.fillText(oldStr, oldCx, pY + 98);

    const oldWidth = Math.min(oldBoxW - 24, ctx.measureText(oldStr).width + 18);
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(oldCx - oldWidth / 2, pY + 104);
    ctx.lineTo(oldCx + oldWidth / 2, pY + 92);
    ctx.stroke();
  }
  ctx.restore();
}

export async function renderFlyerToCanvas(
  canvas: HTMLCanvasElement,
  config: FlyerRenderConfig
): Promise<void> {
  const { width, height } = FLYER_SIZE_DIMENSIONS[config.size];
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const fontFamily = resolveCanvasFontFamily();
  await ensureFontsReady(fontFamily);

  const st = resolveStyle(config);
  const logoSrc = config.logoUrl?.trim() || '/icon.svg';
  const neededCount =
    config.template === 'SINGLE_SPOTLIGHT'
      ? 1
      : config.template === 'COVER_HERO'
        ? config.coverItemCount === 6
          ? 6
          : 3
        : config.template === 'CATEGORY_STRIP'
          ? 4
          : config.template === 'SIX_POST'
            ? 6
            : config.itemsPerPage;

  const pageItems = config.items.slice(0, neededCount);
  const [logoImg, ...productImgs] = await Promise.all([
    st.showLogo ? loadCachedImage(logoSrc) : Promise.resolve(null),
    ...pageItems.map((item) => loadCachedImage(item.imageUrl)),
  ]);

  drawCanvasBackground(ctx, width, height, st);

  if (config.template === 'COVER_HERO') {
    renderCoverHeroLayout(ctx, width, height, config, st, logoImg, productImgs, fontFamily);
  } else if (config.template === 'SINGLE_SPOTLIGHT') {
    renderSingleSpotlightLayout(
      ctx,
      width,
      height,
      config,
      st,
      logoImg,
      productImgs,
      fontFamily
    );
  } else if (config.template === 'CATEGORY_STRIP') {
    const catConfig: FlyerRenderConfig = {
      ...config,
      itemsPerPage: 4,
      headline: config.headline.trim() || config.categoryBadge.trim() || 'عروض مميزة',
    };
    renderMagazineGridLayout(
      ctx,
      width,
      height,
      catConfig,
      st,
      logoImg,
      productImgs,
      fontFamily
    );
  } else if (config.template === 'SIX_POST') {
    const sixConfig: FlyerRenderConfig = {
      ...config,
      itemsPerPage: 6,
    };
    renderMagazineGridLayout(
      ctx,
      width,
      height,
      sixConfig,
      st,
      logoImg,
      productImgs,
      fontFamily
    );
  } else {
    renderMagazineGridLayout(
      ctx,
      width,
      height,
      config,
      st,
      logoImg,
      productImgs,
      fontFamily
    );
  }
}

export function exportCanvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('تعذر تصدير الصورة'));
      },
      'image/png',
      1.0
    );
  });
}

export function generateFacebookCaption(
  config: Pick<
    FlyerRenderConfig,
    'storeName' | 'headline' | 'validityText' | 'websiteUrl' | 'phoneText' | 'addressText'
  >,
  allItems: FlyerProductItem[]
): string {
  const lines: string[] = [];
  lines.push(`🔥 ${config.headline || 'مجلة عروض الأسبوع'} من ${config.storeName || 'وفرة ماركت'}! 🛒🧡`);
  if (config.validityText.trim()) {
    lines.push(`📅 ${config.validityText.trim()}`);
  }
  lines.push('');

  const topItems = allItems.slice(0, 8);
  if (topItems.length > 0) {
    lines.push('✨ أبرز العروض داخل المجلة:');
    for (const item of topItems) {
      const hasDiscount = item.offerPrice > 0 && item.regularPrice > item.offerPrice + 0.01;
      const unitPart = item.unitLabel ? ` (${item.unitLabel})` : '';
      if (hasDiscount) {
        lines.push(
          `🔸 ${item.name}${unitPart}: بـ ${formatEgp(item.offerPrice)} ج.م فقط بدلاً من ${formatEgp(item.regularPrice)} ج.م`
        );
      } else {
        lines.push(`🔸 ${item.name}${unitPart}: بـ ${formatEgp(item.offerPrice || item.regularPrice)} ج.م`);
      }
    }
    if (allItems.length > topItems.length) {
      lines.push(`... والمزيد من العروض بالصور (${allItems.length} منتج)!`);
    }
    lines.push('');
  }

  if (config.websiteUrl.trim()) {
    lines.push(`🌐 اطلب أونلاين الآن: https://${config.websiteUrl.replace(/^https?:\/\//i, '').trim()}`);
  }
  if (config.phoneText.trim()) {
    lines.push(`📞 للطلب والاستفسار (واتساب / اتصال): ${config.phoneText.trim()}`);
  }
  if (config.addressText.trim()) {
    lines.push(`🚚 ${config.addressText.trim()}`);
  }
  lines.push('');
  lines.push('#وفرة_ماركت #عروض_وفرة_ماركت #عروض_الأسبوع #توفير #سوبرماركت #مقاضي_البيت');
  return lines.join('\n');
}
