import { NextResponse } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { getEffectiveR2PublicBaseUrl } from '@/lib/server/r2';
import {
  buildAutoCategoriesFromDb,
  DEFAULT_DELIVERY_ZONES,
  DEFAULT_PAYMENT_METHODS,
  getDefaultBanners,
  safeJsonParse,
} from '@/lib/server/cmsDefaults';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const now = new Date();
    const [setting, onlineProducts, rawBundles] = await Promise.all([
      prisma.storefrontSetting
        .findUnique({ where: { id: 'default' } })
        .catch(() => null),
      prisma.product
        .findMany({
          where: { isAvailableOnline: true },
          select: {
            category: true,
            batches: { where: { quantity: { gt: 0 } }, select: { quantity: true } },
          },
        })
        .catch(() => []),
      prisma.bundleOffer
        .findMany({
          where: {
            isActive: true,
            startsAt: { lte: now },
            endsAt: { gt: now },
          },
          include: {
            items: {
              include: {
                product: {
                  select: {
                    id: true,
                    name: true,
                    barcode: true,
                    retailPrice: true,
                  },
                },
              },
            },
          },
          orderBy: { updatedAt: 'desc' },
        })
        .catch(() => []),
    ]);

    const r2Base = getEffectiveR2PublicBaseUrl(setting?.r2PublicBaseUrl);
    const isOpen = setting ? Boolean(setting.isOpen) : true;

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

    // Build categories automatically from live in-stock online products in DB
    const catCountMap = new Map<string, number>();
    for (const p of onlineProducts) {
      const stock = p.batches.reduce((s, b) => s + Number(b.quantity), 0);
      if (stock <= 0) continue;
      const cat = (p.category || 'عام').trim() || 'عام';
      catCountMap.set(cat, (catCountMap.get(cat) || 0) + 1);
    }
    const dbCategoryCounts = Array.from(catCountMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ar'));

    const savedCatOverrides = safeJsonParse(setting?.categoriesJson, null);
    const visibleCategories = buildAutoCategoriesFromDb(
      dbCategoryCounts,
      savedCatOverrides
    ).filter((c) => c.isVisible !== false);

    const paymentMethods = safeJsonParse(
      setting?.paymentMethodsJson,
      DEFAULT_PAYMENT_METHODS
    );

    const activeBundles = rawBundles
      .map((b) => {
        const items = b.items.map((it) => ({
          id: it.id,
          productId: it.productId,
          quantity: Number(it.quantity),
          productName: it.product?.name || '',
          barcode: it.product?.barcode || '',
          retailPrice: Number(it.product?.retailPrice || 0),
        }));
        const regularTotal = Number(
          items.reduce((s, it) => s + it.retailPrice * it.quantity, 0).toFixed(2)
        );
        const bundlePrice = Number(b.bundlePrice);
        return {
          id: b.id,
          title: b.title,
          description: b.description ?? null,
          bundlePrice,
          regularTotal,
          savingsAmount: Math.max(0, Number((regularTotal - bundlePrice).toFixed(2))),
          startsAt: b.startsAt.toISOString(),
          endsAt: b.endsAt.toISOString(),
          isActive: Boolean(b.isActive),
          items,
        };
      })
      .filter((b) => b.items.length > 0 && b.bundlePrice > 0);

    return NextResponse.json({
      success: true,
      data: {
        storeName: setting?.storeName || 'وفرة ماركت - Wafra Market',
        tagline: setting?.tagline || 'تسوق احتياجات بيتك بأفضل سعر وتوصيل سريع',
        isOpen,
        storeStatus: isOpen ? 'OPEN' : 'CLOSED',
        openingHours:
          setting?.openingHours || 'يومياً من 8:00 صباحاً حتى 2:00 منتصف الليل',
        deliveryFee: setting ? Number(setting.deliveryFee) : 0,
        freeDeliveryThreshold: setting ? Number(setting.freeDeliveryThreshold) : 0,
        minOrderAmount: setting ? Number(setting.minOrderAmount) : 0,
        currency: 'ج.م',
        deliveryEta: setting?.deliveryEta || '30 - 45 دقيقة',
        pickupEnabled: setting ? Boolean(setting.pickupEnabled) : true,
        pickupEta: setting?.pickupEta || '15 - 20 دقيقة',
        storePickupAddress:
          setting?.storePickupAddress || 'الفرع الرئيسي — وفرة ماركت',
        announcementEnabled: setting ? Boolean(setting.announcementEnabled) : false,
        announcementText: setting?.announcementText || '',
        whatsappNumber: setting?.whatsappNumber || '',
        supportPhone: setting?.supportPhone || '',
        logoUrl: setting?.logoUrl || '',
        theme: {
          primary: setting?.themePrimary || '#F97316',
          secondary: setting?.themeSecondary || '#FB923C',
          accent: setting?.themeAccent || '#FBBF24',
        },
        r2PublicBaseUrl: r2Base || null,
        banners: activeBanners,
        deliveryZones: activeZones,
        featuredCategories: visibleCategories,
        paymentMethods,
        footerText: setting?.footerText || 'جميع الحقوق محفوظة © وفرة ماركت',
        bundles: activeBundles,
      },
    });
  } catch (err) {
    console.error(
      '[/api/public/storefront/config] Database query error:',
      err instanceof Error ? err.message : err
    );
    return NextResponse.json(
      { success: false, message: 'تعذر جلب إعدادات المتجر الإلكتروني' },
      { status: 500 }
    );
  }
}
