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
    const productId = String(body?.productId || '').trim();
    const title = String(body?.title || 'عرض خاص').trim();
    const discountType = body?.discountType === 'FIXED_PRICE' ? 'FIXED_PRICE' : 'PERCENT';
    const endsAt = new Date(body?.endsAt);
    const startsAt = body?.startsAt ? new Date(body.startsAt) : new Date();

    if (!productId || Number.isNaN(endsAt.getTime())) {
      return NextResponse.json(
        { success: false, message: 'يرجى تحديد الصنف وتاريخ انتهاء العرض' },
        { status: 400 }
      );
    }

    const discountPercent =
      discountType === 'PERCENT' ? Number(body?.discountPercent || 0) : null;
    const offerPrice =
      discountType === 'FIXED_PRICE' ? Number(body?.offerPrice || 0) : null;

    if (
      discountType === 'PERCENT' &&
      (!discountPercent || discountPercent <= 0 || discountPercent >= 100)
    ) {
      return NextResponse.json(
        { success: false, message: 'نسبة الخصم يجب أن تكون بين 1% و 99%' },
        { status: 400 }
      );
    }
    if (discountType === 'FIXED_PRICE' && (!offerPrice || offerPrice <= 0)) {
      return NextResponse.json(
        { success: false, message: 'سعر العرض يجب أن يكون أكبر من صفر' },
        { status: 400 }
      );
    }

    const created = await prisma.storefrontOffer.create({
      data: {
        productId,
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

    return NextResponse.json(
      {
        success: true,
        message: 'تم إنشاء العرض ونشره مباشرة على المتجر الإلكتروني',
        data: {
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
