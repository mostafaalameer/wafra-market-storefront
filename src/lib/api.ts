import {
  ConfirmedOrderSummary,
  CreatePublicOrderPayload,
  CustomerLookupResponse,
  FeaturedCategoryChip,
  HeroPromoBanner,
  LoyaltySettings,
  PublicCustomerRecord,
  StorefrontConfigData,
  StorefrontProduct,
} from '@/types/storefront';

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || '/api'
).replace(/\/+$/, '');

export const R2_PUBLIC_BASE_URL = (
  process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL || ''
).replace(/\/+$/, '');

export const DEFAULT_LOYALTY_SETTINGS: LoyaltySettings = {
  id: 'default',
  isEnabled: true,
  spendAmountPerPoint: 10,
  redemptionPointsBlock: 100,
  redemptionDiscountAmount: 10,
  minPointsToRedeem: 50,
  maxDiscountCapPercent: 50,
};

export const STORE_LOCATIONS = [
  'الفرع الرئيسي - وسط البلد (30 دقيقة)',
  'المعادي وزهراء المعادي (35 دقيقة)',
  'مدينة نصر ومصر الجديدة (40 دقيقة)',
  'المهندسين والدقي (35 دقيقة)',
];

export const HERO_PROMO_BANNERS: HeroPromoBanner[] = [
  {
    id: 'banner-r2-1',
    badge: 'خصم 20% 🔥',
    title: 'مهرجان التوفير اليومي في وفرة ماركت',
    subtitle: 'خصومات فورية حتى 20% على الألبان، الأرز، والجبن الطازجة اليوم',
    imageUrl: 'https://pub-alamir-media.r2.dev/banners/daily-offers-16x9.webp',
    fallbackImageUrl:
      'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=80',
    gradient: 'from-brand-black via-brand-surface to-brand-orange/40',
    accentColor: 'bg-brand-orange text-brand-white',
    ctaLabel: 'تسوق العروض الآن',
    filterOffersOnly: true,
  },
  {
    id: 'banner-r2-2',
    badge: 'عرض اليوم ⚡',
    title: 'منتجات الألبان والأجبان الطازجة',
    subtitle: 'حليب جهينة وجبنة عبور لاند بأحدث تاريخ صلاحية وتوصيل سريع',
    imageUrl: 'https://pub-alamir-media.r2.dev/banners/dairy-fresh-16x9.webp',
    fallbackImageUrl:
      'https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=900&q=80',
    gradient: 'from-brand-black via-brand-surface to-brand-amber/35',
    accentColor: 'bg-brand-tangerine text-brand-black',
    ctaLabel: 'تصفح الألبان والأجبان',
    targetCategory: 'ألبان وأجبان',
  },
  {
    id: 'banner-r2-3',
    badge: 'محفظة الفكة والولاء 🎁',
    title: 'استبدل نقاطك ورصيد الفكة أونلاين',
    subtitle: 'كل 100 نقطة = 10 ج.م خصم فوري، أو ادفع مباشرة من رصيد محفظة الفكة',
    imageUrl: 'https://pub-alamir-media.r2.dev/banners/loyalty-wallet-16x9.webp',
    fallbackImageUrl:
      'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=900&q=80',
    gradient: 'from-brand-black via-brand-surface to-brand-orange/35',
    accentColor: 'bg-brand-amber text-brand-black',
    ctaLabel: 'استعلم عن رصيدك',
  },
];

export const DEFAULT_FEATURED_CATEGORIES: FeaturedCategoryChip[] = [
  { id: 'all', name: 'الكل', label: '🛒 الكل', emoji: '🛒' },
  { id: 'offers', name: 'العروض', label: '🔥 العروض', emoji: '🔥', isOffersChip: true },
  { id: 'dairy', name: 'ألبان وأجبان', label: '🧀 الألبان', emoji: '🧀' },
  { id: 'dry', name: 'بقالة جافة', label: '🍚 البقوليات', emoji: '🍚' },
  { id: 'oils', name: 'زيوت وسمن', label: '🫗 الزيوت', emoji: '🫗' },
  { id: 'drinks', name: 'مشروبات وعصائر', label: '🧃 المشروبات', emoji: '🧃' },
  { id: 'detergents', name: 'منظفات وعناية', label: '🧴 المنظفات', emoji: '🧴' },
];

export const DEFAULT_STOREFRONT_CONFIG: StorefrontConfigData = {
  storeName: 'وفرة ماركت - Wafra Market',
  isOpen: true,
  storeStatus: 'OPEN',
  openingHours: 'يومياً من 8:00 صباحاً حتى 2:00 منتصف الليل',
  deliveryFee: 0,
  currency: 'ج.م',
  deliveryEta: '30 - 45 دقيقة',
  pickupEnabled: true,
  pickupEta: '15 - 20 دقيقة',
  storePickupAddress: 'الفرع الرئيسي — وفرة ماركت',
  r2PublicBaseUrl: 'https://pub-alamir-media.r2.dev',
  banners: HERO_PROMO_BANNERS,
  featuredCategories: DEFAULT_FEATURED_CATEGORIES,
};

const CLIENT_PROMO_RULES: Record<
  string,
  { discountPercent: number; offerBadge: string }
> = {
  '6221000001': { discountPercent: 15, offerBadge: 'خصم 15%' },
  '6221000002': { discountPercent: 20, offerBadge: 'عرض اليوم 🔥' },
  '6221000003': { discountPercent: 12, offerBadge: 'وفّر 12%' },
  '6221000005': { discountPercent: 18, offerBadge: 'خصم 18%' },
  '6221000008': { discountPercent: 15, offerBadge: 'عرض خاص' },
};

export function normalizeStorefrontProduct(raw: any): StorefrontProduct {
  const availableQuantity = Number(
    raw.availableStock ?? raw.availableQuantity ?? 0
  );
  const minStockAlert = Number(raw.minStockAlert ?? 5);
  const inStock = raw.inStock !== false && availableQuantity > 0;
  const retailPrice = Number(raw.retailPrice ?? 0);

  if (raw.isOffer && raw.originalPrice && raw.originalPrice > retailPrice) {
    return {
      ...raw,
      retailPrice,
      minStockAlert,
      availableStock: availableQuantity,
      availableQuantity,
      inStock,
    };
  }

  const rule = CLIENT_PROMO_RULES[raw.barcode];
  if (rule) {
    const originalPrice = Number(
      (retailPrice / (1 - rule.discountPercent / 100)).toFixed(2)
    );
    return {
      ...raw,
      retailPrice,
      originalPrice,
      discountPercent: rule.discountPercent,
      isOffer: true,
      offerBadge: rule.offerBadge,
      minStockAlert,
      availableStock: availableQuantity,
      availableQuantity,
      inStock,
    };
  }

  return {
    ...raw,
    retailPrice,
    originalPrice: null,
    discountPercent: 0,
    isOffer: false,
    offerBadge: null,
    minStockAlert,
    availableStock: availableQuantity,
    availableQuantity,
    inStock,
  };
}

const FALLBACK_ONLINE_PRODUCTS: StorefrontProduct[] = [
  {
    id: 'prod-1',
    barcode: '6221000001',
    name: 'جهينة حليب كامل الدسم 1 لتر',
    category: 'ألبان وأجبان',
    description: 'حليب طبيعي كامل الدسم غني بالكالسيوم والفيتامينات',
    weightUnit: '1 لتر',
    retailPrice: 45.0,
    originalPrice: 52.95,
    discountPercent: 15,
    isOffer: true,
    offerBadge: 'خصم 15%',
    imageUrls: 'https://pub-alamir-media.r2.dev/products/6221000001.webp',
    minStockAlert: 10,
    availableStock: 38,
    availableQuantity: 38,
    inStock: true,
  },
  {
    id: 'prod-2',
    barcode: '6221000002',
    name: 'أرز الضحى مصري فاخر 1 كجم',
    category: 'بقالة جافة',
    description: 'أرز مصري نقي حبة عريضة درجة أولى ممتازة',
    weightUnit: '1 كجم',
    retailPrice: 36.0,
    originalPrice: 45.0,
    discountPercent: 20,
    isOffer: true,
    offerBadge: 'عرض اليوم 🔥',
    imageUrls: 'https://pub-alamir-media.r2.dev/products/6221000002.webp',
    minStockAlert: 15,
    availableStock: 50,
    availableQuantity: 50,
    inStock: true,
  },
  {
    id: 'prod-3',
    barcode: '6221000003',
    name: 'جبنة عبور لاند فيتا 500 جم',
    category: 'ألبان وأجبان',
    description: 'جبنة فيتا غنية المذاق محضرة من أجود أنواع الحليب',
    weightUnit: '500 جم',
    retailPrice: 42.0,
    originalPrice: 47.75,
    discountPercent: 12,
    isOffer: true,
    offerBadge: 'وفّر 12%',
    imageUrls: 'https://pub-alamir-media.r2.dev/products/6221000003.webp',
    minStockAlert: 10,
    availableStock: 4,
    availableQuantity: 4,
    inStock: true,
  },
  {
    id: 'prod-5',
    barcode: '6221000005',
    name: 'مكرونة الملكة خواتم 400 جم',
    category: 'بقالة جافة',
    description: 'مكرونة فاخرة من سميد القمح الصلب، سريعة التحضير',
    weightUnit: '400 جم',
    retailPrice: 14.5,
    originalPrice: 17.7,
    discountPercent: 18,
    isOffer: true,
    offerBadge: 'خصم 18%',
    imageUrls: 'https://pub-alamir-media.r2.dev/products/6221000005.webp',
    minStockAlert: 10,
    availableStock: 65,
    availableQuantity: 65,
    inStock: true,
  },
  {
    id: 'prod-6',
    barcode: '6221000006',
    name: 'شاي العروسة ناعم فاخر 250 جم',
    category: 'مشروبات وعصائر',
    description: 'شاي كيني فاخر سريع الذوبان بنكهة مصرية أصيلة',
    weightUnit: '250 جم',
    retailPrice: 58.0,
    imageUrls: 'https://pub-alamir-media.r2.dev/products/6221000006.webp',
    minStockAlert: 8,
    availableStock: 28,
    availableQuantity: 28,
    inStock: true,
  },
  {
    id: 'prod-7',
    barcode: '6221000007',
    name: 'زيت سلايت عباد الشمس نقي 750 مل',
    category: 'زيوت وسمن',
    description: 'زيت عباد شمس خفيف وصحي خالٍ من الكوليسترول',
    weightUnit: '750 مل',
    retailPrice: 72.0,
    imageUrls: 'https://pub-alamir-media.r2.dev/products/6221000007.webp',
    minStockAlert: 6,
    availableStock: 19,
    availableQuantity: 19,
    inStock: true,
  },
  {
    id: 'prod-8',
    barcode: '6221000008',
    name: 'عصير جهينة بيور برتقال 1 لتر',
    category: 'مشروبات وعصائر',
    description: 'عصير برتقال طبيعي 100% بدون سكر مضاف أو مواد حافظة',
    weightUnit: '1 لتر',
    retailPrice: 40.0,
    originalPrice: 47.0,
    discountPercent: 15,
    isOffer: true,
    offerBadge: 'عرض خاص',
    imageUrls: 'https://pub-alamir-media.r2.dev/products/6221000008.webp',
    minStockAlert: 6,
    availableStock: 22,
    availableQuantity: 22,
    inStock: true,
  },
  {
    id: 'prod-10',
    barcode: '6221000010',
    name: 'سائل تنظيف الأطباق فيري بالليمون 1 لتر',
    category: 'منظفات وعناية',
    description: 'قوة مضاعفة لإزالة الدهون الصعبة برائحة الليمون المنعشة',
    weightUnit: '1 لتر',
    retailPrice: 64.0,
    imageUrls: 'https://pub-alamir-media.r2.dev/products/6221000010.webp',
    minStockAlert: 5,
    availableStock: 12,
    availableQuantity: 12,
    inStock: true,
  },
];

const FALLBACK_CUSTOMERS: Record<string, PublicCustomerRecord> = {
  '01000000001': {
    id: 'cust-1',
    customerCode: 'C-1001',
    numericCustomerCode: 1001,
    formattedCode: 'C-1001',
    name: 'محمد علي (عميل مميز)',
    displayName: 'محمد علي (عميل مميز)',
    phone: '01000000001',
    pointsBalance: 120,
    totalPointsBalance: 120,
    walletBalance: 15.5,
  },
  '01000000002': {
    id: 'cust-2',
    customerCode: 'C-1002',
    numericCustomerCode: 1002,
    formattedCode: 'C-1002',
    name: 'سارة محمود',
    displayName: 'سارة محمود',
    phone: '01000000002',
    pointsBalance: 60,
    totalPointsBalance: 60,
    walletBalance: 7.0,
  },
  '01000000003': {
    id: 'cust-3',
    customerCode: 'C-1003',
    numericCustomerCode: 1003,
    formattedCode: 'C-1003',
    name: null,
    displayName: 'عميل #1003',
    phone: '01000000003',
    pointsBalance: 80,
    totalPointsBalance: 80,
    walletBalance: 12.0,
  },
};

export function resolveFallbackProductImage(product: StorefrontProduct): string {
  const name = product.name || '';
  const cat = product.category || '';
  if (name.includes('حليب') || name.includes('لبن')) {
    return 'https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=600&q=80';
  }
  if (name.includes('جبن') || cat.includes('أجبان')) {
    return 'https://images.unsplash.com/photo-1486297678162-eb2a19b0a32d?auto=format&fit=crop&w=600&q=80';
  }
  if (name.includes('أرز') || name.includes('رز')) {
    return 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=600&q=80';
  }
  if (cat.includes('زيوت') || cat.includes('سمن') || name.includes('زيت')) {
    return 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=600&q=80';
  }
  if (cat.includes('مشروبات') || cat.includes('عصائر')) {
    return 'https://images.unsplash.com/photo-1613478223719-2ab802602423?auto=format&fit=crop&w=600&q=80';
  }
  if (cat.includes('منظفات') || name.includes('فيري')) {
    return 'https://images.unsplash.com/photo-1585421514738-01798e348b17?auto=format&fit=crop&w=600&q=80';
  }
  return 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=80';
}

export function resolveProductImageCandidates(
  product: StorefrontProduct
): string[] {
  const candidates: string[] = [];

  if (Array.isArray(product.imageCandidates)) {
    for (const url of product.imageCandidates) {
      if (url && !url.includes('pub-alamir-media.r2.dev') && !candidates.includes(url)) {
        candidates.push(url);
      }
    }
  }

  if (product.imageUrls && product.imageUrls.trim().length > 0) {
    try {
      const raw = product.imageUrls.trim();
      const parsedList = raw.startsWith('[')
        ? JSON.parse(raw)
        : raw.split(',').map((s) => s.trim());
      if (Array.isArray(parsedList)) {
        for (const u of parsedList) {
          if (
            typeof u === 'string' &&
            u.length > 0 &&
            !u.includes('pub-alamir-media.r2.dev') &&
            !candidates.includes(u)
          ) {
            candidates.push(u);
          }
        }
      }
    } catch {
      // Ignore malformed imageUrls
    }
  }

  // Client-side R2 barcode convention fallback if NEXT_PUBLIC_R2_PUBLIC_BASE_URL is configured
  if (
    candidates.length === 0 &&
    R2_PUBLIC_BASE_URL &&
    !R2_PUBLIC_BASE_URL.includes('pub-alamir-media.r2.dev') &&
    product.barcode
  ) {
    const safeBarcode = product.barcode.replace(/[^a-zA-Z0-9_-]/g, '');
    if (safeBarcode) {
      candidates.push(
        `${R2_PUBLIC_BASE_URL}/products/${safeBarcode}.webp`,
        `${R2_PUBLIC_BASE_URL}/products/${safeBarcode}.jpg`,
        `${R2_PUBLIC_BASE_URL}/products/${safeBarcode}.png`
      );
    }
  }

  const fallback = resolveFallbackProductImage(product);
  if (!candidates.includes(fallback)) {
    candidates.push(fallback);
  }
  return candidates;
}

export function resolveProductImage(product: StorefrontProduct): string {
  return resolveProductImageCandidates(product)[0];
}

/**
 * 1. GET /api/public/storefront/config
 * Returns active promotional banners (R2), featured categories, delivery fee, and store open/closed status.
 */
export async function fetchStorefrontConfig(): Promise<StorefrontConfigData> {
  try {
    const res = await fetch(`${API_BASE_URL}/public/storefront/config`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (res.ok) {
      const json = await res.json();
      if (json?.success && json?.data) {
        return json.data as StorefrontConfigData;
      }
    }
  } catch {
    // Fallback to default config
  }
  return DEFAULT_STOREFRONT_CONFIG;
}

/**
 * 2. GET /api/public/products
 * Returns products where `isAvailableOnline = true` and calculated stock > 0.
 */
export async function fetchPublicProducts(): Promise<{
  products: StorefrontProduct[];
  categories: string[];
  source: 'live' | 'fallback';
}> {
  try {
    const res = await fetch(`${API_BASE_URL}/public/products`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });

    if (res.ok) {
      const json = await res.json();
      const rawList: StorefrontProduct[] = Array.isArray(json.data)
        ? json.data
        : [];
      const normalized = rawList.map(normalizeStorefrontProduct);
      const categories = Array.isArray(json.categories)
        ? json.categories
        : [
            'الكل',
            ...Array.from(
              new Set(normalized.map((p) => p.category || 'عام').filter(Boolean))
            ),
          ];
      return { products: normalized, categories, source: 'live' };
    }
  } catch {
    // Offline fallback
  }

  const normalizedFallback = FALLBACK_ONLINE_PRODUCTS.map(
    normalizeStorefrontProduct
  );
  const categories = [
    'الكل',
    ...Array.from(new Set(normalizedFallback.map((p) => p.category))),
  ];
  return {
    products: normalizedFallback,
    categories,
    source: 'fallback',
  };
}

/**
 * 3. GET /api/customers/lookup?phone=01xxxxxxxxx
 * Returns customer profile: customerCode (e.g., C-1001), name (nullable), walletBalance, and totalPointsBalance.
 */
export async function lookupPublicCustomer(
  phone: string
): Promise<CustomerLookupResponse> {
  const cleanPhone = phone.trim();
  const endpoints = [
    `${API_BASE_URL}/customers/lookup?phone=${encodeURIComponent(cleanPhone)}`,
    `${API_BASE_URL}/public/customers/lookup?phone=${encodeURIComponent(cleanPhone)}`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });

      if (res.ok) {
        const json = await res.json();
        const data = json.data
          ? {
              ...json.data,
              pointsBalance: Number(
                json.data.totalPointsBalance ?? json.data.pointsBalance ?? 0
              ),
              totalPointsBalance: Number(
                json.data.totalPointsBalance ?? json.data.pointsBalance ?? 0
              ),
              formattedCode:
                typeof json.data.customerCode === 'string' &&
                json.data.customerCode.startsWith('C-')
                  ? json.data.customerCode
                  : json.data.formattedCode || `C-${json.data.customerCode}`,
            }
          : null;
        return {
          success: true,
          found: Boolean(json.found && data),
          loyaltySettings: json.loyaltySettings || DEFAULT_LOYALTY_SETTINGS,
          data,
          source: 'live',
        };
      }
    } catch {
      // Try next endpoint or fallback
    }
  }

  const fallbackMatch = FALLBACK_CUSTOMERS[cleanPhone] || null;
  return {
    success: true,
    found: Boolean(fallbackMatch),
    loyaltySettings: DEFAULT_LOYALTY_SETTINGS,
    data: fallbackMatch,
    source: 'fallback',
  };
}

export async function fetchCustomerOrdersByPhone(
  phone: string
): Promise<ConfirmedOrderSummary[]> {
  const cleanPhone = phone.trim();
  if (!cleanPhone) return [];
  try {
    const res = await fetch(
      `${API_BASE_URL}/public/orders?phone=${encodeURIComponent(cleanPhone)}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      }
    );
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data)) {
        return json.data;
      }
    }
  } catch {
    // Ignore network error
  }
  return [];
}

export async function fetchOrderByNumber(
  orderNumber: string
): Promise<ConfirmedOrderSummary | null> {
  const clean = orderNumber.trim();
  if (!clean) return null;
  try {
    const res = await fetch(
      `${API_BASE_URL}/public/orders/${encodeURIComponent(clean)}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      }
    );
    if (res.ok) {
      const json = await res.json();
      return json.data || null;
    }
  } catch {
    // Ignore network error
  }
  return null;
}

export function calculateLoyaltyPreview(params: {
  subtotal: number;
  customer: PublicCustomerRecord | null;
  settings: LoyaltySettings;
  redeemPoints: boolean;
  useWallet: boolean;
}) {
  const { subtotal, customer, settings, redeemPoints, useWallet } = params;
  const cleanSubtotal = Math.max(0, Number(subtotal.toFixed(2)));

  let pointsRedeemed = 0;
  let discountFromPoints = 0;

  const customerPoints = Number(
    customer?.totalPointsBalance ?? customer?.pointsBalance ?? 0
  );

  if (
    customer &&
    redeemPoints &&
    settings.isEnabled &&
    customerPoints >= settings.minPointsToRedeem &&
    settings.redemptionPointsBlock > 0 &&
    settings.redemptionDiscountAmount > 0
  ) {
    const valuePerPoint =
      settings.redemptionDiscountAmount / settings.redemptionPointsBlock;
    const maxDiscountByCap = Number(
      ((cleanSubtotal * settings.maxDiscountCapPercent) / 100).toFixed(2)
    );
    const maxPointsByCap = Math.floor(maxDiscountByCap / valuePerPoint);

    const candidatePoints = Math.min(customerPoints, maxPointsByCap);
    if (candidatePoints >= settings.minPointsToRedeem) {
      pointsRedeemed = candidatePoints;
      discountFromPoints = Number((pointsRedeemed * valuePerPoint).toFixed(2));
    }
  }

  const afterPointsTotal = Number(
    Math.max(0, cleanSubtotal - discountFromPoints).toFixed(2)
  );

  const walletAmountUsed =
    customer && useWallet && customer.walletBalance > 0
      ? Number(Math.min(customer.walletBalance, afterPointsTotal).toFixed(2))
      : 0;

  const netCashPayable = Number(
    Math.max(0, afterPointsTotal - walletAmountUsed).toFixed(2)
  );

  const pointsEarned =
    settings.isEnabled && settings.spendAmountPerPoint > 0
      ? Math.floor(afterPointsTotal / settings.spendAmountPerPoint)
      : 0;

  return {
    subtotal: cleanSubtotal,
    pointsRedeemed,
    discountFromPoints,
    afterPointsTotal,
    walletAmountUsed,
    netCashPayable,
    pointsEarned,
  };
}

/**
 * 4. POST /api/public/orders
 * Body: `{ customerPhone, customerName (optional), deliveryAddress, deliveryNotes, items: [{ productId, quantity }], paymentMethod: "CASH" | "WALLET", walletAmountUsed }`
 */
export async function submitPublicOrder(
  payload: CreatePublicOrderPayload,
  fallbackContext?: {
    cartProducts: Map<string, StorefrontProduct>;
    customer: PublicCustomerRecord | null;
    settings: LoyaltySettings;
  }
): Promise<{ data: ConfirmedOrderSummary; source: 'live' | 'fallback' }> {
  try {
    const res = await fetch(`${API_BASE_URL}/public/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const json = await res.json().catch(() => null);

    if (res.ok && json?.success && json?.data) {
      return {
        data: json.data as ConfirmedOrderSummary,
        source: 'live',
      };
    }

    if (res.status >= 400 && res.status < 500 && json?.message) {
      throw new Error(json.message);
    }
  } catch (err: unknown) {
    if (
      err instanceof Error &&
      !err.message.includes('Failed to fetch') &&
      !err.message.includes('NetworkError') &&
      !err.message.includes('Load failed')
    ) {
      throw err;
    }
  }

  const cartProducts =
    fallbackContext?.cartProducts ?? new Map<string, StorefrontProduct>();
  const items = payload.items.map((item, idx) => {
    const prod =
      cartProducts.get(item.productId) ||
      FALLBACK_ONLINE_PRODUCTS.find((p) => p.id === item.productId);
    const unitPrice = prod ? prod.retailPrice : 0;
    return {
      id: `item-${idx + 1}`,
      productId: item.productId,
      productName: prod?.name || 'منتج وفرة ماركت',
      barcode: prod?.barcode,
      quantity: item.quantity,
      unitPrice,
      lineTotal: Number((unitPrice * item.quantity).toFixed(2)),
    };
  });

  const subtotal = Number(
    items.reduce((sum, i) => sum + i.lineTotal, 0).toFixed(2)
  );
  const preview = calculateLoyaltyPreview({
    subtotal,
    customer: fallbackContext?.customer ?? null,
    settings: fallbackContext?.settings ?? DEFAULT_LOYALTY_SETTINGS,
    redeemPoints: Boolean(payload.redeemPoints),
    useWallet:
      Boolean(payload.useWallet) || payload.paymentMethod === 'WALLET',
  });

  const seq = 1080 + Math.floor(Math.random() * 90);
  const isPickup = payload.fulfillmentType === 'PICKUP';
  return {
    source: 'fallback',
    data: {
      id: `ord-local-${Date.now()}`,
      orderNumber: `#ORD-${seq}`,
      fulfillmentType: isPickup ? 'PICKUP' : 'DELIVERY',
      customerId: fallbackContext?.customer?.id ?? null,
      customerCode: fallbackContext?.customer?.numericCustomerCode ?? 1001,
      customerFormattedCode:
        fallbackContext?.customer?.formattedCode ?? null,
      customerName:
        payload.customerName?.trim() ||
        fallbackContext?.customer?.displayName ||
        'عميل أونلاين',
      customerPhone: payload.customerPhone.trim(),
      deliveryAddress: isPickup
        ? payload.deliveryAddress?.trim() || 'استلام من الفرع — وفرة ماركت'
        : (payload.deliveryAddress || '').trim(),
      deliveryNotes: payload.deliveryNotes?.trim() || null,
      estimatedDelivery: isPickup ? '15 - 20 دقيقة' : '30 - 45 دقيقة',
      subtotal,
      discountFromPoints: preview.discountFromPoints,
      walletAmountUsed: preview.walletAmountUsed,
      deliveryFee: 0,
      totalAmount: preview.afterPointsTotal,
      paidAmount: preview.netCashPayable,
      cashDueOnDelivery: preview.netCashPayable,
      pointsEarned: preview.pointsEarned,
      pointsRedeemed: preview.pointsRedeemed,
      customerPointsBalance: fallbackContext?.customer
        ? fallbackContext.customer.pointsBalance -
          preview.pointsRedeemed +
          preview.pointsEarned
        : preview.pointsEarned,
      customerWalletBalance: fallbackContext?.customer
        ? Number(
            (
              fallbackContext.customer.walletBalance - preview.walletAmountUsed
            ).toFixed(2)
          )
        : 0,
      currency: 'ج.م',
      paymentMethod: payload.paymentMethod || 'CASH',
      createdAt: new Date().toISOString(),
      items,
    },
  };
}
