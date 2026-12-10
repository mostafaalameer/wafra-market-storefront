'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Package,
  Clock,
  CheckCircle2,
  Truck,
  Search,
  MapPin,
  RefreshCw,
  ShoppingBag,
  XCircle,
  UserCheck,
  Radio,
  Store,
} from 'lucide-react';
import { ConfirmedOrderSummary, OnlineOrderStatus } from '@/types/storefront';
import { fetchCustomerOrdersByPhone, fetchOrderByNumber } from '@/lib/api';

interface OrdersTabViewProps {
  recentLocalOrders: ConfirmedOrderSummary[];
  savedPhone: string;
  onSelectOrder: (order: ConfirmedOrderSummary) => void;
  onGoShopping: () => void;
}

const PROGRESS_STEPS: Array<{ status: OnlineOrderStatus; label: string }> = [
  { status: 'PENDING', label: 'تم الاستلام' },
  { status: 'CONFIRMED', label: 'تم التأكيد' },
  { status: 'PREPARING', label: 'التحضير' },
  { status: 'OUT_FOR_DELIVERY', label: 'في الطريق' },
  { status: 'DELIVERED', label: 'تم التسليم' },
];

const PICKUP_PROGRESS_STEPS: Array<{ status: OnlineOrderStatus; label: string }> = [
  { status: 'PENDING', label: 'تم الاستلام' },
  { status: 'CONFIRMED', label: 'تم التأكيد' },
  { status: 'PREPARING', label: 'التحضير' },
  { status: 'OUT_FOR_DELIVERY', label: 'جاهز للاستلام' },
  { status: 'DELIVERED', label: 'تم الاستلام' },
];

const STATUS_STEP_INDEX: Record<OnlineOrderStatus, number> = {
  PENDING: 0,
  CONFIRMED: 1,
  PREPARING: 2,
  OUT_FOR_DELIVERY: 3,
  DELIVERED: 4,
  CANCELLED: -1,
};

const STATUS_STYLE: Record<
  OnlineOrderStatus,
  { label: string; cls: string }
> = {
  PENDING: {
    label: 'تم الاستلام (بانتظار التأكيد)',
    cls: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  CONFIRMED: {
    label: 'تم تأكيد الطلب',
    cls: 'bg-sky-50 text-sky-800 border border-sky-200',
  },
  PREPARING: {
    label: 'جاري تجهيز طلبك',
    cls: 'bg-indigo-50 text-indigo-800 border border-indigo-200',
  },
  OUT_FOR_DELIVERY: {
    label: 'في الطريق إليك الآن',
    cls: 'bg-orange-50 text-orange-800 border border-orange-300',
  },
  DELIVERED: {
    label: 'تم التسليم بنجاح',
    cls: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
  },
  CANCELLED: {
    label: 'تم إلغاء الطلب',
    cls: 'bg-rose-50 text-rose-700 border border-rose-200',
  },
};

function resolveOrderStatus(order: ConfirmedOrderSummary): OnlineOrderStatus {
  if (order.orderStatus) return order.orderStatus;
  if (order.isReturned) return 'CANCELLED';
  return 'PENDING';
}

function isOrderActive(status: OnlineOrderStatus): boolean {
  return (
    status === 'PENDING' ||
    status === 'CONFIRMED' ||
    status === 'PREPARING' ||
    status === 'OUT_FOR_DELIVERY'
  );
}

export function OrdersTabView({
  recentLocalOrders,
  savedPhone,
  onSelectOrder,
  onGoShopping,
}: OrdersTabViewProps) {
  const [searchInput, setSearchInput] = useState(savedPhone || '');
  const [activeQuery, setActiveQuery] = useState(savedPhone || '');
  const [loading, setLoading] = useState(false);
  const [fetchedOrders, setFetchedOrders] = useState<ConfirmedOrderSummary[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [expandedTimelineOrderId, setExpandedTimelineOrderId] = useState<
    string | null
  >(null);

  const handleTrackSearch = useCallback(
    async (query: string, silent = false) => {
      const clean = query.trim();
      if (!clean) return;
      if (!silent) setLoading(true);
      setActiveQuery(clean);
      try {
        const upper = clean.toUpperCase();
        if (
          upper.startsWith('#ORD') ||
          upper.startsWith('ORD') ||
          upper.startsWith('ALM')
        ) {
          const single = await fetchOrderByNumber(clean);
          setFetchedOrders(single ? [single] : []);
        } else {
          const list = await fetchCustomerOrdersByPhone(clean);
          setFetchedOrders(list);
        }
        setLastSyncedAt(new Date().toISOString());
      } finally {
        if (!silent) setLoading(false);
      }
    },
    []
  );

  // Initial load from savedPhone (or refresh local orders by orderNumber if no phone saved)
  useEffect(() => {
    if (savedPhone && savedPhone.length >= 8) {
      setSearchInput(savedPhone);
      void handleTrackSearch(savedPhone, false);
    } else if (recentLocalOrders.length > 0 && !activeQuery) {
      const latest = recentLocalOrders[0];
      if (latest?.customerPhone && latest.customerPhone.length >= 8) {
        setSearchInput(latest.customerPhone);
        void handleTrackSearch(latest.customerPhone, false);
      } else if (latest?.orderNumber) {
        void handleTrackSearch(latest.orderNumber, false);
      }
    }
  }, [savedPhone, recentLocalOrders, activeQuery, handleTrackSearch]);

  // Merge orders: LIVE database response ALWAYS overrides cached localStorage order!
  const allOrders = useMemo(() => {
    const map = new Map<string, ConfirmedOrderSummary>();
    for (const o of recentLocalOrders) {
      map.set(o.orderNumber, o);
    }
    for (const liveOrder of fetchedOrders) {
      const existing = map.get(liveOrder.orderNumber);
      map.set(liveOrder.orderNumber, {
        ...(existing || {}),
        ...liveOrder,
        deliveryAddress:
          liveOrder.deliveryAddress || existing?.deliveryAddress || '',
        deliveryNotes: liveOrder.deliveryNotes ?? existing?.deliveryNotes ?? null,
      });
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [recentLocalOrders, fetchedOrders]);

  const hasActiveOrders = useMemo(
    () => allOrders.some((o) => isOrderActive(resolveOrderStatus(o))),
    [allOrders]
  );

  // Real-time live polling every 10s while customer has active orders (or active search)
  useEffect(() => {
    if (!activeQuery) return;
    const intervalMs = hasActiveOrders ? 10000 : 30000;
    const timer = window.setInterval(() => {
      void handleTrackSearch(activeQuery, true);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [activeQuery, hasActiveOrders, handleTrackSearch]);

  return (
    <div className="space-y-4">
      {/* Header & Search Box */}
      <div className="bg-brand-surface rounded-2xl border border-brand-border p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-brand-white flex items-center gap-1.5">
              <span>متابعة طلباتي المباشرة</span>
              {hasActiveOrders && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <Radio className="w-2.5 h-2.5 animate-pulse" aria-hidden="true" />
                  مباشر
                </span>
              )}
            </h2>
            <p className="text-xs text-brand-muted">
              تتبع حالة طلبك لحظة بلحظة من قاعدة البيانات برقم الموبايل أو رقم الطلب
            </p>
          </div>
          <Package className="w-6 h-6 text-brand-orange shrink-0" aria-hidden="true" />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleTrackSearch(searchInput, false);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="رقم الموبايل أو #ORD-1080"
            aria-label="ابحث برقم الموبايل أو رقم الطلب"
            className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-brand-border bg-brand-black text-sm font-bold text-brand-white placeholder:text-brand-muted"
          />
          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] px-4 py-2 rounded-xl brand-cta-gradient font-extrabold text-xs flex items-center gap-1.5 shrink-0"
          >
            {loading ? (
              <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="w-4 h-4" aria-hidden="true" />
            )}
            <span>تتبع</span>
          </button>
        </form>

        {lastSyncedAt && (
          <div className="flex items-center justify-between text-[10px] text-brand-muted">
            <span>
              آخر تحديث حي:{' '}
              {new Date(lastSyncedAt).toLocaleTimeString('ar-EG', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
            <button
              type="button"
              onClick={() => activeQuery && void handleTrackSearch(activeQuery, false)}
              className="text-brand-tangerine font-bold hover:underline"
            >
              تحديث الحالة الآن
            </button>
          </div>
        )}
      </div>

      {/* Active / Recent Orders List */}
      {allOrders.length === 0 ? (
        <div className="bg-brand-surface rounded-2xl border border-brand-border p-8 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-brand-black border border-brand-border text-brand-orange mx-auto flex items-center justify-center">
            <ShoppingBag className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="font-extrabold text-brand-white text-sm">
              لا توجد طلبات نشطة حالياً
            </h3>
            <p className="text-xs text-brand-muted">
              اطلب احتياجاتك الآن من وفرة ماركت وتابع حالة التوصيل لحظة بلحظة من هنا.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoShopping}
            className="min-h-[44px] px-5 py-2 rounded-xl brand-cta-gradient font-extrabold text-xs shadow-xs"
          >
            ابدأ التسوق الآن
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {allOrders.map((order) => {
            const status = resolveOrderStatus(order);
            const isPickup = order.fulfillmentType === 'PICKUP';
            const stepIndex = STATUS_STEP_INDEX[status];
            const statusStyle = STATUS_STYLE[status] ?? STATUS_STYLE.PENDING;
            const steps = isPickup ? PICKUP_PROGRESS_STEPS : PROGRESS_STEPS;
            const formattedNo = order.orderNumber.startsWith('#')
              ? order.orderNumber
              : `#${order.orderNumber}`;
            const orderKey = order.id || order.orderNumber;
            const timelineOpen = expandedTimelineOrderId === orderKey;

            return (
              <article
                key={orderKey}
                className="bg-brand-surface rounded-2xl border border-brand-border p-4 shadow-sm space-y-3.5"
              >
                <div className="flex items-start justify-between gap-2 border-b border-brand-border pb-2.5">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-sm font-black text-brand-white">
                        {formattedNo}
                      </span>
                      {isPickup ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <Store className="w-2.5 h-2.5" aria-hidden="true" />
                          استلام من الفرع
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-black text-brand-muted border border-brand-border">
                          <Truck className="w-2.5 h-2.5" aria-hidden="true" />
                          توصيل
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-brand-muted">
                      {new Date(order.createdAt).toLocaleDateString('ar-EG', {
                        day: 'numeric',
                        month: 'short',
                      })}{' '}
                      •{' '}
                      {new Date(order.createdAt).toLocaleTimeString('ar-EG', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      • {order.items?.length || 0} أصناف
                    </p>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 ${statusStyle.cls}`}
                  >
                    {status === 'CANCELLED' ? (
                      <XCircle className="w-3 h-3" aria-hidden="true" />
                    ) : status === 'DELIVERED' ? (
                      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    ) : status === 'OUT_FOR_DELIVERY' ? (
                      isPickup ? (
                        <Store className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <Truck className="w-3 h-3" aria-hidden="true" />
                      )
                    ) : (
                      <Clock className="w-3 h-3" aria-hidden="true" />
                    )}
                    {order.orderStatusLabel || statusStyle.label}
                  </span>
                </div>

                {/* Live Dynamic 5-Step Progress Bar (or Cancelled Notice) */}
                {status === 'CANCELLED' ? (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-800 flex items-start gap-2">
                    <XCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" aria-hidden="true" />
                    <div className="space-y-0.5">
                      <span className="block font-bold">
                        {order.statusHistory &&
                        order.statusHistory.length > 0 &&
                        order.statusHistory[order.statusHistory.length - 1]?.note
                          ? order.statusHistory[order.statusHistory.length - 1].note
                          : 'تم إلغاء هذا الطلب من المتجر.'}
                      </span>
                      <span className="block text-[11px] opacity-85">
                        في حال استخدام محفظة الفكة أو النقاط تم استردادها تلقائياً.
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-5 gap-1 pt-1" role="status" aria-live="polite">
                    {steps.map((step, sIdx) => {
                      const done = sIdx <= stepIndex;
                      const isCurrent = sIdx === stepIndex && status !== 'DELIVERED';
                      return (
                        <div key={step.status} className="text-center space-y-1">
                          <div
                            className={`h-1.5 rounded-full transition-all ${
                              done
                                ? isCurrent
                                  ? 'bg-brand-orange animate-pulse'
                                  : 'bg-brand-orange'
                                : 'bg-brand-border'
                            }`}
                          />
                          <span
                            className={`block text-[9px] font-bold leading-tight ${
                              done ? 'text-brand-tangerine' : 'text-brand-muted'
                            }`}
                          >
                            {step.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {!isPickup && order.assignedDriver && (
                  <div className="flex items-center gap-1.5 text-xs text-sky-800 bg-sky-50 p-2.5 rounded-xl border border-sky-200">
                    <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>مندوب التوصيل: <strong>{order.assignedDriver}</strong></span>
                  </div>
                )}

                {order.deliveryAddress && (
                  <div className="flex items-center gap-1.5 text-xs text-brand-muted bg-brand-black p-2.5 rounded-xl border border-brand-border">
                    {isPickup ? (
                      <Store className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                    ) : (
                      <MapPin className="w-3.5 h-3.5 text-brand-orange shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">{order.deliveryAddress}</span>
                  </div>
                )}

                {/* Expandable Live Status History */}
                {order.statusHistory && order.statusHistory.length > 0 && (
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTimelineOrderId(timelineOpen ? null : orderKey)
                      }
                      className="text-[11px] font-bold text-brand-muted hover:text-brand-tangerine"
                    >
                      {timelineOpen
                        ? 'إخفاء سجل التحديثات ▲'
                        : `عرض سجل حالة الطلب (${order.statusHistory.length}) ▼`}
                    </button>
                    {timelineOpen && (
                      <ol className="mt-2 space-y-1.5 pr-3 border-r-2 border-brand-orange/50">
                        {order.statusHistory.map((log) => (
                          <li key={log.id} className="text-[11px] text-brand-muted">
                            <span className="font-bold text-brand-white">
                              {log.statusLabel}
                            </span>
                            {log.note && log.note !== log.statusLabel && (
                              <span> — {log.note}</span>
                            )}
                            <span className="block text-[10px] opacity-75">
                              {new Date(log.createdAt).toLocaleTimeString('ar-EG', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <div>
                    <span className="block text-[10px] text-brand-muted">
                      المطلوب عند الاستلام
                    </span>
                    <span className="text-sm font-black text-brand-tangerine">
                      {(
                        order.cashDueOnDelivery ??
                        order.paidAmount ??
                        order.totalAmount
                      ).toFixed(2)}{' '}
                      ج.م
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectOrder(order)}
                    className="px-3.5 py-2 rounded-xl brand-cta-gradient text-xs font-extrabold transition-colors"
                  >
                    عرض الفاتورة
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
