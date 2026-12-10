import {
  ConfirmedOrderSummary,
  CreatePublicOrderPayload,
  CustomerLookupResponse,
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

export function isDirectOptimizedImageUrl(url?: string | null): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  if (clean.startsWith('data:')) return true;
  const isR2Host =
    clean.includes('.r2.dev/') ||
    Boolean(R2_PUBLIC_BASE_URL && clean.startsWith(R2_PUBLIC_BASE_URL));
  return isR2Host && /\.(webp|avif)(\?|$)/i.test(clean);
}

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
  r2PublicBaseUrl: R2_PUBLIC_BASE_URL || undefined,
  banners: [],
  featuredCategories: [],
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

  return {
    products: [],
    categories: ['الكل'],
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

  return {
    success: false,
    found: false,
    loyaltySettings: DEFAULT_LOYALTY_SETTINGS,
    data: null,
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
  _fallbackContext?: {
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

    if (json?.message) {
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

  throw new Error('تعذر الاتصال بالخادم حالياً، يرجى المحاولة مرة أخرى بعد قليل.');
}
