import { NextRequest, NextResponse } from 'next/server';
import {
  FulfillmentType,
  OnlineOrderStatus,
  OrderSource,
  PaymentMethod,
  Prisma,
} from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import {
  getCustomerDisplayName,
  ONLINE_ORDER_STATUS_LABELS_AR,
} from '@/lib/server/orderStatus';
import {
  DEFAULT_DELIVERY_ZONES,
  resolveDbOfferPrice,
  safeJsonParse,
} from '@/lib/server/cmsDefaults';
import { isWeighedProduct } from '@/lib/weight';
import { evaluateStorefrontBundles } from '@/lib/bundles';

export const dynamic = 'force-dynamic';

function roundMoney(v: number): number {
  return Number((Number(v) || 0).toFixed(2));
}

function roundQty(v: number): number {
  return Number((Number(v) || 0).toFixed(3));
}

function formatOrderResponse(ord: any, customer: any, defaultEta: string, pickupEta = '15 - 20 دقيقة') {
  const orderSource = ord.orderSource ?? 'POS';
  const fulfillmentType = ord.fulfillmentType ?? 'DELIVERY';
  const isPickup = fulfillmentType === 'PICKUP';
  const orderStatus =
    ord.orderStatus ??
    (ord.isReturned ? 'CANCELLED' : orderSource === 'ONLINE' ? 'PENDING' : 'DELIVERED');
  const statusLabel =
    isPickup && orderStatus === 'OUT_FOR_DELIVERY'
      ? 'جاهز للاستلام من الفرع'
      : isPickup && orderStatus === 'DELIVERED'
      ? 'تم الاستلام من الفرع'
      : ONLINE_ORDER_STATUS_LABELS_AR[orderStatus] ?? orderStatus;
  const totalAmount = Number(ord.totalAmount);
  const walletAmountUsed = Number(ord.walletAmountUsed ?? 0);
  const deliveryFee = Number(ord.deliveryFee ?? 0);
  const items = (ord.items || []).map((it: any) => ({
    id: it.id,
    productId: it.productId,
    productName: it.product?.name || 'صنف وفرة ماركت',
    barcode: it.product?.barcode,
    weightUnit: it.product?.weightUnit ?? null,
    quantity: Number(it.quantity),
    unitPrice: Number(it.unitPrice),
    lineTotal: roundMoney(Number(it.unitPrice) * it.quantity),
  }));
  const subtotal = roundMoney(items.reduce((s: number, it: any) => s + it.lineTotal, 0));

  return {
    id: ord.id,
    orderNumber: ord.orderNumber,
    orderSource,
    fulfillmentType,
    orderStatus,
    orderStatusLabel: statusLabel,
    statusUpdatedAt: ord.statusUpdatedAt ?? ord.createdAt,
    statusHistory: (ord.statusHistory || []).map((log: any) => ({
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
    customerId: customer?.id ?? ord.customerId ?? null,
    customerCode: customer?.customerCode ?? null,
    customerFormattedCode: customer?.customerCode ? `C-${customer.customerCode}` : null,
    customerName: customer ? getCustomerDisplayName(customer) : 'عميل أونلاين',
    customerPhone: customer?.phone ?? '',
    deliveryAddress: ord.deliveryAddress ?? '',
    deliveryNotes: ord.deliveryNotes ?? null,
    deliveryFee,
    assignedDriver: ord.assignedDriver ?? null,
    estimatedDelivery: isPickup ? pickupEta : defaultEta,
    subtotal,
    discountFromPoints: Number(ord.discountFromPoints ?? 0),
    walletAmountUsed,
    totalAmount,
    paidAmount: Number(ord.paidAmount ?? totalAmount),
    cashDueOnDelivery: roundMoney(Math.max(0, totalAmount - walletAmountUsed)),
    pointsEarned: Number(ord.pointsEarned ?? 0),
    pointsRedeemed: Number(ord.pointsRedeemed ?? 0),
    customerPointsBalance: customer ? Number(customer.pointsBalance) : null,
    customerWalletBalance: customer ? Number(customer.walletBalance) : null,
    currency: 'ج.م',
    paymentMethod: ord.paymentMethod,
    isReturned: Boolean(ord.isReturned),
    createdAt: ord.createdAt,
    items,
  };
}

/**
 * GET /api/public/orders?phone=01xxxxxxxxx
 * Returns live orders & real-time dynamic statuses from the shared database.
 */
export async function GET(req: NextRequest) {
  try {
    const phone = (req.nextUrl.searchParams.get('phone') || '').trim();
    if (!phone || phone.length < 4) {
      return NextResponse.json({ success: true, data: [] });
    }

    const [customer, setting] = await Promise.all([
      prisma.customer.findUnique({
        where: { phone },
        include: {
          orders: {
            orderBy: { createdAt: 'desc' },
            take: 20,
            include: {
              statusHistory: { orderBy: { createdAt: 'asc' } },
              items: {
                include: {
                  product: { select: { id: true, name: true, barcode: true, weightUnit: true } },
                },
              },
            },
          },
        },
      }),
      prisma.storefrontSetting.findUnique({ where: { id: 'default' } }).catch(() => null),
    ]);

    if (!customer) {
      return NextResponse.json({ success: true, data: [] });
    }

    const defaultEta = setting?.deliveryEta || '30 - 45 دقيقة';
    const pickupEta = setting?.pickupEta || '15 - 20 دقيقة';
    const data = customer.orders.map((ord) =>
      formatOrderResponse(ord, customer, defaultEta, pickupEta)
    );

    return NextResponse.json({ success: true, data });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر جلب سجل الطلبات من قاعدة البيانات' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/public/orders
 * Atomic FIFO online order creation directly in the shared Supabase PostgreSQL database.
 */
export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, message: 'بيانات الطلب غير صالحة' },
      { status: 400 }
    );
  }

  const customerPhone = String(body?.customerPhone || '').trim();
  const customerName =
    typeof body?.customerName === 'string' && body.customerName.trim().length > 0
      ? body.customerName.trim()
      : null;
  const fulfillmentType: FulfillmentType =
    body?.fulfillmentType === 'PICKUP'
      ? FulfillmentType.PICKUP
      : FulfillmentType.DELIVERY;
  const isPickup = fulfillmentType === FulfillmentType.PICKUP;
  const rawDeliveryAddress = String(body?.deliveryAddress || '').trim();
  const deliveryNotes =
    typeof body?.deliveryNotes === 'string' && body.deliveryNotes.trim().length > 0
      ? body.deliveryNotes.trim()
      : null;
  const itemsInput = Array.isArray(body?.items) ? body.items : [];

  if (customerPhone.length < 8) {
    return NextResponse.json(
      { success: false, message: 'رقم الموبايل مطلوب (8 أرقام على الأقل)' },
      { status: 400 }
    );
  }
  if (!isPickup && rawDeliveryAddress.length < 3) {
    return NextResponse.json(
      { success: false, message: 'عنوان التوصيل بالتفصيل مطلوب' },
      { status: 400 }
    );
  }
  if (itemsInput.length === 0) {
    return NextResponse.json(
      { success: false, message: 'يجب أن تحتوي السلة على صنف واحد على الأقل' },
      { status: 400 }
    );
  }

  try {
    const setting = await prisma.storefrontSetting
      .findUnique({ where: { id: 'default' } })
      .catch(() => null);

    if (setting && setting.isOpen === false) {
      return NextResponse.json(
        {
          success: false,
          message: 'المتجر الإلكتروني مغلق حالياً لاستقبال الطلبات، يرجى المحاولة لاحقاً',
        },
        { status: 409 }
      );
    }

    if (isPickup && setting && setting.pickupEnabled === false) {
      return NextResponse.json(
        { success: false, message: 'خيار الاستلام من الفرع غير متاح حالياً' },
        { status: 409 }
      );
    }

    const deliveryAddress = isPickup
      ? `استلام من الفرع${
          setting?.storePickupAddress ? ` — ${setting.storePickupAddress}` : ' — وفرة ماركت'
        }`
      : rawDeliveryAddress;

    let appliedDeliveryFee = isPickup ? 0 : setting ? Number(setting.deliveryFee) : 0;
    const freeDeliveryThreshold = setting ? Number(setting.freeDeliveryThreshold) : 0;
    const minOrderAmount = setting ? Number(setting.minOrderAmount) : 0;
    let defaultEta = setting?.deliveryEta || '30 - 45 دقيقة';
    const pickupEta = setting?.pickupEta || '15 - 20 دقيقة';

    if (!isPickup && body?.deliveryZoneId) {
      const zones = safeJsonParse(setting?.deliveryZonesJson, DEFAULT_DELIVERY_ZONES);
      const matchedZone = Array.isArray(zones)
        ? zones.find((z: any) => z?.id === body.deliveryZoneId && z?.isActive !== false)
        : null;
      if (matchedZone) {
        const zoneFee = Number(matchedZone.fee || 0);
        if (zoneFee > 0) {
          appliedDeliveryFee = zoneFee;
        }
        if (matchedZone.eta) defaultEta = matchedZone.eta;
      }
    }

    const nowForOffers = new Date();
    const activeOffers = await prisma.storefrontOffer
      .findMany({
        where: {
          isActive: true,
          startsAt: { lte: nowForOffers },
          endsAt: { gt: nowForOffers },
        },
      })
      .catch(() => []);
    const paymentMethod: PaymentMethod =
      body?.paymentMethod === 'CARD' ? PaymentMethod.CARD : PaymentMethod.CASH;
    const useWallet =
      body?.paymentMethod === 'WALLET' || Boolean(body?.useWallet);

    const result = await prisma.$transaction(
      async (tx) => {
        // 1. Resolve active or latest shift
        let shift = await tx.shift.findFirst({
          where: { closedAt: null },
          orderBy: { openedAt: 'desc' },
        });
        if (!shift) {
          shift = await tx.shift.findFirst({ orderBy: { openedAt: 'desc' } });
        }
        if (!shift) {
          const fallbackUser = await tx.user.findFirst({
            orderBy: { createdAt: 'asc' },
          });
          if (!fallbackUser) throw new Error('SHIFT_CLOSED_OR_INVALID');
          shift = await tx.shift.create({
            data: {
              cashierId: fallbackUser.id,
              startingCash: new Prisma.Decimal('0.00'),
            },
          });
        }

        // 2. Validate items & deduct FIFO stock
        let orderSubtotal = 0;
        const orderItemsToCreate: Array<{
          productId: string;
          quantity: number;
          unitPrice: Prisma.Decimal;
          costPrice: Prisma.Decimal;
        }> = [];

        for (const reqItem of itemsInput) {
          const productId = String(reqItem?.productId || '').trim();
          const rawQty = Number(reqItem?.quantity || 0);
          if (!productId || !Number.isFinite(rawQty) || rawQty <= 0) {
            throw new Error('INVALID_ITEM');
          }

          const product = await tx.product.findUnique({ where: { id: productId } });
          if (!product) throw new Error(`PRODUCT_NOT_FOUND:${productId}`);
          if (product.isAvailableOnline === false) {
            throw new Error(`PRODUCT_NOT_AVAILABLE_ONLINE:${product.name}`);
          }

          const weighed = isWeighedProduct({ weightUnit: product.weightUnit });
          const qty = weighed ? roundQty(rawQty) : Math.floor(rawQty);
          if ((weighed && qty < 0.005) || (!weighed && qty <= 0)) {
            throw new Error('INVALID_ITEM');
          }

          const batches = await tx.productBatch.findMany({
            where: { productId, quantity: { gt: 0 } },
            orderBy: [{ expiryDate: 'asc' }, { createdAt: 'asc' }],
          });
          const totalAvailable = roundQty(
            batches.reduce((s, b) => s + Number(b.quantity), 0)
          );
          if (totalAvailable + 0.0001 < qty) {
            throw new Error(`INSUFFICIENT_STOCK:${product.name}`);
          }

          const offerPrice = resolveDbOfferPrice(
            Number(product.retailPrice),
            activeOffers,
            product.id,
            nowForOffers
          );
          const effectiveUnitPrice = offerPrice.effectivePrice;
          const lineTotalEgp = roundMoney(qty * effectiveUnitPrice);
          const minWeightAmt = Number((product as any).minWeightOrderAmount ?? 0);
          if (weighed && minWeightAmt > 0 && lineTotalEgp + 0.05 < minWeightAmt) {
            throw new Error(
              `MIN_WEIGHT_ORDER_AMOUNT:${product.name}:${minWeightAmt.toFixed(2)}`
            );
          }

          const unitPriceDecimal = new Prisma.Decimal(effectiveUnitPrice.toFixed(2));
          const estimatedCostPrice =
            batches[0]?.costPrice ??
            new Prisma.Decimal((effectiveUnitPrice * 0.8).toFixed(2));

          // Do NOT deduct ProductBatch yet — stock is deducted atomically when Admin confirms!
          orderSubtotal += lineTotalEgp;
          orderItemsToCreate.push({
            productId: product.id,
            quantity: qty,
            unitPrice: unitPriceDecimal,
            costPrice: estimatedCostPrice,
          });
        }

        orderSubtotal = roundMoney(orderSubtotal);

        // Apply active promotional bundle/combo offers server-side
        const rawActiveBundles = await tx.bundleOffer
          .findMany({
            where: {
              isActive: true,
              startsAt: { lte: nowForOffers },
              endsAt: { gt: nowForOffers },
            },
            include: { items: true },
          })
          .catch(() => []);

        if (rawActiveBundles.length > 0 && orderItemsToCreate.length > 0) {
          const normalizedBundles = rawActiveBundles.map((b) => ({
            id: b.id,
            title: b.title,
            description: b.description ?? null,
            bundlePrice: Number(b.bundlePrice),
            startsAt: b.startsAt.toISOString(),
            endsAt: b.endsAt.toISOString(),
            isActive: Boolean(b.isActive),
            items: b.items.map((it) => ({
              id: it.id,
              productId: it.productId,
              quantity: Number(it.quantity),
            })),
          }));

          const bundleEval = evaluateStorefrontBundles(
            orderItemsToCreate.map((it) => ({
              productId: it.productId,
              quantity: it.quantity,
              unitPrice: Number(it.unitPrice),
            })),
            normalizedBundles,
            nowForOffers
          );

          if (bundleEval.totalBundleDiscount > 0) {
            const valueByProduct = new Map<string, number>();
            for (const it of orderItemsToCreate) {
              valueByProduct.set(
                it.productId,
                (valueByProduct.get(it.productId) || 0) + it.quantity * Number(it.unitPrice)
              );
            }
            for (const it of orderItemsToCreate) {
              const disc = bundleEval.productDiscountMap[it.productId] || 0;
              const totVal = valueByProduct.get(it.productId) || 0;
              const origUnit = Number(it.unitPrice);
              if (disc > 0 && totVal > 0 && it.quantity > 0) {
                const lineOrig = origUnit * it.quantity;
                const lineDisc = (lineOrig / totVal) * disc;
                const nextUnit = Math.max(0.01, roundMoney((lineOrig - lineDisc) / it.quantity));
                it.unitPrice = new Prisma.Decimal(nextUnit.toFixed(2));
              }
            }
            orderSubtotal = bundleEval.discountedSubtotal;
          }
        }

        if (minOrderAmount > 0 && orderSubtotal < minOrderAmount) {
          throw new Error(`MIN_ORDER_AMOUNT:${minOrderAmount.toFixed(2)}`);
        }

        const effectiveDeliveryFee = isPickup
          ? 0
          : freeDeliveryThreshold > 0 && orderSubtotal >= freeDeliveryThreshold
          ? 0
          : appliedDeliveryFee;

        // 3. Generate unique #ORD-XXXX number
        const existingCount = await tx.order.count();
        const seqNum = 1080 + existingCount;
        let orderNumber = `#ORD-${seqNum}`;
        const collision = await tx.order.findUnique({ where: { orderNumber } });
        if (collision) {
          orderNumber = `#ORD-${seqNum}-${Math.floor(10 + Math.random() * 90)}`;
        }

        // 4. Customer lookup/creation & loyalty/wallet calculation
        let customer = await tx.customer.findUnique({
          where: { phone: customerPhone },
        });
        if (!customer) {
          const maxCodeAgg = await tx.customer.aggregate({
            _max: { customerCode: true },
          });
          const nextCode = Math.max(1001, (maxCodeAgg._max.customerCode ?? 1000) + 1);
          customer = await tx.customer.create({
            data: {
              customerCode: nextCode,
              name: customerName,
              phone: customerPhone,
              pointsBalance: 0,
              walletBalance: new Prisma.Decimal('0.00'),
              totalSpent: new Prisma.Decimal('0.00'),
            },
          });
        } else if (customerName && !customer.name) {
          customer = await tx.customer.update({
            where: { id: customer.id },
            data: { name: customerName },
          });
        }

        const loyaltyCfg = await tx.loyaltySetting
          .findUnique({ where: { id: 'default' } })
          .catch(() => null);
        const isLoyaltyEnabled = loyaltyCfg ? Boolean(loyaltyCfg.isEnabled) : true;
        const spendPerPoint = loyaltyCfg ? Number(loyaltyCfg.spendAmountPerPoint) : 10;
        const blockPoints = loyaltyCfg ? Number(loyaltyCfg.redemptionPointsBlock) : 100;
        const blockDiscount = loyaltyCfg ? Number(loyaltyCfg.redemptionDiscountAmount) : 10;
        const minRedeem = loyaltyCfg ? Number(loyaltyCfg.minPointsToRedeem) : 50;
        const maxCapPct = loyaltyCfg ? Number(loyaltyCfg.maxDiscountCapPercent) : 50;

        let pointsRedeemed = 0;
        let discountFromPoints = 0;
        const wantsRedeem = Boolean(body?.redeemPoints);
        if (
          wantsRedeem &&
          isLoyaltyEnabled &&
          customer.pointsBalance >= minRedeem &&
          blockPoints > 0 &&
          blockDiscount > 0
        ) {
          const valPerPoint = blockDiscount / blockPoints;
          const maxDiscount = roundMoney((orderSubtotal * maxCapPct) / 100);
          const maxPointsByCap = Math.floor(maxDiscount / valPerPoint);
          const candidate =
            typeof body?.redeemPoints === 'number'
              ? Math.min(body.redeemPoints, customer.pointsBalance, maxPointsByCap)
              : Math.min(customer.pointsBalance, maxPointsByCap);
          if (candidate >= minRedeem) {
            pointsRedeemed = candidate;
            discountFromPoints = roundMoney(pointsRedeemed * valPerPoint);
          }
        }

        const afterPoints = roundMoney(Math.max(0, orderSubtotal - discountFromPoints));
        const finalTotal = roundMoney(afterPoints + effectiveDeliveryFee);
        const pointsEarned =
          isLoyaltyEnabled && spendPerPoint > 0
            ? Math.floor(afterPoints / spendPerPoint)
            : 0;

        const walletBefore = Number(customer.walletBalance);
        let walletAmountUsed =
          body?.walletAmountUsed !== undefined
            ? roundMoney(Number(body.walletAmountUsed))
            : useWallet
            ? roundMoney(Math.min(walletBefore, finalTotal))
            : 0;

        if (walletAmountUsed > walletBefore + 0.001) {
          throw new Error('INSUFFICIENT_WALLET_BALANCE');
        }
        if (walletAmountUsed > finalTotal) {
          walletAmountUsed = finalTotal;
        }

        const cashDueOnDelivery = roundMoney(Math.max(0, finalTotal - walletAmountUsed));
        const now = new Date();

        const createdOrder = await tx.order.create({
          data: {
            orderNumber,
            orderSource: OrderSource.ONLINE,
            fulfillmentType,
            orderStatus: OnlineOrderStatus.PENDING,
            stockDeducted: false,
            deliveryAddress,
            deliveryNotes,
            deliveryFee: new Prisma.Decimal(effectiveDeliveryFee.toFixed(2)),
            statusUpdatedAt: now,
            shiftId: shift.id,
            cashierId: shift.cashierId,
            customerId: customer.id,
            totalAmount: new Prisma.Decimal(finalTotal.toFixed(2)),
            paidAmount: new Prisma.Decimal(cashDueOnDelivery.toFixed(2)),
            changeGiven: new Prisma.Decimal('0.00'),
            changeDepositedToWallet: new Prisma.Decimal('0.00'),
            walletAmountUsed: new Prisma.Decimal(walletAmountUsed.toFixed(2)),
            pointsEarned,
            pointsRedeemed,
            discountFromPoints: new Prisma.Decimal(discountFromPoints.toFixed(2)),
            paymentMethod,
            items: { create: orderItemsToCreate },
            statusHistory: {
              create: {
                status: OnlineOrderStatus.PENDING,
                note: isPickup
                  ? 'تم استلام طلب الاستلام من الفرع (بانتظار التأكيد وخصم المخزون)'
                  : 'تم استلام الطلب من المتجر الإلكتروني (بانتظار التأكيد وخصم المخزون)',
                updatedBy: 'المتجر الإلكتروني',
              },
            },
          },
          include: {
            statusHistory: { orderBy: { createdAt: 'asc' } },
            items: {
              include: {
                product: { select: { id: true, name: true, barcode: true } },
              },
            },
          },
        });

        const nextPoints = Math.max(
          0,
          customer.pointsBalance - pointsRedeemed + pointsEarned
        );
        const nextWallet = roundMoney(Math.max(0, walletBefore - walletAmountUsed));
        const nextTotalSpent = roundMoney(Number(customer.totalSpent) + finalTotal);

        const updatedCustomer = await tx.customer.update({
          where: { id: customer.id },
          data: {
            pointsBalance: nextPoints,
            walletBalance: new Prisma.Decimal(nextWallet.toFixed(2)),
            totalSpent: new Prisma.Decimal(nextTotalSpent.toFixed(2)),
          },
        });

        if (pointsRedeemed > 0) {
          await tx.loyaltyTransaction.create({
            data: {
              customerId: customer.id,
              orderId: createdOrder.id,
              type: 'REDEEM',
              points: -pointsRedeemed,
              amountValue: new Prisma.Decimal((-discountFromPoints).toFixed(2)),
              description: `استبدال ${pointsRedeemed} نقطة في الطلب الأونلاين ${orderNumber}`,
            },
          });
        }
        if (pointsEarned > 0) {
          await tx.loyaltyTransaction.create({
            data: {
              customerId: customer.id,
              orderId: createdOrder.id,
              type: 'EARN',
              points: pointsEarned,
              amountValue: new Prisma.Decimal(afterPoints.toFixed(2)),
              description: `اكتساب ${pointsEarned} نقطة من الطلب الأونلاين ${orderNumber}`,
            },
          });
        }
        if (walletAmountUsed > 0) {
          await tx.walletTransaction.create({
            data: {
              customerId: customer.id,
              orderId: createdOrder.id,
              amount: new Prisma.Decimal((-walletAmountUsed).toFixed(2)),
              balanceAfter: new Prisma.Decimal(nextWallet.toFixed(2)),
              type: 'PURCHASE_PAYMENT',
              description: `دفع من محفظة الفكة للطلب الأونلاين ${orderNumber}`,
            },
          });
        }

        return { createdOrder, updatedCustomer };
      },
      { maxWait: 15000, timeout: 30000 }
    );

    return NextResponse.json(
      {
        success: true,
        message: 'تم استلام طلبك بنجاح وجاري مراجعته وتجهيزه للتوصيل',
        data: formatOrderResponse(
          result.createdOrder,
          result.updatedCustomer,
          defaultEta,
          pickupEta
        ),
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    if (error instanceof Error) {
      if (error.message.startsWith('PRODUCT_NOT_FOUND:')) {
        return NextResponse.json(
          { success: false, message: 'أحد الأصناف المختارة غير موجود في المتجر' },
          { status: 404 }
        );
      }
      if (error.message.startsWith('PRODUCT_NOT_AVAILABLE_ONLINE:')) {
        const name = error.message.split(':')[1];
        return NextResponse.json(
          { success: false, message: `الصنف غير متاح للطلب أونلاين حالياً: ${name}` },
          { status: 409 }
        );
      }
      if (error.message.startsWith('INSUFFICIENT_STOCK:')) {
        const name = error.message.split(':')[1];
        return NextResponse.json(
          {
            success: false,
            message: `الكمية المطلوبة غير متوفرة بالكامل للصنف: ${name}`,
          },
          { status: 409 }
        );
      }
      if (error.message.startsWith('MIN_ORDER_AMOUNT:')) {
        const minAmt = error.message.split(':')[1];
        return NextResponse.json(
          {
            success: false,
            message: `الحد الأدنى للطلب هو ${minAmt} ج.م`,
          },
          { status: 400 }
        );
      }
      if (error.message.startsWith('MIN_WEIGHT_ORDER_AMOUNT:')) {
        const [, prodName, minAmt] = error.message.split(':');
        return NextResponse.json(
          {
            success: false,
            message: `الحد الأدنى للشراء لصنف "${prodName}" هو ${minAmt} ج.م`,
          },
          { status: 400 }
        );
      }
      if (error.message === 'INSUFFICIENT_WALLET_BALANCE') {
        return NextResponse.json(
          { success: false, message: 'رصيد محفظة الفكة غير كافٍ لإتمام الخصم' },
          { status: 409 }
        );
      }
    }
    return NextResponse.json(
      {
        success: false,
        message: 'حدث خطأ أثناء تسجيل الطلب، يرجى المحاولة مرة أخرى',
      },
      { status: 500 }
    );
  }
}
