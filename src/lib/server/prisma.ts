import { PrismaClient } from '@prisma/client';

export interface DatabaseTargetInfo {
  configured: boolean;
  host: string | null;
  port: string | null;
  isDirectSupabaseIpv6: boolean;
}

export function getSanitizedDatabaseUrl(): string | undefined {
  let raw = (process.env.DATABASE_URL || '').trim();
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
  ) {
    raw = raw.slice(1, -1).trim();
  }
  if (!raw) return undefined;

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
      return raw;
    }

    const host = parsed.hostname.toLowerCase();
    const isSupabase =
      host.endsWith('.supabase.com') || host.endsWith('.supabase.co');

    if (isSupabase && !parsed.searchParams.has('sslmode')) {
      parsed.searchParams.set('sslmode', 'require');
    }
    if (parsed.port === '6543' && !parsed.searchParams.has('pgbouncer')) {
      parsed.searchParams.set('pgbouncer', 'true');
    }

    return parsed.toString();
  } catch {
    return raw;
  }
}

export function getDatabaseTargetInfo(): DatabaseTargetInfo {
  const url = getSanitizedDatabaseUrl();
  if (!url) {
    return {
      configured: false,
      host: null,
      port: null,
      isDirectSupabaseIpv6: false,
    };
  }

  try {
    const parsed = new URL(url);
    const host = parsed.hostname || null;
    const port = parsed.port || '5432';
    const isDirectSupabaseIpv6 = Boolean(
      host && /^db\..+\.supabase\.co$/i.test(host)
    );
    return {
      configured: true,
      host,
      port,
      isDirectSupabaseIpv6,
    };
  } catch {
    return {
      configured: true,
      host: null,
      port: null,
      isDirectSupabaseIpv6: false,
    };
  }
}

const globalForPrisma = globalThis as unknown as {
  __alamirStorefrontPrisma?: PrismaClient;
};

const sanitizedDatabaseUrl = getSanitizedDatabaseUrl();

export const prisma =
  globalForPrisma.__alamirStorefrontPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
    ...(sanitizedDatabaseUrl
      ? { datasources: { db: { url: sanitizedDatabaseUrl } } }
      : {}),
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__alamirStorefrontPrisma = prisma;
}
