export interface DeliveryZoneConfig {
  id: string;
  name: string;
  fee: number;
  eta: string;
  isActive: boolean;
}

export interface CategoryChipConfig {
  id: string;
  name: string;
  label: string;
  emoji: string;
  count?: number;
  isOffersChip?: boolean;
  isVisible?: boolean;
}

export interface PaymentMethodsConfig {
  cash: boolean;
  wallet: boolean;
  card: boolean;
}

export interface StorefrontBannerConfig {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  imageUrl?: string;
  fallbackImageUrl?: string;
  gradient: string;
  accentColor: string;
  ctaLabel: string;
  targetCategory?: string;
  filterOffersOnly?: boolean;
  isActive?: boolean;
}

export const DEFAULT_DELIVERY_ZONES: DeliveryZoneConfig[] = [
  { id: 'zone-main', name: 'الفرع الرئيسي - وسط البلد', fee: 0, eta: '30 دقيقة', isActive: true },
  { id: 'zone-maadi', name: 'المعادي وزهراء المعادي', fee: 10, eta: '35 دقيقة', isActive: true },
  { id: 'zone-nasr', name: 'مدينة نصر ومصر الجديدة', fee: 15, eta: '40 دقيقة', isActive: true },
  { id: 'zone-dokki', name: 'المهندسين والدقي', fee: 15, eta: '35 دقيقة', isActive: true },
];

export function pickCategoryEmoji(categoryName: string): string {
  const n = (categoryName || '').trim();
  if (n === 'الكل') return '🛒';
  if (n === 'العروض') return '🔥';
  if (/ألبان|البان|أجبان|اجبان|جبن|حليب|لبن/.test(n)) return '🧀';
  if (/مخبوزات|عيش|خبز|فطائر/.test(n)) return '🥐';
  if (/بسكويت|تسالى|تسالي|شيبس|مقرمشات/.test(n)) return '🍪';
  if (/حلويات|شوكولات|حلاوة|كعك/.test(n)) return '🍫';
  if (/مكرونة|حبوب|بقول|أرز|ارز|رز|بقالة/.test(n)) return '🍝';
  if (/زيوت|زيت|سمن/.test(n)) return '🫗';
  if (/مشروبات|عصائر|عصير|مياه|شاي|قهوة/.test(n)) return '🧃';
  if (/منظفات|غسيل|تنظيف/.test(n)) return '🧴';
  if (/عناية|شخصية|صابون|شامبو/.test(n)) return '🧼';
  if (/ورقيات|مناديل|فويل/.test(n)) return '🧻';
  if (/صوصات|صلصة|كاتشب|مايونيز|توابل|بهارات/.test(n)) return '🍅';
  if (/معلبات|تونة|فول/.test(n)) return '🥫';
  if (/لحوم|دواجن|مجمدات|أسماك/.test(n)) return '🥩';
  if (/خضار|فاكهة|فواكه/.test(n)) return '🥬';
  return '🛍️';
}

export function buildAutoCategoriesFromDb(
  dbCategoryCounts: Array<{ name: string; count: number }>,
  savedOverrides?: CategoryChipConfig[] | null
): CategoryChipConfig[] {
  const overrideMap = new Map<string, CategoryChipConfig>();
  if (Array.isArray(savedOverrides)) {
    for (const ov of savedOverrides) {
      if (ov?.name) overrideMap.set(ov.name.trim(), ov);
    }
  }

  // Only keep saved order for categories that actually exist in the DB
  const dbMap = new Map<string, number>();
  for (const row of dbCategoryCounts) {
    const clean = (row.name || '').trim();
    if (!clean || row.count <= 0) continue;
    dbMap.set(clean, (dbMap.get(clean) || 0) + row.count);
  }

  const orderedNames: string[] = [];
  if (Array.isArray(savedOverrides)) {
    for (const ov of savedOverrides) {
      const clean = (ov?.name || '').trim();
      if (clean && dbMap.has(clean) && !orderedNames.includes(clean)) {
        orderedNames.push(clean);
      }
    }
  }
  for (const row of dbCategoryCounts) {
    const clean = (row.name || '').trim();
    if (clean && dbMap.has(clean) && !orderedNames.includes(clean)) {
      orderedNames.push(clean);
    }
  }

  return orderedNames.map((name, idx) => {
    const ov = overrideMap.get(name);
    const emoji = ov?.emoji || pickCategoryEmoji(name);
    return {
      id: ov?.id || `db-cat-${idx}`,
      name,
      label: `${emoji} ${name}`,
      emoji,
      count: dbMap.get(name) || 0,
      isVisible: ov?.isVisible !== false,
    };
  });
}

export const DEFAULT_CATEGORIES_CONFIG: CategoryChipConfig[] = [];

export const DEFAULT_PAYMENT_METHODS: PaymentMethodsConfig = {
  cash: true,
  wallet: true,
  card: false,
};

export function getDefaultBanners(r2Base?: string): StorefrontBannerConfig[] {
  const bannerUrl = (filename: string) =>
    r2Base ? `${r2Base}/banners/${filename}` : undefined;
  return [
    {
      id: 'banner-r2-1',
      badge: 'خصم 20% 🔥',
      title: 'مهرجان التوفير اليومي في وفرة ماركت',
      subtitle: 'خصومات فورية حتى 20% على الألبان، الأرز، والجبن الطازجة اليوم',
      imageUrl: bannerUrl('daily-offers-16x9.webp'),
      fallbackImageUrl:
        'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=80',
      gradient: 'from-brand-surface via-brand-black to-brand-orange/20',
      accentColor: 'bg-brand-orange text-brand-on-primary',
      ctaLabel: 'تسوق العروض الآن',
      filterOffersOnly: true,
      isActive: true,
    },
    {
      id: 'banner-r2-2',
      badge: 'عرض اليوم ⚡',
      title: 'منتجات الألبان والأجبان الطازجة',
      subtitle: 'حليب جهينة وجبنة عبور لاند بأحدث تاريخ صلاحية وتوصيل سريع',
      imageUrl: bannerUrl('dairy-fresh-16x9.webp'),
      fallbackImageUrl:
        'https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=900&q=80',
      gradient: 'from-brand-surface via-brand-black to-brand-amber/20',
      accentColor: 'bg-brand-tangerine text-brand-on-primary',
      ctaLabel: 'تصفح الألبان والأجبان',
      targetCategory: 'ألبان وأجبان',
      isActive: true,
    },
    {
      id: 'banner-r2-3',
      badge: 'محفظة الفكة والولاء 🎁',
      title: 'استبدل نقاطك ورصيد الفكة أونلاين',
      subtitle: 'كل 100 نقطة = 10 ج.م خصم فوري، أو ادفع مباشرة من رصيد محفظة الفكة',
      imageUrl: bannerUrl('loyalty-wallet-16x9.webp'),
      fallbackImageUrl:
        'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=900&q=80',
      gradient: 'from-brand-surface via-brand-black to-brand-orange/20',
      accentColor: 'bg-brand-amber text-brand-on-primary',
      ctaLabel: 'استعلم عن رصيدك',
      isActive: true,
    },
  ];
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function resolveDbOfferPrice(
  basePrice: number,
  offers: Array<{
    productId: string;
    title: string;
    discountType: string;
    discountPercent: any;
    offerPrice: any;
    startsAt: Date;
    endsAt: Date;
    isActive: boolean;
  }>,
  productId: string,
  now = new Date()
) {
  const cleanBase = Number((Number(basePrice) || 0).toFixed(2));
  let bestPrice = cleanBase;
  let bestTitle: string | null = null;

  for (const o of offers) {
    if (o.productId !== productId || !o.isActive) continue;
    if (now < new Date(o.startsAt) || now >= new Date(o.endsAt)) continue;

    let candidate: number | null = null;
    if (o.discountType === 'FIXED_PRICE' && o.offerPrice !== null && o.offerPrice !== undefined) {
      candidate = Number(Number(o.offerPrice).toFixed(2));
    } else if (o.discountPercent !== null && o.discountPercent !== undefined) {
      const pct = Number(o.discountPercent);
      if (pct > 0 && pct < 100) {
        candidate = Number((cleanBase * (1 - pct / 100)).toFixed(2));
      }
    }

    if (candidate !== null && candidate > 0 && candidate < bestPrice) {
      bestPrice = candidate;
      bestTitle = o.title;
    }
  }

  if (bestPrice < cleanBase) {
    const discountPercent = Math.round(((cleanBase - bestPrice) / cleanBase) * 100);
    return {
      effectivePrice: bestPrice,
      originalPrice: cleanBase,
      discountPercent,
      isOffer: true,
      offerBadge: bestTitle || `خصم ${discountPercent}%`,
    };
  }

  return {
    effectivePrice: cleanBase,
    originalPrice: null,
    discountPercent: 0,
    isOffer: false,
    offerBadge: null,
  };
}
