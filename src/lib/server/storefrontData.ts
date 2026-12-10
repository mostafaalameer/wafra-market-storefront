import { prisma } from '@/lib/server/prisma';
import {
  getEffectiveR2PublicBaseUrl,
  getR2ProductImageIndex,
  resolveR2ProductImageUrls,
} from '@/lib/server/r2';
import {
  buildAutoCategoriesFromDb,
  DEFAULT_DELIVERY_ZONES,
  DEFAULT_PAYMENT_METHODS,
  getDefaultBanners,
  resolveDbOfferPrice,
  safeJsonParse,
} from '@/lib/server/cmsDefaults';
import { DEFAULT_STOREFRONT_CONFIG, normalizeStorefrontProduct } from '@/lib/api';
import { StorefrontConfigData, StorefrontProduct } from '@/types/storefront';

export interface InitialStorefrontData {
  config: StorefrontConfigData;
  products: StorefrontProduct[];
  categories: string[];
  source: 'live' | 'fallback';
}

export async function getInitialStorefrontData(): Promise<InitialStorefrontData> {
  try {
    const now = new Date();
    const [setting, onlineProducts, activeOffers] = await Promise.all([
      prisma.storefrontSetting
        .findUnique({ where: { id: 'default' } })
        .catch(() => null),
      prisma.product.findMany({
        where: { isAvailableOnline: true },
        include: {
          batches: {
            where: { quantity: { gt: 0 } },
            select: { quantity: true },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.storefrontOffer
        .findMany({
          where: {
            isActive: true,
            startsAt: { lte: now },
            endsAt: { gt: now },
          },
        })
        .catch(() => []),
    ]);

    const r2Override = setting?.r2PublicBaseUrl || null;
    const r2Base = getEffectiveR2PublicBaseUrl(r2Override);
    const r2Index = await getR2ProductImageIndex(r2Override).catch(() => new Map());

    const mappedRaw = onlineProducts
      .map((p) => {
        const availableStock = Number(
          p.batches.reduce((sum, b) => sum + Number(b.quantity), 0).toFixed(3)
        );
        const media = resolveR2ProductImageUrls({
          barcode: p.barcode,
          dbImageUrls: p.imageUrls,
          r2Index,
          dbOverride: r2Override,
        });
        const offerPricing = resolveDbOfferPrice(
          Number(p.retailPrice),
          activeOffers,
          p.id,
          now
        );

        return {
          id: p.id,
          barcode: p.barcode,
          name: p.name,
          brand: p.brand ?? 'عام',
          category: p.category ?? 'عام',
          description: p.description,
          weightUnit: p.weightUnit ?? 'قطعة',
          minWeightOrderAmount: Number(p.minWeightOrderAmount ?? 0),
          retailPrice: offerPricing.effectivePrice,
          originalPrice: offerPricing.originalPrice,
          discountPercent: offerPricing.discountPercent,
          isOffer: offerPricing.isOffer,
          offerBadge: offerPricing.offerBadge,
          imageUrls: media.primaryUrl,
          imageCandidates: media.candidates,
          imageSource: media.source,
          minStockAlert: p.minStockAlert ?? 5,
          availableStock,
          availableQuantity: availableStock,
          inStock: availableStock > 0,
        };
      })
      .filter((item) => item.inStock && item.availableStock > 0);

    mappedRaw.sort((a, b) => a.name.localeCompare(b.name, 'ar'));

    const products: StorefrontProduct[] = mappedRaw.map(normalizeStorefrontProduct);

    const catCountMap = new Map<string, number>();
    for (const p of products) {
      const cat = (p.category || 'عام').trim() || 'عام';
      catCountMap.set(cat, (catCountMap.get(cat) || 0) + 1);
    }

    const dbCategoryCounts = Array.from(catCountMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ar'));

    const categories = ['الكل', ...dbCategoryCounts.map((c) => c.name)];

    const allBanners = safeJsonParse(
      setting?.bannersJson,
      getDefaultBanners(r2Base)
    );
    const activeBanners = Array.isArray(allBanners)
      ? allBanners.filter((b: any) => b?.isActive !== false)
      : getDefaultBanners(r2Base);

    const allZones = safeJsonParse(
      setting?.deliveryZonesJson,
      DEFAULT_DELIVERY_ZONES
    );
    const activeZones = Array.isArray(allZones)
      ? allZones.filter((z: any) => z?.isActive !== false)
      : DEFAULT_DELIVERY_ZONES;

    const savedCatOverrides = safeJsonParse(setting?.categoriesJson, null);
    const visibleCategories = buildAutoCategoriesFromDb(
      dbCategoryCounts,
      savedCatOverrides
    ).filter((c) => c.isVisible !== false);

    const paymentMethods = safeJsonParse(
      setting?.paymentMethodsJson,
      DEFAULT_PAYMENT_METHODS
    );

    const isOpen = setting ? Boolean(setting.isOpen) : true;
    const config: StorefrontConfigData = {
      ...DEFAULT_STOREFRONT_CONFIG,
      storeName: setting?.storeName || 'وفرة ماركت - Wafra Market',
      tagline:
        setting?.tagline || 'تسوق احتياجات بيتك بأفضل سعر وتوصيل سريع',
      isOpen,
      storeStatus: isOpen ? 'OPEN' : 'CLOSED',
      openingHours:
        setting?.openingHours || 'يومياً من 8:00 صباحاً حتى 2:00 منتصف الليل',
      deliveryFee: setting ? Number(setting.deliveryFee) : 0,
      freeDeliveryThreshold: setting
        ? Number(setting.freeDeliveryThreshold)
        : 0,
      minOrderAmount: setting ? Number(setting.minOrderAmount) : 0,
      currency: 'ج.م',
      deliveryEta: setting?.deliveryEta || '30 - 45 دقيقة',
      pickupEnabled: setting ? Boolean(setting.pickupEnabled) : true,
      pickupEta: setting?.pickupEta || '15 - 20 دقيقة',
      storePickupAddress:
        setting?.storePickupAddress || 'الفرع الرئيسي — وفرة ماركت',
      announcementEnabled: setting
        ? Boolean(setting.announcementEnabled)
        : false,
      announcementText: setting?.announcementText || '',
      whatsappNumber: setting?.whatsappNumber || '',
      supportPhone: setting?.supportPhone || '',
      logoUrl: setting?.logoUrl || '',
      theme: {
        primary: setting?.themePrimary || '#C2410C',
        secondary: setting?.themeSecondary || '#B45309',
        accent: setting?.themeAccent || '#9A3412',
      },
      r2PublicBaseUrl: r2Base || undefined,
      banners: activeBanners,
      deliveryZones: activeZones,
      featuredCategories: visibleCategories,
      paymentMethods,
      footerText: setting?.footerText || 'جميع الحقوق محفوظة © وفرة ماركت',
    };

    return {
      config,
      products,
      categories,
      source: 'live',
    };
  } catch (err) {
    console.error(
      '[storefrontData] Failed to load live storefront data from DB:',
      err instanceof Error ? err.message : err
    );
    return {
      config: DEFAULT_STOREFRONT_CONFIG,
      products: [],
      categories: ['الكل'],
      source: 'fallback',
    };
  }
}
