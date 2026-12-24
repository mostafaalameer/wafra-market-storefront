import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { getAdminSessionFromCookies } from '@/lib/server/adminAuth';

export const dynamic = 'force-dynamic';

const MAX_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB safety ceiling

function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  // Block private IPv4 ranges & link-local/loopback
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const parts = host.split('.').map(Number);
    if (parts.some((n) => Number.isNaN(n) || n > 255)) return true;
    const [a, b] = parts;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }

  // Block private IPv6 prefixes (fc00::/7, fe80::/10)
  if (host.includes(':')) {
    if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) {
      return true;
    }
  }

  return false;
}

export async function GET(req: NextRequest) {
  if (!getAdminSessionFromCookies()) {
    return NextResponse.json({ success: false, message: 'غير مصرح' }, { status: 401 });
  }

  const rawUrl = (req.nextUrl.searchParams.get('url') || '').trim();
  if (!rawUrl) {
    return NextResponse.json({ success: false, message: 'رابط الصورة مطلوب' }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ success: false, message: 'رابط غير صالح' }, { status: 400 });
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return NextResponse.json({ success: false, message: 'بروتوكول غير مسموح' }, { status: 400 });
  }

  if (isBlockedHostname(parsed.hostname)) {
    return NextResponse.json({ success: false, message: 'نطاق غير مسموح' }, { status: 403 });
  }

  try {
    const upstream = await fetch(parsed.toString(), {
      signal: AbortSignal.timeout(10000),
      headers: {
        Accept: 'image/webp,image/png,image/jpeg,image/*;q=0.8',
      },
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { success: false, message: `تعذر جلب الصورة (${upstream.status})` },
        { status: 502 }
      );
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/')) {
      return NextResponse.json(
        { success: false, message: 'الملف المسترجع ليس صورة صالحة' },
        { status: 415 }
      );
    }

    const contentLengthHeader = upstream.headers.get('content-length');
    if (contentLengthHeader && Number(contentLengthHeader) > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { success: false, message: 'حجم الصورة يتجاوز الحد المسموح (12 ميجابايت)' },
        { status: 413 }
      );
    }

    const arrBuf = await upstream.arrayBuffer();
    if (arrBuf.byteLength > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { success: false, message: 'حجم الصورة يتجاوز الحد المسموح (12 ميجابايت)' },
        { status: 413 }
      );
    }

    let outBuffer: Buffer = Buffer.from(arrBuf);
    let outMime = contentType.split(';')[0].trim();

    // Normalize AVIF/SVG or uncommon image MIME formats into crisp PNG for universal Canvas compatibility
    if (
      outMime === 'image/avif' ||
      outMime === 'image/svg+xml' ||
      (outMime !== 'image/png' && outMime !== 'image/jpeg' && outMime !== 'image/webp')
    ) {
      outBuffer = await sharp(outBuffer).png().toBuffer();
      outMime = 'image/png';
    }

    return new NextResponse(new Uint8Array(outBuffer), {
      status: 200,
      headers: {
        'Content-Type': outMime,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: 'فشل الاتصال بمصدر الصورة' },
      { status: 502 }
    );
  }
}
