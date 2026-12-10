import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { getAdminSessionFromCookies } from '@/lib/server/adminAuth';
import {
  getR2ProductImageIndex,
  resolveR2ProductImageUrls,
} from '@/lib/server/r2';
import { isWeighedProduct } from '@/lib/weight';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!getAdminSessionFromCookies()) {
    return NextResponse.json({ success: false, message: 'غير مصرح' }, { status: 401 });
  }
  try {
    const search = (req.nextUrl.searchParams.get('search') || '').trim();
    const [products, setting] = await Promise.all([
      prisma.product.findMany({
        where: search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { barcode: { contains: search } },
                { category: { contains: search, mode: 'insensitive' } },
              ],
            }
          : undefined,
        include: {
          batches: { where: { quantity: { gt: 0 } }, select: { quantity: true } },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.storefrontSetting
        .findUnique({ where: { id: 'default' }, select: { r2PublicBaseUrl: true } })
        .catch(() => null),
    ]);

    const r2Override = setting?.r2PublicBaseUrl || null;
    const r2Index = await getR2ProductImageIndex(r2Override).catch(() => new Map());

    const data = products.map((p) => {
      const availableStock = Number(
        p.batches.reduce((s, b) => s + Number(b.quantity), 0).toFixed(3)
      );
      const media = resolveR2ProductImageUrls({
        barcode: p.barcode,
        dbImageUrls: p.imageUrls,
        r2Index,
        dbOverride: r2Override,
      });
      const r2Entry = r2Index.get(p.barcode);
      const isR2Url = Boolean(media.primaryUrl && media.primaryUrl.includes('.r2.dev'));
      const derivedR2Key =
        isR2Url && media.primaryUrl
          ? (() => {
              try {
                return decodeURIComponent(new URL(media.primaryUrl).pathname.replace(/^\/+/, ''));
              } catch {
                return null;
              }
            })()
          : null;

      return {
        id: p.id,
        barcode: p.barcode,
        name: p.name,
        brand: p.brand ?? 'عام',
        category: p.category ?? 'عام',
        weightUnit: p.weightUnit ?? 'قطعة',
        isSoldByWeight: isWeighedProduct({ weightUnit: p.weightUnit }),
        minWeightOrderAmount: Number(p.minWeightOrderAmount ?? 0),
        description: p.description ?? '',
        retailPrice: Number(p.retailPrice),
        isAvailableOnline: Boolean(p.isAvailableOnline),
        availableStock,
        imageUrl: media.primaryUrl,
        imageSource: media.source,
        hasIndexedR2Image: Boolean(r2Entry || isR2Url),
        r2Key: r2Entry?.key ?? derivedR2Key,
      };
    });

    return NextResponse.json({ success: true, data });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر جلب قائمة المنتجات' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  if (!getAdminSessionFromCookies()) {
    return NextResponse.json({ success: false, message: 'غير مصرح' }, { status: 401 });
  }
  try {
    const body = await req.json();
    const id = String(body?.id || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, message: 'معرف الصنف مطلوب' }, { status: 400 });
    }

    const updateData: Prisma.ProductUpdateInput = {};
    if (body.name !== undefined) updateData.name = String(body.name).trim();
    if (body.category !== undefined) updateData.category = String(body.category).trim() || 'عام';
    if (body.weightUnit !== undefined) updateData.weightUnit = String(body.weightUnit).trim() || 'قطعة';
    if (body.minWeightOrderAmount !== undefined) {
      const minAmt = Math.max(0, Number(body.minWeightOrderAmount) || 0);
      updateData.minWeightOrderAmount = new Prisma.Decimal(minAmt.toFixed(2));
    }
    if (body.description !== undefined) updateData.description = String(body.description || '').trim() || null;
    if (body.isAvailableOnline !== undefined) updateData.isAvailableOnline = Boolean(body.isAvailableOnline);
    const rawImg = body.imageUrls !== undefined ? body.imageUrls : body.imageUrl;
    if (rawImg !== undefined) {
      const trimmedImg = String(rawImg || '').trim();
      updateData.imageUrls = trimmedImg.length > 0 ? trimmedImg : null;
    }
    if (body.retailPrice !== undefined) {
      const price = Number(body.retailPrice);
      if (Number.isFinite(price) && price > 0) {
        updateData.retailPrice = new Prisma.Decimal(price.toFixed(2));
      }
    }

    const updated = await prisma.product.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({
      success: true,
      message: 'تم تحديث بيانات الصنف بنجاح',
      data: {
        id: updated.id,
        name: updated.name,
        category: updated.category,
        weightUnit: updated.weightUnit,
        isSoldByWeight: isWeighedProduct({ weightUnit: updated.weightUnit }),
        minWeightOrderAmount: Number(updated.minWeightOrderAmount ?? 0),
        description: updated.description,
        imageUrl: updated.imageUrls,
        retailPrice: Number(updated.retailPrice),
        isAvailableOnline: updated.isAvailableOnline,
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر تحديث بيانات الصنف' },
      { status: 500 }
    );
  }
}
