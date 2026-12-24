'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Trash2,
  Plus,
  Minus,
  ShoppingBag,
  Award,
  Wallet,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Sparkles,
  Banknote,
  Truck,
  Store,
  MapPin,
} from 'lucide-react';
import {
  CartItem,
  ConfirmedOrderSummary,
  FulfillmentType,
  LoyaltySettings,
  PublicCustomerRecord,
  StorefrontBundleOffer,
  StorefrontProduct,
} from '@/types/storefront';
import { evaluateStorefrontBundles } from '@/lib/bundles';
import {
  calculateLoyaltyPreview,
  DEFAULT_LOYALTY_SETTINGS,
  lookupPublicCustomer,
  resolveProductImage,
  submitPublicOrder,
} from '@/lib/api';
import { formatWeightGrams, isWeighedProduct } from '@/lib/weight';

const CUSTOMER_PROFILE_STORAGE_KEY = 'alamir_customer_profile_v1';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  activeBundles?: StorefrontBundleOffer[];
  deliveryFee?: number;
  deliveryZoneId?: string;
  minOrderAmount?: number;
  freeDeliveryThreshold?: number;
  pickupEnabled?: boolean;
  pickupEta?: string;
  storePickupAddress?: string;
  fulfillmentType?: FulfillmentType;
  onFulfillmentTypeChange?: (mode: FulfillmentType) => void;
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onEditWeightItem?: (product: StorefrontProduct) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onOrderConfirmed: (order: ConfirmedOrderSummary) => void;
  savedPhone?: string;
  onPhoneChange?: (phone: string) => void;
}

export function CartDrawer({
  isOpen,
  onClose,
  cart,
  activeBundles = [],
  deliveryFee = 0,
  deliveryZoneId,
  minOrderAmount = 0,
  freeDeliveryThreshold = 0,
  pickupEnabled = true,
  pickupEta = '15 - 20 دقيقة',
  storePickupAddress = 'الفرع الرئيسي — وفرة ماركت',
  fulfillmentType: controlledFulfillmentType,
  onFulfillmentTypeChange,
  onUpdateQuantity,
  onEditWeightItem,
  onClearCart,
  onOrderConfirmed,
  savedPhone,
  onPhoneChange,
}: CartDrawerProps) {
  const sheetRef = useRef<HTMLDivElement>(null);

  // One-Handed Quick Checkout Form State (persisted to LocalStorage)
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [floorApartment, setFloorApartment] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [localFulfillmentType, setLocalFulfillmentType] =
    useState<FulfillmentType>('DELIVERY');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'WALLET'>('CASH');
  const [useWalletToggle, setUseWalletToggle] = useState(false);

  const activeFulfillmentType: FulfillmentType =
    pickupEnabled === false
      ? 'DELIVERY'
      : controlledFulfillmentType ?? localFulfillmentType;

  const setFulfillmentType = (mode: FulfillmentType) => {
    const safeMode: FulfillmentType =
      pickupEnabled === false ? 'DELIVERY' : mode;
    setLocalFulfillmentType(safeMode);
    if (onFulfillmentTypeChange) {
      onFulfillmentTypeChange(safeMode);
    }
    setSubmitError(null);
  };

  const isPickup = activeFulfillmentType === 'PICKUP';
  const appliedDeliveryFee = isPickup ? 0 : deliveryFee;

  // Loyalty & Smart Change-Wallet Lookup State
  const [lookingUpCustomer, setLookingUpCustomer] = useState(false);
  const [matchedCustomer, setMatchedCustomer] =
    useState<PublicCustomerRecord | null>(null);
  const [loyaltySettings, setLoyaltySettings] = useState<LoyaltySettings>(
    DEFAULT_LOYALTY_SETTINGS
  );
  const [redeemPoints, setRedeemPoints] = useState(false);

  // Submission State
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Load saved customer profile from LocalStorage on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(CUSTOMER_PROFILE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.phone) setCustomerPhone(parsed.phone);
        if (parsed.name) setCustomerName(parsed.name);
        if (parsed.address) setDeliveryAddress(parsed.address);
        if (parsed.floorApartment) setFloorApartment(parsed.floorApartment);
      }
    } catch {
      // Ignore storage error
    }
  }, []);

  useEffect(() => {
    if (savedPhone && !customerPhone) {
      setCustomerPhone(savedPhone);
    }
  }, [savedPhone]);

  // Stable callback refs so parent re-renders never steal focus from active inputs
  const onCloseRef = useRef(onClose);
  const onPhoneChangeRef = useRef(onPhoneChange);
  const lastReportedPhoneRef = useRef('');

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onPhoneChangeRef.current = onPhoneChange;
  }, [onPhoneChange]);

  // Auto-save customer profile to LocalStorage whenever fields change
  useEffect(() => {
    try {
      localStorage.setItem(
        CUSTOMER_PROFILE_STORAGE_KEY,
        JSON.stringify({
          phone: customerPhone,
          name: customerName,
          address: deliveryAddress,
          floorApartment,
        })
      );
      const cleanPhone = customerPhone.trim();
      if (
        cleanPhone.length >= 8 &&
        cleanPhone !== lastReportedPhoneRef.current &&
        onPhoneChangeRef.current
      ) {
        lastReportedPhoneRef.current = cleanPhone;
        onPhoneChangeRef.current(cleanPhone);
      }
    } catch {
      // Ignore storage error
    }
  }, [customerPhone, customerName, deliveryAddress, floorApartment]);

  // Close on Escape key & manage focus / inert on <main>
  useEffect(() => {
    const mainEl = document.querySelector('main');
    if (isOpen) {
      if (mainEl) mainEl.inert = true;
      if (sheetRef.current && !sheetRef.current.contains(document.activeElement)) {
        sheetRef.current.focus({ preventScroll: true });
      }
    } else {
      if (mainEl) mainEl.inert = false;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (mainEl) mainEl.inert = false;
    };
  }, [isOpen]);

  // Background lookup for wallet balance and points via GET /api/customers/lookup?phone=...
  useEffect(() => {
    const clean = customerPhone.trim();
    if (clean.length < 8) {
      setMatchedCustomer(null);
      setRedeemPoints(false);
      setUseWalletToggle(false);
      if (paymentMethod === 'WALLET') setPaymentMethod('CASH');
      return;
    }

    const timer = setTimeout(async () => {
      setLookingUpCustomer(true);
      try {
        const res = await lookupPublicCustomer(clean);
        setLoyaltySettings(res.loyaltySettings || DEFAULT_LOYALTY_SETTINGS);
        if (res.found && res.data) {
          setMatchedCustomer(res.data);
          if (res.data.name && !customerName.trim()) {
            setCustomerName(res.data.name);
          }
          if (res.data.walletBalance > 0) {
            setUseWalletToggle(true);
          }
        } else {
          setMatchedCustomer(null);
          setRedeemPoints(false);
          setUseWalletToggle(false);
          if (paymentMethod === 'WALLET') setPaymentMethod('CASH');
        }
      } finally {
        setLookingUpCustomer(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [customerPhone]);

  const bundleEval = evaluateStorefrontBundles(
    cart.map((item) => ({
      productId: item.product.id,
      quantity: item.quantity,
      unitPrice: item.product.retailPrice,
    })),
    activeBundles
  );
  const rawSubtotal = bundleEval.originalSubtotal;
  const subtotal = bundleEval.discountedSubtotal;

  const effectiveUseWallet =
    Boolean(matchedCustomer && matchedCustomer.walletBalance > 0) &&
    (paymentMethod === 'WALLET' || useWalletToggle);

  const loyaltyPreview = calculateLoyaltyPreview({
    subtotal: subtotal + appliedDeliveryFee,
    customer: matchedCustomer,
    settings: loyaltySettings,
    redeemPoints,
    useWallet: effectiveUseWallet,
  });

  const customerPoints = Number(
    matchedCustomer?.totalPointsBalance ?? matchedCustomer?.pointsBalance ?? 0
  );

  const canRedeemPoints = Boolean(
    matchedCustomer &&
      loyaltySettings.isEnabled &&
      customerPoints >= loyaltySettings.minPointsToRedeem
  );

  const syncAriaInvalid = (
    e:
      | React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>
      | React.FormEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const target = e.currentTarget;
    if (!target.checkValidity) return;
    const isValid = target.checkValidity();
    target.classList.toggle('user-invalid-fallback', !isValid);
    target.classList.toggle('user-valid-fallback', isValid);
    target.setAttribute('aria-invalid', !isValid ? 'true' : 'false');
  };

  const handleSubmitOrder = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitError(null);

    if (cart.length === 0) {
      setSubmitError('السلة فارغة، يرجى إضافة منتجات أولاً');
      return;
    }

    if (minOrderAmount > 0 && subtotal < minOrderAmount) {
      setSubmitError(
        `الحد الأدنى للطلب هو ${minOrderAmount.toFixed(2)} ج.م (متبقي ${(
          minOrderAmount - subtotal
        ).toFixed(2)} ج.م)`
      );
      return;
    }

    if (!customerPhone.trim() || customerPhone.trim().length < 8) {
      setSubmitError('يرجى إدخال رقم موبايل صحيح (8 أرقام على الأقل)');
      return;
    }

    if (!isPickup && (!deliveryAddress.trim() || deliveryAddress.trim().length < 3)) {
      setSubmitError('يرجى إدخال عنوان التوصيل (الشارع، المبنى، الشقة)');
      return;
    }

    const fullAddress = isPickup
      ? storePickupAddress?.trim()
        ? `استلام من الفرع — ${storePickupAddress.trim()}`
        : 'استلام من الفرع — وفرة ماركت'
      : floorApartment.trim()
      ? `${deliveryAddress.trim()} - (${floorApartment.trim()})`
      : deliveryAddress.trim();

    const combinedNotes = isPickup
      ? deliveryNotes.trim()
      : [
          floorApartment.trim() ? `الدور/الشقة: ${floorApartment.trim()}` : '',
          deliveryNotes.trim(),
        ]
          .filter(Boolean)
          .join(' | ');

    setSubmitting(true);
    try {
      const productMap = new Map<string, StorefrontProduct>();
      cart.forEach((c) => productMap.set(c.product.id, c.product));

      const result = await submitPublicOrder(
        {
          customerPhone: customerPhone.trim(),
          customerName: customerName.trim() || undefined,
          fulfillmentType: activeFulfillmentType,
          deliveryAddress: fullAddress,
          deliveryNotes: combinedNotes || undefined,
          deliveryZoneId: isPickup ? undefined : deliveryZoneId,
          paymentMethod: effectiveUseWallet ? 'WALLET' : 'CASH',
          redeemPoints: canRedeemPoints && redeemPoints,
          useWallet: effectiveUseWallet,
          walletAmountUsed: effectiveUseWallet
            ? loyaltyPreview.walletAmountUsed
            : 0,
          items: cart.map((c) => ({
            productId: c.product.id,
            quantity: c.quantity,
          })),
        },
        {
          cartProducts: productMap,
          customer: matchedCustomer,
          settings: loyaltySettings,
        }
      );

      onClearCart();
      onOrderConfirmed(result.data);
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'حدث خطأ أثناء إرسال الطلب، يرجى المحاولة مرة أخرى'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      id="cart-drawer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-xs"
      onClick={(e) => {
        if (sheetRef.current && !sheetRef.current.contains(e.target as Node)) {
          onClose();
        }
      }}
    >
      {/* Native Bottom Sheet */}
      <div
        ref={sheetRef}
        tabIndex={-1}
        className="animate-spring-up relative w-full max-w-md bg-brand-surface text-brand-white rounded-t-3xl max-h-[92svh] shadow-2xl flex flex-col overflow-hidden outline-none border-t border-brand-border"
      >
        {/* Drag Handle */}
        <div
          onClick={onClose}
          className="pt-2.5 pb-1 flex justify-center bg-brand-surface cursor-pointer"
          aria-hidden="true"
        >
          <span className="w-12 h-1.5 rounded-full bg-brand-border" />
        </div>

        {/* Sheet Header */}
        <div className="px-4 py-2.5 bg-brand-surface flex items-center justify-between border-b border-brand-border">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-orange/20 text-brand-orange flex items-center justify-center border border-brand-orange/30">
              <ShoppingBag className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="cart-drawer-title"
                className="font-extrabold text-brand-white text-sm"
              >
                إتمام الطلب السريع
              </h2>
              <p className="text-[11px] text-brand-muted">
                {cart.reduce(
                  (s, i) => s + (isWeighedProduct(i.product) ? 1 : i.quantity),
                  0
                )}{' '}
                أصناف • الإجمالي{' '}
                <strong className="text-brand-tangerine">
                  {subtotal.toFixed(2)} ج.م
                </strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {cart.length > 0 && (
              <button
                type="button"
                onClick={onClearCart}
                aria-label="إفراغ السلة"
                className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold flex items-center gap-1 transition-colors"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نافذة الطلب"
              className="w-8 h-8 rounded-full bg-brand-black hover:bg-brand-border border border-brand-border text-brand-muted hover:text-brand-white flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
          {cart.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-brand-black border border-brand-border text-brand-muted mx-auto flex items-center justify-center">
                <ShoppingBag className="w-8 h-8" aria-hidden="true" />
              </div>
              <p className="font-bold text-brand-muted text-sm">
                السلة فارغة حالياً
              </p>
            </div>
          ) : (
            <>
              {/* Compact Cart Items List */}
              <div className="divide-y divide-brand-border rounded-2xl border border-brand-border bg-brand-black overflow-hidden max-h-40 overflow-y-auto">
                {cart.map(({ product, quantity }) => {
                  const maxStock = Number(
                    product.availableStock ?? product.availableQuantity ?? 0
                  );
                  const weighed = isWeighedProduct(product);
                  return (
                    <div
                      key={product.id}
                      className="p-2.5 bg-brand-black flex items-center justify-between gap-2.5"
                    >
                      <img
                        src={resolveProductImage(product)}
                        alt={product.name}
                        className="w-11 h-11 rounded-xl object-contain p-0.5 bg-white shrink-0 border border-brand-border"
                      />
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-brand-white text-xs truncate">
                          {product.name}
                        </h4>
                        <span className="text-[11px] font-extrabold text-brand-tangerine">
                          {(product.retailPrice * quantity).toFixed(2)} ج.م
                          {weighed ? ` • ${formatWeightGrams(quantity)}` : ''}
                        </span>
                      </div>

                      {weighed ? (
                        <div className="flex items-center gap-1 shrink-0">
                          {onEditWeightItem && (
                            <button
                              type="button"
                              onClick={() => onEditWeightItem(product)}
                              className="px-2.5 py-1 rounded-full bg-brand-surface border border-brand-primary/50 text-brand-highlight text-[11px] font-extrabold"
                            >
                              تعديل الوزن
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(product.id, 0)}
                            aria-label={`إزالة ${product.name}`}
                            className="w-7 h-7 rounded-full bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 bg-brand-surface border border-brand-border rounded-full p-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQuantity(product.id, quantity - 1)
                            }
                            aria-label={`تقليل كمية ${product.name}`}
                            className="w-6 h-6 rounded-full bg-brand-black text-brand-muted hover:text-rose-400 flex items-center justify-center shadow-2xs"
                          >
                            <Minus className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <span className="min-w-[20px] text-center font-extrabold text-brand-white text-xs">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQuantity(product.id, quantity + 1)
                            }
                            disabled={quantity >= maxStock}
                            aria-label={`زيادة كمية ${product.name}`}
                            className="w-6 h-6 rounded-full brand-cta-gradient disabled:opacity-40 flex items-center justify-center shadow-2xs"
                          >
                            <Plus className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* One-Handed Quick Checkout Form */}
              <form
                id="quick-checkout-form"
                onSubmit={handleSubmitOrder}
                method="POST"
                noValidate
                className="space-y-3.5"
              >
                {/* 0. Fulfillment Mode Toggle: Delivery vs Collect from Store */}
                {pickupEnabled !== false && (
                  <fieldset className="space-y-1.5">
                    <legend className="text-xs font-extrabold text-brand-white">
                      طريقة الاستلام
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setFulfillmentType('DELIVERY')}
                        aria-pressed={!isPickup}
                        className={`p-2.5 rounded-xl border text-right flex items-center gap-2 transition-all ${
                          !isPickup
                            ? 'border-brand-orange bg-brand-orange/15 text-brand-white ring-1 ring-brand-orange/40'
                            : 'border-brand-border bg-brand-black text-brand-muted hover:text-brand-white'
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            !isPickup
                              ? 'bg-brand-primary text-brand-on-primary'
                              : 'bg-brand-surface text-brand-muted'
                          }`}
                        >
                          <Truck className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-xs font-black leading-tight">
                            توصيل للمنزل
                          </span>
                          <span className="block text-[10px] text-brand-tangerine font-bold truncate">
                            {deliveryFee > 0
                              ? `${deliveryFee.toFixed(0)} ج.م`
                              : 'توصيل مجاني'}
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFulfillmentType('PICKUP')}
                        aria-pressed={isPickup}
                        className={`p-2.5 rounded-xl border text-right flex items-center gap-2 transition-all ${
                          isPickup
                            ? 'border-brand-orange bg-brand-orange/15 text-brand-white ring-1 ring-brand-orange/40'
                            : 'border-brand-border bg-brand-black text-brand-muted hover:text-brand-white'
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            isPickup
                              ? 'bg-brand-primary text-brand-on-primary'
                              : 'bg-brand-surface text-brand-muted'
                          }`}
                        >
                          <Store className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-xs font-black leading-tight">
                            استلام من الفرع
                          </span>
                          <span className="block text-[10px] text-emerald-700 font-bold truncate">
                            مجاناً • {pickupEta}
                          </span>
                        </div>
                      </button>
                    </div>
                  </fieldset>
                )}

                {/* 1. Phone Number (Primary Required Field -> Triggers background lookup) */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="checkout-phone"
                      className="block text-xs font-extrabold text-brand-white"
                    >
                      رقم الموبايل <span className="text-brand-orange">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setCustomerPhone('01000000001')}
                      className="text-[10px] font-bold text-brand-tangerine bg-brand-orange/15 hover:bg-brand-orange/25 border border-brand-orange/30 px-2 py-0.5 rounded-md transition-colors"
                    >
                      تجربة عميل مسجل (01000000001)
                    </button>
                  </div>
                  <span
                    id="checkout-phone-hint"
                    className="block text-[11px] text-brand-muted"
                  >
                    يتحقق تلقائياً من رصيد محفظة الفكة ونقاط الولاء الخاصة بك
                  </span>
                  <div className="relative">
                    <input
                      id="checkout-phone"
                      name="customerPhone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="next"
                      required
                      minLength={8}
                      maxLength={15}
                      pattern="[0-9+\-\s]{8,15}"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      onBlur={syncAriaInvalid}
                      onInput={syncAriaInvalid}
                      aria-describedby="checkout-phone-hint"
                      placeholder="010xxxxxxxx"
                      className="form-control-modern w-full min-h-[48px] px-3.5 py-2 rounded-xl border border-brand-border bg-brand-black text-base font-bold text-brand-white placeholder:text-brand-muted focus:border-brand-orange"
                    />
                    {lookingUpCustomer && (
                      <div className="absolute left-3 top-3.5 text-brand-orange">
                        <Loader2
                          className="w-5 h-5 animate-spin"
                          aria-hidden="true"
                        />
                      </div>
                    )}
                  </div>
                  <div className="field-error-msg items-center gap-1 text-[11px] font-bold text-rose-600">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>يرجى إدخال رقم موبايل صحيح (8 أرقام على الأقل).</span>
                  </div>
                </div>

                {/* Matched Customer Profile & Smart Wallet Deduction Toggle */}
                {matchedCustomer && (
                  <div className="rounded-2xl bg-brand-black border border-brand-orange/40 p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Sparkles
                          className="w-4 h-4 text-brand-orange shrink-0"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="text-xs font-black text-brand-white">
                            {matchedCustomer.displayName}{' '}
                            <span className="font-mono text-brand-tangerine">
                              ({matchedCustomer.formattedCode})
                            </span>
                          </p>
                          <p className="text-[10px] text-brand-muted">
                            الرصيد: {matchedCustomer.walletBalance.toFixed(2)} ج.م محفظة •{' '}
                            {customerPoints} نقطة ولاء
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* 4. Smart Wallet Deduction Toggle */}
                    {matchedCustomer.walletBalance > 0 && (
                      <label
                        htmlFor="smart-wallet-toggle"
                        className="flex items-center justify-between p-2.5 rounded-xl bg-brand-surface border border-brand-border cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            id="smart-wallet-toggle"
                            type="checkbox"
                            checked={effectiveUseWallet}
                            onChange={(e) => {
                              setUseWalletToggle(e.target.checked);
                              if (!e.target.checked && paymentMethod === 'WALLET') {
                                setPaymentMethod('CASH');
                              }
                            }}
                            className="w-4 h-4 accent-brand-orange rounded"
                          />
                          <Wallet
                            className="w-4 h-4 text-brand-orange shrink-0"
                            aria-hidden="true"
                          />
                          <span className="text-xs font-extrabold text-brand-white">
                            خصم من رصيد محفظة الفكة ({matchedCustomer.walletBalance.toFixed(2)} ج.م)
                          </span>
                        </div>
                        <span className="text-xs font-black text-brand-tangerine">
                          -{loyaltyPreview.walletAmountUsed.toFixed(2)} ج.م
                        </span>
                      </label>
                    )}

                    {/* Loyalty Points Redemption Toggle */}
                    {canRedeemPoints && (
                      <label
                        htmlFor="quick-redeem-points"
                        className="flex items-center justify-between p-2.5 rounded-xl bg-brand-surface border border-brand-border cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            id="quick-redeem-points"
                            type="checkbox"
                            checked={redeemPoints}
                            onChange={(e) => setRedeemPoints(e.target.checked)}
                            className="w-4 h-4 accent-brand-orange rounded"
                          />
                          <Award
                            className="w-4 h-4 text-brand-amber shrink-0"
                            aria-hidden="true"
                          />
                          <span className="text-xs font-extrabold text-brand-white">
                            استبدال {customerPoints} نقطة ولاء
                          </span>
                        </div>
                        <span className="text-xs font-black text-brand-tangerine">
                          خصم فوري
                        </span>
                      </label>
                    )}
                  </div>
                )}

                {/* 2. Name (Optional field - defaults to Customer Code if omitted) */}
                <div>
                  <label
                    htmlFor="checkout-name"
                    className="block text-xs font-extrabold text-brand-white mb-1"
                  >
                    الاسم{' '}
                    <span className="text-[10px] font-normal text-brand-muted">
                      (اختياري - يُستبدل بكود العميل تلقائياً عند تركه فارغاً)
                    </span>
                  </label>
                  <input
                    id="checkout-name"
                    name="customerName"
                    type="text"
                    autoComplete="name"
                    enterKeyHint="next"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="مثال: محمد علي"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-brand-border bg-brand-black text-base text-brand-white placeholder:text-brand-muted focus:border-brand-orange"
                  />
                </div>

                {/* 3. Address & Notes OR Store Pickup Info */}
                {isPickup ? (
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 space-y-1.5">
                    <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-xs">
                      <Store className="w-4 h-4 shrink-0 text-emerald-700" aria-hidden="true" />
                      <span>الاستلام المباشر من الفرع (بدون رسوم توصيل)</span>
                    </div>
                    <div className="flex items-start gap-1.5 text-[11px] text-brand-white">
                      <MapPin className="w-3.5 h-3.5 text-brand-orange shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{storePickupAddress || 'الفرع الرئيسي — وفرة ماركت'}</span>
                    </div>
                    <p className="text-[11px] text-emerald-700">
                      سيتم تجهيز طلبك ليكون جاهزاً للاستلام خلال <strong>{pickupEta}</strong> من تأكيد الطلب.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2 space-y-1">
                      <label
                        htmlFor="checkout-address"
                        className="block text-xs font-extrabold text-brand-white"
                      >
                        الشارع والمبنى <span className="text-brand-orange">*</span>
                      </label>
                      <input
                        id="checkout-address"
                        name="deliveryAddress"
                        type="text"
                        autoComplete="street-address"
                        enterKeyHint="next"
                        required
                        minLength={3}
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        onBlur={syncAriaInvalid}
                        onInput={syncAriaInvalid}
                        placeholder="شارع التحرير، عمارة 12"
                        className="form-control-modern w-full min-h-[46px] px-3 py-2 rounded-xl border border-brand-border bg-brand-black text-base text-brand-white placeholder:text-brand-muted focus:border-brand-orange"
                      />
                    </div>

                    <div className="col-span-1 space-y-1">
                      <label
                        htmlFor="checkout-floor"
                        className="block text-xs font-extrabold text-brand-white"
                      >
                        الدور / الشقة <span className="text-brand-orange">*</span>
                      </label>
                      <input
                        id="checkout-floor"
                        name="floorApartment"
                        type="text"
                        enterKeyHint="next"
                        required
                        value={floorApartment}
                        onChange={(e) => setFloorApartment(e.target.value)}
                        placeholder="دور 3 شقة 6"
                        className="w-full min-h-[46px] px-2.5 py-2 rounded-xl border border-brand-border bg-brand-black text-base text-brand-white placeholder:text-brand-muted focus:border-brand-orange"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="checkout-notes"
                    className="block text-xs font-extrabold text-brand-white mb-1"
                  >
                    {isPickup ? 'ملاحظات الاستلام' : 'ملاحظات التوصيل'}{' '}
                    <span className="text-[10px] font-normal text-brand-muted">
                      (اختياري)
                    </span>
                  </label>
                  <input
                    id="checkout-notes"
                    name="deliveryNotes"
                    type="text"
                    enterKeyHint="done"
                    value={deliveryNotes}
                    onChange={(e) => setDeliveryNotes(e.target.value)}
                    placeholder={
                      isPickup
                        ? 'مثال: سأصل خلال 20 دقيقة أو اسم المستلم'
                        : 'مثال: بجوار صيدلية النور، يرجى الاتصال عند الوصول'
                    }
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-brand-border bg-brand-black text-sm text-brand-white placeholder:text-brand-muted focus:border-brand-orange"
                  />
                </div>

                {/* 5. Payment Method: Cash on Delivery or Wallet Balance */}
                <fieldset className="space-y-2 pt-1">
                  <legend className="text-xs font-extrabold text-brand-white mb-1">
                    طريقة الدفع
                  </legend>

                  <div className="grid grid-cols-2 gap-2">
                    <label
                      htmlFor="pay-method-cash"
                      className={`p-3 rounded-xl border cursor-pointer flex items-center gap-2 transition-all ${
                        paymentMethod === 'CASH'
                          ? 'border-brand-orange bg-brand-orange/15 text-brand-white font-extrabold ring-1 ring-brand-orange/30'
                          : 'border-brand-border bg-brand-black text-brand-muted'
                      }`}
                    >
                      <input
                        id="pay-method-cash"
                        type="radio"
                        name="paymentMethod"
                        value="CASH"
                        checked={paymentMethod === 'CASH'}
                        onChange={() => setPaymentMethod('CASH')}
                        className="w-4 h-4 accent-brand-orange"
                      />
                      <Banknote
                        className="w-4 h-4 text-brand-orange shrink-0"
                        aria-hidden="true"
                      />
                      <div className="text-right">
                        <span className="block text-xs leading-tight">
                          {isPickup
                            ? 'الدفع نقداً بالفرع'
                            : 'الدفع نقداً عند الاستلام'}
                        </span>
                        <span className="text-[10px] text-brand-muted font-normal">
                          {isPickup ? 'Pay at Store' : 'Cash on Delivery'}
                        </span>
                      </div>
                    </label>

                    <label
                      htmlFor="pay-method-wallet"
                      className={`p-3 rounded-xl border cursor-pointer flex items-center gap-2 transition-all ${
                        paymentMethod === 'WALLET'
                          ? 'border-brand-orange bg-brand-orange/15 text-brand-white font-extrabold ring-1 ring-brand-orange/30'
                          : 'border-brand-border bg-brand-black text-brand-muted'
                      } ${
                        !matchedCustomer || matchedCustomer.walletBalance <= 0
                          ? 'opacity-50'
                          : ''
                      }`}
                    >
                      <input
                        id="pay-method-wallet"
                        type="radio"
                        name="paymentMethod"
                        value="WALLET"
                        disabled={
                          !matchedCustomer || matchedCustomer.walletBalance <= 0
                        }
                        checked={paymentMethod === 'WALLET'}
                        onChange={() => {
                          setPaymentMethod('WALLET');
                          setUseWalletToggle(true);
                        }}
                        className="w-4 h-4 accent-brand-orange"
                      />
                      <Wallet
                        className="w-4 h-4 text-brand-tangerine shrink-0"
                        aria-hidden="true"
                      />
                      <div className="text-right">
                        <span className="block text-xs leading-tight">
                          رصيد المحفظة
                        </span>
                        <span className="text-[10px] text-brand-tangerine font-bold">
                          {matchedCustomer
                            ? `متاح ${matchedCustomer.walletBalance.toFixed(2)} ج.م`
                            : 'أدخل رقمك أولاً'}
                        </span>
                      </div>
                    </label>
                  </div>
                </fieldset>

                {/* Bill Breakdown */}
                <div className="rounded-2xl bg-brand-black border border-brand-border text-brand-white p-3.5 space-y-1.5 text-xs">
                  <div className="flex justify-between text-brand-muted">
                    <span>المجموع الفرعي</span>
                    <span className="font-bold text-brand-white">{rawSubtotal.toFixed(2)} ج.م</span>
                  </div>
                  {bundleEval.appliedBundles.length > 0 && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-2.5 py-2 space-y-1">
                      {bundleEval.appliedBundles.map((b) => (
                        <div
                          key={b.bundleId}
                          className="flex items-center justify-between text-[11px] font-black text-emerald-800"
                        >
                          <span className="truncate">
                            🎁 {b.title}
                            {b.setsMatched > 1 ? ` × ${b.setsMatched}` : ''} (بسعر{' '}
                            {b.bundlePrice.toFixed(2)} ج.م)
                          </span>
                          <span className="shrink-0 mr-2">-{b.totalSavings.toFixed(2)} ج.م</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {bundleEval.nearHints.length > 0 && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] font-bold text-amber-800">
                      💡 أضف {bundleEval.nearHints[0].missingSummary} للحصول على عرض «
                      {bundleEval.nearHints[0].title}» بسعر{' '}
                      {bundleEval.nearHints[0].bundlePrice.toFixed(2)} ج.م
                    </div>
                  )}
                  <div className="flex justify-between text-brand-muted">
                    <span>{isPickup ? 'الاستلام من الفرع' : 'رسوم التوصيل'}</span>
                    <span
                      className={`font-bold ${
                        isPickup ? 'text-emerald-700' : 'text-brand-tangerine'
                      }`}
                    >
                      {isPickup
                        ? 'مجاناً 🏪'
                        : appliedDeliveryFee > 0
                        ? `${appliedDeliveryFee.toFixed(2)} ج.م`
                        : 'مجاناً'}
                    </span>
                  </div>
                  {!isPickup &&
                    freeDeliveryThreshold > 0 &&
                    subtotal < freeDeliveryThreshold &&
                    appliedDeliveryFee > 0 && (
                      <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 font-semibold">
                        أضف منتجات بقيمة {(freeDeliveryThreshold - subtotal).toFixed(2)} ج.م للحصول على توصيل مجاني!
                      </div>
                    )}
                  {!isPickup &&
                    freeDeliveryThreshold > 0 &&
                    subtotal >= freeDeliveryThreshold && (
                      <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 font-semibold">
                        🎉 مبروك! حصلت على توصيل مجاني لهذا الطلب
                      </div>
                    )}
                  {minOrderAmount > 0 && subtotal < minOrderAmount && (
                    <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 font-bold">
                      الحد الأدنى للطلب {minOrderAmount.toFixed(2)} ج.م — متبقي {(minOrderAmount - subtotal).toFixed(2)} ج.م
                    </div>
                  )}
                  {loyaltyPreview.discountFromPoints > 0 && (
                    <div className="flex justify-between text-brand-amber">
                      <span>
                        خصم نقاط الولاء ({loyaltyPreview.pointsRedeemed} نقطة)
                      </span>
                      <span className="font-bold">
                        -{loyaltyPreview.discountFromPoints.toFixed(2)} ج.م
                      </span>
                    </div>
                  )}
                  {loyaltyPreview.walletAmountUsed > 0 && (
                    <div className="flex justify-between text-brand-tangerine">
                      <span>مخصوم من رصيد المحفظة</span>
                      <span className="font-bold">
                        -{loyaltyPreview.walletAmountUsed.toFixed(2)} ج.م
                      </span>
                    </div>
                  )}
                  <div className="pt-1.5 border-t border-brand-border flex items-center justify-between">
                    <span className="font-extrabold text-sm">
                      الإجمالي المطلوب عند الاستلام
                    </span>
                    <span className="text-lg font-black text-brand-highlight">
                      {loyaltyPreview.netCashPayable.toFixed(2)} ج.م
                    </span>
                  </div>
                </div>

                {submitError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" aria-hidden="true" />
                    <span>{submitError}</span>
                  </div>
                )}

                {/* 6. Confirm Button */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[52px] py-3.5 px-6 rounded-2xl brand-cta-gradient active:scale-[0.99] disabled:opacity-50 font-black text-base flex items-center justify-center gap-2 transition-all"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                      <span>جاري تأكيد الطلب...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                      <span>
                        تأكيد الطلب الآن ({loyaltyPreview.netCashPayable.toFixed(2)} ج.م)
                      </span>
                    </>
                  )}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
