import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { getAdminSessionFromCookies } from '@/lib/server/adminAuth';

export const dynamic = 'force-dynamic';

function mapBundle(row: any) {
  const items = (row.items || []).map((it: any) => ({
    id: it.id,
    productId: it.productId,
    quantity: Number(it.quantity),
    productName: it.product?.name ?? '',
    barcode: it.product?.barcode ?? '',
    retailPrice: Number(it.product?.retailPrice ?? 0),
  }));
  const regularTotal = Number(
    items.reduce((s: number, it: any) => s + it.retailPrice * it.quantity, 0).toFixed(2)
  );
  const bundlePrice = Number(row.bundlePrice);
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? null,
    bundlePrice,
    regularTotal,
    savingsAmount: Math.max(0, Number((regularTotal - bundlePrice).toFixed(2))),
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    isActive: Boolean(row.isActive),
    items,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function normalizeBundleItems(rawItems: unknown): Array<{ productId: string; quantity: number }> {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error('يجب إضافة صنف واحد على الأقل داخل العرض المجمّع');
  }
  const merged = new Map<string, number>();
  for (const it of rawItems) {
    const productId = String((it as any)?.productId || '').trim();
    const qty = Number(Number((it as any)?.quantity || 0).toFixed(3));
    if (!productId || !Number.isFinite(qty) || qty <= 0) {
      throw new Error('يجب تحديد صنف وكمية صالحة أكبر من صفر');
    }
    merged.set(productId, Number(((merged.get(productId) || 0) + qty).toFixed(3)));
  }
  return Array.from(merged.entries()).map(([productId, quantity]) => ({ productId, quantity }));
}

export async function GET() {
  if (!getAdminSessionFromCookies()) {
    return NextResponse.json({ success: false, message: 'غير مصرح' }, { status: 401 });
  }
  try {
    const rows = await prisma.bundleOffer.findMany({
      include: {
        items: {
          include: {
            product: { select: { id: true, name: true, barcode: true, retailPrice: true } },
          },
        },
      },
      orderBy: [{ isActive: 'desc' }, { updatedAt: 'desc' }],
    });
    return NextResponse.json({ success: true, data: rows.map(mapBundle) });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر جلب العروض المجمّعة' },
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
    const title = String(body?.title || '').trim();
    const description = String(body?.description || '').trim() || null;
    const bundlePrice = Number(body?.bundlePrice || 0);
    const startsAt = body?.startsAt ? new Date(body.startsAt) : new Date();
    const endsAt = new Date(body?.endsAt);

    if (title.length < 2 || !(bundlePrice > 0) || isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      return NextResponse.json(
        { success: false, message: 'يرجى استكمال اسم العرض والسعر الإجمالي وتاريخ الانتهاء' },
        { status: 400 }
      );
    }

    const items = normalizeBundleItems(body?.items);
    const created = await prisma.bundleOffer.create({
      data: {
        title,
        description,
        bundlePrice: new Prisma.Decimal(bundlePrice.toFixed(2)),
        startsAt,
        endsAt,
        isActive: body?.isActive !== false,
        items: {
          create: items.map((it) => ({ productId: it.productId, quantity: it.quantity })),
        },
      },
      include: {
        items: {
          include: {
            product: { select: { id: true, name: true, barcode: true, retailPrice: true } },
          },
        },
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: 'تم إنشاء العرض المجمّع وتفعيله على المتجر والكاشير',
        data: mapBundle(created),
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'تعذر إنشاء العرض المجمّع' },
      { status: 400 }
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
    const data: Prisma.BundleOfferUpdateInput = {};
    if (body.title !== undefined) data.title = String(body.title).trim();
    if (body.description !== undefined) data.description = String(body.description || '').trim() || null;
    if (body.isActive !== undefined) data.isActive = Boolean(body.isActive);
    if (body.bundlePrice !== undefined) {
      const bp = Number(body.bundlePrice);
      if (!(bp > 0)) {
        return NextResponse.json({ success: false, message: 'سعر العرض غير صالح' }, { status: 400 });
      }
      data.bundlePrice = new Prisma.Decimal(bp.toFixed(2));
    }
    if (body.startsAt !== undefined) data.startsAt = new Date(body.startsAt);
    if (body.endsAt !== undefined) data.endsAt = new Date(body.endsAt);

    const updated = await prisma.bundleOffer.update({
      where: { id },
      data,
      include: {
        items: {
          include: {
            product: { select: { id: true, name: true, barcode: true, retailPrice: true } },
          },
        },
      },
    });
    return NextResponse.json({ success: true, data: mapBundle(updated) });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر تحديث العرض المجمّع' },
      { status: 400 }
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
    await prisma.bundleOffer.delete({ where: { id } });
    return NextResponse.json({ success: true, data: { deletedId: id } });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر حذف العرض المجمّع' },
      { status: 400 }
    );
  }
}
