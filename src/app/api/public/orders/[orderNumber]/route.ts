import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import {
  getCustomerDisplayName,
  ONLINE_ORDER_STATUS_LABELS_AR,
} from '@/lib/server/orderStatus';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: { orderNumber: string } }
) {
  try {
    const raw = decodeURIComponent(String(context.params?.orderNumber || '')).trim();
    if (!raw) {
      return NextResponse.json(
        { success: false, message: 'رقم الطلب مطلوب' },
        { status: 400 }
      );
    }

    const candidates = raw.startsWith('#') ? [raw, raw.slice(1)] : [raw, `#${raw}`];
    let order: any = null;

    for (const candidate of candidates) {
      order = await prisma.order.findUnique({
        where: { orderNumber: candidate },
        include: {
          customer: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
          items: {
            include: {
              product: { select: { id: true, name: true, barcode: true, weightUnit: true } },
            },
          },
        },
      });
      if (order) break;
    }

    if (!order) {
      return NextResponse.json(
        { success: false, message: 'رقم الطلب غير موجود' },
        { status: 404 }
      );
    }

    const setting = await prisma.storefrontSetting
      .findUnique({ where: { id: 'default' } })
      .catch(() => null);

    const orderSource = order.orderSource ?? 'POS';
    const fulfillmentType = order.fulfillmentType ?? 'DELIVERY';
    const isPickup = fulfillmentType === 'PICKUP';
    const orderStatus =
      order.orderStatus ??
      (order.isReturned ? 'CANCELLED' : orderSource === 'ONLINE' ? 'PENDING' : 'DELIVERED');
    const orderStatusLabel =
      isPickup && orderStatus === 'OUT_FOR_DELIVERY'
        ? 'جاهز للاستلام من الفرع'
        : isPickup && orderStatus === 'DELIVERED'
        ? 'تم الاستلام من الفرع'
        : ONLINE_ORDER_STATUS_LABELS_AR[orderStatus] ?? orderStatus;
    const totalAmount = Number(order.totalAmount);
    const walletAmountUsed = Number(order.walletAmountUsed ?? 0);
    const items = (order.items || []).map((it: any) => ({
      id: it.id,
      productId: it.productId,
      productName: it.product?.name || 'صنف وفرة ماركت',
      barcode: it.product?.barcode,
      weightUnit: it.product?.weightUnit ?? null,
      quantity: Number(it.quantity),
      unitPrice: Number(it.unitPrice),
      lineTotal: Number((Number(it.unitPrice) * it.quantity).toFixed(2)),
    }));
    const subtotal = Number(
      items.reduce((s: number, it: any) => s + it.lineTotal, 0).toFixed(2)
    );

    return NextResponse.json({
      success: true,
      data: {
        id: order.id,
        orderNumber: order.orderNumber,
        orderSource,
        fulfillmentType,
        orderStatus,
        orderStatusLabel,
        statusUpdatedAt: order.statusUpdatedAt ?? order.createdAt,
        statusHistory: (order.statusHistory || []).map((log: any) => ({
          id: log.id,
          status: log.status,
          statusLabel:
            isPickup && log.status === 'OUT_FOR_DELIVERY'
              ? 'جاهز للاستلام من الفرع'
              : isPickup && log.status === 'DELIVERED'
              ? 'تم الاستلام من الفرع'
              : ONLINE_ORDER_STATUS_LABELS_AR[log.status] ?? log.status,
          note: log.note ?? null,
          updatedBy: log.updatedBy ?? null,
          createdAt: log.createdAt,
        })),
        customerId: order.customerId ?? null,
        customerCode: order.customer?.customerCode ?? null,
        customerFormattedCode: order.customer?.customerCode
          ? `C-${order.customer.customerCode}`
          : null,
        customerName: order.customer
          ? getCustomerDisplayName(order.customer)
          : 'عميل أونلاين',
        customerPhone: order.customer?.phone ?? '',
        deliveryAddress: order.deliveryAddress ?? '',
        deliveryNotes: order.deliveryNotes ?? null,
        deliveryFee: Number(order.deliveryFee ?? 0),
        assignedDriver: order.assignedDriver ?? null,
        estimatedDelivery: isPickup
          ? setting?.pickupEta || '15 - 20 دقيقة'
          : setting?.deliveryEta || '30 - 45 دقيقة',
        subtotal,
        discountFromPoints: Number(order.discountFromPoints ?? 0),
        walletAmountUsed,
        totalAmount,
        paidAmount: Number(order.paidAmount ?? totalAmount),
        cashDueOnDelivery: Number(Math.max(0, totalAmount - walletAmountUsed).toFixed(2)),
        pointsEarned: Number(order.pointsEarned ?? 0),
        pointsRedeemed: Number(order.pointsRedeemed ?? 0),
        customerPointsBalance: order.customer
          ? Number(order.customer.pointsBalance)
          : null,
        customerWalletBalance: order.customer
          ? Number(order.customer.walletBalance)
          : null,
        currency: 'ج.م',
        paymentMethod: order.paymentMethod,
        isReturned: Boolean(order.isReturned),
        createdAt: order.createdAt,
        items,
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر جلب تفاصيل الطلب' },
      { status: 500 }
    );
  }
}
