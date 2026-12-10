import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { getR2ProductImageIndex, resolveR2ProductImageUrls } from '@/lib/server/r2';
import { resolveDbOfferPrice } from '@/lib/server/cmsDefaults';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const includeOutOfStock = searchParams.get('includeOutOfStock') === 'true';
    const rawCategory = (searchParams.get('category') || '').trim();
    const rawSearch = (
      searchParams.get('q') ||
      searchParams.get('search') ||
      ''
    ).trim();

    const now = new Date();
    const [products, setting, activeOffers] = await Promise.all([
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
      prisma.storefrontSetting
        .findUnique({
          where: { id: 'default' },
          select: { r2PublicBaseUrl: true },
        })
        .catch(() => null),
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
    const r2Index = await getR2ProductImageIndex(r2Override).catch(() => new Map());

    const mapped = products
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
      .filter((item) => includeOutOfStock || (item.inStock && item.availableStock > 0));

    mapped.sort((a, b) => {
      if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
      return a.name.localeCompare(b.name, 'ar');
    });

    const categorySet = new Set<string>();
    for (const p of mapped) {
      if (p.category && p.category.trim().length > 0) {
        categorySet.add(p.category.trim());
      }
    }
    const categories = ['الكل', ...Array.from(categorySet)];

    const filtered = mapped.filter((product) => {
      if (rawCategory && rawCategory !== 'الكل' && product.category !== rawCategory) {
        return false;
      }
      if (rawSearch) {
        const q = rawSearch.toLowerCase();
        return Boolean(
          product.name.toLowerCase().includes(q) ||
            (product.category || '').toLowerCase().includes(q) ||
            (product.barcode || '').toLowerCase().includes(q) ||
            (product.description || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    return NextResponse.json({
      success: true,
      currency: 'ج.م',
      categories,
      count: filtered.length,
      data: filtered,
    });
  } catch (err) {
    console.error(
      '[/api/public/products] Database query error:',
      err instanceof Error ? err.message : err
    );
    return NextResponse.json(
      { success: false, message: 'تعذر جلب منتجات المتجر الإلكتروني من قاعدة البيانات' },
      { status: 500 }
    );
  }
}
