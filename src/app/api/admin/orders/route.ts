import { NextRequest, NextResponse } from 'next/server';
import { OnlineOrderStatus, OrderSource, Prisma } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { getAdminSessionFromCookies } from '@/lib/server/adminAuth';
import {
  getCustomerDisplayName,
  ONLINE_ORDER_STATUS_LABELS_AR,
} from '@/lib/server/orderStatus';

export const dynamic = 'force-dynamic';

function roundQty(v: number): number {
  return Number((Number(v) || 0).toFixed(3));
}

interface StockShortageItem {
  productId: string;
  productName: string;
  barcode: string | null;
  requestedQty: number;
  availableQty: number;
}

async function computePendingShortages(
  pendingOrders: Array<{
    id: string;
    orderNumber: string;
    orderStatus: OnlineOrderStatus;
    stockDeducted: boolean;
    items: Array<{
      productId: string;
      quantity: number;
      product: { id: string; name: string; barcode: string } | null;
    }>;
  }>,
  client: typeof prisma | Prisma.TransactionClient = prisma
): Promise<Map<string, StockShortageItem[]>> {
  const unconfirmed = pendingOrders.filter(
    (o) => o.orderStatus === OnlineOrderStatus.PENDING && o.stockDeducted === false
  );
  const map = new Map<string, StockShortageItem[]>();
  if (unconfirmed.length === 0) return map;

  const productIds = Array.from(
    new Set(unconfirmed.flatMap((o) => o.items.map((it) => it.productId)))
  );
  if (productIds.length === 0) return map;

  const grouped = await client.productBatch.groupBy({
    by: ['productId'],
    where: { productId: { in: productIds }, quantity: { gt: 0 } },
    _sum: { quantity: true },
  });

  const stockByProductId = new Map<string, number>();
  for (const row of grouped) {
    stockByProductId.set(row.productId, roundQty(Number(row._sum.quantity ?? 0)));
  }

  for (const ord of unconfirmed) {
    const reqByProd = new Map<
      string,
      { qty: number; name: string; barcode: string | null }
    >();
    for (const it of ord.items) {
      const prev = reqByProd.get(it.productId);
      reqByProd.set(it.productId, {
        qty: (prev?.qty || 0) + Number(it.quantity),
        name: it.product?.name || prev?.name || 'صنف',
        barcode: it.product?.barcode ?? prev?.barcode ?? null,
      });
    }

    const shortages: StockShortageItem[] = [];
    for (const [productId, req] of Array.from(reqByProd.entries())) {
      const availableQty = stockByProductId.get(productId) ?? 0;
      if (availableQty + 0.0001 < req.qty) {
        shortages.push({
          productId,
          productName: req.name,
          barcode: req.barcode,
          requestedQty: req.qty,
          availableQty,
        });
      }
    }
    if (shortages.length > 0) {
      map.set(ord.id, shortages);
    }
  }

  return map;
}

export async function GET(req: NextRequest) {
  if (!getAdminSessionFromCookies()) {
    return NextResponse.json({ success: false, message: 'غير مصرح' }, { status: 401 });
  }
  try {
    const rawStatus = (req.nextUrl.searchParams.get('status') || 'ACTIVE')
      .trim()
      .toUpperCase();
    const search = (req.nextUrl.searchParams.get('search') || '').trim();

    const validStatuses: OnlineOrderStatus[] = [
      OnlineOrderStatus.PENDING,
      OnlineOrderStatus.CONFIRMED,
      OnlineOrderStatus.PREPARING,
      OnlineOrderStatus.OUT_FOR_DELIVERY,
      OnlineOrderStatus.DELIVERED,
      OnlineOrderStatus.CANCELLED,
    ];

    const statusWhere: Prisma.OrderWhereInput =
      rawStatus === 'ACTIVE'
        ? {
            orderStatus: {
              in: [
                OnlineOrderStatus.PENDING,
                OnlineOrderStatus.CONFIRMED,
                OnlineOrderStatus.PREPARING,
                OnlineOrderStatus.OUT_FOR_DELIVERY,
              ],
            },
          }
        : validStatuses.includes(rawStatus as OnlineOrderStatus)
        ? { orderStatus: rawStatus as OnlineOrderStatus }
        : {};

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      orders,
      statusGroups,
      allPendingUnconfirmed,
      todayOnlineAgg,
      onlineProductsCount,
      activeOffersCount,
    ] = await Promise.all([
      prisma.order.findMany({
        where: {
          orderSource: OrderSource.ONLINE,
          ...statusWhere,
          ...(search
            ? {
                OR: [
                  { orderNumber: { contains: search, mode: 'insensitive' } },
                  { deliveryAddress: { contains: search, mode: 'insensitive' } },
                  { customer: { phone: { contains: search } } },
                  { customer: { name: { contains: search, mode: 'insensitive' } } },
                ],
              }
            : {}),
        },
        include: {
          customer: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
          items: {
            include: {
              product: { select: { id: true, name: true, barcode: true, weightUnit: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.order.groupBy({
        by: ['orderStatus'],
        where: { orderSource: OrderSource.ONLINE },
        _count: { _all: true },
      }),
      prisma.order.findMany({
        where: {
          orderSource: OrderSource.ONLINE,
          orderStatus: OnlineOrderStatus.PENDING,
          stockDeducted: false,
        },
        include: {
          customer: { select: { name: true, phone: true, customerCode: true } },
          items: {
            include: {
              product: { select: { id: true, name: true, barcode: true, weightUnit: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.order.aggregate({
        where: {
          orderSource: OrderSource.ONLINE,
          orderStatus: { not: OnlineOrderStatus.CANCELLED },
          createdAt: { gte: startOfToday },
        },
        _sum: { totalAmount: true },
        _count: { _all: true },
      }),
      prisma.product.count({ where: { isAvailableOnline: true } }),
      prisma.storefrontOffer.count({
        where: { isActive: true, endsAt: { gt: new Date() } },
      }),
    ]);

    const shortagesMap = await computePendingShortages(allPendingUnconfirmed);

    const stockShortageOrders = allPendingUnconfirmed
      .filter((o) => shortagesMap.has(o.id))
      .map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        customerName: o.customer
          ? getCustomerDisplayName(o.customer)
          : 'عميل أونلاين',
        customerPhone: o.customer?.phone ?? null,
        outOfStockItems: shortagesMap.get(o.id) || [],
      }));

    const counts: Record<string, number> = {
      ALL: 0,
      ACTIVE: 0,
      PENDING: 0,
      CONFIRMED: 0,
      PREPARING: 0,
      OUT_FOR_DELIVERY: 0,
      DELIVERED: 0,
      CANCELLED: 0,
      STOCK_SHORTAGE: stockShortageOrders.length,
    };

    for (const g of statusGroups) {
      const c = Number(g._count._all || 0);
      counts[g.orderStatus] = c;
      counts.ALL += c;
      if (
        g.orderStatus === OnlineOrderStatus.PENDING ||
        g.orderStatus === OnlineOrderStatus.CONFIRMED ||
        g.orderStatus === OnlineOrderStatus.PREPARING ||
        g.orderStatus === OnlineOrderStatus.OUT_FOR_DELIVERY
      ) {
        counts.ACTIVE += c;
      }
    }

    const formatted = orders.map((ord) => {
      const totalAmount = Number(ord.totalAmount);
      const walletAmountUsed = Number(ord.walletAmountUsed ?? 0);
      const stockShortages = shortagesMap.get(ord.id) || [];
      const isPickup = ord.fulfillmentType === 'PICKUP';
      return {
        id: ord.id,
        orderNumber: ord.orderNumber,
        fulfillmentType: ord.fulfillmentType ?? 'DELIVERY',
        orderStatus: ord.orderStatus,
        orderStatusLabel:
          isPickup && ord.orderStatus === 'OUT_FOR_DELIVERY'
            ? 'جاهز للاستلام من الفرع'
            : isPickup && ord.orderStatus === 'DELIVERED'
            ? 'تم الاستلام من الفرع'
            : ONLINE_ORDER_STATUS_LABELS_AR[ord.orderStatus] ?? ord.orderStatus,
        stockDeducted: ord.stockDeducted !== false,
        hasStockShortage: stockShortages.length > 0,
        stockShortages,
        deliveryAddress: ord.deliveryAddress,
        deliveryNotes: ord.deliveryNotes,
        deliveryFee: Number(ord.deliveryFee ?? 0),
        assignedDriver: ord.assignedDriver,
        customerName: ord.customer
          ? getCustomerDisplayName(ord.customer)
          : 'عميل أونلاين',
        customerPhone: ord.customer?.phone ?? null,
        totalAmount,
        walletAmountUsed,
        discountFromPoints: Number(ord.discountFromPoints ?? 0),
        cashDueOnDelivery: Number(Math.max(0, totalAmount - walletAmountUsed).toFixed(2)),
        paymentMethod: ord.paymentMethod,
        createdAt: ord.createdAt,
        statusUpdatedAt: ord.statusUpdatedAt,
        statusHistory: ord.statusHistory.map((log) => ({
          id: log.id,
          status: log.status,
          statusLabel: ONLINE_ORDER_STATUS_LABELS_AR[log.status] ?? log.status,
          note: log.note,
          updatedBy: log.updatedBy,
          createdAt: log.createdAt,
        })),
        items: ord.items.map((it) => ({
          id: it.id,
          productId: it.productId,
          productName: it.product?.name || 'صنف',
          weightUnit: it.product?.weightUnit ?? null,
          quantity: Number(it.quantity),
          unitPrice: Number(it.unitPrice),
          lineTotal: Number((Number(it.unitPrice) * Number(it.quantity)).toFixed(2)),
        })),
      };
    });

    return NextResponse.json({
      success: true,
      data: {
        counts,
        stockShortageOrders,
        stats: {
          todayOnlineOrders: Number(todayOnlineAgg._count._all || 0),
          todayOnlineRevenue: Number(todayOnlineAgg._sum.totalAmount || 0),
          onlineProductsCount,
          activeOffersCount,
        },
        orders: formatted,
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر جلب طلبات المتجر الإلكتروني' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const session = getAdminSessionFromCookies();
  if (!session) {
    return NextResponse.json({ success: false, message: 'غير مصرح' }, { status: 401 });
  }
  try {
    const body = await req.json();
    const orderId = String(body?.orderId || '').trim();
    const nextStatus = String(body?.status || '').trim() as OnlineOrderStatus;
    const validStatuses: OnlineOrderStatus[] = [
      OnlineOrderStatus.PENDING,
      OnlineOrderStatus.CONFIRMED,
      OnlineOrderStatus.PREPARING,
      OnlineOrderStatus.OUT_FOR_DELIVERY,
      OnlineOrderStatus.DELIVERED,
      OnlineOrderStatus.CANCELLED,
    ];
    if (!orderId || !validStatuses.includes(nextStatus)) {
      return NextResponse.json(
        { success: false, message: 'بيانات الحالة غير صالحة' },
        { status: 400 }
      );
    }

    const fulfillmentStatuses: OnlineOrderStatus[] = [
      OnlineOrderStatus.CONFIRMED,
      OnlineOrderStatus.PREPARING,
      OnlineOrderStatus.OUT_FOR_DELIVERY,
      OnlineOrderStatus.DELIVERED,
    ];

    const txResult = await prisma.$transaction(
      async (tx) => {
        const order = await tx.order.findUnique({
          where: { id: orderId },
          include: {
            items: {
              include: {
                product: { select: { id: true, name: true, barcode: true } },
              },
            },
            customer: true,
          },
        });
        if (!order) throw new Error('ORDER_NOT_FOUND');

        const needsStockDeduction =
          fulfillmentStatuses.includes(nextStatus) &&
          order.stockDeducted === false &&
          !order.isReturned;

        const deductedProductIds: string[] = [];

        if (needsStockDeduction) {
          const reqByProduct = new Map<
            string,
            { qty: number; name: string; barcode: string | null; itemIds: string[] }
          >();
          for (const item of order.items) {
            const prev = reqByProduct.get(item.productId);
            reqByProduct.set(item.productId, {
              qty: (prev?.qty || 0) + Number(item.quantity),
              name: item.product?.name || prev?.name || 'صنف',
              barcode: item.product?.barcode ?? prev?.barcode ?? null,
              itemIds: [...(prev?.itemIds || []), item.id],
            });
          }

          const shortages: StockShortageItem[] = [];
          const batchesByProduct = new Map<
            string,
            Array<{ id: string; quantity: number; costPrice: Prisma.Decimal }>
          >();

          for (const [productId, req] of Array.from(reqByProduct.entries())) {
            const batches = await tx.productBatch.findMany({
              where: { productId, quantity: { gt: 0 } },
              orderBy: [{ expiryDate: 'asc' }, { createdAt: 'asc' }],
            });
            const availableQty = roundQty(
              batches.reduce((s, b) => s + Number(b.quantity), 0)
            );
            if (availableQty + 0.0001 < req.qty) {
              shortages.push({
                productId,
                productName: req.name,
                barcode: req.barcode,
                requestedQty: req.qty,
                availableQty,
              });
            } else {
              batchesByProduct.set(productId, batches);
            }
          }

          if (shortages.length > 0) {
            throw new Error(`INSUFFICIENT_STOCK_FOR_CONFIRM:${JSON.stringify(shortages)}`);
          }

          // Deduct FIFO stock atomically now
          for (const [productId, req] of Array.from(reqByProduct.entries())) {
            const batches = batchesByProduct.get(productId) || [];
            let remaining = req.qty;
            let weightedCostSum = 0;
            let totalTaken = 0;

            for (const batch of batches) {
              if (remaining <= 0.0001) break;
              const take = roundQty(Math.min(Number(batch.quantity), remaining));
              if (take <= 0) continue;
              await tx.productBatch.update({
                where: { id: batch.id },
                data: { quantity: Math.max(0, roundQty(Number(batch.quantity) - take)) },
              });
              remaining = Math.max(0, roundQty(remaining - take));
              weightedCostSum += Number(batch.costPrice) * take;
              totalTaken += take;
            }

            deductedProductIds.push(productId);
            const avgCost =
              totalTaken > 0 ? Number((weightedCostSum / totalTaken).toFixed(2)) : 0;
            for (const itemId of req.itemIds) {
              await tx.orderItem.update({
                where: { id: itemId },
                data: { costPrice: new Prisma.Decimal(avgCost.toFixed(2)) },
              });
            }
          }
        }

        const isCancelling =
          nextStatus === OnlineOrderStatus.CANCELLED &&
          order.orderStatus !== OnlineOrderStatus.CANCELLED &&
          !order.isReturned;

        if (isCancelling) {
          // Restore stock ONLY if it was actually deducted!
          if (order.stockDeducted !== false) {
            for (const item of order.items) {
              const qty = Math.max(0, item.quantity - (item.returnedQuantity ?? 0));
              if (qty <= 0) continue;
              const batch = await tx.productBatch.findFirst({
                where: { productId: item.productId },
                orderBy: { expiryDate: 'asc' },
              });
              if (batch) {
                await tx.productBatch.update({
                  where: { id: batch.id },
                  data: { quantity: batch.quantity + qty },
                });
              }
              await tx.orderItem.update({
                where: { id: item.id },
                data: { returnedQuantity: item.quantity },
              });
            }
          }

          if (order.customerId && order.customer) {
            const nextPoints = Math.max(
              0,
              order.customer.pointsBalance - order.pointsEarned + order.pointsRedeemed
            );
            const walletUsed = Number(order.walletAmountUsed ?? 0);
            const nextWallet = Number(
              (Number(order.customer.walletBalance) + walletUsed).toFixed(2)
            );
            await tx.customer.update({
              where: { id: order.customerId },
              data: {
                pointsBalance: nextPoints,
                walletBalance: new Prisma.Decimal(nextWallet.toFixed(2)),
              },
            });
            if (walletUsed > 0) {
              await tx.walletTransaction.create({
                data: {
                  customerId: order.customerId,
                  orderId: order.id,
                  amount: new Prisma.Decimal(walletUsed.toFixed(2)),
                  balanceAfter: new Prisma.Decimal(nextWallet.toFixed(2)),
                  type: 'REFUND_CREDIT',
                  description: `استرداد رصيد المحفظة بعد إلغاء الطلب ${order.orderNumber}`,
                },
              });
            }
          }
        }

        await tx.orderStatusLog.create({
          data: {
            orderId: order.id,
            status: nextStatus,
            note:
              String(body?.note || '').trim() ||
              (needsStockDeduction
                ? `${ONLINE_ORDER_STATUS_LABELS_AR[nextStatus] || nextStatus} وتم خصم المخزون`
                : ONLINE_ORDER_STATUS_LABELS_AR[nextStatus] || nextStatus),
            updatedBy: `${session.name} (إدارة الموقع)`,
          },
        });

        const updated = await tx.order.update({
          where: { id: order.id },
          data: {
            orderStatus: nextStatus,
            statusUpdatedAt: new Date(),
            ...(needsStockDeduction ? { stockDeducted: true } : {}),
            ...(body?.assignedDriver !== undefined
              ? { assignedDriver: String(body.assignedDriver || '').trim() || null }
              : {}),
            ...(isCancelling ? { isReturned: true } : {}),
          },
        });

        // Automatically find any other PENDING orders that just ran out of stock!
        let affectedPendingOrders: Array<{
          id: string;
          orderNumber: string;
          customerName: string;
          customerPhone: string | null;
          outOfStockItems: StockShortageItem[];
        }> = [];

        if (needsStockDeduction && deductedProductIds.length > 0) {
          const competingPending = await tx.order.findMany({
            where: {
              id: { not: order.id },
              orderSource: OrderSource.ONLINE,
              orderStatus: OnlineOrderStatus.PENDING,
              stockDeducted: false,
              items: { some: { productId: { in: deductedProductIds } } },
            },
            include: {
              customer: { select: { name: true, phone: true, customerCode: true } },
              items: {
                include: {
                  product: { select: { id: true, name: true, barcode: true } },
                },
              },
            },
            orderBy: { createdAt: 'asc' },
          });

          if (competingPending.length > 0) {
            const shortagesMap = await computePendingShortages(competingPending, tx);
            affectedPendingOrders = competingPending
              .filter((o) => shortagesMap.has(o.id))
              .map((o) => ({
                id: o.id,
                orderNumber: o.orderNumber,
                customerName: o.customer
                  ? getCustomerDisplayName(o.customer)
                  : 'عميل أونلاين',
                customerPhone: o.customer?.phone ?? null,
                outOfStockItems: shortagesMap.get(o.id) || [],
              }));
          }
        }

        return { updated, stockJustDeducted: needsStockDeduction, affectedPendingOrders };
      },
      { maxWait: 15000, timeout: 30000 }
    );

    const affectedCount = txResult.affectedPendingOrders.length;
    const baseMsg = `تم تحديث حالة الطلب ${txResult.updated.orderNumber} إلى "${ONLINE_ORDER_STATUS_LABELS_AR[nextStatus]}"`;
    const message =
      affectedCount > 0
        ? `${baseMsg} — ⚠️ تنبيه مخزون: يوجد ${affectedCount} طلب معلق آخر أصبح به أصناف غير متوفرة!`
        : baseMsg;

    return NextResponse.json({
      success: true,
      message,
      data: {
        ...txResult.updated,
        stockJustDeducted: txResult.stockJustDeducted,
        affectedPendingOrders: txResult.affectedPendingOrders,
      },
    });
  } catch (err: unknown) {
    if (err instanceof Error) {
      if (err.message === 'ORDER_NOT_FOUND') {
        return NextResponse.json(
          { success: false, message: 'الطلب غير موجود' },
          { status: 404 }
        );
      }
      if (err.message.startsWith('INSUFFICIENT_STOCK_FOR_CONFIRM:')) {
        let insufficientItems: StockShortageItem[] = [];
        try {
          insufficientItems = JSON.parse(
            err.message.slice('INSUFFICIENT_STOCK_FOR_CONFIRM:'.length)
          );
        } catch {
          insufficientItems = [];
        }
        const summary = insufficientItems
          .map((it) => `${it.productName} (مطلوب ${it.requestedQty} / متاح ${it.availableQty})`)
          .join('، ');
        return NextResponse.json(
          {
            success: false,
            code: 'INSUFFICIENT_STOCK_FOR_CONFIRM',
            message: `لا يمكن تأكيد الطلب لنفاد المخزون: ${summary}`,
            insufficientItems,
          },
          { status: 409 }
        );
      }
    }
    return NextResponse.json(
      { success: false, message: 'تعذر تحديث حالة الطلب' },
      { status: 500 }
    );
  }
}
