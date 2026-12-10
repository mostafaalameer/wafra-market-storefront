import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { getAdminSessionFromCookies } from '@/lib/server/adminAuth';
import {
  buildAutoCategoriesFromDb,
  DEFAULT_DELIVERY_ZONES,
  DEFAULT_PAYMENT_METHODS,
  getDefaultBanners,
  safeJsonParse,
} from '@/lib/server/cmsDefaults';
import {
  getEffectiveR2PublicBaseUrl,
  invalidateR2IndexCache,
} from '@/lib/server/r2';

export const dynamic = 'force-dynamic';

function serializeSettings(
  row: any,
  dbCategoryCounts: Array<{ name: string; count: number }> = []
) {
  const r2Base = getEffectiveR2PublicBaseUrl(row?.r2PublicBaseUrl);
  const savedCats = safeJsonParse(row?.categoriesJson, null);
  const syncedCategories = buildAutoCategoriesFromDb(dbCategoryCounts, savedCats);
  return {
    id: 'default',
    storeName: row?.storeName || 'وفرة ماركت - Wafra Market',
    tagline: row?.tagline || 'تسوق احتياجات بيتك بأفضل سعر وتوصيل سريع',
    isOpen: row ? Boolean(row.isOpen) : true,
    openingHours: row?.openingHours || 'يومياً من 8:00 صباحاً حتى 2:00 منتصف الليل',
    deliveryFee: row ? Number(row.deliveryFee) : 0,
    freeDeliveryThreshold: row ? Number(row.freeDeliveryThreshold) : 0,
    minOrderAmount: row ? Number(row.minOrderAmount) : 0,
    deliveryEta: row?.deliveryEta || '30 - 45 دقيقة',
    pickupEnabled: row ? Boolean(row.pickupEnabled) : true,
    pickupEta: row?.pickupEta || '15 - 20 دقيقة',
    storePickupAddress: row?.storePickupAddress || '',
    announcementEnabled: row ? Boolean(row.announcementEnabled) : false,
    announcementText: row?.announcementText || '',
    whatsappNumber: row?.whatsappNumber || '',
    supportPhone: row?.supportPhone || '',
    logoUrl: row?.logoUrl || '',
    themePrimary: row?.themePrimary || '#F97316',
    themeSecondary: row?.themeSecondary || '#FB923C',
    themeAccent: row?.themeAccent || '#FBBF24',
    r2PublicBaseUrl: r2Base || '',
    banners: safeJsonParse(row?.bannersJson, getDefaultBanners(r2Base)),
    deliveryZones: safeJsonParse(row?.deliveryZonesJson, DEFAULT_DELIVERY_ZONES),
    featuredCategories: syncedCategories,
    paymentMethods: safeJsonParse(row?.paymentMethodsJson, DEFAULT_PAYMENT_METHODS),
    footerText: row?.footerText || 'جميع الحقوق محفوظة © وفرة ماركت',
    updatedAt: row?.updatedAt || new Date().toISOString(),
  };
}

async function fetchDbCategoryCounts(): Promise<Array<{ name: string; count: number }>> {
  const grouped = await prisma.product
    .groupBy({
      by: ['category'],
      _count: { _all: true },
      orderBy: { _count: { category: 'desc' } },
    })
    .catch(() => []);
  return grouped
    .map((g) => ({
      name: (g.category || 'عام').trim() || 'عام',
      count: Number(g._count._all || 0),
    }))
    .filter((g) => g.count > 0);
}

export async function GET() {
  if (!getAdminSessionFromCookies()) {
    return NextResponse.json({ success: false, message: 'غير مصرح' }, { status: 401 });
  }
  try {
    const [row, dbCatCounts] = await Promise.all([
      prisma.storefrontSetting.findUnique({ where: { id: 'default' } }),
      fetchDbCategoryCounts(),
    ]);
    return NextResponse.json({
      success: true,
      data: serializeSettings(row, dbCatCounts),
    });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر جلب إعدادات المتجر' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  if (!getAdminSessionFromCookies()) {
    return NextResponse.json({ success: false, message: 'غير مصرح' }, { status: 401 });
  }
  try {
    const body = await req.json();
    const cleanR2 =
      body.r2PublicBaseUrl !== undefined
        ? String(body.r2PublicBaseUrl || '').trim().replace(/\/+$/, '') || null
        : undefined;

    const payload: Record<string, any> = {};
    if (body.storeName !== undefined) payload.storeName = String(body.storeName).trim() || 'وفرة ماركت - Wafra Market';
    if (body.tagline !== undefined) payload.tagline = String(body.tagline || '').trim() || null;
    if (body.isOpen !== undefined) payload.isOpen = Boolean(body.isOpen);
    if (body.openingHours !== undefined) payload.openingHours = String(body.openingHours || '').trim();
    if (body.deliveryFee !== undefined) payload.deliveryFee = new Prisma.Decimal(Math.max(0, Number(body.deliveryFee) || 0).toFixed(2));
    if (body.freeDeliveryThreshold !== undefined) payload.freeDeliveryThreshold = new Prisma.Decimal(Math.max(0, Number(body.freeDeliveryThreshold) || 0).toFixed(2));
    if (body.minOrderAmount !== undefined) payload.minOrderAmount = new Prisma.Decimal(Math.max(0, Number(body.minOrderAmount) || 0).toFixed(2));
    if (body.deliveryEta !== undefined) payload.deliveryEta = String(body.deliveryEta || '').trim();
    if (body.pickupEnabled !== undefined) payload.pickupEnabled = Boolean(body.pickupEnabled);
    if (body.pickupEta !== undefined) payload.pickupEta = String(body.pickupEta || '').trim() || '15 - 20 دقيقة';
    if (body.storePickupAddress !== undefined) payload.storePickupAddress = String(body.storePickupAddress || '').trim() || null;
    if (body.announcementEnabled !== undefined) payload.announcementEnabled = Boolean(body.announcementEnabled);
    if (body.announcementText !== undefined) payload.announcementText = String(body.announcementText || '').trim() || null;
    if (body.whatsappNumber !== undefined) payload.whatsappNumber = String(body.whatsappNumber || '').trim() || null;
    if (body.supportPhone !== undefined) payload.supportPhone = String(body.supportPhone || '').trim() || null;
    if (body.logoUrl !== undefined) payload.logoUrl = String(body.logoUrl || '').trim() || null;
    if (body.themePrimary !== undefined) payload.themePrimary = String(body.themePrimary || '#F97316').trim();
    if (body.themeSecondary !== undefined) payload.themeSecondary = String(body.themeSecondary || '#FB923C').trim();
    if (body.themeAccent !== undefined) payload.themeAccent = String(body.themeAccent || '#FBBF24').trim();
    if (cleanR2 !== undefined) payload.r2PublicBaseUrl = cleanR2;
    if (Array.isArray(body.banners)) payload.bannersJson = JSON.stringify(body.banners);
    if (Array.isArray(body.deliveryZones)) payload.deliveryZonesJson = JSON.stringify(body.deliveryZones);
    if (Array.isArray(body.featuredCategories)) payload.categoriesJson = JSON.stringify(body.featuredCategories);
    if (body.paymentMethods && typeof body.paymentMethods === 'object') {
      payload.paymentMethodsJson = JSON.stringify(body.paymentMethods);
    }
    if (body.footerText !== undefined) payload.footerText = String(body.footerText || '').trim() || null;

    const saved = await prisma.storefrontSetting.upsert({
      where: { id: 'default' },
      create: { id: 'default', ...payload },
      update: payload,
    });

    if (cleanR2 !== undefined) invalidateR2IndexCache();

    const dbCatCounts = await fetchDbCategoryCounts();
    return NextResponse.json({
      success: true,
      message: 'تم حفظ إعدادات ومحتوى المتجر الإلكتروني بنجاح',
      data: serializeSettings(saved, dbCatCounts),
    });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر حفظ إعدادات المتجر' },
      { status: 500 }
    );
  }
}
