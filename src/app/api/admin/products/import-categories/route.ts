import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { prisma } from '@/lib/server/prisma';
import { getAdminSessionFromCookies } from '@/lib/server/adminAuth';

export const dynamic = 'force-dynamic';

type MappedColumn = 'barcode' | 'name' | 'category';

interface ParsedCategoryRow {
  rowNumber: number;
  barcode?: unknown;
  name?: unknown;
  category?: unknown;
}

export type CategoryImportStatus = 'UPDATE' | 'UNCHANGED' | 'NOT_FOUND' | 'EMPTY_CATEGORY';

export interface CategoryImportPreviewRow {
  rowNumber: number;
  barcode: string;
  productId?: string;
  name: string;
  oldCategory: string;
  newCategory: string;
  status: CategoryImportStatus;
}

function normalizeHeaderKey(header: string): MappedColumn | null {
  const clean = header
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const fullLower = header.toLowerCase().trim();

  if (
    clean === 'barcode' ||
    clean === 'الباركود' ||
    clean === 'باركود' ||
    clean === 'كود الصنف' ||
    fullLower.includes('barcode') ||
    fullLower.includes('باركود')
  ) {
    return 'barcode';
  }

  if (
    clean === 'name' ||
    clean === 'product name' ||
    clean === 'اسم الصنف' ||
    clean === 'اسم المنتج' ||
    clean === 'الصنف' ||
    clean === 'المنتج' ||
    fullLower.includes('اسم الصنف') ||
    fullLower.includes('اسم المنتج') ||
    fullLower.includes('product name')
  ) {
    return 'name';
  }

  if (
    clean === 'category' ||
    clean === 'cat' ||
    clean === 'department' ||
    clean === 'dept' ||
    clean === 'group' ||
    clean === 'القسم' ||
    clean === 'قسم' ||
    clean === 'التصنيف' ||
    clean === 'تصنيف' ||
    clean === 'الفئة' ||
    clean === 'فئة' ||
    clean === 'الأقسام' ||
    clean === 'الاقسام' ||
    clean === 'القسم / التصنيف' ||
    fullLower.includes('category') ||
    fullLower.includes('القسم') ||
    fullLower.includes('قسم') ||
    fullLower.includes('التصنيف') ||
    fullLower.includes('تصنيف') ||
    fullLower.includes('الفئة') ||
    fullLower.includes('فئة')
  ) {
    return 'category';
  }

  return null;
}

function extractCellValue(val: unknown): unknown {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if ('result' in obj && obj.result !== undefined) return obj.result;
    if ('text' in obj && obj.text !== undefined) return obj.text;
    if ('richText' in obj && Array.isArray(obj.richText)) {
      return obj.richText.map((rt: { text?: string }) => rt.text ?? '').join('');
    }
  }
  return val;
}

function normalizeBarcodeCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '';
    return Math.trunc(val) === val ? val.toFixed(0) : String(val).trim();
  }
  return String(val)
    .replace(/[\u200E\u200F\uFEFF]/g, '')
    .trim()
    .replace(/\.0+$/, '');
}

function normalizeNameKey(val: unknown): string {
  return String(val ?? '')
    .replace(/[\u200E\u200F\uFEFF]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

async function parseSpreadsheetRows(
  buffer: Buffer,
  originalName: string
): Promise<ParsedCategoryRow[]> {
  if (originalName.toLowerCase().endsWith('.csv')) {
    const content = buffer.toString('utf8').replace(/^\uFEFF/, '');
    const lines = content
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) return [];

    const splitCsvLine = (line: string): string[] => {
      const res: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
          res.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      res.push(cur.trim());
      return res;
    };

    const headers = splitCsvLine(lines[0]).map((h) => normalizeHeaderKey(h));
    const rows: ParsedCategoryRow[] = [];
    for (let i = 1; i < lines.length; i++) {
      const values = splitCsvLine(lines[i]);
      const rowObj: ParsedCategoryRow = { rowNumber: i + 1 };
      let hasAnyValue = false;
      headers.forEach((key, idx) => {
        if (key && values[idx] !== undefined) {
          if (values[idx].trim() !== '') hasAnyValue = true;
          rowObj[key] = values[idx];
        }
      });
      if (hasAnyValue) rows.push(rowObj);
    }
    return rows;
  }

  const workbook = new ExcelJS.Workbook();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await workbook.xlsx.load(buffer as any);
  const worksheet = workbook.worksheets[0];
  if (!worksheet) return [];

  const headerMap = new Map<number, MappedColumn>();
  const firstRow = worksheet.getRow(1);
  firstRow.eachCell((cell, colNumber) => {
    const rawHeader = String(extractCellValue(cell.value) || '').trim();
    const mapped = normalizeHeaderKey(rawHeader);
    if (mapped) {
      headerMap.set(colNumber, mapped);
    }
  });

  if (headerMap.size === 0) return [];

  const rows: ParsedCategoryRow[] = [];
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const rowObj: ParsedCategoryRow = { rowNumber };
    let hasAnyValue = false;
    headerMap.forEach((key, colNumber) => {
      const val = extractCellValue(row.getCell(colNumber).value);
      if (val !== '' && val !== null && val !== undefined) {
        hasAnyValue = true;
      }
      rowObj[key] = val;
    });
    if (hasAnyValue) rows.push(rowObj);
  });

  return rows;
}

export async function GET() {
  if (!getAdminSessionFromCookies()) {
    return NextResponse.json({ success: false, message: 'غير مصرح' }, { status: 401 });
  }

  try {
    const products = await prisma.product.findMany({
      select: { barcode: true, name: true, category: true },
      orderBy: { name: 'asc' },
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Wafra Market';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('أقسام المنتجات', {
      views: [{ rightToLeft: true }],
    });

    sheet.columns = [
      { header: 'الباركود (Barcode)', key: 'barcode', width: 22 },
      { header: 'اسم الصنف (Name)', key: 'name', width: 40 },
      { header: 'القسم / التصنيف (Category)', key: 'category', width: 28 },
    ];
    sheet.getRow(1).font = { bold: true };

    for (const p of products) {
      sheet.addRow({
        barcode: p.barcode,
        name: p.name,
        category: p.category || 'عام',
      });
    }

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const dateTag = new Date().toISOString().slice(0, 10);

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="wafra-products-categories-${dateTag}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر تجهيز ملف إكسيل الأقسام' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!getAdminSessionFromCookies()) {
    return NextResponse.json({ success: false, message: 'غير مصرح' }, { status: 401 });
  }

  try {
    const dryRun = req.nextUrl.searchParams.get('dryRun') === 'true';
    const formData = await req.formData();
    const file = formData.get('file');

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { success: false, message: 'يرجى اختيار ملف إكسيل (.xlsx أو .csv)' },
        { status: 400 }
      );
    }

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.csv')) {
      return NextResponse.json(
        { success: false, message: 'الصيغة المدعومة هي .xlsx أو .csv فقط' },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const parsedRows = await parseSpreadsheetRows(buffer, file.name);

    if (parsedRows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message:
            'الملف المرفوع فارغ أو لا يحتوي على أعمدة صالحة (يجب وجود عمود القسم مع الباركود أو اسم الصنف)',
        },
        { status: 400 }
      );
    }

    const existingProducts = await prisma.product.findMany({
      select: { id: true, barcode: true, name: true, category: true },
    });

    const byBarcode = new Map<string, (typeof existingProducts)[number]>();
    const byExactName = new Map<string, (typeof existingProducts)[number] | null>();

    for (const p of existingProducts) {
      const bKey = normalizeBarcodeCell(p.barcode);
      if (bKey) byBarcode.set(bKey, p);
      const nKey = normalizeNameKey(p.name);
      if (nKey) {
        byExactName.set(nKey, byExactName.has(nKey) ? null : p);
      }
    }

    const rows: CategoryImportPreviewRow[] = parsedRows.map((raw) => {
      const barcode = normalizeBarcodeCell(raw.barcode);
      let existing = barcode ? byBarcode.get(barcode) : undefined;
      if (!existing && raw.name) {
        const nameMatch = byExactName.get(normalizeNameKey(raw.name));
        if (nameMatch) existing = nameMatch;
      }

      const newCategory = String(extractCellValue(raw.category) ?? '').trim();

      if (!existing) {
        return {
          rowNumber: raw.rowNumber,
          barcode,
          name: String(raw.name ?? '').trim() || '-',
          oldCategory: '-',
          newCategory,
          status: 'NOT_FOUND',
        };
      }

      const oldCategory = String(existing.category ?? 'عام').trim() || 'عام';
      if (!newCategory) {
        return {
          rowNumber: raw.rowNumber,
          barcode: existing.barcode,
          productId: existing.id,
          name: existing.name,
          oldCategory,
          newCategory: '',
          status: 'EMPTY_CATEGORY',
        };
      }

      const status: CategoryImportStatus =
        newCategory === oldCategory ? 'UNCHANGED' : 'UPDATE';

      return {
        rowNumber: raw.rowNumber,
        barcode: existing.barcode,
        productId: existing.id,
        name: existing.name,
        oldCategory,
        newCategory,
        status,
      };
    });

    const toUpdate = rows.filter((r) => r.status === 'UPDATE' && r.productId);
    const unchangedCount = rows.filter((r) => r.status === 'UNCHANGED').length;
    const notFoundCount = rows.filter((r) => r.status === 'NOT_FOUND').length;
    const emptyCategoryCount = rows.filter((r) => r.status === 'EMPTY_CATEGORY').length;

    let updatedCount = 0;
    if (!dryRun && toUpdate.length > 0) {
      await prisma.$transaction(
        async (tx) => {
          for (const row of toUpdate) {
            if (!row.productId) continue;
            await tx.product.update({
              where: { id: row.productId },
              data: { category: row.newCategory },
            });
            updatedCount++;
          }
        },
        { maxWait: 30000, timeout: 120000 }
      );
    }

    const message = dryRun
      ? `تم فحص ${rows.length} صف: ${toUpdate.length} سيتم تحديث قسمه، ${unchangedCount} بدون تغيير`
      : `تم تحديث أقسام ${updatedCount} منتج بنجاح`;

    return NextResponse.json({
      success: true,
      message,
      data: {
        dryRun,
        totalRows: rows.length,
        updatedCount: dryRun ? toUpdate.length : updatedCount,
        unchangedCount,
        notFoundCount,
        emptyCategoryCount,
        rows,
      },
    });
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : 'تعذر معالجة ملف الإكسيل';
    return NextResponse.json({ success: false, message: errMsg }, { status: 500 });
  }
}
