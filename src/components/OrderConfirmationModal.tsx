'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  Copy,
  Check,
  Award,
  ShoppingBag,
  Radio,
  Store,
} from 'lucide-react';
import { ConfirmedOrderSummary } from '@/types/storefront';
import { fetchOrderByNumber } from '@/lib/api';
import { formatOrderItemQty, isWeighedProduct } from '@/lib/weight';

interface OrderConfirmationModalProps {
  order: ConfirmedOrderSummary | null;
  onClose: () => void;
}

export function OrderConfirmationModal({
  order,
  onClose,
}: OrderConfirmationModalProps) {
  const [copied, setCopied] = useState(false);
  const [liveOrder, setLiveOrder] = useState<ConfirmedOrderSummary | null>(order);

  useEffect(() => {
    setLiveOrder(order);
  }, [order]);

  // Poll live status while modal is open for active orders
  useEffect(() => {
    if (!order?.orderNumber) return;
    const status = liveOrder?.orderStatus || order.orderStatus;
    if (status === 'DELIVERED' || status === 'CANCELLED') return;

    let mounted = true;
    const poll = async () => {
      const fresh = await fetchOrderByNumber(order.orderNumber);
      if (mounted && fresh) {
        setLiveOrder((prev) => ({
          ...(prev || order),
          ...fresh,
          deliveryAddress: fresh.deliveryAddress || prev?.deliveryAddress || order.deliveryAddress,
          deliveryNotes: fresh.deliveryNotes ?? prev?.deliveryNotes ?? order.deliveryNotes,
        }));
      }
    };
    const timer = window.setInterval(() => void poll(), 10000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [order, liveOrder?.orderStatus]);

  const displayOrder = liveOrder || order;
  if (!displayOrder) return null;

  const isPickup = displayOrder.fulfillmentType === 'PICKUP';

  const formattedOrderNumber = displayOrder.orderNumber.startsWith('#')
    ? displayOrder.orderNumber
    : `#${displayOrder.orderNumber}`;

  const handleCopyOrderNumber = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(formattedOrderNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-confirm-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto"
    >
      <div className="w-full max-w-lg bg-brand-surface text-brand-white rounded-3xl shadow-2xl border border-brand-border overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
        {/* Top Confirmation Banner */}
        <div className="brand-cta-gradient p-6 text-center space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-white/20 backdrop-blur-xs mx-auto flex items-center justify-center ring-4 ring-white/25 text-brand-on-primary">
            <CheckCircle2 className="w-9 h-9" aria-hidden="true" />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-xs font-bold bg-white/20 text-brand-on-primary">
                <Radio className="w-3.5 h-3.5 animate-pulse" aria-hidden="true" />
                {displayOrder.orderStatusLabel || 'تم استلام طلبك بنجاح'}
              </span>
              {isPickup && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-700 text-white border border-white/30">
                  <Store className="w-3 h-3" aria-hidden="true" />
                  استلام من الفرع
                </span>
              )}
            </div>
            <h2 id="order-confirm-title" className="text-2xl font-extrabold">
              شكراً لثقتك في وفرة ماركت!
            </h2>
            <p className="text-xs opacity-90">
              {displayOrder.orderStatus === 'OUT_FOR_DELIVERY'
                ? isPickup
                  ? 'طلبك جاهز الآن للاستلام من الفرع — نتشرف بزيارتك!'
                  : 'طلبك في الطريق إليك الآن مع مندوب التوصيل'
                : displayOrder.orderStatus === 'DELIVERED'
                ? isPickup
                  ? 'تم استلام طلبك من الفرع بنجاح، نتمنى لك يوماً سعيداً'
                  : 'تم تسليم طلبك بنجاح، نتمنى لك يوماً سعيداً'
                : displayOrder.orderStatus === 'CANCELLED'
                ? 'تم إلغاء الطلب وإعادة أي رصيد مستخدم تلقائياً'
                : 'طلبك مسجّل مباشرة في نظام المتجر وتتحدث حالته تلقائياً هنا'}
            </p>
          </div>

          {/* Order Number Pill */}
          <div className="inline-flex items-center gap-3 bg-white border border-white/40 shadow-sm px-4 py-2 rounded-2xl">
            <div className="text-right">
              <span className="block text-[10px] font-bold text-brand-highlight">رقم الطلب</span>
              <span className="font-mono text-lg font-extrabold tracking-wider text-[#111827]">
                {formattedOrderNumber}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopyOrderNumber}
              aria-label="نسخ رقم الطلب"
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#111827] transition-colors"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Body Summary */}
        <div className="p-6 space-y-5 max-h-[65vh] overflow-y-auto">
          {/* Estimated Delivery or Pickup Notice */}
          <div className="p-4 rounded-2xl bg-brand-black border border-brand-orange/40 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl brand-cta-gradient flex items-center justify-center shrink-0 shadow-xs">
              {isPickup ? (
                <Store className="w-6 h-6" aria-hidden="true" />
              ) : (
                <Clock className="w-6 h-6" aria-hidden="true" />
              )}
            </div>
            <div>
              <span className="block text-xs font-bold text-brand-tangerine">
                {isPickup
                  ? 'وقت تجهيز الطلب للاستلام من الفرع'
                  : 'الوقت المتوقع للتوصيل'}
              </span>
              <strong className="text-base font-extrabold text-brand-white">
                خلال{' '}
                {displayOrder.estimatedDelivery ||
                  (isPickup ? '15 - 20 دقيقة' : '30 - 45 دقيقة')}
              </strong>
              <p className="text-xs text-brand-muted mt-0.5">
                {isPickup
                  ? `سنتواصل معك على ${displayOrder.customerPhone} فور جاهزية الطلب للاستلام`
                  : displayOrder.assignedDriver
                  ? `المندوب المسؤول: ${displayOrder.assignedDriver} — سيتواصل معك على ${displayOrder.customerPhone}`
                  : `سيتواصل معك المندوب على الرقم ${displayOrder.customerPhone} فور التحرك`}
              </p>
            </div>
          </div>

          {/* Delivery / Pickup Details */}
          <div className="p-4 rounded-2xl bg-brand-black border border-brand-border space-y-2 text-xs">
            <div className="flex items-start gap-2">
              {isPickup ? (
                <Store className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <MapPin className="w-4 h-4 text-brand-orange shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <div>
                <span className="font-bold text-brand-muted">
                  {isPickup ? 'فرع الاستلام: ' : 'عنوان التوصيل: '}
                </span>
                <span className="text-brand-white font-semibold">{displayOrder.deliveryAddress}</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-brand-orange shrink-0" aria-hidden="true" />
              <div>
                <span className="font-bold text-brand-muted">العميل: </span>
                <span className="text-brand-white font-semibold">
                  {displayOrder.customerName} ({displayOrder.customerPhone})
                </span>
              </div>
            </div>
            {displayOrder.deliveryNotes && (
              <div className="pt-1 border-t border-brand-border text-brand-muted">
                <span className="font-bold">ملاحظات: </span>
                <span>{displayOrder.deliveryNotes}</span>
              </div>
            )}
          </div>

          {/* Items Breakdown */}
          <div className="space-y-2">
            <h3 className="text-xs font-extrabold text-brand-white flex items-center gap-1.5">
              <ShoppingBag className="w-4 h-4 text-brand-orange" aria-hidden="true" />
              <span>ملخص الأصناف ({displayOrder.items.length})</span>
            </h3>
            <div className="divide-y divide-brand-border border border-brand-border rounded-2xl overflow-hidden">
              {displayOrder.items.map((item) => (
                <div
                  key={item.id}
                  className="px-3.5 py-2.5 bg-brand-black flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-bold text-brand-white">{item.productName}</span>
                    <span className="text-brand-muted mr-2">
                      ({formatOrderItemQty(item.quantity, item.weightUnit)} ×{' '}
                      {item.unitPrice.toFixed(2)}{' '}
                      {isWeighedProduct({ weightUnit: item.weightUnit })
                        ? 'ج.م/كجم'
                        : 'ج.م'}
                      )
                    </span>
                  </div>
                  <span className="font-extrabold text-brand-tangerine">
                    {item.lineTotal.toFixed(2)} ج.م
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Totals & Loyalty Summary */}
          <div className="p-4 rounded-2xl bg-brand-black border border-brand-border text-brand-white space-y-2 text-xs">
            <div className="flex justify-between text-brand-muted">
              <span>إجمالي الأصناف</span>
              <span className="font-bold text-brand-white">
                {(displayOrder.subtotal ?? displayOrder.totalAmount).toFixed(2)} ج.م
              </span>
            </div>

            {displayOrder.deliveryFee > 0 && (
              <div className="flex justify-between text-brand-muted">
                <span>رسوم التوصيل</span>
                <span className="font-bold text-brand-white">
                  +{displayOrder.deliveryFee.toFixed(2)} ج.م
                </span>
              </div>
            )}

            {displayOrder.discountFromPoints > 0 && (
              <div className="flex justify-between text-brand-amber">
                <span>خصم نقاط الولاء ({displayOrder.pointsRedeemed} نقطة)</span>
                <span className="font-bold">-{displayOrder.discountFromPoints.toFixed(2)} ج.م</span>
              </div>
            )}

            {displayOrder.walletAmountUsed > 0 && (
              <div className="flex justify-between text-brand-tangerine">
                <span>مخصوم من محفظة الفكة</span>
                <span className="font-bold">-{displayOrder.walletAmountUsed.toFixed(2)} ج.م</span>
              </div>
            )}

            <div className="pt-2 border-t border-brand-border flex items-center justify-between text-sm">
              <span className="font-extrabold">المطلوب عند الاستلام</span>
              <span className="text-lg font-extrabold text-brand-orange">
                {(
                  displayOrder.cashDueOnDelivery ??
                  displayOrder.paidAmount ??
                  displayOrder.totalAmount
                ).toFixed(2)}{' '}
                ج.م
              </span>
            </div>

            {(displayOrder.pointsEarned > 0 || displayOrder.customerPointsBalance !== null) && (
              <div className="pt-2 border-t border-brand-border flex items-center justify-between text-[11px] text-brand-tangerine">
                <span className="flex items-center gap-1">
                  <Award className="w-3.5 h-3.5" aria-hidden="true" />
                  النقاط المكتسبة من الطلب: +{displayOrder.pointsEarned} نقطة
                </span>
                {displayOrder.customerPointsBalance !== null && (
                  <span>الرصيد الجديد: {displayOrder.customerPointsBalance} نقطة</span>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] py-3 px-6 rounded-xl brand-cta-gradient font-extrabold text-sm shadow-md transition-colors"
          >
            متابعة التسوق
          </button>
        </div>
      </div>
    </div>
  );
}

