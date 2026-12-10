import { NextResponse } from 'next/server';
import { getDatabaseTargetInfo, prisma } from '@/lib/server/prisma';

export const dynamic = 'force-dynamic';

function redactSecrets(message: string): string {
  return message.replace(/:\/\/[^@\s]+@/g, '://***@');
}

export async function GET() {
  const target = getDatabaseTargetInfo();
  let connected = false;
  let onlineProductCount: number | null = null;
  let error: string | null = null;
  let hint: string | null = null;

  if (!target.configured) {
    hint = 'Add DATABASE_URL in Render Environment Variables';
    error = 'DATABASE_URL is not configured';
  } else {
    try {
      onlineProductCount = await prisma.product.count({
        where: { isAvailableOnline: true },
      });
      connected = true;
      if (onlineProductCount === 0) {
        hint = 'Connected to PostgreSQL, but 0 products have isAvailableOnline=true';
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      error = redactSecrets(rawMsg);
      hint = target.isDirectSupabaseIpv6
        ? 'Render requires Supabase Pooler URL (aws-0-...pooler.supabase.com), not IPv6-only db.*.supabase.co'
        : 'Check DATABASE_URL in Render Environment Variables (use Supabase Pooler URL without surrounding quotes) and check SSL/password.';
    }
  }

  return NextResponse.json(
    {
      status: 'ok',
      service: 'wafra-market-storefront',
      timestamp: new Date().toISOString(),
      database: {
        configured: target.configured,
        connected,
        host: target.host,
        port: target.port,
        onlineProductCount,
        hint,
        error,
      },
    },
    { status: 200 }
  );
}
