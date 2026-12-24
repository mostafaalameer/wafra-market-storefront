import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { getAdminSessionFromCookies } from '@/lib/server/adminAuth';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!getAdminSessionFromCookies()) {
    return NextResponse.json({ success: false, message: 'غير مصرح' }, { status: 401 });
  }
  try {
    const offers = await prisma.storefrontOffer.findMany({
      include: {
        product: {
          select: { id: true, name: true, barcode: true, retailPrice: true, category: true },
        },
      },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    });

    const data = offers.map((o) => ({
      id: o.id,
      productId: o.productId,
      productName: o.product.name,
      barcode: o.product.barcode,
      regularPrice: Number(o.product.retailPrice),
      title: o.title,
      discountType: o.discountType,
      discountPercent: o.discountPercent !== null ? Number(o.discountPercent) : null,
      offerPrice: o.offerPrice !== null ? Number(o.offerPrice) : null,
      startsAt: o.startsAt,
      endsAt: o.endsAt,
      isActive: o.isActive,
      createdAt: o.createdAt,
    }));

    return NextResponse.json({ success: true, data });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر جلب العروض' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!getAdminSessionFromCookies()) {
    return NextResponse.json({ success: false, message: 'غير مصرح' }, { status: 401 });
  }
  try {
    const body = await req.json();
    const isBulkPayload = Array.isArray(body?.productIds);
    const rawIds: string[] = isBulkPayload
      ? body.productIds.map((id: unknown) => String(id || '').trim()).filter(Boolean)
      : body?.productId
        ? [String(body.productId).trim()]
        : [];
    const uniqueIds = Array.from(new Set(rawIds));

    const title = String(body?.title || 'عرض خاص').trim() || 'عرض خاص';
    const discountType = body?.discountType === 'FIXED_PRICE' ? 'FIXED_PRICE' : 'PERCENT';
    const endsAt = new Date(body?.endsAt);
    const startsAt = body?.startsAt ? new Date(body.startsAt) : new Date();
    const replaceExisting = body?.replaceExisting !== false;

    if (uniqueIds.length === 0 || Number.isNaN(endsAt.getTime()) || Number.isNaN(startsAt.getTime())) {
      return NextResponse.json(
        { success: false, message: 'يرجى تحديد صنف واحد على الأقل وتاريخ انتهاء صالح للعرض' },
        { status: 400 }
      );
    }

    if (endsAt.getTime() <= startsAt.getTime()) {
      return NextResponse.json(
        { success: false, message: 'وقت انتهاء العرض يجب أن يكون بعد وقت البداية' },
        { status: 400 }
      );
    }

    const discountPercent =
      discountType === 'PERCENT' ? Number(body?.discountPercent || 0) : null;
    const offerPrice =
      discountType === 'FIXED_PRICE' ? Number(body?.offerPrice || 0) : null;

    if (
      discountType === 'PERCENT' &&
      (!Number.isFinite(Number(discountPercent)) ||
        !discountPercent ||
        discountPercent <= 0 ||
        discountPercent >= 100)
    ) {
      return NextResponse.json(
        { success: false, message: 'نسبة الخصم يجب أن تكون بين 1% و 99%' },
        { status: 400 }
      );
    }
    if (
      discountType === 'FIXED_PRICE' &&
      (!Number.isFinite(Number(offerPrice)) || !offerPrice || offerPrice <= 0)
    ) {
      return NextResponse.json(
        { success: false, message: 'سعر العرض يجب أن يكون أكبر من صفر' },
        { status: 400 }
      );
    }

    const products = await prisma.product.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, name: true, barcode: true, retailPrice: true },
    });

    if (products.length === 0) {
      return NextResponse.json(
        { success: false, message: 'لم يتم العثور على الأصناف المحددة' },
        { status: 404 }
      );
    }

    const skippedItems: Array<{ productId: string; productName: string; reason: string }> = [];
    const eligible = products.filter((p) => {
      if (discountType === 'FIXED_PRICE' && offerPrice !== null) {
        const reg = Number(p.retailPrice);
        if (reg <= offerPrice) {
          skippedItems.push({
            productId: p.id,
            productName: p.name,
            reason: 'السعر الأصلي أقل من أو يساوي سعر العرض',
          });
          return false;
        }
      }
      return true;
    });

    if (eligible.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: 'سعر العرض يجب أن يكون أقل من السعر الأصلي للأصناف المحددة',
        },
        { status: 400 }
      );
    }

    const createdList = await prisma.$transaction(async (tx) => {
      if (replaceExisting) {
        await tx.storefrontOffer.updateMany({
          where: {
            productId: { in: eligible.map((p) => p.id) },
            isActive: true,
          },
          data: { isActive: false },
        });
      }

      const rows = [];
      for (const prod of eligible) {
        const created = await tx.storefrontOffer.create({
          data: {
            productId: prod.id,
            title,
            discountType,
            discountPercent:
              discountPercent !== null ? new Prisma.Decimal(discountPercent.toFixed(2)) : null,
            offerPrice: offerPrice !== null ? new Prisma.Decimal(offerPrice.toFixed(2)) : null,
            startsAt,
            endsAt,
            isActive: body?.isActive !== false,
          },
          include: {
            product: { select: { name: true, barcode: true, retailPrice: true } },
          },
        });
        rows.push({
          id: created.id,
          productId: created.productId,
          productName: created.product.name,
          barcode: created.product.barcode,
          regularPrice: Number(created.product.retailPrice),
          title: created.title,
          discountType: created.discountType,
          discountPercent:
            created.discountPercent !== null ? Number(created.discountPercent) : null,
          offerPrice: created.offerPrice !== null ? Number(created.offerPrice) : null,
          startsAt: created.startsAt,
          endsAt: created.endsAt,
          isActive: created.isActive,
        });
      }
      return rows;
    });

    const skipSuffix =
      skippedItems.length > 0 ? ` (تم تخطي ${skippedItems.length} صنف)` : '';

    return NextResponse.json(
      {
        success: true,
        message: isBulkPayload
          ? `تم نشر العرض بنجاح على ${createdList.length} صنف${skipSuffix}`
          : 'تم إنشاء العرض ونشره مباشرة على المتجر الإلكتروني',
        data: isBulkPayload ? createdList : createdList[0],
        meta: {
          createdCount: createdList.length,
          skippedCount: skippedItems.length,
          skippedItems,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر إنشاء العرض' },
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
    if (Array.isArray(body?.ids)) {
      const ids: string[] = Array.from(
        new Set(body.ids.map((v: unknown) => String(v || '').trim()).filter(Boolean))
      );
      if (ids.length === 0) {
        return NextResponse.json({ success: false, message: 'معرفات العروض مطلوبة' }, { status: 400 });
      }
      const updateData: Record<string, any> = {};
      if (body.isActive !== undefined) updateData.isActive = Boolean(body.isActive);
      if (body.title !== undefined) updateData.title = String(body.title).trim();
      if (body.endsAt !== undefined) updateData.endsAt = new Date(body.endsAt);

      const res = await prisma.storefrontOffer.updateMany({
        where: { id: { in: ids } },
        data: updateData,
      });
      return NextResponse.json({
        success: true,
        message: `تم تحديث ${res.count} عرض بنجاح`,
        data: { updatedCount: res.count },
      });
    }

    const id = String(body?.id || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, message: 'معرف العرض مطلوب' }, { status: 400 });
    }

    const updateData: Record<string, any> = {};
    if (body.title !== undefined) updateData.title = String(body.title).trim();
    if (body.isActive !== undefined) updateData.isActive = Boolean(body.isActive);
    if (body.endsAt !== undefined) updateData.endsAt = new Date(body.endsAt);

    const updated = await prisma.storefrontOffer.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({ success: true, data: updated });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر تحديث العرض' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  if (!getAdminSessionFromCookies()) {
    return NextResponse.json({ success: false, message: 'غير مصرح' }, { status: 401 });
  }
  try {
    const idsParam = (req.nextUrl.searchParams.get('ids') || '').trim();
    if (idsParam) {
      const ids = Array.from(
        new Set(
          idsParam
            .split(',')
            .map((v) => v.trim())
            .filter(Boolean)
        )
      );
      if (ids.length === 0) {
        return NextResponse.json({ success: false, message: 'معرفات العروض مطلوبة' }, { status: 400 });
      }
      const res = await prisma.storefrontOffer.deleteMany({
        where: { id: { in: ids } },
      });
      return NextResponse.json({
        success: true,
        message: `تم حذف ${res.count} عرض بنجاح`,
        data: { deletedCount: res.count },
      });
    }

    const id = (req.nextUrl.searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, message: 'معرف العرض مطلوب' }, { status: 400 });
    }
    await prisma.storefrontOffer.delete({ where: { id } });
    return NextResponse.json({ success: true, message: 'تم حذف العرض بنجاح' });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر حذف العرض' },
      { status: 500 }
    );
  }
}
