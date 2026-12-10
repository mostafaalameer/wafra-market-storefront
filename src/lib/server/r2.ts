import {
  DeleteObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

export interface R2ProductImageEntry {
  barcode: string;
  key: string;
  url: string;
  extension: string;
  etag: string | null;
}

const SUPPORTED_EXTS = ['webp', 'avif', 'jpg', 'jpeg', 'png'] as const;
const EXT_PRIORITY: Record<string, number> = {
  webp: 5,
  avif: 4,
  jpg: 3,
  jpeg: 2,
  png: 1,
};
const LEGACY_PLACEHOLDER_HOST = 'pub-alamir-media.r2.dev';
const INDEX_CACHE_TTL_MS = 2 * 60 * 1000;

const globalR2State = globalThis as unknown as {
  __alamirR2Client?: S3Client;
  __alamirR2Index?: Map<string, R2ProductImageEntry>;
  __alamirR2BaseUrl?: string;
  __alamirR2CachedAt?: number;
};

function normalizeBaseUrl(raw?: string | null): string {
  const cleaned = String(raw || '').trim().replace(/\/+$/, '');
  if (!cleaned || cleaned.includes(LEGACY_PLACEHOLDER_HOST)) {
    return '';
  }
  return cleaned;
}

function sanitizeBarcodeKey(barcode: string): string {
  return String(barcode || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
}

export function sanitizeProductFileSlug(
  name: string,
  fallbackBarcode: string
): string {
  const clean = String(name || '')
    .trim()
    .replace(/[\\/?%*:|"<>#&+]+/g, ' ')
    .replace(/[\s-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  return clean || sanitizeBarcodeKey(fallbackBarcode) || `item-${Date.now()}`;
}

export function extractR2KeyFromUrl(url?: string | null): string | null {
  const raw = String(url || '').trim();
  if (!raw || !raw.includes('.r2.dev')) return null;
  try {
    const pathname = new URL(raw).pathname.replace(/^\/+/, '');
    return pathname ? decodeURIComponent(pathname) : null;
  } catch {
    return null;
  }
}

function encodeR2KeyPath(key: string): string {
  return key
    .replace(/^\/+/, '')
    .split('/')
    .filter(Boolean)
    .map((seg) => {
      try {
        return encodeURIComponent(decodeURIComponent(seg));
      } catch {
        return encodeURIComponent(seg);
      }
    })
    .join('/');
}

function buildPublicUrl(baseUrl: string, key: string, etag?: string | null): string {
  const encodedKey = encodeR2KeyPath(key);
  const versionTag = etag ? etag.replace(/"/g, '').slice(0, 12) : '';
  const suffix = versionTag ? `?v=${encodeURIComponent(versionTag)}` : '';
  return `${baseUrl}/${encodedKey}${suffix}`;
}

export function getEffectiveR2PublicBaseUrl(dbOverride?: string | null): string {
  return (
    normalizeBaseUrl(dbOverride) ||
    normalizeBaseUrl(process.env.R2_PUBLIC_BASE_URL) ||
    normalizeBaseUrl(process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL)
  );
}

export function isR2S3Configured(): boolean {
  const hasEndpoint = Boolean(process.env.R2_ENDPOINT || process.env.R2_ACCOUNT_ID);
  return Boolean(
    hasEndpoint &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME
  );
}

export function isR2WorkerConfigured(): boolean {
  return Boolean(
    (process.env.R2_MEDIA_WORKER_URL || '').trim() &&
      (process.env.R2_MEDIA_WORKER_SECRET || '').trim()
  );
}

export function isR2UploadConfigured(): boolean {
  return isR2S3Configured() || isR2WorkerConfigured();
}

function getS3Client(): S3Client {
  if (!globalR2State.__alamirR2Client) {
    const endpoint =
      (process.env.R2_ENDPOINT || '').trim().replace(/\/+$/, '') ||
      `https://${(process.env.R2_ACCOUNT_ID || '').trim()}.r2.cloudflarestorage.com`;
    globalR2State.__alamirR2Client = new S3Client({
      region: 'auto',
      endpoint,
      credentials: {
        accessKeyId: (process.env.R2_ACCESS_KEY_ID || '').trim(),
        secretAccessKey: (process.env.R2_SECRET_ACCESS_KEY || '').trim(),
      },
    });
  }
  return globalR2State.__alamirR2Client;
}

export async function getR2ProductImageIndex(
  dbOverride?: string | null
): Promise<Map<string, R2ProductImageEntry>> {
  const publicBaseUrl = getEffectiveR2PublicBaseUrl(dbOverride);
  if (!isR2UploadConfigured() || !publicBaseUrl) {
    return new Map();
  }

  const now = Date.now();
  if (
    globalR2State.__alamirR2Index &&
    globalR2State.__alamirR2BaseUrl === publicBaseUrl &&
    globalR2State.__alamirR2CachedAt &&
    now - globalR2State.__alamirR2CachedAt < INDEX_CACHE_TTL_MS
  ) {
    return globalR2State.__alamirR2Index;
  }

  const index = new Map<string, R2ProductImageEntry>();
  const addObjectToIndex = (key: string, rawEtag?: string | null) => {
    if (!key || key.endsWith('/')) return;
    const match = /^(?:products\/)?([^/]+)\.([a-zA-Z0-9]+)$/.exec(key);
    if (!match) return;

    const barcode = match[1].trim();
    const ext = match[2].toLowerCase();
    if (!SUPPORTED_EXTS.includes(ext as any)) return;

    const existing = index.get(barcode);
    const inFolder = key.startsWith('products/');
    const existingInFolder = existing?.key.startsWith('products/') ?? false;
    const shouldReplace =
      !existing ||
      (inFolder && !existingInFolder) ||
      (inFolder === existingInFolder &&
        (EXT_PRIORITY[ext] ?? 0) > (EXT_PRIORITY[existing.extension] ?? 0));

    if (shouldReplace) {
      const etag = rawEtag ? rawEtag.replace(/"/g, '') : null;
      index.set(barcode, {
        barcode,
        key,
        url: buildPublicUrl(publicBaseUrl, key, etag),
        extension: ext,
        etag,
      });
    }
  };

  try {
    if (isR2S3Configured()) {
      const client = getS3Client();
      let continuationToken: string | undefined;
      let pages = 0;

      do {
        const response = await client.send(
          new ListObjectsV2Command({
            Bucket: (process.env.R2_BUCKET_NAME || '').trim(),
            MaxKeys: 1000,
            ContinuationToken: continuationToken,
          })
        );

        for (const obj of response.Contents || []) {
          addObjectToIndex(obj.Key || '', obj.ETag || null);
        }

        continuationToken = response.IsTruncated
          ? response.NextContinuationToken
          : undefined;
        pages += 1;
      } while (continuationToken && pages < 10);
    } else if (isR2WorkerConfigured()) {
      const workerBase = (process.env.R2_MEDIA_WORKER_URL || '').trim().replace(/\/+$/, '');
      const secret = (process.env.R2_MEDIA_WORKER_SECRET || '').trim();
      let cursor: string | undefined;
      let pages = 0;

      do {
        const qs = new URLSearchParams({ prefix: 'products/' });
        if (cursor) qs.set('cursor', cursor);
        const res = await fetch(`${workerBase}/list?${qs.toString()}`, {
          method: 'GET',
          headers: {
            'X-Media-Secret': secret,
            'User-Agent': 'WafraStorefrontAdmin/1.0',
          },
          cache: 'no-store',
        });
        if (!res.ok) break;
        const json = (await res.json()) as {
          ok?: boolean;
          objects?: Array<{ key?: string; etag?: string | null }>;
          truncated?: boolean;
          cursor?: string | null;
        };
        for (const obj of json.objects || []) {
          addObjectToIndex(obj.key || '', obj.etag || null);
        }
        cursor = json.truncated && json.cursor ? json.cursor : undefined;
        pages += 1;
      } while (cursor && pages < 10);
    }

    globalR2State.__alamirR2Index = index;
    globalR2State.__alamirR2BaseUrl = publicBaseUrl;
    globalR2State.__alamirR2CachedAt = Date.now();
    return index;
  } catch {
    return globalR2State.__alamirR2Index ?? new Map();
  }
}

const MIME_TO_EXT: Record<string, string> = {
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
};

export function invalidateR2IndexCache(): void {
  globalR2State.__alamirR2Index = undefined;
  globalR2State.__alamirR2CachedAt = 0;
}

export async function getR2Status(dbOverride?: string | null) {
  const publicBaseUrl = getEffectiveR2PublicBaseUrl(dbOverride);
  const uploadConfigured = isR2UploadConfigured();
  let indexedCount = globalR2State.__alamirR2Index?.size ?? 0;

  if (uploadConfigured && publicBaseUrl && !globalR2State.__alamirR2Index) {
    const idx = await getR2ProductImageIndex(dbOverride);
    indexedCount = idx.size;
  }

  return {
    s3Configured: uploadConfigured,
    publicBaseUrlConfigured: Boolean(publicBaseUrl),
    publicBaseUrl: publicBaseUrl || null,
    bucketName: (process.env.R2_BUCKET_NAME || '').trim() || null,
    indexedCount,
  };
}

export async function deleteR2ObjectByKey(key: string): Promise<void> {
  const cleanKey = key.replace(/^\/+/, '');
  if (!cleanKey) return;

  if (isR2S3Configured()) {
    const client = getS3Client();
    const bucket = (process.env.R2_BUCKET_NAME || '').trim();
    await client
      .send(new DeleteObjectCommand({ Bucket: bucket, Key: cleanKey }))
      .catch(() => {});
  } else if (isR2WorkerConfigured()) {
    const workerBase = (process.env.R2_MEDIA_WORKER_URL || '').trim().replace(/\/+$/, '');
    const secret = (process.env.R2_MEDIA_WORKER_SECRET || '').trim();
    await fetch(`${workerBase}/object?key=${encodeURIComponent(cleanKey)}`, {
      method: 'DELETE',
      headers: {
        'X-Media-Secret': secret,
        'User-Agent': 'WafraStorefrontAdmin/1.0',
      },
    }).catch(() => {});
  }
}

export async function uploadImageToR2(params: {
  folder: 'products' | 'banners' | 'branding';
  slug: string;
  buffer: Buffer;
  mimeType: string;
  dbOverride?: string | null;
  preserveUnicodeSlug?: boolean;
  previousKeyToDelete?: string | null;
}) {
  if (!isR2UploadConfigured()) {
    throw new Error('R2_NOT_CONFIGURED');
  }
  const publicBaseUrl = getEffectiveR2PublicBaseUrl(params.dbOverride);
  if (!publicBaseUrl) {
    throw new Error('R2_PUBLIC_URL_MISSING');
  }
  const ext = MIME_TO_EXT[params.mimeType.toLowerCase()];
  if (!ext) {
    throw new Error('UNSUPPORTED_IMAGE_TYPE');
  }
  const safeSlug = params.preserveUnicodeSlug
    ? sanitizeProductFileSlug(params.slug, params.slug)
    : sanitizeBarcodeKey(params.slug);
  if (!safeSlug) {
    throw new Error('INVALID_KEY');
  }

  const targetKey = `${params.folder}/${safeSlug}.${ext}`;

  if (params.previousKeyToDelete && params.previousKeyToDelete !== targetKey) {
    await deleteR2ObjectByKey(params.previousKeyToDelete);
  }

  if (params.folder === 'products') {
    const existingIndex = await getR2ProductImageIndex(params.dbOverride).catch(() => new Map());
    const prev = existingIndex.get(safeSlug);
    if (prev && prev.key !== targetKey) {
      await deleteR2ObjectByKey(prev.key);
    }
  }

  let versionTag = String(Date.now());
  if (isR2S3Configured()) {
    const client = getS3Client();
    const bucket = (process.env.R2_BUCKET_NAME || '').trim();
    const res = await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: targetKey,
        Body: params.buffer,
        ContentType: params.mimeType,
        CacheControl: 'public, max-age=31536000',
      })
    );
    if (res.ETag) versionTag = `${Date.now()}-${res.ETag.replace(/"/g, '').slice(0, 6)}`;
  } else {
    const workerBase = (process.env.R2_MEDIA_WORKER_URL || '').trim().replace(/\/+$/, '');
    const secret = (process.env.R2_MEDIA_WORKER_SECRET || '').trim();
    const res = await fetch(`${workerBase}/object?key=${encodeURIComponent(targetKey)}`, {
      method: 'PUT',
      headers: {
        'X-Media-Secret': secret,
        'Content-Type': params.mimeType,
        'User-Agent': 'WafraStorefrontAdmin/1.0',
      },
      body: new Uint8Array(params.buffer),
    });
    if (!res.ok) {
      throw new Error(`WORKER_UPLOAD_FAILED:${res.status}`);
    }
  }

  const url = buildPublicUrl(publicBaseUrl, targetKey, versionTag);

  if (params.folder === 'products') {
    invalidateR2IndexCache();
  }

  return {
    key: targetKey,
    url,
    extension: ext,
    etag: versionTag,
    size: params.buffer.length,
  };
}

export async function deleteProductImageFromR2(
  barcode: string,
  dbOverride?: string | null,
  explicitKey?: string | null
) {
  if (!isR2UploadConfigured()) {
    throw new Error('R2_NOT_CONFIGURED');
  }
  const safe = sanitizeBarcodeKey(barcode);
  if (!safe && !explicitKey) throw new Error('INVALID_KEY');

  const keys = new Set<string>();
  if (explicitKey) {
    keys.add(explicitKey.replace(/^\/+/, ''));
  }
  if (safe) {
    const index = await getR2ProductImageIndex(dbOverride).catch(() => new Map());
    const existing = index.get(safe);
    if (existing?.key) {
      keys.add(existing.key);
    } else {
      for (const e of SUPPORTED_EXTS) keys.add(`products/${safe}.${e}`);
    }
  }

  for (const key of Array.from(keys)) {
    await deleteR2ObjectByKey(key);
  }
  invalidateR2IndexCache();
  return { deleted: true };
}

export function resolveR2ProductImageUrls(params: {
  barcode: string;
  dbImageUrls?: string | null;
  r2Index?: Map<string, R2ProductImageEntry>;
  dbOverride?: string | null;
}): {
  primaryUrl: string | null;
  candidates: string[];
  source: 'r2_index' | 'db_url' | 'r2_convention' | 'none';
} {
  const publicBaseUrl = getEffectiveR2PublicBaseUrl(params.dbOverride);
  const cleanBarcode = String(params.barcode || '').trim();
  const candidates: string[] = [];

  const indexed = params.r2Index?.get(cleanBarcode);
  if (indexed?.url) {
    candidates.push(indexed.url);
  }

  if (params.dbImageUrls && params.dbImageUrls.trim().length > 0) {
    const raw = params.dbImageUrls.trim();
    let parsedUrls: string[] = [];
    try {
      if (raw.startsWith('[')) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          parsedUrls = arr.filter((u): u is string => typeof u === 'string');
        }
      } else {
        parsedUrls = raw.split(',').map((s) => s.trim()).filter(Boolean);
      }
    } catch {
      parsedUrls = [raw];
    }

    for (const u of parsedUrls) {
      if (!u || u.includes(LEGACY_PLACEHOLDER_HOST)) continue;
      if (/^https?:\/\//i.test(u)) {
        if (!candidates.includes(u)) candidates.push(u);
      } else if (publicBaseUrl) {
        const resolved = buildPublicUrl(publicBaseUrl, u);
        if (!candidates.includes(resolved)) candidates.push(resolved);
      }
    }
  }

  if (indexed?.url) {
    return { primaryUrl: indexed.url, candidates, source: 'r2_index' };
  }
  if (candidates.length > 0) {
    return { primaryUrl: candidates[0], candidates, source: 'db_url' };
  }

  if (publicBaseUrl && cleanBarcode) {
    const safe = sanitizeBarcodeKey(cleanBarcode);
    if (safe) {
      const convention = [
        `${publicBaseUrl}/products/${safe}.webp`,
        `${publicBaseUrl}/products/${safe}.png`,
        `${publicBaseUrl}/products/${safe}.jpg`,
      ];
      return {
        primaryUrl: convention[0],
        candidates: convention,
        source: 'r2_convention',
      };
    }
  }

  return { primaryUrl: null, candidates: [], source: 'none' };
}
