import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { prisma } from '@/lib/server/prisma';
import { getAdminSessionFromCookies } from '@/lib/server/adminAuth';
import {
  deleteProductImageFromR2,
  extractR2KeyFromUrl,
  getR2ProductImageIndex,
  getR2Status,
  invalidateR2IndexCache,
  sanitizeProductFileSlug,
  uploadImageToR2,
} from '@/lib/server/r2';

export const dynamic = 'force-dynamic';

async function getDbR2Override(): Promise<string | null> {
  const s = await prisma.storefrontSetting
    .findUnique({ where: { id: 'default' }, select: { r2PublicBaseUrl: true } })
    .catch(() => null);
  return s?.r2PublicBaseUrl || null;
}

export async function GET(req: NextRequest) {
  if (!getAdminSessionFromCookies()) {
    return NextResponse.json({ success: false, message: 'غير مصرح' }, { status: 401 });
  }
  try {
    const refresh = req.nextUrl.searchParams.get('refresh') === 'true';
    const override = await getDbR2Override();
    if (refresh) invalidateR2IndexCache();
    const index = await getR2ProductImageIndex(override);
    const status = await getR2Status(override);
    const images: Record<string, any> = {};
    for (const [k, v] of Array.from(index.entries())) images[k] = v;
    return NextResponse.json({ success: true, data: { status, images } });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر جلب حالة Cloudflare R2' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!getAdminSessionFromCookies()) {
    return NextResponse.json({ success: false, message: 'غير مصرح' }, { status: 401 });
  }
  try {
    const formData = await req.formData();
    const file = formData.get('image') as File | null;
    const folderRaw = String(formData.get('folder') || 'products').trim();
    const slug = String(formData.get('slug') || '').trim();
    const productId = String(formData.get('productId') || '').trim();
    const productName = String(formData.get('productName') || '').trim();

    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json({ success: false, message: 'يرجى اختيار ملف صورة' }, { status: 400 });
    }
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { success: false, message: 'حجم الصورة يجب ألا يتجاوز 5 ميجابايت' },
        { status: 400 }
      );
    }

    const folder: 'products' | 'banners' | 'branding' =
      folderRaw === 'banners'
        ? 'banners'
        : folderRaw === 'branding'
        ? 'branding'
        : 'products';

    const override = await getDbR2Override();
    const rawBuffer = Buffer.from(await file.arrayBuffer());
    let buffer = rawBuffer;
    let mimeType = file.type;

    try {
      const pipeline = sharp(rawBuffer).rotate();
      if (folder === 'products') {
        buffer = await pipeline
          .flatten({ background: '#ffffff' })
          .resize(480, 480, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82, effort: 4 })
          .toBuffer();
      } else if (folder === 'banners') {
        buffer = await pipeline
          .resize(1200, 675, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82, effort: 4 })
          .toBuffer();
      } else {
        buffer = await pipeline
          .resize(256, 256, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 85, effort: 4 })
          .toBuffer();
      }
      mimeType = 'image/webp';
    } catch {
      buffer = rawBuffer;
      mimeType = file.type;
    }

    let matchedProduct: { id: string; barcode: string; name: string; imageUrls: string | null } | null = null;
    let finalSlug = slug || `asset-${Date.now()}`;
    let previousKeyToDelete: string | null = null;

    if (folder === 'products') {
      matchedProduct = await prisma.product
        .findFirst({
          where: productId ? { id: productId } : { barcode: slug },
          select: { id: true, barcode: true, name: true, imageUrls: true },
        })
        .catch(() => null);

      const resolvedName = productName || matchedProduct?.name || slug;
      const fallbackBc = matchedProduct?.barcode || slug;
      finalSlug = sanitizeProductFileSlug(resolvedName, fallbackBc);
      previousKeyToDelete = extractR2KeyFromUrl(matchedProduct?.imageUrls);
    }

    const uploaded = await uploadImageToR2({
      folder,
      slug: finalSlug,
      buffer,
      mimeType,
      dbOverride: override,
      preserveUnicodeSlug: folder === 'products',
      previousKeyToDelete,
    });

    if (folder === 'products' && matchedProduct) {
      await prisma.product.update({
        where: { id: matchedProduct.id },
        data: { imageUrls: uploaded.url },
      });
    }

    return NextResponse.json(
      {
        success: true,
        message:
          folder === 'products' && matchedProduct
            ? 'تم رفع الصورة إلى Cloudflare R2 وتحديث المنتج بنجاح'
            : 'تم رفع الصورة مباشرة إلى Cloudflare R2 بنجاح',
        data: {
          ...uploaded,
          productId: matchedProduct?.id ?? null,
        },
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof Error) {
      if (err.message === 'R2_NOT_CONFIGURED') {
        return NextResponse.json(
          {
            success: false,
            message:
              'يرجى إضافة R2_ACCESS_KEY_ID و R2_SECRET_ACCESS_KEY في ملف .env.local لتفعيل الرفع المباشر إلى Cloudflare R2',
          },
          { status: 400 }
        );
      }
      if (err.message === 'UNSUPPORTED_IMAGE_TYPE') {
        return NextResponse.json(
          { success: false, message: 'صيغة الصورة غير مدعومة (WebP / JPG / PNG / AVIF فقط)' },
          { status: 400 }
        );
      }
    }
    return NextResponse.json(
      { success: false, message: 'فشل رفع الصورة إلى Cloudflare R2' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  if (!getAdminSessionFromCookies()) {
    return NextResponse.json({ success: false, message: 'غير مصرح' }, { status: 401 });
  }
  try {
    const productId = (req.nextUrl.searchParams.get('productId') || '').trim();
    const barcode = (req.nextUrl.searchParams.get('barcode') || '').trim();
    if (!productId && !barcode) {
      return NextResponse.json({ success: false, message: 'معرف الصنف أو الباركود مطلوب' }, { status: 400 });
    }
    const product = await prisma.product
      .findFirst({
        where: productId ? { id: productId } : { barcode },
        select: { id: true, barcode: true, imageUrls: true },
      })
      .catch(() => null);

    const existingKey = extractR2KeyFromUrl(product?.imageUrls);
    const override = await getDbR2Override();
    await deleteProductImageFromR2(
      barcode || product?.barcode || '',
      override,
      existingKey
    );

    if (product) {
      await prisma.product.update({
        where: { id: product.id },
        data: { imageUrls: null },
      });
    }

    return NextResponse.json({
      success: true,
      message: 'تم حذف الصورة من Cloudflare R2 ومن المنتج بنجاح',
    });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر حذف الصورة من Cloudflare R2' },
      { status: 500 }
    );
  }
}
