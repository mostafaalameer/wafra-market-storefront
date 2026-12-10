import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { getCustomerDisplayName } from '@/lib/server/orderStatus';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const phone = (req.nextUrl.searchParams.get('phone') || '').trim();
    if (!phone || phone.length < 4) {
      return NextResponse.json(
        {
          success: false,
          message: 'يرجى إدخال رقم الموبايل للبحث عن رصيد النقاط والمحفظة',
        },
        { status: 400 }
      );
    }

    const [customer, rawSettings] = await Promise.all([
      prisma.customer.findUnique({
        where: { phone },
        include: {
          loyaltyTransactions: { orderBy: { createdAt: 'desc' }, take: 10 },
          walletTransactions: { orderBy: { createdAt: 'desc' }, take: 10 },
        },
      }),
      prisma.loyaltySetting.findUnique({ where: { id: 'default' } }).catch(() => null),
    ]);

    const loyaltySettings = {
      id: rawSettings?.id ?? 'default',
      isEnabled: rawSettings ? Boolean(rawSettings.isEnabled) : true,
      spendAmountPerPoint: rawSettings ? Number(rawSettings.spendAmountPerPoint) : 10,
      redemptionPointsBlock: rawSettings ? Number(rawSettings.redemptionPointsBlock) : 100,
      redemptionDiscountAmount: rawSettings
        ? Number(rawSettings.redemptionDiscountAmount)
        : 10,
      minPointsToRedeem: rawSettings ? Number(rawSettings.minPointsToRedeem) : 50,
      maxDiscountCapPercent: rawSettings ? Number(rawSettings.maxDiscountCapPercent) : 50,
    };

    return NextResponse.json({
      success: true,
      found: Boolean(customer),
      loyaltySettings,
      data: customer
        ? {
            id: customer.id,
            customerCode: `C-${customer.customerCode}`,
            numericCustomerCode: customer.customerCode,
            formattedCode: `C-${customer.customerCode}`,
            name: customer.name,
            displayName: getCustomerDisplayName(customer),
            phone: customer.phone,
            pointsBalance: customer.pointsBalance,
            totalPointsBalance: customer.pointsBalance,
            walletBalance: Number(customer.walletBalance),
            loyaltyTransactions: customer.loyaltyTransactions.map((t) => ({
              id: t.id,
              type: t.type,
              points: t.points,
              amountValue: Number(t.amountValue),
              description: t.description,
              createdAt: t.createdAt,
            })),
            walletTransactions: customer.walletTransactions.map((t) => ({
              id: t.id,
              amount: Number(t.amount),
              balanceAfter: Number(t.balanceAfter),
              type: t.type,
              description: t.description,
              createdAt: t.createdAt,
            })),
          }
        : null,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر التحقق من بيانات العميل' },
      { status: 500 }
    );
  }
}
